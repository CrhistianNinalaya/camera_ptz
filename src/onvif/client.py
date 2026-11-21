"""ONVIF SOAP client for communicating with IP cameras."""

from typing import Optional
import requests

from src.config import CameraConfig
from src.onvif.security import build_wsse_header


class OnvifError(Exception):
    """Base exception for ONVIF client errors."""
    pass


class OnvifAuthError(OnvifError):
    """Raised when authentication fails (HTTP 401/403 or NotAuthorized SOAP fault)."""
    pass


class OnvifNetworkError(OnvifError):
    """Raised when network communication with camera fails (timeout, connection error)."""
    pass


class OnvifClient:
    """Client for dispatching SOAP requests to an ONVIF camera."""

    def __init__(self, config: CameraConfig, timeout: float = 5.0) -> None:
        self.config = config
        self.timeout = timeout

    def build_envelope(self, body_xml: str, include_wsse: bool = True) -> str:
        """Wrap body XML and optional WS-Security header into a SOAP envelope.

        Args:
            body_xml: XML payload to place inside <s:Body>.
            include_wsse: Whether to include WS-Security authentication header.

        Returns:
            Complete SOAP envelope XML string.
        """
        header_block = (
            f"\n{build_wsse_header(self.config.username, self.config.password)}\n"
            if include_wsse
            else ""
        )
        return (
            '<?xml version="1.0" encoding="utf-8"?>\n'
            '<s:Envelope xmlns:s="http://www.w3.org/2003/05/soap-envelope"\n'
            '            xmlns:tptz="http://www.onvif.org/ver20/ptz/wsdl"\n'
            '            xmlns:tt="http://www.onvif.org/ver10/schema">'
            f'{header_block}'
            '  <s:Body>\n'
            f'    {body_xml.strip()}\n'
            '  </s:Body>\n'
            '</s:Envelope>'
        )

    def send_soap(
        self,
        endpoint: Optional[str] = None,
        body_xml: str = "",
        include_wsse: bool = True,
    ) -> requests.Response:
        """Send a SOAP request to the camera endpoint.

        Args:
            endpoint: ONVIF SOAP endpoint URL (defaults to config.ptz_endpoint).
            body_xml: XML payload to place inside <s:Body>.
            include_wsse: Whether to include WS-Security authentication header.

        Returns:
            requests.Response: Response from the camera.

        Raises:
            OnvifNetworkError: On network timeouts or connection failures.
            OnvifAuthError: On HTTP 401/403 or SOAP fault with NotAuthorized subcode.
        """
        if endpoint is None:
            target_endpoint = self.config.ptz_endpoint
        elif endpoint.strip().startswith("<") and not body_xml:
            # Allows calling as send_soap("<body_xml>")
            body_xml = endpoint
            target_endpoint = self.config.ptz_endpoint
        else:
            target_endpoint = endpoint

        soap_payload = self.build_envelope(body_xml=body_xml, include_wsse=include_wsse)
        headers = {"Content-Type": "application/soap+xml; charset=utf-8"}

        try:
            resp = requests.post(
                target_endpoint,
                data=soap_payload,
                headers=headers,
                timeout=self.timeout,
            )
        except (requests.exceptions.Timeout, requests.exceptions.ConnectionError) as exc:
            raise OnvifNetworkError(
                f"Network error communicating with camera at {target_endpoint}: {exc}"
            ) from exc
        except requests.exceptions.RequestException as exc:
            raise OnvifNetworkError(
                f"Request error communicating with camera at {target_endpoint}: {exc}"
            ) from exc

        if resp.status_code in (401, 403) or "NotAuthorized" in resp.text:
            raise OnvifAuthError(
                f"Authentication failed for {target_endpoint} (HTTP {resp.status_code}): {resp.text}"
            )

        return resp
