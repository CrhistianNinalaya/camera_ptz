import { XMLParser, XMLBuilder } from 'fast-xml-parser';

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  removeNSPrefix: true,
  trimValues: true,
});

const builder = new XMLBuilder({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  format: false,
});

function extractFaultReason(fault: Record<string, unknown>): string {
  const reasonNode = fault['Reason'] as Record<string, unknown> | undefined;
  const reasonText = reasonNode?.['Text'];

  if (typeof reasonText === 'string') {
    return reasonText;
  }
  if (reasonText && typeof reasonText === 'object' && '#text' in (reasonText as Record<string, unknown>)) {
    return String((reasonText as Record<string, unknown>)['#text']);
  }

  const faultString = fault['faultstring'];
  if (typeof faultString === 'string') {
    return faultString;
  }
  if (faultString && typeof faultString === 'object' && '#text' in (faultString as Record<string, unknown>)) {
    return String((faultString as Record<string, unknown>)['#text']);
  }

  return 'Unknown SOAP Fault';
}

export class SoapSerializer {
  /**
   * Parses SOAP XML into a structured typed JavaScript object.
   * Automatically strips namespace prefixes for robust property access.
   * Throws an Error if the XML contains a SOAP Fault.
   */
  public static parse<T = Record<string, unknown>>(rawXml: string): T {
    const parsed = parser.parse(rawXml) as Record<string, unknown>;
    const envelope = parsed?.['Envelope'] as Record<string, unknown> | undefined;
    const body = envelope?.['Body'] as Record<string, unknown> | undefined;
    const fault = body?.['Fault'] as Record<string, unknown> | undefined;

    if (fault) {
      const reason = extractFaultReason(fault);
      throw new Error(`ONVIF SOAP Fault: ${reason}`);
    }

    return parsed as T;
  }

  /**
   * Safely extracts the reason text from a SOAP Fault XML without throwing.
   * Returns null if no Fault is present or if the input is not valid XML.
   */
  public static extractFault(rawXml: string): string | null {
    try {
      const parsed = parser.parse(rawXml) as Record<string, unknown>;
      const envelope = parsed?.['Envelope'] as Record<string, unknown> | undefined;
      const body = envelope?.['Body'] as Record<string, unknown> | undefined;
      const fault = body?.['Fault'] as Record<string, unknown> | undefined;

      if (!fault) {
        return null;
      }

      return extractFaultReason(fault);
    } catch {
      return null;
    }
  }

  /**
   * Builds an XML element string with automatic character escaping (CWE-91 protection).
   */
  public static buildBody(rootTag: string, content: Record<string, unknown>): string {
    return builder.build({ [rootTag]: content }) as string;
  }

  /**
   * Wraps security header and body inside standard SOAP 1.2 envelope with ONVIF namespaces.
   */
  public static buildEnvelope(securityHeaderXml: string, bodyXml: string): string {
    return `<?xml version="1.0" encoding="utf-8"?>
<s:Envelope xmlns:s="http://www.w3.org/2003/05/soap-envelope"
            xmlns:tptz="http://www.onvif.org/ver20/ptz/wsdl"
            xmlns:tds="http://www.onvif.org/ver10/device/wsdl"
            xmlns:tt="http://www.onvif.org/ver10/schema">
  <s:Header>
    ${securityHeaderXml}
  </s:Header>
  <s:Body>
    ${bodyXml}
  </s:Body>
</s:Envelope>`.trim();
  }
}
