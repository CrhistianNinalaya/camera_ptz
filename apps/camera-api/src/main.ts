import Fastify from 'fastify';
import cors from '@fastify/cors';
import { config } from './config';
import { OnvifClient } from './onvif/client';
import { PTZService } from './ptz/service';
import { ptzRoutes } from './routes/ptz.routes';
import { streamRoutes } from './routes/stream.routes';
import { cameraRoutes } from './routes/camera.routes';
import { mjpegBroadcaster } from './stream/mjpeg-broadcaster';

export interface AppOptions {
  onvifClient?: OnvifClient;
  ptzService?: PTZService;
}

export async function buildApp(options: AppOptions = {}) {
  const fastify = Fastify({
    logger: {
      level: process.env.LOG_LEVEL || 'info',
    },
  });

  // Tolerate empty JSON bodies with Content-Type: application/json (defaults to {})
  fastify.removeContentTypeParser('application/json');
  fastify.addContentTypeParser('application/json', { parseAs: 'string' }, (_req, body, done) => {
    if (!body || (typeof body === 'string' && body.trim() === '')) {
      return done(null, {});
    }
    try {
      done(null, JSON.parse(body));
    } catch (err: unknown) {
      const syntaxError = err as Error & { statusCode?: number };
      syntaxError.statusCode = 400;
      done(syntaxError, undefined);
    }
  });

  const allowedOrigins = process.env.ALLOWED_ORIGINS
    ? process.env.ALLOWED_ORIGINS.split(',').map((o) => o.trim())
    : [
        'http://localhost:3000',
        'http://127.0.0.1:3000',
        'http://localhost:5173',
        'http://127.0.0.1:5173',
      ];

  // Enable CORS with restricted origin verification (SEC-02)
  await fastify.register(cors, {
    origin: (origin, cb) => {
      // Allow requests with no origin (curl, local tests) or permitted domains / secure tunnels
      const isAllowedTunnel =
        origin?.endsWith('.trycloudflare.com') ||
        origin?.endsWith('.github.dev') ||
        origin?.endsWith('.app.github.dev');

      if (
        !origin ||
        allowedOrigins.includes(origin) ||
        isAllowedTunnel ||
        process.env.NODE_ENV === 'test'
      ) {
        cb(null, true);
        return;
      }
      cb(new Error('Not allowed by CORS'), false);
    },
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  });

  // Gracefully terminate child processes on server close (COD-02)
  fastify.addHook('onClose', async () => {
    mjpegBroadcaster.stop();
  });

  // Initialize ONVIF Client & PTZ Service
  const onvifClient = options.onvifClient ?? new OnvifClient(config);
  const ptzService = options.ptzService ?? new PTZService(onvifClient);

  // Register API routes
  await fastify.register(ptzRoutes(ptzService));
  await fastify.register(streamRoutes(ptzService));
  await fastify.register(cameraRoutes(onvifClient));

  // Health check route
  fastify.get('/health', async () => ({ status: 'ok', timestamp: new Date().toISOString() }));

  return fastify;
}

async function start() {
  try {
    const app = await buildApp();

    const shutdown = async () => {
      console.log('\n[Main] Graceful shutdown initiated. Cleaning up child processes...');
      await app.close();
      process.exit(0);
    };

    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);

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

