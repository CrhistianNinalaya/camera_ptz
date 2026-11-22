import { XMLParser } from 'fast-xml-parser';
import XMLBuilder from 'fast-xml-builder';
import { ONVIF_WSDL } from './constants';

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
  const reasonText = SoapSerializer.extractNodeText(reasonNode?.['Text']);
  if (reasonText) {
    return reasonText;
  }

  const faultString = SoapSerializer.extractNodeText(fault['faultstring']);
  if (faultString) {
    return faultString;
  }

  return 'Unknown SOAP Fault';
}

export class SoapSerializer {
  /**
   * Safely extracts text from an XML parsed node, handling primitives,
   * objects with '#text' (when attributes are present), and arrays of nodes (e.g. multiple languages).
   */
  public static extractNodeText(node: unknown): string | undefined {
    if (typeof node === 'string') {
      return node;
    }
    if (typeof node === 'number' || typeof node === 'boolean') {
      return String(node);
    }
    if (Array.isArray(node) && node.length > 0) {
      return SoapSerializer.extractNodeText(node[0]);
    }
    if (node && typeof node === 'object' && '#text' in (node as Record<string, unknown>)) {
      const textVal = (node as Record<string, unknown>)['#text'];
      if (typeof textVal === 'string') return textVal;
      if (typeof textVal === 'number' || typeof textVal === 'boolean') return String(textVal);
      return undefined;
    }
    return undefined;
  }

  /**
   * Parses SOAP XML into a structured typed JavaScript object.
   * Automatically strips namespace prefixes for robust property access.
   * Throws an Error if the XML contains a SOAP Fault.
   */
  public static parse<T = Record<string, unknown>>(rawXml: string): T {
    const parsed = parser.parse(rawXml) as Record<string, unknown>;
    const envelope = parsed?.['Envelope'] as Record<string, unknown> | undefined;
    const body = envelope?.['Body'] as Record<string, unknown> | undefined;
    const fault = (body?.['Fault'] || parsed?.['Fault']) as Record<string, unknown> | undefined;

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
      const fault = (body?.['Fault'] || parsed?.['Fault']) as Record<string, unknown> | undefined;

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
            xmlns:tptz="${ONVIF_WSDL.PTZ_VER20}"
            xmlns:tds="${ONVIF_WSDL.DEVICE_VER10}"
            xmlns:tt="${ONVIF_WSDL.SCHEMA_VER10}">
  <s:Header>
    ${securityHeaderXml}
  </s:Header>
  <s:Body>
    ${bodyXml}
  </s:Body>
</s:Envelope>`.trim();
  }
}
