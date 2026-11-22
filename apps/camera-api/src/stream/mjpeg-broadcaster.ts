import { ChildProcess, spawn } from 'node:child_process';
import { ServerResponse } from 'node:http';
import treeKill from 'tree-kill';
import { StreamChannel } from '@camera/shared';
import { getRtspUrl } from '../config';

const SOI = Buffer.from([0xff, 0xd8]);
const EOI = Buffer.from([0xff, 0xd9]);
const MAX_BUFFER_SIZE = 5 * 1024 * 1024; // 5 MB guard against corrupted streams

interface ClientSubscriber {
  id: string;
  res: ServerResponse;
}

export class MJPEGBroadcaster {
  private activeChannel: StreamChannel = 'main';
  private ffmpegProcess: ChildProcess | null = null;
  private subscribers: Map<string, ClientSubscriber> = new Map();
  private buffer: Buffer = Buffer.alloc(0);
  private idleTimer: NodeJS.Timeout | null = null;
  private lastFrameTimestamp: number = 0;
  private lastFrame: Buffer | null = null;
  private isStandbyActive: boolean = false;
  private standbyListeners: Array<(enabled: boolean) => void> = [];

  public onStandbyChange(listener: (enabled: boolean) => void): () => void {
    this.standbyListeners.push(listener);
    return () => {
      this.standbyListeners = this.standbyListeners.filter((l) => l !== listener);
    };
  }

  public isStandby(): boolean {
    return this.isStandbyActive;
  }

  public setStandby(enabled: boolean): void {
    this.isStandbyActive = enabled;
    for (const listener of this.standbyListeners) {
      try {
        listener(enabled);
      } catch (err) {
        console.error('[MJPEGBroadcaster] Error in standby listener:', err);
      }
    }
    if (enabled) {
      console.log('[MJPEGBroadcaster] Privacy standby mode enabled. Terminating active streaming.');
      for (const [id, client] of this.subscribers.entries()) {
        try {
          if (!client.res.destroyed && !client.res.writableEnded) {
            client.res.end();
          }
        } catch (err) {
          console.error(`[MJPEGBroadcaster] Error closing subscriber ${id} on standby:`, err);
        }
      }
      this.subscribers.clear();
      this.stopProcess();
    } else {
      console.log('[MJPEGBroadcaster] Privacy standby mode disabled.');
    }
  }

  public getLastFrame(): Buffer | null {
    return this.lastFrame;
  }

  public isReceivingFrames(thresholdMs = 4500): boolean {
    return Date.now() - this.lastFrameTimestamp < thresholdMs;
  }

  public getActiveChannel(): StreamChannel {
    return this.activeChannel;
  }

  public getSubscriberCount(): number {
    return this.subscribers.size;
  }

  public setChannel(channel: StreamChannel): void {
    if (this.activeChannel !== channel) {
      console.log(`[MJPEGBroadcaster] Switching channel from ${this.activeChannel} to ${channel}`);
      this.activeChannel = channel;
      if (this.subscribers.size > 0) {
        // Restart FFmpeg with new channel URL
        this.restartProcess();
      }
    }
  }

  public addSubscriber(id: string, res: ServerResponse): void {
    if (this.isStandbyActive) {
      res.writeHead(503, {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
      });
      res.end(JSON.stringify({ error: 'Camera is in privacy standby mode' }));
      return;
    }

    if (this.idleTimer) {
      clearTimeout(this.idleTimer);
      this.idleTimer = null;
    }

    res.writeHead(200, {
      'Content-Type': 'multipart/x-mixed-replace; boundary=frame',
      'Cache-Control': 'no-cache, no-store, must-revalidate',
      'Pragma': 'no-cache',
      'Expires': '0',
      'Connection': 'close',
      'Access-Control-Allow-Origin': '*',
    });

    this.subscribers.set(id, { id, res });
    console.log(`[MJPEGBroadcaster] Client ${id} connected. Total subscribers: ${this.subscribers.size}`);

    if (!this.ffmpegProcess) {
      this.startProcess();
    }

    const cleanup = () => {
      this.removeSubscriber(id);
    };

    res.on('close', cleanup);
    res.on('error', cleanup);
    res.on('finish', cleanup);
    if (res.socket) {
      res.socket.on('close', cleanup);
      res.socket.on('error', cleanup);
    }
  }

  public removeSubscriber(id: string): void {
    this.subscribers.delete(id);
    console.log(`[MJPEGBroadcaster] Client ${id} disconnected. Remaining subscribers: ${this.subscribers.size}`);

    if (this.subscribers.size === 0) {
      // Schedule stop after 5s idle to conserve CPU/camera resources
      if (!this.idleTimer) {
        this.idleTimer = setTimeout(() => {
          if (this.subscribers.size === 0) {
            console.log('[MJPEGBroadcaster] No subscribers for 5s. Stopping FFmpeg.');
            this.stopProcess();
          }
        }, 5000);
      }
    }
  }

  private startProcess(): void {
    if (this.isStandbyActive) {
      return;
    }
    const rtspUrl = getRtspUrl(this.activeChannel);
    console.log(`[MJPEGBroadcaster] Spawning FFmpeg for channel ${this.activeChannel}: ${rtspUrl.replace(/:[^:@]+@/, ':***@')}`);

    const args = [
      '-loglevel', 'error',
      '-rtsp_transport', 'tcp',
      '-i', rtspUrl,
      '-f', 'image2pipe',
      '-vcodec', 'mjpeg',
      '-q:v', '4',
      '-r', '15',
      '-',
    ];

    // eslint-disable-next-line sonarjs/no-os-command-from-path -- ffmpeg binary executed from system PATH
    this.ffmpegProcess = spawn('ffmpeg', args, { stdio: ['ignore', 'pipe', 'ignore'] });
    this.buffer = Buffer.alloc(0);

    this.ffmpegProcess.stdout?.on('data', (chunk: Buffer) => {
      this.buffer = Buffer.concat([this.buffer, chunk]);

      if (this.buffer.length > MAX_BUFFER_SIZE) {
        console.warn('[MJPEGBroadcaster] Buffer overflow limit reached. Resetting stream buffer.');
        this.buffer = Buffer.alloc(0);
        return;
      }

      while (this.buffer.length >= 2) {
        const soi = this.buffer.indexOf(SOI);
        if (soi === -1) {
          const lastByte = this.buffer[this.buffer.length - 1];
          this.buffer = lastByte === 0xff ? Buffer.from([0xff]) : Buffer.alloc(0);
          break;
        }

        const eoi = this.buffer.indexOf(EOI, soi + 2);
        if (eoi === -1) {
          if (soi > 0) {
            this.buffer = this.buffer.subarray(soi);
          }
          break;
        }

        const frame = this.buffer.subarray(soi, eoi + 2);
        this.broadcastFrame(frame);
        this.buffer = this.buffer.subarray(eoi + 2);
      }
    });

    const currentProc = this.ffmpegProcess;
    currentProc.on('exit', (code) => {
      console.log(`[MJPEGBroadcaster] FFmpeg exited with code ${code}`);
      if (this.ffmpegProcess === currentProc) {
        this.ffmpegProcess = null;
        if (this.subscribers.size > 0 && !this.isStandbyActive) {
          console.log('[MJPEGBroadcaster] Reconnecting FFmpeg in 1s...');
          setTimeout(() => {
            if (this.subscribers.size > 0 && !this.ffmpegProcess && !this.isStandbyActive) {
              this.startProcess();
            }
          }, 1000);
        }
      }
    });

    this.ffmpegProcess.on('error', (err) => {
      console.error('[MJPEGBroadcaster] FFmpeg spawn error:', err);
    });
  }

  private broadcastFrame(frame: Buffer): void {
    this.lastFrame = frame;
    this.lastFrameTimestamp = Date.now();
    const header = Buffer.from(
      `--frame\r\nContent-Type: image/jpeg\r\nContent-Length: ${frame.length}\r\n\r\n`
    );
    const footer = Buffer.from('\r\n');
    const packet = Buffer.concat([header, frame, footer]);

    for (const [id, client] of this.subscribers.entries()) {
      if (client.res.destroyed || client.res.writableEnded) {
        this.removeSubscriber(id);
        continue;
      }
      if (client.res.writableNeedDrain) {
        // Slow client buffer full: drop frame to prevent Node.js heap accumulation
        continue;
      }
      try {
        client.res.write(packet);
      } catch (err) {
        console.error(`[MJPEGBroadcaster] Write error for client ${id}:`, err);
        this.removeSubscriber(id);
      }
    }
  }

  public stop(): void {
    this.stopProcess();
  }

  private stopProcess(): void {
    if (this.idleTimer) {
      clearTimeout(this.idleTimer);
      this.idleTimer = null;
    }
    if (this.ffmpegProcess) {
      if (this.ffmpegProcess.pid) {
        treeKill(this.ffmpegProcess.pid, 'SIGTERM');
      } else {
        this.ffmpegProcess.kill('SIGTERM');
      }
      this.ffmpegProcess = null;
    }
    this.buffer = Buffer.alloc(0);
  }

  private restartProcess(): void {
    this.stopProcess();
    this.startProcess();
  }
}

export const mjpegBroadcaster = new MJPEGBroadcaster();
