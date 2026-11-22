import { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { CameraRebootResponseSchema } from '@camera/shared';
import { OnvifClient } from '../onvif/client';
import { mjpegBroadcaster } from '../stream/mjpeg-broadcaster';

const ESTIMATED_REBOOT_SECONDS = 25;
const REBOOT_COOLDOWN_MS = ESTIMATED_REBOOT_SECONDS * 1000;

export const cameraRoutes = (onvifClient: OnvifClient): FastifyPluginAsync => {
  let isRebooting = false;
  let rebootInitiatedAt = 0;
  let rebootTimer: NodeJS.Timeout | null = null;

  return async (fastify: FastifyInstance) => {
    fastify.addHook('onClose', async () => {
      if (rebootTimer) {
        clearTimeout(rebootTimer);
        rebootTimer = null;
      }
    });

    fastify.post(
      '/api/camera/reboot',
      {
        schema: {
          response: {
            200: CameraRebootResponseSchema,
          },
        },
      },
      async (_request, reply) => {
        const now = Date.now();
        const timeSinceLastReboot = now - rebootInitiatedAt;

        if (isRebooting && timeSinceLastReboot < REBOOT_COOLDOWN_MS) {
          const remainingSeconds = Math.max(1, Math.ceil((REBOOT_COOLDOWN_MS - timeSinceLastReboot) / 1000));
          return reply.status(409).send({
            error: 'Camera reboot is already in progress',
            message: `A camera reboot sequence is already in progress. Please wait ${remainingSeconds}s.`,
            estimatedSeconds: remainingSeconds,
          });
        }

        if (rebootTimer) {
          clearTimeout(rebootTimer);
          rebootTimer = null;
        }

        isRebooting = true;
        rebootInitiatedAt = now;

        rebootTimer = setTimeout(() => {
          isRebooting = false;
          rebootTimer = null;
        }, REBOOT_COOLDOWN_MS);
        rebootTimer.unref();

        try {
          // Stop broadcaster to release RTSP connections while hardware reboots
          mjpegBroadcaster.stop();

          const result = await onvifClient.systemReboot();
          fastify.log.info({ rawResponse: result.rawResponse }, 'ONVIF SystemReboot initiated successfully');

          return reply.send({
            success: true,
            message: 'Camera reboot sequence initiated',
            estimatedSeconds: ESTIMATED_REBOOT_SECONDS,
          });
        } catch (err) {
          if (rebootTimer) {
            clearTimeout(rebootTimer);
            rebootTimer = null;
          }
          isRebooting = false;
          rebootInitiatedAt = 0;
          fastify.log.error(err, 'Failed to trigger camera reboot');
          return reply.status(502).send({
            error: 'Failed to initiate camera reboot',
            message: err instanceof Error ? err.message : String(err),
          });
        }
      }
    );

    fastify.get('/api/camera/reboot/status', async (_request, reply) => {
      const timeSinceLast = Date.now() - rebootInitiatedAt;
      const inProgress = isRebooting && timeSinceLast < REBOOT_COOLDOWN_MS;
      const remainingSeconds = inProgress
        ? Math.max(1, Math.ceil((REBOOT_COOLDOWN_MS - timeSinceLast) / 1000))
        : 0;
      return reply.send({
        isRebooting: inProgress,
        remainingSeconds,
      });
    });
  };
};
