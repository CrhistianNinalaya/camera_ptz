import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { FastifyInstance } from 'fastify';
import { buildApp } from '../src/main';
import { mjpegBroadcaster } from '../src/stream/mjpeg-broadcaster';
import {
  pruneExpiredWebRTCSessions,
  registerSessionForTest,
  getActiveSessionCount,
} from '../src/routes/webrtc.routes';

describe('WHEP WebRTC Signaling Endpoints', () => {
  let app: FastifyInstance;
  const mockSdpOffer = 'v=0\r\no=- 0 0 IN IP4 127.0.0.1\r\ns=-\r\nt=0 0\r\nm=video 9 UDP/TLS/RTP/SAVPF 96\r\n';
  const mockSdpAnswer = 'v=0\r\no=- 1 1 IN IP4 127.0.0.1\r\ns=-\r\nt=0 0\r\nm=video 9 UDP/TLS/RTP/SAVPF 96\r\n';

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    app = await buildApp();
    await app.ready();
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
    vi.restoreAllMocks();
  });

  it('POST /api/webrtc/whep should reject invalid channel query with 400', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/webrtc/whep?channel=unsupported',
      headers: {
        'content-type': 'application/sdp',
      },
      payload: mockSdpOffer,
    });
    expect(res.statusCode).toBe(400);
  });

  it('POST /api/webrtc/whep should return 503 when privacy standby mode is enabled', async () => {
    mjpegBroadcaster.setStandby(true);

    const res = await app.inject({
      method: 'POST',
      url: '/api/webrtc/whep?channel=main',
      headers: {
        'content-type': 'application/sdp',
      },
      payload: mockSdpOffer,
    });
    expect(res.statusCode).toBe(503);
    expect(res.json().error).toMatch(/standby/i);

    mjpegBroadcaster.setStandby(false);
  });

  it('POST /api/webrtc/whep should forward SDP offer and return 201 with Location header', async () => {
    // Mock upstream fetch to go2rtc
    const originalFetch = globalThis.fetch;
    const fetchSpy = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      if (url.includes('/api/webrtc') && init?.method === 'POST') {
        return Promise.resolve(
          new Response(mockSdpAnswer, {
            status: 201,
            headers: {
              'Content-Type': 'application/sdp',
              'Location': '/api/whep?src=camera_main&id=test-session-123',
            },
          })
        );
      }
      return originalFetch(url, init);
    });
    globalThis.fetch = fetchSpy;

    const res = await app.inject({
      method: 'POST',
      url: '/api/webrtc/whep?channel=main',
      headers: {
        'content-type': 'application/sdp',
      },
      payload: mockSdpOffer,
    });

    expect(res.statusCode).toBe(201);
    expect(res.headers['content-type']).toMatch(/application\/sdp/i);
    expect(res.headers.location).toMatch(/\/api\/webrtc\/whep\/test-session-123/);
    expect(res.body).toBe(mockSdpAnswer);

    globalThis.fetch = originalFetch;
  });

  it('DELETE /api/webrtc/whep/:sessionId should release session and return 200/204', async () => {
    const originalFetch = globalThis.fetch;
    const fetchSpy = vi.fn().mockResolvedValue(new Response(null, { status: 200 }));
    globalThis.fetch = fetchSpy;

    const res = await app.inject({
      method: 'DELETE',
      url: '/api/webrtc/whep/test-session-123',
    });

    expect([200, 204]).toContain(res.statusCode);

    globalThis.fetch = originalFetch;
  });

  it('PATCH /api/webrtc/whep/:sessionId should forward trickle ICE candidates', async () => {
    const originalFetch = globalThis.fetch;
    const fetchSpy = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    globalThis.fetch = fetchSpy;

    const candidate = 'a=candidate:1 1 UDP 2130706431 192.168.1.50 50000 typ host';
    const res = await app.inject({
      method: 'PATCH',
      url: '/api/webrtc/whep/test-session-123',
      headers: {
        'content-type': 'application/trickle-ice-sdpfrag',
      },
      payload: candidate,
    });

    expect([200, 204]).toContain(res.statusCode);

    globalThis.fetch = originalFetch;
  });

  it('pruneExpiredWebRTCSessions should purge sessions older than threshold', () => {
    const now = Date.now();
    registerSessionForTest('old-session', now - 3 * 60 * 60 * 1000); // 3h old
    registerSessionForTest('fresh-session', now - 5 * 60 * 1000); // 5m old

    const initialCount = getActiveSessionCount();
    expect(initialCount).toBeGreaterThanOrEqual(2);

    const pruned = pruneExpiredWebRTCSessions(2 * 60 * 60 * 1000); // 2h threshold
    expect(pruned).toBeGreaterThanOrEqual(1);
  });
});
