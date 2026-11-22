import http from 'node:http';
import { AppConfig, getOnvifPtzUrl, getOnvifDeviceUrl } from '../config';
import { buildWSSecurityHeader } from './ws-security';
import { SoapSerializer } from './soap-serializer';
import {
  OnvifCommand,
  ContinuousMoveCommand,
  StopCommand,
  GetStatusCommand,
  SendAuxiliaryCommand,
  AuxiliaryCommandResult,
  SystemRebootCommand,
  SystemRebootResult,
} from './commands';

export class OnvifError extends Error {
  constructor(message: string, public readonly statusCode?: number, public readonly responseBody?: string) {
    super(message);
    this.name = 'OnvifError';
  }
}

export class OnvifClient {
  private requestQueue: Promise<unknown> = Promise.resolve();

  constructor(private readonly config: AppConfig) {}

  /**
   * Dispatches an ONVIF command through the sequential queue and resolves its typed response.
   */
  public async execute<T>(command: OnvifCommand<T>): Promise<T> {
    const endpoint = command.serviceType === 'device' ? getOnvifDeviceUrl() : getOnvifPtzUrl();
    const rawXml = await this.soapRequest(endpoint, command.action, command.buildBody());
    return command.parseResponse(rawXml);
  }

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

  // Convenience facade methods maintaining 100% backward compatibility
  public continuousMove(x: number, y: number, timeout: string = 'PT4S'): Promise<string> {
    return this.execute(new ContinuousMoveCommand(this.config.profileToken, x, y, timeout));
  }

  public stop(panTilt: boolean = true): Promise<string> {
    return this.execute(new StopCommand(this.config.profileToken, panTilt));
  }

  public getStatus(): Promise<string> {
    return this.execute(new GetStatusCommand(this.config.profileToken));
  }

  public sendAuxiliaryCommand(command: string): Promise<AuxiliaryCommandResult> {
    return this.execute(new SendAuxiliaryCommand(this.config.profileToken, command));
  }

  public systemReboot(): Promise<SystemRebootResult> {
    return this.execute(new SystemRebootCommand());
  }
}
