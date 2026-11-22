import { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { randomUUID } from 'node:crypto';
import {
  WHEPQuery,
  WHEPQuerySchema,
  WHEPSessionParams,
  WHEPSessionParamsSchema,
} from '@camera/shared';
import { config } from '../config';
import { mjpegBroadcaster } from '../stream/mjpeg-broadcaster';

interface ActiveWebRTCSession {
  sessionId: string;
  channel: 'main' | 'sub';
  upstreamLocation?: string;
  createdAt: number;
}

const activeSessions = new Map<string, ActiveWebRTCSession>();

function resolveUpstreamSessionUrl(
  gatewayUrl: string,
  session?: ActiveWebRTCSession,
  fallbackSessionId?: string,
  fallbackChannel: 'main' | 'sub' = 'main'
): string {
  if (session?.upstreamLocation) {
    if (session.upstreamLocation.startsWith('http')) {
      return session.upstreamLocation;
    }
    return `${gatewayUrl}${session.upstreamLocation}`;
  }
  const id = session?.sessionId ?? fallbackSessionId ?? '';
  const channel = session?.channel ?? fallbackChannel;
  return `${gatewayUrl}/api/webrtc?src=camera_${channel}&id=${id}`;
}

export function getActiveSessionCount(): number {
  return activeSessions.size;
}

export function pruneExpiredWebRTCSessions(maxAgeMs = 2 * 60 * 60 * 1000): number {
  const now = Date.now();
  let prunedCount = 0;
  for (const [sessionId, session] of activeSessions.entries()) {
    if (now - session.createdAt > maxAgeMs) {
      activeSessions.delete(sessionId);
      prunedCount++;
    }
  }
  return prunedCount;
}

export function registerSessionForTest(sessionId: string, createdAt: number): void {
  activeSessions.set(sessionId, {
    sessionId,
    channel: 'main',
    createdAt,
  });
}

export async function terminateAllWebRTCSessions(): Promise<void> {
  const sessions = Array.from(activeSessions.values());
  activeSessions.clear();

  await Promise.all(
    sessions.map(async (sess) => {
      try {
        const upstreamUrl = resolveUpstreamSessionUrl(config.webrtcGatewayUrl, sess);
        await fetch(upstreamUrl, { method: 'DELETE' });
      } catch (err) {
        console.warn(`[WebRTC] Failed to terminate upstream session ${sess.sessionId}:`, err);
      }
    })
  );
}

export const webrtcRoutes: FastifyPluginAsync = async (fastify: FastifyInstance) => {
  const reaperInterval = setInterval(() => {
    pruneExpiredWebRTCSessions();
  }, 15 * 60 * 1000);

  fastify.addHook('onClose', (_instance, done) => {
    clearInterval(reaperInterval);
    done();
  });

  // Initiate WebRTC Stream (WHEP POST)
  fastify.post<{ Querystring: WHEPQuery; Body: string }>(
    '/api/webrtc/whep',
    { schema: { querystring: WHEPQuerySchema } },
    async (request, reply) => {
      if (mjpegBroadcaster.isStandby()) {
        return reply.status(503).send({ error: 'Camera is in privacy standby mode' });
      }

      const channel = request.query.channel || 'main';
      const src = `camera_${channel}`;
      const upstreamUrl = `${config.webrtcGatewayUrl}/api/webrtc?src=${src}`;

      try {
        const upstreamRes = await fetch(upstreamUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/sdp',
          },
          body: typeof request.body === 'string' ? request.body : '',
        });

        if (!upstreamRes.ok && upstreamRes.status !== 201) {
          const errText = await upstreamRes.text().catch(() => '');
          fastify.log.error(`[WHEP] Upstream go2rtc returned ${upstreamRes.status}: ${errText}`);
          return reply.status(upstreamRes.status).send({
            error: 'WebRTC gateway failed to initialize stream',
            details: errText,
          });
        }

        const answerSdp = await upstreamRes.text();
        const upstreamLocation = upstreamRes.headers.get('location') || '';

        // Extract session ID from upstream location or generate unique ID
        let sessionId: string | null = null;
        if (upstreamLocation) {
          const idMatch = upstreamLocation.match(/id=([^&]+)/);
          if (idMatch && idMatch[1]) {
            sessionId = idMatch[1];
          } else {
            const parts = upstreamLocation.split('/');
            sessionId = parts[parts.length - 1];
          }
        }
        if (!sessionId) {
          sessionId = `sess_${Date.now()}_${randomUUID().replace(/-/g, '').substring(0, 10)}`;
        }

        activeSessions.set(sessionId, {
          sessionId,
          channel,
          upstreamLocation,
          createdAt: Date.now(),
        });

        return reply
          .status(201)
          .type('application/sdp')
          .header('Location', `/api/webrtc/whep/${sessionId}`)
          .send(answerSdp);
      } catch (err) {
        fastify.log.error(`[WHEP] Connection error contacting go2rtc gateway: ${String(err)}`);
        return reply.status(502).send({
          error: 'Failed to contact WebRTC media gateway',
          message: err instanceof Error ? err.message : String(err),
        });
      }
    }
  );

  // Trickle ICE Exchange (WHEP PATCH)
  fastify.patch<{ Params: WHEPSessionParams; Body: string }>(
    '/api/webrtc/whep/:sessionId',
    { schema: { params: WHEPSessionParamsSchema } },
    async (request, reply) => {
      const { sessionId } = request.params;
      const session = activeSessions.get(sessionId);
      const upstreamUrl = resolveUpstreamSessionUrl(config.webrtcGatewayUrl, session, sessionId);

      try {
        const upstreamRes = await fetch(upstreamUrl, {
          method: 'PATCH',
          headers: {
            'Content-Type': request.headers['content-type'] || 'application/trickle-ice-sdpfrag',
          },
          body: typeof request.body === 'string' ? request.body : '',
        });

        return reply.status(upstreamRes.status).send();
      } catch (err) {
        fastify.log.warn(`[WHEP] Trickle ICE forward failed: ${String(err)}`);
        return reply.status(502).send({ error: 'Failed to forward Trickle ICE candidate' });
      }
    }
  );

  // Terminate WebRTC Session (WHEP DELETE)
  fastify.delete<{ Params: WHEPSessionParams }>(
    '/api/webrtc/whep/:sessionId',
    { schema: { params: WHEPSessionParamsSchema } },
    async (request, reply) => {
      const { sessionId } = request.params;
      const session = activeSessions.get(sessionId);
      activeSessions.delete(sessionId);
      const upstreamUrl = resolveUpstreamSessionUrl(config.webrtcGatewayUrl, session, sessionId);

      try {
        await fetch(upstreamUrl, { method: 'DELETE' });
        return reply.status(200).send({ success: true, sessionId });
      } catch (err) {
        fastify.log.warn(`[WHEP] Error deleting upstream session: ${String(err)}`);
        return reply.status(200).send({ success: true, sessionId, note: 'Upstream cleanup failed' });
      }
    }
  );
};
