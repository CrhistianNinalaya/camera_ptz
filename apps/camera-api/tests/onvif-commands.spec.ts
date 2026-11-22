import { describe, it, expect } from 'vitest';
import {
  ContinuousMoveCommand,
  StopCommand,
  GetStatusCommand,
  SendAuxiliaryCommand,
  SystemRebootCommand,
} from '../src/onvif/commands';

describe('ONVIF Commands (Command Pattern)', () => {
  describe('ContinuousMoveCommand', () => {
    it('should configure action and ptz serviceType', () => {
      const cmd = new ContinuousMoveCommand('profile_0', 0.5, -0.25, 'PT4S');
      expect(cmd.action).toBe('http://www.onvif.org/ver20/ptz/wsdl/ContinuousMove');
      expect(cmd.serviceType).toBe('ptz');
    });

    it('should build ContinuousMove XML body with formatted coordinates', () => {
      const cmd = new ContinuousMoveCommand('profile_0', 0.5, -0.25, 'PT4S');
      const body = cmd.buildBody();

      expect(body).toContain('<tptz:ContinuousMove>');
      expect(body).toContain('<tptz:ProfileToken>profile_0</tptz:ProfileToken>');
      expect(body).toContain('x="0.50"');
      expect(body).toContain('y="-0.25"');
      expect(body).toContain('<tt:Timeout>PT4S</tt:Timeout>');
    });

    it('should sanitize invalid timeout values to PT4S fallback', () => {
      const cmd = new ContinuousMoveCommand('profile_0', 0, 0, 'invalid<timeout>');
      const body = cmd.buildBody();
      expect(body).toContain('<tt:Timeout>PT4S</tt:Timeout>');
    });

    it('should parse response and return raw string', () => {
      const cmd = new ContinuousMoveCommand('profile_0', 0, 0);
      const res = cmd.parseResponse('<tptz:ContinuousMoveResponse/>');
      expect(res).toBe('<tptz:ContinuousMoveResponse/>');
    });
  });

  describe('StopCommand', () => {
    it('should configure action and ptz serviceType', () => {
      const cmd = new StopCommand('profile_0', true);
      expect(cmd.action).toBe('http://www.onvif.org/ver20/ptz/wsdl/Stop');
      expect(cmd.serviceType).toBe('ptz');
    });

    it('should build Stop XML body with boolean panTilt', () => {
      const cmd = new StopCommand('profile_0', true);
      const body = cmd.buildBody();

      expect(body).toContain('<tptz:Stop>');
      expect(body).toContain('<tptz:ProfileToken>profile_0</tptz:ProfileToken>');
      expect(body).toContain('<tptz:PanTilt>true</tptz:PanTilt>');
    });

    it('should default panTilt to true when omitted', () => {
      const cmd = new StopCommand('profile_0');
      const body = cmd.buildBody();
      expect(body).toContain('<tptz:PanTilt>true</tptz:PanTilt>');
    });
  });

  describe('GetStatusCommand', () => {
    it('should configure action and ptz serviceType', () => {
      const cmd = new GetStatusCommand('profile_0');
      expect(cmd.action).toBe('http://www.onvif.org/ver20/ptz/wsdl/GetStatus');
      expect(cmd.serviceType).toBe('ptz');
    });

    it('should build GetStatus XML body with profile token', () => {
      const cmd = new GetStatusCommand('profile_0');
      const body = cmd.buildBody();

      expect(body).toContain('<tptz:GetStatus>');
      expect(body).toContain('<tptz:ProfileToken>profile_0</tptz:ProfileToken>');
    });
  });

  describe('SendAuxiliaryCommand', () => {
    it('should configure action and ptz serviceType', () => {
      const cmd = new SendAuxiliaryCommand('profile_0', 'tt:Wiper|On');
      expect(cmd.action).toBe('http://www.onvif.org/ver20/ptz/wsdl/SendAuxiliaryCommand');
      expect(cmd.serviceType).toBe('ptz');
    });

    it('should build body with automatically escaped command data (CWE-91)', () => {
      const cmd = new SendAuxiliaryCommand('profile_0', 'cmd<test>&"arg"\'');
      const body = cmd.buildBody();

      expect(body).toContain('<tptz:SendAuxiliaryCommand>');
      expect(body).toContain('&lt;test&gt;&amp;&quot;arg&quot;&apos;');
      expect(body).not.toContain('<test>');
    });

    it('should parse response as confirmed: true when non-empty text is returned', () => {
      const cmd = new SendAuxiliaryCommand('profile_0', 'tt:Wiper|On');
      const xml = '<s:Envelope><s:Body><tptz:SendAuxiliaryCommandResponse><tptz:AuxiliaryResponse>True</tptz:AuxiliaryResponse></tptz:SendAuxiliaryCommandResponse></s:Body></s:Envelope>';
      const result = cmd.parseResponse(xml);

      expect(result.confirmed).toBe(true);
      expect(result.rawResponse).toBe(xml);
    });

    it('should parse response as confirmed: false when empty stub or False/0 is returned', () => {
      const cmd = new SendAuxiliaryCommand('profile_0', 'tt:Wiper|On');
      expect(cmd.parseResponse('<tptz:SendAuxiliaryCommandResponse><tptz:AuxiliaryResponse/></tptz:SendAuxiliaryCommandResponse>').confirmed).toBe(false);
      expect(cmd.parseResponse('<tptz:SendAuxiliaryCommandResponse><tptz:AuxiliaryResponse>False</tptz:AuxiliaryResponse></tptz:SendAuxiliaryCommandResponse>').confirmed).toBe(false);
      expect(cmd.parseResponse('<tptz:SendAuxiliaryCommandResponse><tptz:AuxiliaryResponse>0</tptz:AuxiliaryResponse></tptz:SendAuxiliaryCommandResponse>').confirmed).toBe(false);
    });
  });

  describe('SystemRebootCommand', () => {
    it('should configure action and device serviceType', () => {
      const cmd = new SystemRebootCommand();
      expect(cmd.action).toBe('http://www.onvif.org/ver10/device/wsdl/SystemReboot');
      expect(cmd.serviceType).toBe('device');
    });

    it('should build SystemReboot XML body', () => {
      const cmd = new SystemRebootCommand();
      expect(cmd.buildBody()).toBe('<tds:SystemReboot/>');
    });

    it('should parse response message when provided by camera', () => {
      const cmd = new SystemRebootCommand();
      const xml = '<tds:SystemRebootResponse><tds:Message>Rebooting in 25 seconds</tds:Message></tds:SystemRebootResponse>';
      const result = cmd.parseResponse(xml);

      expect(result.success).toBe(true);
      expect(result.message).toBe('Rebooting in 25 seconds');
      expect(result.rawResponse).toBe(xml);
    });

    it('should throw an error if response contains SOAP Fault', () => {
      const cmd = new SystemRebootCommand();
      const faultXml = '<s:Envelope><s:Body><s:Fault><s:Reason><s:Text>Unauthorized</s:Text></s:Reason></s:Fault></s:Body></s:Envelope>';
      expect(() => cmd.parseResponse(faultXml)).toThrow(/Unauthorized/i);
    });
  });
});
