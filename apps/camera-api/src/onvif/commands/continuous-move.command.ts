import { OnvifCommand, OnvifServiceType } from './onvif-command.interface';
import { SoapSerializer } from '../soap-serializer';

export class ContinuousMoveCommand implements OnvifCommand<string> {
  public readonly action = 'http://www.onvif.org/ver20/ptz/wsdl/ContinuousMove';
  public readonly serviceType: OnvifServiceType = 'ptz';

  constructor(
    public readonly profileToken: string,
    public readonly x: number,
    public readonly y: number,
    public readonly timeout: string = 'PT4S'
  ) {}

  public buildBody(): string {
    const safeTimeout = /^[A-Z0-9.]+$/.test(this.timeout) ? this.timeout : 'PT4S';

    return SoapSerializer.buildBody('tptz:ContinuousMove', {
      'tptz:ProfileToken': this.profileToken,
      'tptz:Velocity': {
        'tt:PanTilt': {
          '@_x': this.x.toFixed(2),
          '@_y': this.y.toFixed(2),
          '@_space': 'http://www.onvif.org/ver10/tptz/PanTiltSpaces/VelocityGenericSpace',
        },
      },
      'tt:Timeout': safeTimeout,
    });
  }

  public parseResponse(rawXml: string): string {
    return rawXml;
  }
}
