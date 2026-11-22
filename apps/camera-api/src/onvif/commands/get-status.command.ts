import { OnvifCommand, OnvifServiceType } from './onvif-command.interface';
import { SoapSerializer } from '../soap-serializer';
import { ONVIF_WSDL } from '../constants';

export class GetStatusCommand implements OnvifCommand<string> {
  public readonly action = `${ONVIF_WSDL.PTZ_VER20}/GetStatus`;
  public readonly serviceType: OnvifServiceType = 'ptz';

  constructor(public readonly profileToken: string) {}

  public buildBody(): string {
    return SoapSerializer.buildBody('tptz:GetStatus', {
      'tptz:ProfileToken': this.profileToken,
    });
  }

  public parseResponse(rawXml: string): string {
    return rawXml;
  }
}
