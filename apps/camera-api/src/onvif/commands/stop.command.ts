import { OnvifCommand, OnvifServiceType } from './onvif-command.interface';
import { SoapSerializer } from '../soap-serializer';
import { ONVIF_WSDL } from '../constants';

export class StopCommand implements OnvifCommand<string> {
  public readonly action = `${ONVIF_WSDL.PTZ_VER20}/Stop`;
  public readonly serviceType: OnvifServiceType = 'ptz';

  constructor(
    public readonly profileToken: string,
    public readonly panTilt: boolean = true
  ) {}

  public buildBody(): string {
    return SoapSerializer.buildBody('tptz:Stop', {
      'tptz:ProfileToken': this.profileToken,
      'tptz:PanTilt': this.panTilt ? 'true' : 'false',
    });
  }

  public parseResponse(rawXml: string): string {
    return rawXml;
  }
}
