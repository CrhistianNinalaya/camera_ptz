import { SPEED_PRESETS, STREAM_PROFILES, Direction, SpeedMode, StreamChannel } from '../src';

describe('Shared Library Types and Constants', () => {
  it('should have correct speed presets', () => {
    expect(SPEED_PRESETS.gentle.speed).toBe(0.15);
    expect(SPEED_PRESETS.normal.speed).toBe(0.35);
    expect(SPEED_PRESETS.fast.speed).toBe(0.75);
  });

  it('should have valid stream profiles for main and sub channels', () => {
    expect(STREAM_PROFILES.main.channel).toBe('main');
    expect(STREAM_PROFILES.main.rtspPath).toBe('/live/ch0');
    expect(STREAM_PROFILES.main.width).toBe(2304);
    expect(STREAM_PROFILES.main.height).toBe(1296);

    expect(STREAM_PROFILES.sub.channel).toBe('sub');
    expect(STREAM_PROFILES.sub.rtspPath).toBe('/live/ch00_1');
    expect(STREAM_PROFILES.sub.width).toBe(640);
    expect(STREAM_PROFILES.sub.height).toBe(360);
  });
});
