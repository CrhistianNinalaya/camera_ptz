import dotenv from 'dotenv';
import path from 'node:path';

// Load .env from monorepo root or local directory
dotenv.config({ path: path.resolve(process.cwd(), '.env') });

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

export const config: AppConfig = {
  cameraIp: process.env.CAMERA_IP || '192.168.1.77',
  onvifPort: parseInt(process.env.CAMERA_ONVIF_PORT || '8899', 10),
  rtspPort: parseInt(process.env.CAMERA_RTSP_PORT || '554', 10),
  username: process.env.CAMERA_USER || 'admin',
  password: process.env.CAMERA_PASS || 'admin123',
  rtspPassword: process.env.CAMERA_RTSP_PASS || '123456',
  profileToken: process.env.PTZ_PROFILE_TOKEN || 'profile_0',
  port: parseInt(process.env.PORT || process.env.WEB_PORT || '8000', 10),
  host: process.env.HOST || process.env.WEB_HOST || '0.0.0.0',
  webrtcGatewayUrl: process.env.GO2RTC_URL || 'http://127.0.0.1:1984',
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
