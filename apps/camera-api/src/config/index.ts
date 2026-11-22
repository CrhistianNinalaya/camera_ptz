import dotenv from 'dotenv';
import path from 'node:path';

// Load .env from monorepo root or local directory
dotenv.config({ path: path.resolve(process.cwd(), '.env') });
dotenv.config({ path: path.resolve(__dirname, '../../../../.env') });

export interface AppConfig {
  cameraIp: string;
  onvifPort: number;
  rtspPort: number;
  username: string;
  password: string;
  rtspPassword: string;
  profileToken: string;
  port: number;
  host: string;
  webrtcGatewayUrl: string;
}

function requireEnv(key: string): string {
  const value = process.env[key];
  if (!value || value.trim() === '') {
    throw new Error(`[Config Error] Missing required environment variable: ${key}`);
  }
  return value;
}

function requireIntEnv(key: string): number {
  const value = requireEnv(key);
  const parsed = Number.parseInt(value, 10);
  if (Number.isNaN(parsed)) {
    throw new TypeError(`[Config Error] Environment variable ${key} must be an integer, received: "${value}"`);
  }
  return parsed;
}

export const config: AppConfig = {
  cameraIp: requireEnv('CAMERA_IP'),
  onvifPort: requireIntEnv('CAMERA_ONVIF_PORT'),
  rtspPort: requireIntEnv('CAMERA_RTSP_PORT'),
  username: requireEnv('CAMERA_USER'),
  password: requireEnv('CAMERA_PASS'),
  rtspPassword: requireEnv('CAMERA_RTSP_PASS'),
  profileToken: requireEnv('PTZ_PROFILE_TOKEN'),
  port: requireIntEnv('PORT'),
  host: requireEnv('HOST'),
  webrtcGatewayUrl: requireEnv('GO2RTC_URL'),
};

export function getOnvifPtzUrl(): string {
  return `http://${config.cameraIp}:${config.onvifPort}/onvif/Ptz`;
}

export function getOnvifDeviceUrl(): string {
  return `http://${config.cameraIp}:${config.onvifPort}/onvif/device_service`;
}

export function getRtspUrl(channel: 'main' | 'sub' = 'main'): string {
  const path = channel === 'sub' ? '/live/ch00_1' : '/live/ch0';
  return `rtsp://${config.username}:${config.rtspPassword}@${config.cameraIp}:${config.rtspPort}${path}`;
}
