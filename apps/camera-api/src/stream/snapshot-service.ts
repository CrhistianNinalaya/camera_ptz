import { spawn } from 'node:child_process';
import { getRtspUrl } from '../config';
import { StreamChannel } from '@camera/shared';
import { mjpegBroadcaster } from './mjpeg-broadcaster';

export async function captureSnapshot(channel: StreamChannel = 'main'): Promise<Buffer> {
  // If broadcaster is actively receiving frames on the requested channel, serve latest frame from memory
  if (mjpegBroadcaster.getActiveChannel() === channel) {
    const cached = mjpegBroadcaster.getLastFrame();
    if (cached && cached.length > 0) {
      return cached;
    }
  }

  const rtspUrl = getRtspUrl(channel);

  return new Promise((resolve, reject) => {
    const args = [
      '-y',
      '-loglevel', 'error',
      '-rtsp_transport', 'tcp',
      '-i', rtspUrl,
      '-frames:v', '1',
      '-q:v', '2',
      '-f', 'image2',
      '-',
    ];

    const chunks: Buffer[] = [];
    const ffmpeg = spawn('ffmpeg', args, { stdio: ['ignore', 'pipe', 'ignore'] });

    const timeout = setTimeout(() => {
      ffmpeg.kill('SIGKILL');
      reject(new Error('Snapshot capture timed out after 6 seconds'));
    }, 6000);

    ffmpeg.stdout?.on('data', (chunk: Buffer) => {
      chunks.push(chunk);
    });

    ffmpeg.on('close', (code) => {
      clearTimeout(timeout);
      if (code === 0 && chunks.length > 0) {
        resolve(Buffer.concat(chunks));
      } else {
        reject(new Error(`FFmpeg snapshot exited with code ${code}`));
      }
    });

    ffmpeg.on('error', (err) => {
      clearTimeout(timeout);
      reject(err);
    });
  });
}
