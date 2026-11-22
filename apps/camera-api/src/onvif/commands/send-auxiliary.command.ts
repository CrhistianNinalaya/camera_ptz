import { OnvifCommand, OnvifServiceType } from './onvif-command.interface';
import { SoapSerializer } from '../soap-serializer';
import { ONVIF_WSDL } from '../constants';

export interface AuxiliaryCommandResult {
  confirmed: boolean;
  rawResponse: string;
}

export class SendAuxiliaryCommand implements OnvifCommand<AuxiliaryCommandResult> {
  public readonly action = `${ONVIF_WSDL.PTZ_VER20}/SendAuxiliaryCommand`;
  public readonly serviceType: OnvifServiceType = 'ptz';

  constructor(
    public readonly profileToken: string,
    public readonly command: string
  ) {}

  public buildBody(): string {
    return SoapSerializer.buildBody('tptz:SendAuxiliaryCommand', {
      'tptz:ProfileToken': this.profileToken,
      'tptz:AuxiliaryData': this.command,
    });
  }

  public parseResponse(rawXml: string): AuxiliaryCommandResult {
    let confirmed = false;
    try {
      const parsed = SoapSerializer.parse<Record<string, unknown>>(rawXml);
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
      rawResponse: rawXml,
    };
  }
}
