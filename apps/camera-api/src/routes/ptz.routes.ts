import { FastifyInstance, FastifyPluginAsync } from 'fastify';
import {
  PTZMovePayload,
  AuxiliaryPayload,
  PTZMoveSchema,
  AuxiliaryPayloadSchema,
} from '@camera/shared';
import { PTZService } from '../ptz/service';
import { mjpegBroadcaster } from '../stream/mjpeg-broadcaster';

export const ptzRoutes = (ptzService: PTZService): FastifyPluginAsync => {
  return async (fastify: FastifyInstance) => {
    fastify.post<{ Body: PTZMovePayload }>(
      '/api/ptz/move',
      { schema: { body: PTZMoveSchema } },
      async (request, reply) => {
        if (mjpegBroadcaster.isStandby()) {
          return reply.status(403).send({
            error: 'Camera is in privacy standby mode',
            message: 'PTZ movement is disabled while privacy standby mode is active',
          });
        }

        try {
          const result = await ptzService.move(request.body);
          return reply.send(result);
        } catch (err) {
          fastify.log.error(err);
          return reply.status(500).send({
            error: 'Failed to execute PTZ move command',
            message: err instanceof Error ? err.message : String(err),
          });
        }
      }
    );

    fastify.post('/api/ptz/stop', async (_request, reply) => {
      try {
        const result = await ptzService.stop();
        return reply.send(result);
      } catch (err) {
        fastify.log.error(err);
        return reply.status(500).send({
          error: 'Failed to stop PTZ movement',
          message: err instanceof Error ? err.message : String(err),
        });
      }
    });

    fastify.get('/api/ptz/status', async (_request, reply) => {
      return reply.send(ptzService.getStatus());
    });

    fastify.post<{ Body: AuxiliaryPayload }>(
      '/api/ptz/auxiliary',
      { schema: { body: AuxiliaryPayloadSchema } },
      async (request, reply) => {
        const { command } = request.body;

        try {
          const result = await ptzService.sendAuxiliary(command);
          return reply.send({
            success: true,
            command,
            confirmed: result.confirmed,
            hardwareNote: !result.confirmed
              ? 'Command acknowledged by ONVIF layer as empty stub; physical LEDs are controlled by hardware LDR daylight sensor.'
              : undefined,
          });
        } catch (err) {
          fastify.log.error(err);
          return reply.status(500).send({
            error: 'Failed to send auxiliary command',
            message: err instanceof Error ? err.message : String(err),
          });
        }
      }
    );
  };
};
