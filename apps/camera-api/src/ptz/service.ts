import { Direction, SpeedMode, SPEED_PRESETS, PTZStatus, PTZMovePayload, PTZMoveResponse, PTZStopResponse } from '@camera/shared';
import { OnvifClient } from '../onvif/client';

export class PTZService {
  private activeTimer: NodeJS.Timeout | null = null;
  private isMoving: boolean = false;
  private isConnected: boolean = true;
  private lastDirection?: Direction;
  private currentSpeedMode: SpeedMode = 'gentle';
  private lastActiveTimestamp?: string;

  constructor(private readonly client: OnvifClient) {}

  public getStatus(): PTZStatus {
    return {
      connected: this.isConnected,
      isMoving: this.isMoving,
      currentSpeedMode: this.currentSpeedMode,
      lastDirection: this.lastDirection,
      lastActiveTimestamp: this.lastActiveTimestamp,
    };
  }

  public setSpeedMode(mode: SpeedMode): SpeedMode {
    this.currentSpeedMode = mode;
    return this.currentSpeedMode;
  }

  public async move(payload: PTZMovePayload): Promise<PTZMoveResponse> {
    const speedMode = payload.speedMode || this.currentSpeedMode;
    this.currentSpeedMode = speedMode;

    const preset = SPEED_PRESETS[speedMode];
    const speed = payload.speed !== undefined ? payload.speed : preset.speed;
    const duration = payload.duration !== undefined ? payload.duration : preset.duration;

    // Clear any existing auto-stop timer
    if (this.activeTimer) {
      clearTimeout(this.activeTimer);
      this.activeTimer = null;
    }

    let x = 0;
    let y = 0;

    switch (payload.direction) {
      case 'up':
        y = speed;
        break;
      case 'down':
        y = -speed;
        break;
      case 'left':
        x = -speed;
        break;
      case 'right':
        x = speed;
        break;
    }

    try {
      await this.client.continuousMove(x, y, 'PT4S');
      this.isConnected = true;
    } catch (err) {
      this.isConnected = false;
      throw err;
    }

    this.isMoving = true;
    this.lastDirection = payload.direction;
    this.lastActiveTimestamp = new Date().toISOString();

    // Schedule auto-stop if duration > 0
    if (duration > 0) {
      this.activeTimer = setTimeout(async () => {
        try {
          await this.stop();
        } catch (err) {
          console.error('[PTZService] Failed to auto-stop:', err);
        }
      }, Math.round(duration * 1000));
    }

    return {
      success: true,
      direction: payload.direction,
      speed,
      duration,
      timestamp: this.lastActiveTimestamp,
    };
  }

  public async stop(): Promise<PTZStopResponse> {
    if (this.activeTimer) {
      clearTimeout(this.activeTimer);
      this.activeTimer = null;
    }

    try {
      await this.client.stop(true, true);
      this.isConnected = true;
    } catch (err) {
      this.isConnected = false;
      throw err;
    }

    this.isMoving = false;
    this.lastActiveTimestamp = new Date().toISOString();

    return {
      success: true,
      timestamp: this.lastActiveTimestamp,
    };
  }

  public async sendAuxiliary(command: string) {
    return this.client.sendAuxiliaryCommand(command);
  }
}
