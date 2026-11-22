import { spawn } from 'node:child_process';
import { ServerResponse } from 'node:http';
import treeKill from 'tree-kill';
import { getRtspUrl } from '../config';

export function streamAudio(res: ServerResponse, channel: 'main' | 'sub' = 'main'): void {
  const rtspUrl = getRtspUrl(channel);

  res.writeHead(200, {
    'Content-Type': 'audio/mpeg',
    'Cache-Control': 'no-cache, no-store, must-revalidate',
    'Connection': 'close',
    'Access-Control-Allow-Origin': '*',
  });

  const args = [
    '-loglevel', 'error',
    '-rtsp_transport', 'tcp',
    '-i', rtspUrl,
    '-vn',
    '-c:a', 'libmp3lame',
    '-b:a', '64k',
    '-ar', '16000',
    '-ac', '1',
    '-f', 'mp3',
    '-',
  ];

  console.log(`[AudioStreamer] Starting live audio stream from ${rtspUrl.replace(/:[^:@]+@/, ':***@')}`);
  // eslint-disable-next-line sonarjs/no-os-command-from-path -- ffmpeg binary executed from system PATH
  const ffmpeg = spawn('ffmpeg', args, { stdio: ['ignore', 'pipe', 'ignore'] });

  ffmpeg.stdout?.pipe(res);

  res.on('close', () => {
    console.log('[AudioStreamer] Audio client disconnected. Killing FFmpeg audio process.');
    if (ffmpeg.pid) {
      treeKill(ffmpeg.pid, 'SIGTERM');
    } else {
      ffmpeg.kill('SIGTERM');
    }
  });

  ffmpeg.on('error', (err) => {
    console.error('[AudioStreamer] FFmpeg audio error:', err);
    if (!res.writableEnded) {
      res.end();
    }
  });
}
