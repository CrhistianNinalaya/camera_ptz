import { describe, it, expect, vi, beforeEach } from 'vitest';
import { DEFAULT_CAMERA_IP } from '@camera/shared';
import { OnvifClient } from '../src/onvif/client';
import { AppConfig } from '../src/config';

describe('OnvifClient with SoapSerializer', () => {
  let config: AppConfig;
  let client: OnvifClient;

  beforeEach(() => {
    config = {
      cameraIp: DEFAULT_CAMERA_IP,
      onvifPort: 8899,
      rtspPort: 554,
      username: 'admin',
      password: 'password123',
      rtspPassword: 'password123',
      profileToken: 'profile_0',
      port: 8000,
      host: '0.0.0.0',
    };
    client = new OnvifClient(config);
  });

  describe('sendAuxiliaryCommand()', () => {
    it('should return confirmed: true when camera returns non-empty AuxiliaryResponse', async () => {
      const mockXml = `<?xml version="1.0" encoding="utf-8"?>
<s:Envelope xmlns:s="http://www.w3.org/2003/05/soap-envelope" xmlns:tptz="http://www.onvif.org/ver20/ptz/wsdl">
  <s:Body>
    <tptz:SendAuxiliaryCommandResponse>
      <tptz:AuxiliaryResponse>True</tptz:AuxiliaryResponse>
    </tptz:SendAuxiliaryCommandResponse>
  </s:Body>
</s:Envelope>`;

      vi.spyOn(client, 'soapRequest').mockResolvedValue(mockXml);

      const result = await client.sendAuxiliaryCommand('tt:Wiper|On');
      expect(result.confirmed).toBe(true);
      expect(result.rawResponse).toBe(mockXml);
    });

    it('should return confirmed: false when camera returns empty AuxiliaryResponse tag', async () => {
      const mockXml = `<?xml version="1.0" encoding="utf-8"?>
<s:Envelope xmlns:s="http://www.w3.org/2003/05/soap-envelope" xmlns:tptz="http://www.onvif.org/ver20/ptz/wsdl">
  <s:Body>
    <tptz:SendAuxiliaryCommandResponse>
      <tptz:AuxiliaryResponse/>
    </tptz:SendAuxiliaryCommandResponse>
  </s:Body>
</s:Envelope>`;

      vi.spyOn(client, 'soapRequest').mockResolvedValue(mockXml);

      const result = await client.sendAuxiliaryCommand('tt:IRLamp|Off');
      expect(result.confirmed).toBe(false);
    });

    it('should return confirmed: true when AuxiliaryResponse has attributes (e.g. xml:lang)', async () => {
      const mockXml = `<?xml version="1.0" encoding="utf-8"?>
<s:Envelope xmlns:s="http://www.w3.org/2003/05/soap-envelope" xmlns:tptz="http://www.onvif.org/ver20/ptz/wsdl">
  <s:Body>
    <tptz:SendAuxiliaryCommandResponse>
      <tptz:AuxiliaryResponse xml:lang="en">True</tptz:AuxiliaryResponse>
    </tptz:SendAuxiliaryCommandResponse>
  </s:Body>
</s:Envelope>`;

      vi.spyOn(client, 'soapRequest').mockResolvedValue(mockXml);

      const result = await client.sendAuxiliaryCommand('tt:Wiper|On');
      expect(result.confirmed).toBe(true);
    });

    it('should return confirmed: false when camera returns False or 0', async () => {
      const mockXmlFalse = `<s:Envelope><s:Body><tptz:SendAuxiliaryCommandResponse><tptz:AuxiliaryResponse>False</tptz:AuxiliaryResponse></tptz:SendAuxiliaryCommandResponse></s:Body></s:Envelope>`;
      vi.spyOn(client, 'soapRequest').mockResolvedValue(mockXmlFalse);
      const resFalse = await client.sendAuxiliaryCommand('tt:Wiper|Off');
      expect(resFalse.confirmed).toBe(false);

      const mockXmlZero = `<s:Envelope><s:Body><tptz:SendAuxiliaryCommandResponse><tptz:AuxiliaryResponse>0</tptz:AuxiliaryResponse></tptz:SendAuxiliaryCommandResponse></s:Body></s:Envelope>`;
      vi.spyOn(client, 'soapRequest').mockResolvedValue(mockXmlZero);
      const resZero = await client.sendAuxiliaryCommand('tt:Wiper|Off');
      expect(resZero.confirmed).toBe(false);
    });

    it('should sanitize XML characters in command parameter via SoapSerializer', async () => {
      const spy = vi.spyOn(client, 'soapRequest').mockResolvedValue(
        '<s:Envelope><s:Body><tptz:SendAuxiliaryCommandResponse><tptz:AuxiliaryResponse>OK</tptz:AuxiliaryResponse></tptz:SendAuxiliaryCommandResponse></s:Body></s:Envelope>'
      );

      await client.sendAuxiliaryCommand('cmd<test>&"arg"\'');

      expect(spy).toHaveBeenCalled();
      const sentBody = spy.mock.calls[0][2];
      expect(sentBody).toContain('&lt;test&gt;&amp;&quot;arg&quot;&apos;');
      expect(sentBody).not.toContain('<test>');
    });
  });

  describe('systemReboot()', () => {
    it('should parse reboot response message from camera', async () => {
      const mockXml = `<?xml version="1.0" encoding="utf-8"?>
<s:Envelope xmlns:s="http://www.w3.org/2003/05/soap-envelope" xmlns:tds="http://www.onvif.org/ver10/device/wsdl">
  <s:Body>
    <tds:SystemRebootResponse>
      <tds:Message>Rebooting in 25 seconds</tds:Message>
    </tds:SystemRebootResponse>
  </s:Body>
</s:Envelope>`;

      vi.spyOn(client, 'soapRequest').mockResolvedValue(mockXml);

      const result = await client.systemReboot();
      expect(result.success).toBe(true);
      expect(result.message).toBe('Rebooting in 25 seconds');
      expect(result.rawResponse).toBe(mockXml);
    });

    it('should parse reboot response message with attributes (e.g. xml:lang)', async () => {
      const mockXml = `<?xml version="1.0" encoding="utf-8"?>
<s:Envelope xmlns:s="http://www.w3.org/2003/05/soap-envelope" xmlns:tds="http://www.onvif.org/ver10/device/wsdl">
  <s:Body>
    <tds:SystemRebootResponse>
      <tds:Message xml:lang="en">Rebooting in 25 seconds</tds:Message>
    </tds:SystemRebootResponse>
  </s:Body>
</s:Envelope>`;

      vi.spyOn(client, 'soapRequest').mockResolvedValue(mockXml);

      const result = await client.systemReboot();
      expect(result.success).toBe(true);
      expect(result.message).toBe('Rebooting in 25 seconds');
    });

    it('should throw OnvifError when camera returns SOAP Fault under HTTP 200', async () => {
      const faultXml = `<s:Envelope xmlns:s="http://www.w3.org/2003/05/soap-envelope"><s:Body><s:Fault><s:Reason><s:Text>Action Not Authorized</s:Text></s:Reason></s:Fault></s:Body></s:Envelope>`;
      vi.spyOn(client, 'soapRequest').mockResolvedValue(faultXml);

      await expect(client.systemReboot()).rejects.toThrow(/Action Not Authorized/i);
    });
  });

  describe('continuousMove() and stop()', () => {
    it('should build and dispatch ContinuousMove SOAP request with proper formatting', async () => {
      const spy = vi.spyOn(client, 'soapRequest').mockResolvedValue(
        '<s:Envelope><s:Body><tptz:ContinuousMoveResponse/></s:Body></s:Envelope>'
      );

      await client.continuousMove(0.5, -0.5, 'PT4S');

      expect(spy).toHaveBeenCalledWith(
        expect.stringMatching(/\/onvif\/Ptz$/),
        'http://www.onvif.org/ver20/ptz/wsdl/ContinuousMove',
        expect.stringContaining('<tptz:ContinuousMove>')
      );
      const sentBody = spy.mock.calls[0][2];
      expect(sentBody).toContain('x="0.50"');
      expect(sentBody).toContain('y="-0.50"');
      expect(sentBody).toContain('<tt:Timeout>PT4S</tt:Timeout>');
    });

    it('should build and dispatch Stop SOAP request', async () => {
      const spy = vi.spyOn(client, 'soapRequest').mockResolvedValue(
        '<s:Envelope><s:Body><tptz:StopResponse/></s:Body></s:Envelope>'
      );

      await client.stop(true);

      expect(spy).toHaveBeenCalledWith(
        expect.stringMatching(/\/onvif\/Ptz$/),
        'http://www.onvif.org/ver20/ptz/wsdl/Stop',
        expect.stringContaining('<tptz:Stop>')
      );
      const sentBody = spy.mock.calls[0][2];
      expect(sentBody).toContain('<tptz:PanTilt>true</tptz:PanTilt>');
    });
  });
});
