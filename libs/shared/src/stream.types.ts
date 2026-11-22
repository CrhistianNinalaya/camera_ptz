export type StreamChannel = 'main' | 'sub';

export interface StreamChannelInfo {
  channel: StreamChannel;
  name: string;
  resolution: string;
  width: number;
  height: number;
  fps: number;
  videoCodec: string;
  audioCodec: string;
  bitrateKbps: number;
  rtspPath: string;
}

export const STREAM_PROFILES: Record<StreamChannel, StreamChannelInfo> = {
  main: {
    channel: 'main',
    name: 'Main 2K High Definition',
    resolution: '2304x1296',
    width: 2304,
    height: 1296,
    fps: 15,
    videoCodec: 'H.264 High',
    audioCodec: 'PCM A-law (G.711a)',
    bitrateKbps: 677,
    rtspPath: '/live/ch0',
  },
  sub: {
    channel: 'sub',
    name: 'Sub 360p Fluido / Ahorro',
    resolution: '640x360',
    width: 640,
    height: 360,
    fps: 15,
    videoCodec: 'H.264 Baseline',
    audioCodec: 'PCM A-law (G.711a)',
    bitrateKbps: 174,
    rtspPath: '/live/ch00_1',
  },
};

export interface SwitchChannelPayload {
  channel: StreamChannel;
}

export interface SwitchChannelResponse {
  success: boolean;
  channel: StreamChannel;
  streamInfo: StreamChannelInfo;
}

export interface CameraInfo {
  model: string;
  manufacturer: string;
  firmwareVersion: string;
  hardware: string;
  ip: string;
  onvifPort: number;
  rtspPort: number;
  activeChannel: StreamChannel;
  isOnline?: boolean;
  onvifAlive?: boolean;
  rtspAlive?: boolean;
  isStandby?: boolean;
}

export type WebRTCConnectionState =
  | 'idle'
  | 'connecting'
  | 'connected'
  | 'fallback'
  | 'error'
  | 'standby';

export type StreamProtocol = 'webrtc' | 'mjpeg';

export interface StreamTelemetry {
  latencyMs?: number;
  rttMs?: number;
  fps?: number;
  packetLossRate?: number;
  codec?: string;
  bitrateKbps?: number;
  jitterMs?: number;
}


