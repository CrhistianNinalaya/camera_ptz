import { AppConfig, getOnvifPtzUrl } from '../config';
import { buildWSSecurityHeader } from './ws-security';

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

  private async executeSoapRequest(endpoint: string, action: string, bodyXml: string): Promise<string> {
    const securityHeader = buildWSSecurityHeader(this.config.username, this.config.password);

    const soapEnvelope = `<?xml version="1.0" encoding="utf-8"?>
<s:Envelope xmlns:s="http://www.w3.org/2003/05/soap-envelope"
            xmlns:tptz="http://www.onvif.org/ver20/ptz/wsdl"
            xmlns:tt="http://www.onvif.org/ver10/schema">
  <s:Header>
    ${securityHeader}
  </s:Header>
  <s:Body>
    ${bodyXml}
  </s:Body>
</s:Envelope>`.trim();

    const headers: Record<string, string> = {
      'Content-Type': `application/soap+xml; charset=utf-8; action="${action}"`,
    };

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers,
        body: soapEnvelope,
        signal: AbortSignal.timeout(5000),
      });

      const responseText = await response.text();

      if (!response.ok) {
        throw new OnvifError(
          `ONVIF SOAP error: HTTP ${response.status} ${response.statusText}`,
          response.status,
          responseText
        );
      }

      return responseText;
    } catch (err: unknown) {
      if (err instanceof OnvifError) {
        throw err;
      }
      const message = err instanceof Error ? err.message : String(err);
      throw new OnvifError(`Network/Timeout error communicating with ONVIF camera: ${message}`);
    }
  }

  public async continuousMove(x: number, y: number, timeout: string = 'PT4S'): Promise<string> {
    const ptzEndpoint = getOnvifPtzUrl();
    const action = 'http://www.onvif.org/ver20/ptz/wsdl/ContinuousMove';

    const body = `
      <tptz:ContinuousMove>
        <tptz:ProfileToken>${this.config.profileToken}</tptz:ProfileToken>
        <tptz:Velocity>
          <tt:PanTilt x="${x.toFixed(2)}" y="${y.toFixed(2)}" space="http://www.onvif.org/ver10/tptz/PanTiltSpaces/VelocityGenericSpace"/>
        </tptz:Velocity>
        <tt:Timeout>${timeout}</tt:Timeout>
      </tptz:ContinuousMove>
    `.trim();

    return this.soapRequest(ptzEndpoint, action, body);
  }

  public async stop(panTilt: boolean = true): Promise<string> {
    const ptzEndpoint = getOnvifPtzUrl();
    const action = 'http://www.onvif.org/ver20/ptz/wsdl/Stop';

    const body = `
      <tptz:Stop>
        <tptz:ProfileToken>${this.config.profileToken}</tptz:ProfileToken>
        <tptz:PanTilt>${panTilt ? 'true' : 'false'}</tptz:PanTilt>
      </tptz:Stop>
    `.trim();

    return this.soapRequest(ptzEndpoint, action, body);
  }

  public async getStatus(): Promise<string> {
    const ptzEndpoint = getOnvifPtzUrl();
    const action = 'http://www.onvif.org/ver20/ptz/wsdl/GetStatus';

    const body = `
      <tptz:GetStatus>
        <tptz:ProfileToken>${this.config.profileToken}</tptz:ProfileToken>
      </tptz:GetStatus>
    `.trim();

    return this.soapRequest(ptzEndpoint, action, body);
  }

  public async sendAuxiliaryCommand(command: string): Promise<{ confirmed: boolean; rawResponse: string }> {
    const ptzEndpoint = getOnvifPtzUrl();
    const action = 'http://www.onvif.org/ver20/ptz/wsdl/SendAuxiliaryCommand';

    const body = `
      <tptz:SendAuxiliaryCommand>
        <tptz:ProfileToken>${this.config.profileToken}</tptz:ProfileToken>
        <tptz:AuxiliaryData>${command}</tptz:AuxiliaryData>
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
}
