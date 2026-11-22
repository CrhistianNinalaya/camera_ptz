import { OnvifCommand, OnvifServiceType } from './onvif-command.interface';
import { SoapSerializer } from '../soap-serializer';
import { ONVIF_WSDL } from '../constants';

export interface SystemRebootResult {
  success: boolean;
  message?: string;
  rawResponse: string;
}

export class SystemRebootCommand implements OnvifCommand<SystemRebootResult> {
  public readonly action = `${ONVIF_WSDL.DEVICE_VER10}/SystemReboot`;
  public readonly serviceType: OnvifServiceType = 'device';

  public buildBody(): string {
    return '<tds:SystemReboot/>';
  }

  public parseResponse(rawXml: string): SystemRebootResult {
    const parsed = SoapSerializer.parse<Record<string, unknown>>(rawXml);
    const envelope = (parsed?.['Envelope'] as Record<string, unknown>) || parsed;
    const bodyNode = (envelope?.['Body'] as Record<string, unknown>) || parsed;
    const respNode = (bodyNode?.['SystemRebootResponse'] as Record<string, unknown>) ||
      (parsed?.['SystemRebootResponse'] as Record<string, unknown>);
    const msgNode = respNode?.['Message'];

    const message = SoapSerializer.extractNodeText(msgNode);

    return {
      success: true,
      message,
      rawResponse: rawXml,
    };
  }
}
