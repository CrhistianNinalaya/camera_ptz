import { OnvifCommand, OnvifServiceType } from './onvif-command.interface';
import { SoapSerializer } from '../soap-serializer';

export class GetStatusCommand implements OnvifCommand<string> {
  public readonly action = 'http://www.onvif.org/ver20/ptz/wsdl/GetStatus';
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
