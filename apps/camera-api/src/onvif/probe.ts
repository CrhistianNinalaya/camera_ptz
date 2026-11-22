import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { config } from '../config';
import { mjpegBroadcaster } from '../stream/mjpeg-broadcaster';

const execFileAsync = promisify(execFile);

export interface ProbeResult {
  isOnline: boolean;
  onvifAlive: boolean;
  rtspAlive: boolean;
  checkedAt: number;
}

let cachedProbe: ProbeResult = {
  isOnline: true,
  onvifAlive: true,
  rtspAlive: true,
  checkedAt: 0,
};

const CACHE_TTL_MS = 8000;

async function pingHost(host: string): Promise<boolean> {
  if (process.env.NODE_ENV === 'test') {
    return true;
  }

  // Validate format to prevent command/argument injection
  const isValidIpv4 = /^(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]\d|\d)(?:\.(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]\d|\d)){3}$/.test(host);
  if (!isValidIpv4 && host !== 'localhost') {
    return false;
  }

  try {
    // 1 ICMP echo packet with 1 second deadline
    // Handled purely by the Linux kernel IP stack on the camera (ZERO user-space TCP sockets)
    await execFileAsync('ping', ['-c', '1', '-W', '1', host]);
    return true;
  } catch {
    return false;
  }
}

/**
 * Intelligent zero-overhead camera liveness probe.
 *
 * Invariant: Never open dummy TCP sockets to ONVIF port 8899 or RTSP port 554!
 * Dummy TCP connect/destroy cycles exhaust socket descriptors on the camera's
 * single-threaded Novatek daemon and cause sudden reboots.
 *
 * Detection strategy:
 * 1. Passive stream check: If FFmpeg is receiving live video frames from the camera,
 *    we know 100% that the camera and RTSP are alive (0 network packets, 0ms).
 * 2. Return cached probe if within TTL (8 seconds).
 * 3. Fallback: OS-level ICMP ping (kernel layer only, leaves application daemons undisturbed).
 */
export async function probeCameraConnectivity(
  isPtzConnected: boolean = true,
  force = false
): Promise<ProbeResult> {
  const now = Date.now();

  // 1. Passive check: If video stream is actively receiving frames from the camera
  if (mjpegBroadcaster.isReceivingFrames()) {
    cachedProbe = {
      isOnline: true,
      onvifAlive: isPtzConnected,
      rtspAlive: true,
      checkedAt: now,
    };
    return cachedProbe;
  }

  // 2. Cache hit within TTL
  if (!force && cachedProbe.checkedAt > 0 && now - cachedProbe.checkedAt < CACHE_TTL_MS) {
    return cachedProbe;
  }

  // 3. Passive/Kernel ping check (no socket connection to port 8899 or 554)
  const isPingReachable = await pingHost(config.cameraIp);

  cachedProbe = {
    isOnline: isPingReachable,
    onvifAlive: isPingReachable && isPtzConnected,
    rtspAlive: isPingReachable,
    checkedAt: now,
  };

  return cachedProbe;
}
