import http from 'node:http';
import { AppConfig, getOnvifPtzUrl, getOnvifDeviceUrl } from '../config';
import { buildWSSecurityHeader } from './ws-security';

export function escapeXml(unsafe: string): string {
  return unsafe
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export class OnvifError extends Error {
  constructor(message: string, public readonly statusCode?: number, public readonly responseBody?: string) {
    super(message);
    this.name = 'OnvifError';
  }
}

export class OnvifClient {
  private requestQueue: Promise<unknown> = Promise.resolve();

  constructor(private readonly config: AppConfig) {}

  public async soapRequest(endpoint: string, action: string, bodyXml: string): Promise<string> {
    const execute = async () => {
      // 120ms buffer ensures camera micro-controller cleanly closes preceding TCP socket and recycles descriptors
      await new Promise((r) => setTimeout(r, 120));
      return this.executeSoapRequest(endpoint, action, bodyXml);
    };

    const task = this.requestQueue.then(execute, execute);
    this.requestQueue = task.catch(() => {});
    return task;
  }

  private executeSoapRequest(endpoint: string, action: string, bodyXml: string): Promise<string> {
    const securityHeader = buildWSSecurityHeader(this.config.username, this.config.password);

    const soapEnvelope = `<?xml version="1.0" encoding="utf-8"?>
<s:Envelope xmlns:s="http://www.w3.org/2003/05/soap-envelope"
            xmlns:tptz="http://www.onvif.org/ver20/ptz/wsdl"
            xmlns:tds="http://www.onvif.org/ver10/device/wsdl"
            xmlns:tt="http://www.onvif.org/ver10/schema">
  <s:Header>
    ${securityHeader}
  </s:Header>
  <s:Body>
    ${bodyXml}
  </s:Body>
</s:Envelope>`.trim();

    return new Promise((resolve, reject) => {
      const u = new URL(endpoint);
      const req = http.request(
        {
          hostname: u.hostname,
          port: u.port || 8899,
          path: u.pathname,
          method: 'POST',
          agent: false, // Disables socket pooling: fresh clean TCP connection per SOAP request
          headers: {
            'Content-Type': `application/soap+xml; charset=utf-8; action="${action}"`,
            'Content-Length': Buffer.byteLength(soapEnvelope),
            'Connection': 'close',
          },
          timeout: 5000,
        },
        (res) => {
          let responseText = '';
          res.setEncoding('utf-8');
          res.on('data', (chunk) => {
            responseText += chunk;
          });
          res.on('end', () => {
            if (res.statusCode && (res.statusCode < 200 || res.statusCode >= 300)) {
              reject(
                new OnvifError(
                  `ONVIF SOAP error: HTTP ${res.statusCode} ${res.statusMessage || ''}`,
                  res.statusCode,
                  responseText
                )
              );
            } else {
              resolve(responseText);
            }
          });
        }
      );

      req.on('error', (err) => {
        reject(new OnvifError(`Network/Timeout error communicating with ONVIF camera: ${err.message}`));
      });

      req.on('timeout', () => {
        req.destroy();
        reject(
          new OnvifError(
            'Network/Timeout error communicating with ONVIF camera: The operation was aborted due to timeout'
          )
        );
      });

      req.write(soapEnvelope);
      req.end();
    });
  }

  public async continuousMove(x: number, y: number, timeout: string = 'PT4S'): Promise<string> {
    const ptzEndpoint = getOnvifPtzUrl();
    const action = 'http://www.onvif.org/ver20/ptz/wsdl/ContinuousMove';
    const safeProfile = escapeXml(this.config.profileToken);
    const safeTimeout = /^[A-Z0-9.]+$/.test(timeout) ? timeout : 'PT4S';

    const body = `
      <tptz:ContinuousMove>
        <tptz:ProfileToken>${safeProfile}</tptz:ProfileToken>
        <tptz:Velocity>
          <tt:PanTilt x="${x.toFixed(2)}" y="${y.toFixed(2)}" space="http://www.onvif.org/ver10/tptz/PanTiltSpaces/VelocityGenericSpace"/>
        </tptz:Velocity>
        <tt:Timeout>${safeTimeout}</tt:Timeout>
      </tptz:ContinuousMove>
    `.trim();

    return this.soapRequest(ptzEndpoint, action, body);
  }

  public async stop(panTilt: boolean = true): Promise<string> {
    const ptzEndpoint = getOnvifPtzUrl();
    const action = 'http://www.onvif.org/ver20/ptz/wsdl/Stop';
    const safeProfile = escapeXml(this.config.profileToken);

    const body = `
      <tptz:Stop>
        <tptz:ProfileToken>${safeProfile}</tptz:ProfileToken>
        <tptz:PanTilt>${panTilt ? 'true' : 'false'}</tptz:PanTilt>
      </tptz:Stop>
    `.trim();

    return this.soapRequest(ptzEndpoint, action, body);
  }

  public async getStatus(): Promise<string> {
    const ptzEndpoint = getOnvifPtzUrl();
    const action = 'http://www.onvif.org/ver20/ptz/wsdl/GetStatus';
    const safeProfile = escapeXml(this.config.profileToken);

    const body = `
      <tptz:GetStatus>
        <tptz:ProfileToken>${safeProfile}</tptz:ProfileToken>
      </tptz:GetStatus>
    `.trim();

    return this.soapRequest(ptzEndpoint, action, body);
  }

  public async sendAuxiliaryCommand(command: string): Promise<{ confirmed: boolean; rawResponse: string }> {
    const ptzEndpoint = getOnvifPtzUrl();
    const action = 'http://www.onvif.org/ver20/ptz/wsdl/SendAuxiliaryCommand';
    const safeProfile = escapeXml(this.config.profileToken);
    const safeCommand = escapeXml(command);

    const body = `
      <tptz:SendAuxiliaryCommand>
        <tptz:ProfileToken>${safeProfile}</tptz:ProfileToken>
        <tptz:AuxiliaryData>${safeCommand}</tptz:AuxiliaryData>
      </tptz:SendAuxiliaryCommand>
    `.trim();

    const response = await this.soapRequest(ptzEndpoint, action, body);
    // Check if the response contains empty stub tag: <tptz:AuxiliaryResponse></tptz:AuxiliaryResponse> or <AuxiliaryResponse/>
    const isEmptyStub = /<tptz:AuxiliaryResponse>\s*<\/tptz:AuxiliaryResponse>|<AuxiliaryResponse\s*\/>/.test(response);

    return {
      confirmed: !isEmptyStub,
      rawResponse: response,
    };
  }

  public async systemReboot(): Promise<{ success: boolean; rawResponse: string }> {
    const deviceEndpoint = getOnvifDeviceUrl();
    const action = 'http://www.onvif.org/ver10/device/wsdl/SystemReboot';
    const body = '<tds:SystemReboot/>';

    const response = await this.soapRequest(deviceEndpoint, action, body);
    return {
      success: true,
      rawResponse: response,
    };
  }
}

