import net from 'node:net';
import { config } from '../config';

interface ProbeResult {
  isOnline: boolean;
  onvifAlive: boolean;
  rtspAlive: boolean;
  checkedAt: number;
}

let cachedProbe: ProbeResult | null = null;
const CACHE_TTL_MS = 2500;

function checkPort(host: string, port: number, timeoutMs = 1500): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    let resolved = false;

    socket.setTimeout(timeoutMs);

    socket.once('connect', () => {
      resolved = true;
      socket.destroy();
      resolve(true);
    });

    socket.once('timeout', () => {
      if (!resolved) {
        resolved = true;
        socket.destroy();
        resolve(false);
      }
    });

    socket.once('error', () => {
      if (!resolved) {
        resolved = true;
        socket.destroy();
        resolve(false);
      }
    });

    try {
      socket.connect(port, host);
    } catch {
      resolve(false);
    }
  });
}

export async function probeCameraConnectivity(force = false): Promise<ProbeResult> {
  const now = Date.now();
  if (!force && cachedProbe && (now - cachedProbe.checkedAt < CACHE_TTL_MS)) {
    return cachedProbe;
  }

  // Probe ONVIF (8899) and RTSP (554) concurrently
  const [onvifAlive, rtspAlive] = await Promise.all([
    checkPort(config.cameraIp, config.onvifPort, 1500),
    checkPort(config.cameraIp, config.rtspPort, 1500),
  ]);

  const result: ProbeResult = {
    isOnline: onvifAlive || rtspAlive,
    onvifAlive,
    rtspAlive,
    checkedAt: now,
  };

  cachedProbe = result;
  return result;
}
