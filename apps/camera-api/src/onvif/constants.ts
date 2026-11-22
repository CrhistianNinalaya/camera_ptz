/**
 * XML Namespaces and SOAP Actions mandated by the ONVIF specification.
 *
 * NOTE: These are XML namespace URIs and SOAPAction identifiers, NOT network endpoints.
 * The ONVIF standard mandates the literal 'http://' prefix; changing to 'https://'
 * breaks camera firmware protocol matching.
 */
/* eslint-disable sonarjs/no-clear-text-protocols -- Standard ONVIF XML namespace URIs */
export const ONVIF_WSDL = {
  PTZ_VER20: 'http://www.onvif.org/ver20/ptz/wsdl',
  DEVICE_VER10: 'http://www.onvif.org/ver10/device/wsdl',
  SCHEMA_VER10: 'http://www.onvif.org/ver10/schema',
  VELOCITY_SPACE: 'http://www.onvif.org/ver10/tptz/PanTiltSpaces/VelocityGenericSpace',
} as const;
