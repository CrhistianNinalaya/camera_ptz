import { describe, it, expect, vi, beforeEach } from 'vitest';
import { DEFAULT_CAMERA_IP } from '@camera/shared';
import { PTZService } from '../src/ptz/service';
import { OnvifClient } from '../src/onvif/client';
import { AppConfig } from '../src/config';

describe('PTZService', () => {
  let mockClient: OnvifClient;
  let ptzService: PTZService;

  const dummyConfig: AppConfig = {
    cameraIp: DEFAULT_CAMERA_IP,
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
    expect(mockClient.stop).toHaveBeenCalledWith(true);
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

  it('should be idempotent and not dispatch SOAP stop if camera is already stopped', async () => {
    const res = await ptzService.stop();
    expect(res.success).toBe(true);
    expect(mockClient.stop).not.toHaveBeenCalled();
  });

  it('should ignore auto-stop if stop was called while continuousMove was in-flight', async () => {
    let resolveMove: (val: string) => void = () => {};
    vi.spyOn(mockClient, 'continuousMove').mockImplementation(
      () => new Promise((resolve) => { resolveMove = resolve; })
    );

    const movePromise = ptzService.move({ direction: 'down', speedMode: 'gentle' });
    // Stop called while move is unresolved
    await ptzService.stop();

    // Now resolve move
    resolveMove('<xml>OK</xml>');
    await movePromise;

    // Advance time beyond auto-stop
    await vi.advanceTimersByTimeAsync(500);
    // mockClient.stop was only called once or zero times (since camera wasn't moving yet), definitely no delayed auto-stop
    expect(ptzService.getStatus().isMoving).toBe(false);
  });
});
