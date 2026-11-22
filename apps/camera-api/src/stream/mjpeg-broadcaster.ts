import { ChildProcess, spawn } from 'node:child_process';
import { ServerResponse } from 'node:http';
import { StreamChannel } from '@camera/shared';
import { getRtspUrl } from '../config';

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

    this.ffmpegProcess = spawn('ffmpeg', args, { stdio: ['ignore', 'pipe', 'ignore'] });
    this.buffer = Buffer.alloc(0);

    this.ffmpegProcess.stdout?.on('data', (chunk: Buffer) => {
      this.buffer = Buffer.concat([this.buffer, chunk]);

      let startIndex = 0;
      while (startIndex < this.buffer.length) {
        // Find SOI (Start Of Image) 0xFF 0xD8
        const soi = this.buffer.indexOf(Buffer.from([0xff, 0xd8]), startIndex);
        if (soi === -1) {
          // Keep only the last byte if it might be 0xFF
          const lastByte = this.buffer[this.buffer.length - 1];
          this.buffer = lastByte === 0xff ? Buffer.from([0xff]) : Buffer.alloc(0);
          break;
        }

        // Find EOI (End Of Image) 0xFF 0xD9
        const eoi = this.buffer.indexOf(Buffer.from([0xff, 0xd9]), soi + 2);
        if (eoi === -1) {
          // Incomplete frame, retain from SOI onwards
          this.buffer = this.buffer.subarray(soi);
          break;
        }

        const frame = this.buffer.subarray(soi, eoi + 2);
        this.broadcastFrame(frame);

        startIndex = eoi + 2;
      }

      if (startIndex >= this.buffer.length) {
        this.buffer = Buffer.alloc(0);
      }
    });

    this.ffmpegProcess.on('exit', (code) => {
      console.log(`[MJPEGBroadcaster] FFmpeg exited with code ${code}`);
      this.ffmpegProcess = null;
      if (this.subscribers.size > 0) {
        console.log('[MJPEGBroadcaster] Reconnecting FFmpeg in 1s...');
        setTimeout(() => {
          if (this.subscribers.size > 0 && !this.ffmpegProcess) {
            this.startProcess();
          }
        }, 1000);
      }
    });

    this.ffmpegProcess.on('error', (err) => {
      console.error('[MJPEGBroadcaster] FFmpeg spawn error:', err);
    });
  }

  private broadcastFrame(frame: Buffer): void {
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
      try {
        client.res.write(packet);
      } catch (err) {
        console.error(`[MJPEGBroadcaster] Write error for client ${id}:`, err);
        this.removeSubscriber(id);
      }
    }
  }

  private stopProcess(): void {
    if (this.ffmpegProcess) {
      this.ffmpegProcess.kill('SIGTERM');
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
