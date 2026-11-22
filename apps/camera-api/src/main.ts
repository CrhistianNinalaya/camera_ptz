import Fastify from 'fastify';
import cors from '@fastify/cors';
import { config } from './config';
import { OnvifClient } from './onvif/client';
import { PTZService } from './ptz/service';
import { ptzRoutes } from './routes/ptz.routes';
import { streamRoutes } from './routes/stream.routes';

export async function buildApp() {
  const fastify = Fastify({
    logger: {
      level: process.env.LOG_LEVEL || 'info',
    },
  });

  // Enable CORS for frontend dashboard
  await fastify.register(cors, {
    origin: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  });

  // Initialize ONVIF Client & PTZ Service
  const onvifClient = new OnvifClient(config);
  const ptzService = new PTZService(onvifClient);

  // Register API routes
  await fastify.register(ptzRoutes(ptzService));
  await fastify.register(streamRoutes(ptzService));

  // Health check route
  fastify.get('/health', async () => ({ status: 'ok', timestamp: new Date().toISOString() }));

  return fastify;
}

async function start() {
  try {
    const app = await buildApp();
    await app.listen({ port: config.port, host: config.host });

    console.log(`
=====================================================
  📷 Camera PTZ & Streaming API (Node.js + Fastify)
=====================================================
  HTTP Server:   http://${config.host}:${config.port}
  Camera Target: ${config.cameraIp} (ONVIF: ${config.onvifPort}, RTSP: ${config.rtspPort})
  Endpoints:
    - GET  /api/stream        (Live MJPEG video)
    - GET  /api/audio         (Live MP3 audio)
    - POST /api/stream/switch (Switch 2K vs 360p)
    - POST /api/ptz/move      (Smooth PTZ control)
    - POST /api/ptz/stop      (Emergency stop)
    - GET  /api/snapshot      (Download JPEG photo)
    - GET  /api/info          (Hardware info & metadata)
=====================================================
    `);
  } catch (err) {
    console.error('Fatal error starting Camera API server:', err);
    process.exit(1);
  }
}

if (process.env.NODE_ENV !== 'test') {
  start();
}
