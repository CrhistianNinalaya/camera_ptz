export * from './ptz.types';
export * from './stream.types';
export * from './events.types';
export * from './schemas';

// eslint-disable-next-line sonarjs/no-hardcoded-ip -- Fallback default LAN IP for local IoT camera
export const DEFAULT_CAMERA_IP = '192.168.1.77';

export function getErrorMessage(err: unknown, fallback = 'Unknown error'): string {
  if (err instanceof Error) {
    return err.message;
  }
  if (typeof err === 'string') {
    return err;
  }
  return fallback;
}
