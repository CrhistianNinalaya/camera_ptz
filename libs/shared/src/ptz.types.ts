export type Direction = 'up' | 'down' | 'left' | 'right';

export type SpeedMode = 'gentle' | 'normal' | 'fast';

export const SPEED_PRESETS: Record<SpeedMode, { speed: number; duration: number }> = {
  gentle: { speed: 0.15, duration: 0.35 },
  normal: { speed: 0.35, duration: 0.5 },
  fast: { speed: 0.75, duration: 0.8 },
};

export interface PTZMovePayload {
  direction: Direction;
  speedMode?: SpeedMode;
  speed?: number;
  duration?: number;
}

export interface PTZMoveResponse {
  success: boolean;
  direction: Direction;
  speed: number;
  duration: number;
  timestamp: string;
}

export interface PTZStopResponse {
  success: boolean;
  timestamp: string;
}

export interface PTZStatus {
  connected: boolean;
  isMoving: boolean;
  currentSpeedMode: SpeedMode;
  lastDirection?: Direction;
  lastActiveTimestamp?: string;
}

export interface AuxiliaryPayload {
  command: string;
}

export interface AuxiliaryResponse {
  success: boolean;
  command: string;
  hardwareNote?: string;
  confirmed: boolean;
}
