import { spawn } from 'node:child_process';
import { getRtspUrl } from '../config';
import { StreamChannel } from '@camera/shared';
import { mjpegBroadcaster } from './mjpeg-broadcaster';

export function buildSnapshotFfmpegArgs(rtspUrl: string, enhanced = true): string[] {
  const args = [
    '-y',
    '-loglevel', 'error',
    '-timeout', '5000000', // 5 seconds network socket timeout (in microseconds)
    '-rtsp_transport', 'tcp',
    '-i', rtspUrl,
    '-frames:v', '1',
  ];

  if (enhanced) {
    args.push('-vf', 'cas=0.6');
  }

  args.push('-q:v', '2', '-f', 'image2', '-');
  return args;
}

export async function captureSnapshot(
  channel: StreamChannel = 'main',
  enhanced = true
): Promise<Buffer> {
  // If broadcaster is actively receiving frames on the requested channel and no CAS post-processing is requested, serve from memory
  if (!enhanced && mjpegBroadcaster.getActiveChannel() === channel) {
    const cached = mjpegBroadcaster.getLastFrame();
    if (cached && cached.length > 0) {
      return cached;
    }
  }

  const rtspUrl = getRtspUrl(channel);
  const args = buildSnapshotFfmpegArgs(rtspUrl, enhanced);

  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    const stderrChunks: Buffer[] = [];
    // eslint-disable-next-line sonarjs/no-os-command-from-path -- ffmpeg binary executed from system PATH
    const ffmpeg = spawn('ffmpeg', args, { stdio: ['ignore', 'pipe', 'pipe'] });

    const timeout = setTimeout(() => {
      ffmpeg.kill('SIGKILL');
      reject(new Error('Snapshot capture timed out after 8 seconds'));
    }, 8000);

    ffmpeg.stdout?.on('data', (chunk: Buffer) => {
      chunks.push(chunk);
    });

    ffmpeg.stderr?.on('data', (chunk: Buffer) => {
      stderrChunks.push(chunk);
    });

    ffmpeg.on('close', (code) => {
      clearTimeout(timeout);
      if (code === 0 && chunks.length > 0) {
        resolve(Buffer.concat(chunks));
      } else {
        const errorMsg = Buffer.concat(stderrChunks).toString('utf-8').trim();
        const suffix = errorMsg ? `: ${errorMsg}` : '';
        reject(new Error(`FFmpeg snapshot exited with code ${code}${suffix}`));
      }
    });

    ffmpeg.on('error', (err) => {
      clearTimeout(timeout);
      reject(err);
    });
  });
}
