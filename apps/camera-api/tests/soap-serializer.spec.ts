import { describe, it, expect } from 'vitest';
import { SoapSerializer } from '../src/onvif/soap-serializer';

describe('SoapSerializer', () => {
  describe('parse()', () => {
    it('should parse valid SOAP XML and strip namespace prefixes for clean object access', () => {
      const xml = `<?xml version="1.0" encoding="utf-8"?>
<s:Envelope xmlns:s="http://www.w3.org/2003/05/soap-envelope" xmlns:tptz="http://www.onvif.org/ver20/ptz/wsdl">
  <s:Body>
    <tptz:ContinuousMoveResponse>
      <tptz:Status>OK</tptz:Status>
    </tptz:ContinuousMoveResponse>
  </s:Body>
</s:Envelope>`;

      const result = SoapSerializer.parse<{
        Envelope: {
          Body: {
            ContinuousMoveResponse: {
              Status: string;
            };
          };
        };
      }>(xml);

      expect(result).toBeDefined();
      expect(result.Envelope.Body.ContinuousMoveResponse.Status).toBe('OK');
    });

    it('should throw an error when parsing a SOAP 1.2 Fault envelope', () => {
      const faultXml = `<?xml version="1.0" encoding="utf-8"?>
<s:Envelope xmlns:s="http://www.w3.org/2003/05/soap-envelope">
  <s:Body>
    <s:Fault>
      <s:Code>
        <s:Value>s:Sender</s:Value>
      </s:Code>
      <s:Reason>
        <s:Text xml:lang="en">Action Not Implemented</s:Text>
      </s:Reason>
    </s:Fault>
  </s:Body>
</s:Envelope>`;

      expect(() => SoapSerializer.parse(faultXml)).toThrowError(
        /ONVIF SOAP Fault: Action Not Implemented/i
      );
    });

    it('should throw an error when parsing a SOAP 1.1 Fault envelope', () => {
      const faultXml = `<?xml version="1.0" encoding="utf-8"?>
<SOAP-ENV:Envelope xmlns:SOAP-ENV="http://schemas.xmlsoap.org/soap/envelope/">
  <SOAP-ENV:Body>
    <SOAP-ENV:Fault>
      <faultcode>SOAP-ENV:Client</faultcode>
      <faultstring>Invalid Authentication Token</faultstring>
    </SOAP-ENV:Fault>
  </SOAP-ENV:Body>
</SOAP-ENV:Envelope>`;

      expect(() => SoapSerializer.parse(faultXml)).toThrowError(
        /ONVIF SOAP Fault: Invalid Authentication Token/i
      );
    });
  });

  describe('extractFault()', () => {
    it('should extract fault reason text from a SOAP Fault XML', () => {
      const faultXml = `
<s:Envelope xmlns:s="http://www.w3.org/2003/05/soap-envelope">
  <s:Body>
    <s:Fault>
      <s:Reason>
        <s:Text>Camera Busy</s:Text>
      </s:Reason>
    </s:Fault>
  </s:Body>
</s:Envelope>`;

      const reason = SoapSerializer.extractFault(faultXml);
      expect(reason).toBe('Camera Busy');
    });

    it('should return null when XML does not contain a SOAP Fault', () => {
      const normalXml = `<s:Envelope xmlns:s="http://www.w3.org/2003/05/soap-envelope"><s:Body><ok/></s:Body></s:Envelope>`;
      expect(SoapSerializer.extractFault(normalXml)).toBeNull();
    });

    it('should return null on invalid non-XML input', () => {
      expect(SoapSerializer.extractFault('not-xml')).toBeNull();
    });
  });

  describe('buildBody()', () => {
    it('should build XML element with auto-escaping of dangerous characters (CWE-91)', () => {
      const unsafeCommand = 'cmd<test>&"injection"\'';
      const xml = SoapSerializer.buildBody('tptz:SendAuxiliaryCommand', {
        'tptz:ProfileToken': 'prof0',
        'tptz:AuxiliaryData': unsafeCommand,
      });

      expect(xml).toContain('<tptz:SendAuxiliaryCommand>');
      expect(xml).toContain('<tptz:ProfileToken>prof0</tptz:ProfileToken>');
      // Special characters must be escaped automatically by fast-xml-parser XMLBuilder
      expect(xml).toContain('&lt;test&gt;&amp;&quot;injection&quot;&apos;');
      expect(xml).not.toContain('<test>');
    });

    it('should build XML element with attributes when prefixed with @_', () => {
      const xml = SoapSerializer.buildBody('tptz:ContinuousMove', {
        'tptz:ProfileToken': 'prof0',
        'tptz:Velocity': {
          'tt:PanTilt': {
            '@_x': '0.50',
            '@_y': '-0.50',
            '@_space': 'http://www.onvif.org/ver10/tptz/PanTiltSpaces/VelocityGenericSpace',
          },
        },
        'tt:Timeout': 'PT4S',
      });

      expect(xml).toContain('x="0.50"');
      expect(xml).toContain('y="-0.50"');
      expect(xml).toContain('space="http://www.onvif.org/ver10/tptz/PanTiltSpaces/VelocityGenericSpace"');
      expect(xml).toContain('<tt:Timeout>PT4S</tt:Timeout>');
    });
  });

  describe('buildEnvelope()', () => {
    it('should construct valid SOAP 1.2 envelope with headers and body', () => {
      const securityHeader = '<wsse:Security>TOKEN</wsse:Security>';
      const body = '<tptz:Stop><tptz:ProfileToken>prof0</tptz:ProfileToken></tptz:Stop>';

      const envelope = SoapSerializer.buildEnvelope(securityHeader, body);

      expect(envelope).toContain('xmlns:s="http://www.w3.org/2003/05/soap-envelope"');
      expect(envelope).toContain(securityHeader);
      expect(envelope).toContain(body);
    });
  });

  describe('extractNodeText()', () => {
    it('should extract text from plain strings, numbers, and booleans', () => {
      expect(SoapSerializer.extractNodeText('hello')).toBe('hello');
      expect(SoapSerializer.extractNodeText(123)).toBe('123');
      expect(SoapSerializer.extractNodeText(true)).toBe('true');
    });

    it('should extract text from objects with #text property (attributes present)', () => {
      const node = { '@_xml:lang': 'en', '#text': 'Some Text' };
      expect(SoapSerializer.extractNodeText(node)).toBe('Some Text');
    });

    it('should extract text from array of nodes (e.g. multiple localized languages)', () => {
      const nodes = [
        { '@_xml:lang': 'en', '#text': 'English Text' },
        { '@_xml:lang': 'es', '#text': 'Texto en Español' },
      ];
      expect(SoapSerializer.extractNodeText(nodes)).toBe('English Text');
    });

    it('should return undefined for null, undefined, or empty objects without #text', () => {
      expect(SoapSerializer.extractNodeText(null)).toBeUndefined();
      expect(SoapSerializer.extractNodeText(undefined)).toBeUndefined();
      expect(SoapSerializer.extractNodeText({})).toBeUndefined();
    });
  });

  describe('SOAP Fault with multiple localized Text nodes', () => {
    it('should extract the first text reason when multiple language texts exist', () => {
      const multiLangFaultXml = `<?xml version="1.0" encoding="utf-8"?>
<s:Envelope xmlns:s="http://www.w3.org/2003/05/soap-envelope">
  <s:Body>
    <s:Fault>
      <s:Code><s:Value>s:Sender</s:Value></s:Code>
      <s:Reason>
        <s:Text xml:lang="en">Action Not Implemented</s:Text>
        <s:Text xml:lang="es">Acción No Implementada</s:Text>
      </s:Reason>
    </s:Fault>
  </s:Body>
</s:Envelope>`;

      expect(() => SoapSerializer.parse(multiLangFaultXml)).toThrowError(
        /ONVIF SOAP Fault: Action Not Implemented/i
      );
    });
  });
});
