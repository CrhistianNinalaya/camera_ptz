import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { FastifyInstance } from 'fastify';
import { buildApp } from '../src/main';

describe('Camera API Endpoints (Fastify inject)', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    app = await buildApp();
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /health should return status ok', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/health',
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.status).toBe('ok');
    expect(body.timestamp).toBeDefined();
  });

  it('GET /api/info should return camera metadata and profiles', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/info',
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.camera.model).toBe('JA-A1A');
    expect(body.channels.main.resolution).toBe('2304x1296');
    expect(body.channels.sub.resolution).toBe('640x360');
    expect(body.capabilities.ptzContinuousMove).toBe(true);
  });

  it('POST /api/ptz/move should reject invalid direction with 400', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/ptz/move',
      payload: { direction: 'invalid-dir' },
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().error).toContain('Invalid or missing direction');
  });

  it('POST /api/stream/switch should switch valid channel and reject invalid channel', async () => {
    const invalidRes = await app.inject({
      method: 'POST',
      url: '/api/stream/switch',
      payload: { channel: 'invalid' },
    });
    expect(invalidRes.statusCode).toBe(400);

    const validRes = await app.inject({
      method: 'POST',
      url: '/api/stream/switch',
      payload: { channel: 'sub' },
    });
    expect(validRes.statusCode).toBe(200);
    expect(validRes.json().channel).toBe('sub');
  });
});
