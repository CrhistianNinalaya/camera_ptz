import { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { randomUUID } from 'node:crypto';
import {
  STREAM_PROFILES,
  StreamChannel,
  SwitchChannelPayload,
  SwitchChannelSchema,
  StandbyPayload,
  StandbyPayloadSchema,
} from '@camera/shared';
import { mjpegBroadcaster } from '../stream/mjpeg-broadcaster';
import { streamAudio } from '../stream/audio-streamer';
import { captureSnapshot } from '../stream/snapshot-service';
import { config } from '../config';

import { probeCameraConnectivity } from '../onvif/probe';
import { PTZService } from '../ptz/service';

export const streamRoutes = (ptzService?: PTZService): FastifyPluginAsync => {
  return async (fastify: FastifyInstance) => {
  // Live MJPEG Video Stream
  fastify.get<{ Querystring: { channel?: StreamChannel } }>('/api/stream', (request, reply) => {
    if (mjpegBroadcaster.isStandby()) {
      return reply.status(503).send({ error: 'Camera is in privacy standby mode' });
    }

    const channel = request.query.channel;
    // Only initialize channel if broadcaster has 0 active subscribers to avoid disrupting other clients
    if (channel && (channel === 'main' || channel === 'sub') && mjpegBroadcaster.getSubscriberCount() === 0) {
      mjpegBroadcaster.setChannel(channel);
    }

    reply.hijack();
    const clientId = randomUUID();
    mjpegBroadcaster.addSubscriber(clientId, reply.raw);
  });

  // Live MP3 Audio Stream
  fastify.get<{ Querystring: { channel?: StreamChannel } }>('/api/audio', (request, reply) => {
    if (mjpegBroadcaster.isStandby()) {
      return reply.status(503).send({ error: 'Camera is in privacy standby mode' });
    }

    const channel = request.query.channel || mjpegBroadcaster.getActiveChannel();
    reply.hijack();
    streamAudio(reply.raw, channel);
  });

  // Switch Stream Channel
  fastify.post<{ Body: SwitchChannelPayload }>(
    '/api/stream/switch',
    { schema: { body: SwitchChannelSchema } },
    async (request, reply) => {
      const { channel } = request.body;
      mjpegBroadcaster.setChannel(channel);
      return reply.send({
        success: true,
        channel,
        streamInfo: STREAM_PROFILES[channel],
      });
    }
  );

  // Set Privacy Standby Mode
  fastify.post<{ Body: StandbyPayload }>(
    '/api/stream/standby',
    { schema: { body: StandbyPayloadSchema } },
    async (request, reply) => {
      const { enabled } = request.body;
      mjpegBroadcaster.setStandby(enabled);
      return reply.send({
        success: true,
        enabled,
        isStandby: enabled,
      });
    }
  );

  // Get Privacy Standby Mode Status
  fastify.get('/api/stream/standby', async (_request, reply) => {
    return reply.send({
      isStandby: mjpegBroadcaster.isStandby(),
    });
  });

  // Instant Snapshot Download
  fastify.get<{ Querystring: { channel?: StreamChannel; enhanced?: string } }>('/api/snapshot', async (request, reply) => {
    if (mjpegBroadcaster.isStandby()) {
      return reply.status(503).send({ error: 'Camera is in privacy standby mode' });
    }

    const channel = request.query.channel || mjpegBroadcaster.getActiveChannel();
    const enhanced = request.query.enhanced !== 'false';

    try {
      const imageBuffer = await captureSnapshot(channel, enhanced);
      return reply
        .type('image/jpeg')
        .header('Content-Disposition', `attachment; filename="snapshot_${channel}_${Date.now()}.jpg"`)
        .send(imageBuffer);
    } catch (err) {
      fastify.log.error(err);
      return reply.status(500).send({
        error: 'Failed to capture snapshot from RTSP stream',
        message: err instanceof Error ? err.message : String(err),
      });
    }
  });

  // Camera & Stream Metadata
  fastify.get('/api/info', async (request, reply) => {
    const activeChannel = mjpegBroadcaster.getActiveChannel();
    const isPtzConnected = ptzService ? ptzService.getStatus().connected : true;
    const probe = await probeCameraConnectivity(isPtzConnected);

    return reply.send({
      camera: {
        model: 'JA-A1A',
        manufacturer: 'Jooan / Novatek NVT SoC',
        firmwareVersion: 'ONVIF 2.4 Profile S',
        ip: config.cameraIp,
        onvifPort: config.onvifPort,
        rtspPort: config.rtspPort,
        activeChannel,
        isOnline: probe.isOnline,
        onvifAlive: probe.onvifAlive,
        rtspAlive: probe.rtspAlive,
        isStandby: mjpegBroadcaster.isStandby(),
      },
      channels: STREAM_PROFILES,
      capabilities: {
        ptzContinuousMove: true,
        ptzAbsoluteMove: false,
        ptzPresetsSupported: false,
        ptzPresetNote: 'Firmware returns ActionNotSupported',
        motionEventsSupported: true,
        twoWayAudioSupported: false,
        twoWayAudioNote: 'Hardware AudioOutputs=0',
        auxiliaryCommandsSupported: true,
        auxiliaryCommandsNote: 'Physical LEDs are controlled by hardware LDR daylight photoresistor',
      },
    });
  });
  };
};
