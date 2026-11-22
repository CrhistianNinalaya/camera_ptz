import http from 'node:http';
import { AppConfig, getOnvifPtzUrl, getOnvifDeviceUrl } from '../config';
import { buildWSSecurityHeader } from './ws-security';
import { SoapSerializer } from './soap-serializer';

/**
 * @deprecated Manual XML escaping is superseded by structured serialization in `SoapSerializer`.
 * Retained solely for backwards compatibility with existing consumers.
 */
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
    const soapEnvelope = SoapSerializer.buildEnvelope(securityHeader, bodyXml);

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
              const fault = SoapSerializer.extractFault(responseText);
              const statusDetails = fault ? `(${fault})` : (res.statusMessage || '');
              reject(
                new OnvifError(
                  `ONVIF SOAP error: HTTP ${res.statusCode} ${statusDetails}`.trim(),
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
    const safeTimeout = /^[A-Z0-9.]+$/.test(timeout) ? timeout : 'PT4S';

    const body = SoapSerializer.buildBody('tptz:ContinuousMove', {
      'tptz:ProfileToken': this.config.profileToken,
      'tptz:Velocity': {
        'tt:PanTilt': {
          '@_x': x.toFixed(2),
          '@_y': y.toFixed(2),
          '@_space': 'http://www.onvif.org/ver10/tptz/PanTiltSpaces/VelocityGenericSpace',
        },
      },
      'tt:Timeout': safeTimeout,
    });

    return this.soapRequest(ptzEndpoint, action, body);
  }

  public async stop(panTilt: boolean = true): Promise<string> {
    const ptzEndpoint = getOnvifPtzUrl();
    const action = 'http://www.onvif.org/ver20/ptz/wsdl/Stop';

    const body = SoapSerializer.buildBody('tptz:Stop', {
      'tptz:ProfileToken': this.config.profileToken,
      'tptz:PanTilt': panTilt ? 'true' : 'false',
    });

    return this.soapRequest(ptzEndpoint, action, body);
  }

  public async getStatus(): Promise<string> {
    const ptzEndpoint = getOnvifPtzUrl();
    const action = 'http://www.onvif.org/ver20/ptz/wsdl/GetStatus';

    const body = SoapSerializer.buildBody('tptz:GetStatus', {
      'tptz:ProfileToken': this.config.profileToken,
    });

    return this.soapRequest(ptzEndpoint, action, body);
  }

  public async sendAuxiliaryCommand(command: string): Promise<{ confirmed: boolean; rawResponse: string }> {
    const ptzEndpoint = getOnvifPtzUrl();
    const action = 'http://www.onvif.org/ver20/ptz/wsdl/SendAuxiliaryCommand';

    const body = SoapSerializer.buildBody('tptz:SendAuxiliaryCommand', {
      'tptz:ProfileToken': this.config.profileToken,
      'tptz:AuxiliaryData': command,
    });

    const response = await this.soapRequest(ptzEndpoint, action, body);

    let confirmed = false;
    try {
      const parsed = SoapSerializer.parse<Record<string, unknown>>(response);
      const envelope = (parsed?.['Envelope'] as Record<string, unknown>) || parsed;
      const bodyNode = (envelope?.['Body'] as Record<string, unknown>) || parsed;
      const respNode = (bodyNode?.['SendAuxiliaryCommandResponse'] as Record<string, unknown>) ||
        (parsed?.['SendAuxiliaryCommandResponse'] as Record<string, unknown>);
      const auxResp = respNode?.['AuxiliaryResponse'];
      const text = SoapSerializer.extractNodeText(auxResp)?.trim();

      if (text) {
        confirmed = text.toLowerCase() !== 'false' && text !== '0';
      }
    } catch {
      confirmed = false;
    }

    return {
      confirmed,
      rawResponse: response,
    };
  }

  public async systemReboot(): Promise<{ success: boolean; message?: string; rawResponse: string }> {
    const deviceEndpoint = getOnvifDeviceUrl();
    const action = 'http://www.onvif.org/ver10/device/wsdl/SystemReboot';
    const body = '<tds:SystemReboot/>';

    const response = await this.soapRequest(deviceEndpoint, action, body);
    let message: string | undefined;

    try {
      const parsed = SoapSerializer.parse<Record<string, unknown>>(response);
      const envelope = (parsed?.['Envelope'] as Record<string, unknown>) || parsed;
      const bodyNode = (envelope?.['Body'] as Record<string, unknown>) || parsed;
      const respNode = (bodyNode?.['SystemRebootResponse'] as Record<string, unknown>) ||
        (parsed?.['SystemRebootResponse'] as Record<string, unknown>);
      const msgNode = respNode?.['Message'];

      message = SoapSerializer.extractNodeText(msgNode);
    } catch (err) {
      if (err instanceof Error && err.message.startsWith('ONVIF SOAP Fault:')) {
        throw new OnvifError(err.message, 200, response);
      }
      // Keep message undefined if parsing fails for non-fault reasons
    }

    return {
      success: true,
      message,
      rawResponse: response,
    };
  }
}
