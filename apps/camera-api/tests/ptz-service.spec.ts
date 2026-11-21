import { describe, it, expect, vi, beforeEach } from 'vitest';
import { PTZService } from '../src/ptz/service';
import { OnvifClient } from '../src/onvif/client';
import { AppConfig } from '../src/config';

describe('PTZService', () => {
  let mockClient: OnvifClient;
  let ptzService: PTZService;

  const dummyConfig: AppConfig = {
    cameraIp: '192.168.1.77',
    onvifPort: 8899,
    rtspPort: 554,
    username: 'admin',
    password: 'password',
    rtspPassword: 'password',
    profileToken: 'profile_0',
    port: 8000,
    host: '0.0.0.0',
  };

  beforeEach(() => {
    vi.useFakeTimers();
    mockClient = new OnvifClient(dummyConfig);
    vi.spyOn(mockClient, 'continuousMove').mockResolvedValue('<xml>OK</xml>');
    vi.spyOn(mockClient, 'stop').mockResolvedValue('<xml>OK</xml>');
    ptzService = new PTZService(mockClient);
  });

  it('should dispatch continuousMove with gentle speed presets', async () => {
    const res = await ptzService.move({ direction: 'up', speedMode: 'gentle' });

    expect(res.success).toBe(true);
    expect(res.direction).toBe('up');
    expect(res.speed).toBe(0.15);
    expect(mockClient.continuousMove).toHaveBeenCalledWith(0, 0.15, 'PT4S');

    // Check status
    const status = ptzService.getStatus();
    expect(status.isMoving).toBe(true);
    expect(status.lastDirection).toBe('up');

    // Fast-forward auto-stop timer
    await vi.advanceTimersByTimeAsync(360);
    expect(mockClient.stop).toHaveBeenCalledWith(true, true);
    expect(ptzService.getStatus().isMoving).toBe(false);
  });

  it('should cancel prior auto-stop timer if new move is received quickly', async () => {
    await ptzService.move({ direction: 'left', speedMode: 'normal' });
    expect(mockClient.continuousMove).toHaveBeenCalledWith(-0.35, 0, 'PT4S');

    // Advance 200ms (before the 500ms normal duration expires)
    await vi.advanceTimersByTimeAsync(200);
    expect(mockClient.stop).not.toHaveBeenCalled();

    // Trigger another move
    await ptzService.move({ direction: 'right', speedMode: 'fast' });
    expect(mockClient.continuousMove).toHaveBeenCalledWith(0.75, 0, 'PT4S');

    // Advance 500ms: old timer was cancelled, so stop hasn't fired yet for 800ms fast mode
    await vi.advanceTimersByTimeAsync(500);
    expect(mockClient.stop).not.toHaveBeenCalled();

    // Advance remaining 350ms to finish fast mode
    await vi.advanceTimersByTimeAsync(350);
    expect(mockClient.stop).toHaveBeenCalledTimes(1);
  });
});
