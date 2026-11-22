import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { FastifyInstance } from 'fastify';
import { DEFAULT_CAMERA_IP } from '@camera/shared';
import { buildApp } from '../src/main';
import { mjpegBroadcaster } from '../src/stream/mjpeg-broadcaster';
import { OnvifClient } from '../src/onvif/client';

describe('Remote Reboot & Privacy Standby Endpoints', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    // Spy on OnvifClient.prototype.soapRequest to mock SOAP reboot call
    vi.spyOn(OnvifClient.prototype, 'soapRequest').mockResolvedValue(
      '<tds:SystemRebootResponse><tds:Message>Rebooting in 25 seconds</tds:Message></tds:SystemRebootResponse>'
    );
    app = await buildApp();
    await app.ready();
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
    vi.restoreAllMocks();
  });

  describe('POST /api/stream/standby', () => {
    it('should reject invalid payload schema with 400', async () => {
      const res = await app.inject({
        method: 'POST',
        url: '/api/stream/standby',
        payload: { invalidKey: true },
      });
      expect(res.statusCode).toBe(400);
    });

    it('should enable standby mode, stop streaming, and reject new stream connections', async () => {
      const enableRes = await app.inject({
        method: 'POST',
        url: '/api/stream/standby',
        payload: { enabled: true },
      });
      expect(enableRes.statusCode).toBe(200);
      const enableBody = enableRes.json();
      expect(enableBody.success).toBe(true);
      expect(enableBody.enabled).toBe(true);

      // Verify that new stream attempts are rejected with 503
      const streamRes = await app.inject({
        method: 'GET',
        url: '/api/stream',
      });
      expect(streamRes.statusCode).toBe(503);
      expect(streamRes.json().error).toMatch(/standby/i);

      // Verify that PTZ movement is locked out during standby with 403
      const ptzRes = await app.inject({
        method: 'POST',
        url: '/api/ptz/move',
        payload: { direction: 'left' },
      });
      expect(ptzRes.statusCode).toBe(403);
      expect(ptzRes.json().error).toMatch(/standby/i);
    });

    it('should disable standby mode and allow normal operation', async () => {
      const disableRes = await app.inject({
        method: 'POST',
        url: '/api/stream/standby',
        payload: { enabled: false },
      });
      expect(disableRes.statusCode).toBe(200);
      const disableBody = disableRes.json();
      expect(disableBody.success).toBe(true);
      expect(disableBody.enabled).toBe(false);

      // Verify broadcaster standby state is false
      expect(mjpegBroadcaster.isStandby()).toBe(false);
    });
  });

  describe('POST /api/camera/reboot', () => {
    it('should initiate camera reboot and return countdown estimation', async () => {
      const res = await app.inject({
        method: 'POST',
        url: '/api/camera/reboot',
      });
      expect(res.statusCode).toBe(200);
      const body = res.json();
      expect(body.success).toBe(true);
      expect(body.message).toMatch(/reboot sequence initiated/i);
      expect(body.estimatedSeconds).toBe(25);
    });

    it('should reject concurrent reboot requests with 409 Conflict', async () => {
      // Rapid second reboot call while reboot sequence is in progress
      const res = await app.inject({
        method: 'POST',
        url: '/api/camera/reboot',
      });
      expect(res.statusCode).toBe(409);
      const body = res.json();
      expect(body.error).toMatch(/already in progress|reboot/i);
    });

    it('should tolerate empty JSON body with Content-Type application/json without throwing 400', async () => {
      const res = await app.inject({
        method: 'POST',
        url: '/api/camera/reboot',
        headers: {
          'content-type': 'application/json',
          'content-length': '0',
        },
        payload: '',
      });
      // Should not throw 400 FST_ERR_CTP_EMPTY_JSON_BODY (rejection is 409 Conflict because previous reboot is in progress)
      expect(res.statusCode).not.toBe(400);
      expect(res.statusCode).toBe(409);
    });

    it('GET /api/camera/reboot/status should report active reboot status', async () => {
      const res = await app.inject({
        method: 'GET',
        url: '/api/camera/reboot/status',
      });
      expect(res.statusCode).toBe(200);
      const body = res.json();
      expect(body.isRebooting).toBe(true);
      expect(body.remainingSeconds).toBeGreaterThan(0);
    });

    it('should reset reboot state and cancel timer if reboot fails, allowing subsequent retry', async () => {
      // Mock failure on next reboot attempt
      vi.spyOn(OnvifClient.prototype, 'soapRequest').mockRejectedValueOnce(
        new Error('Camera communication timeout')
      );

      // Force-expire current in-flight reboot status for testing retry logic
      const failApp = await buildApp();
      await failApp.ready();

      const failRes = await failApp.inject({
        method: 'POST',
        url: '/api/camera/reboot',
      });
      expect(failRes.statusCode).toBe(502);
      expect(failRes.json().error).toMatch(/failed/i);

      // Immediately verify that failure cancelled timer and reset state: next attempt succeeds with 200
      const retryRes = await failApp.inject({
        method: 'POST',
        url: '/api/camera/reboot',
      });
      expect(retryRes.statusCode).toBe(200);
      expect(retryRes.json().success).toBe(true);

      await failApp.close();
    });
  });

  describe('OnvifClient.systemReboot() unit method', () => {
    it('should dispatch SOAP request to ONVIF device service and return success', async () => {
      const client = new OnvifClient({
        cameraIp: DEFAULT_CAMERA_IP,
        onvifPort: 8899,
        rtspPort: 554,
        username: 'admin',
        password: 'password',
        rtspPassword: 'password',
        profileToken: 'profile_0',
        port: 8000,
        host: '0.0.0.0',
      });

      const spy = vi.spyOn(client, 'soapRequest').mockResolvedValue('<tds:SystemRebootResponse/>');

      const result = await client.systemReboot();
      expect(result.success).toBe(true);
      expect(result.rawResponse).toBe('<tds:SystemRebootResponse/>');
      expect(spy).toHaveBeenCalledWith(
        `http://${DEFAULT_CAMERA_IP}:8899/onvif/device_service`,
        'http://www.onvif.org/ver10/device/wsdl/SystemReboot',
        '<tds:SystemReboot/>'
      );
    });
  });

  describe('MJPEGBroadcaster standby unit methods', () => {
    it('should update isStandby state and stop process when enabled', () => {
      mjpegBroadcaster.setStandby(true);
      expect(mjpegBroadcaster.isStandby()).toBe(true);

      mjpegBroadcaster.setStandby(false);
      expect(mjpegBroadcaster.isStandby()).toBe(false);
    });
  });
});

