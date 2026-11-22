import { Direction, SpeedMode, SPEED_PRESETS, PTZStatus, PTZMovePayload, PTZMoveResponse, PTZStopResponse } from '@camera/shared';
import { OnvifClient } from '../onvif/client';

export class PTZService {
  private activeTimer: NodeJS.Timeout | null = null;
  private isMoving: boolean = false;
  private isMoveInFlight: boolean = false;
  private isConnected: boolean = true;
  private lastDirection?: Direction;
  private currentSpeedMode: SpeedMode = 'gentle';
  private lastActiveTimestamp?: string;
  private moveSequence: number = 0;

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

    const preset = SPEED_PRESETS[speedMode] || SPEED_PRESETS.gentle;
    const speed = payload.speed !== undefined ? payload.speed : preset.speed;
    const duration = payload.duration !== undefined ? payload.duration : preset.duration;

    // Clear any existing auto-stop timer and bump sequence
    if (this.activeTimer) {
      clearTimeout(this.activeTimer);
      this.activeTimer = null;
    }
    const currentSeq = ++this.moveSequence;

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

    this.isMoveInFlight = true;
    try {
      await this.client.continuousMove(x, y, 'PT4S');
      this.isConnected = true;
    } catch (err) {
      this.isConnected = false;
      throw err;
    } finally {
      this.isMoveInFlight = false;
    }

    // If another command arrived while continuousMove was in-flight, discard this one
    if (this.moveSequence !== currentSeq) {
      return {
        success: true,
        direction: payload.direction,
        speed,
        duration,
        timestamp: this.lastActiveTimestamp || new Date().toISOString(),
      };
    }

    this.isMoving = true;
    this.lastDirection = payload.direction;
    this.lastActiveTimestamp = new Date().toISOString();

    // Schedule auto-stop if duration > 0
    if (duration > 0) {
      this.activeTimer = setTimeout(async () => {
        if (this.moveSequence === currentSeq) {
          try {
            await this.stop(true);
          } catch (err) {
            console.error('[PTZService] Failed to auto-stop:', err);
          }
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

  public async stop(force: boolean = false): Promise<PTZStopResponse> {
    if (this.activeTimer) {
      clearTimeout(this.activeTimer);
      this.activeTimer = null;
    }
    this.moveSequence++;

    // Idempotency: avoid flooding the camera with SOAP Stop calls if it is already idle and no move in-flight
    if (!this.isMoving && !this.isMoveInFlight && !force) {
      return {
        success: true,
        timestamp: this.lastActiveTimestamp || new Date().toISOString(),
      };
    }

    try {
      await this.client.stop(true);
      this.isConnected = true;
    } catch (err) {
      this.isConnected = false;
      throw err;
    } finally {
      this.isMoving = false;
      this.lastActiveTimestamp = new Date().toISOString();
    }

    return {
      success: true,
      timestamp: this.lastActiveTimestamp,
    };
  }

  public async sendAuxiliary(command: string) {
    return this.client.sendAuxiliaryCommand(command);
  }
}
