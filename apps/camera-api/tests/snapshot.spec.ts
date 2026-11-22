import { describe, it, expect } from 'vitest';
import { buildSnapshotFfmpegArgs } from '../src/stream/snapshot-service';

describe('Snapshot Service FFmpeg arguments', () => {
  const dummyRtsp = 'rtsp://user:pass@192.168.1.77:554/live/ch0';

  it('generates high-definition CAS enhanced arguments by default', () => {
    const args = buildSnapshotFfmpegArgs(dummyRtsp, true);

    expect(args).toContain('-y');
    expect(args).toContain('-stimeout');
    expect(args[args.indexOf('-stimeout') + 1]).toBe('5000000');
    expect(args).toContain('-rtsp_transport');
    expect(args).toContain('tcp');
    expect(args).toContain('-frames:v');
    expect(args).toContain('1');

    // High definition CAS filter
    const vfIndex = args.indexOf('-vf');
    expect(vfIndex).toBeGreaterThan(-1);
    expect(args[vfIndex + 1]).toBe('cas=0.6');

    // Quality level 2 (minimal quantization loss)
    const qvIndex = args.indexOf('-q:v');
    expect(qvIndex).toBeGreaterThan(-1);
    expect(args[qvIndex + 1]).toBe('2');
  });

  it('omits CAS filter when enhanced is explicitly disabled', () => {
    const args = buildSnapshotFfmpegArgs(dummyRtsp, false);

    expect(args).not.toContain('-vf');
    expect(args).toContain('-q:v');
    expect(args[args.indexOf('-q:v') + 1]).toBe('2');
  });
});
