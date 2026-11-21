"""Unit tests for ONVIF WS-Security and SOAP client layer."""

import base64
import hashlib
from unittest.mock import MagicMock, patch
import xml.etree.ElementTree as ET

import pytest
import requests

from src.config import CameraConfig
from src.onvif import (
    OnvifAuthError,
    OnvifClient,
    OnvifError,
    OnvifNetworkError,
    build_wsse_header,
)


def test_wsse_header_structure():
    """Verify that build_wsse_header produces expected XML tags and elements."""
    header_xml = build_wsse_header(username="admin", password="password123")

    # Verify expected tags are present as text
    assert "<wsse:Username>admin</wsse:Username>" in header_xml
    assert "<wsse:Password" in header_xml
    assert 'Type="http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-username-token-profile-1.0#PasswordDigest"' in header_xml
    assert "<wsse:Nonce" in header_xml
    assert 'EncodingType="http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-soap-message-security-1.0#Base64Binary"' in header_xml
    assert "<wsu:Created>" in header_xml
    assert "<wsse:Security" in header_xml
    assert "<wsse:UsernameToken>" in header_xml
    assert "<s:Header" in header_xml

    # Verify well-formed XML parsing with namespaces
    namespaces = {
        "s": "http://www.w3.org/2003/05/soap-envelope",
        "wsse": "http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-wssecurity-secext-1.0.xsd",
        "wsu": "http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-wssecurity-utility-1.0.xsd",
    }
    root = ET.fromstring(header_xml)
    user_elem = root.find(".//wsse:Username", namespaces)
    assert user_elem is not None
    assert user_elem.text == "admin"

    pwd_elem = root.find(".//wsse:Password", namespaces)
    assert pwd_elem is not None
    assert pwd_elem.text is not None and len(pwd_elem.text) > 0

    nonce_elem = root.find(".//wsse:Nonce", namespaces)
    assert nonce_elem is not None
    # Base64 nonce of 16 raw bytes should decode to 16 bytes
    assert len(base64.b64decode(nonce_elem.text)) == 16

    created_elem = root.find(".//wsu:Created", namespaces)
    assert created_elem is not None
    assert created_elem.text is not None and created_elem.text.endswith("Z")


def test_wsse_digest_calculation():
    """Verify password digest calculation with deterministic nonce, timestamp, and password."""
    fixed_nonce = b"1234567890abcdef"
    fixed_created = "2026-11-21T12:00:00.000Z"
    password = "testpassword"

    # Pre-calculated SHA1 digest
    raw_bytes = fixed_nonce + fixed_created.encode("utf-8") + password.encode("utf-8")
    expected_digest = base64.b64encode(hashlib.sha1(raw_bytes).digest()).decode("utf-8")
    expected_nonce_b64 = base64.b64encode(fixed_nonce).decode("utf-8")

    header_xml = build_wsse_header(
        username="testuser",
        password=password,
        nonce=fixed_nonce,
        created=fixed_created,
    )

    assert f"<wsse:Password Type=\"http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-username-token-profile-1.0#PasswordDigest\">{expected_digest}</wsse:Password>" in header_xml
    assert f"<wsse:Nonce EncodingType=\"http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-soap-message-security-1.0#Base64Binary\">{expected_nonce_b64}</wsse:Nonce>" in header_xml
    assert f"<wsu:Created>{fixed_created}</wsu:Created>" in header_xml


def test_client_envelope_building():
    """Verify SOAP envelope building with and without WSSE header."""
    config = CameraConfig(
        camera_ip="192.168.1.100",
        onvif_port=8899,
        username="myuser",
        password="mypassword",
    )
    client = OnvifClient(config=config, timeout=3.0)

    body_xml = "<tptz:Stop><tptz:ProfileToken>profile_0</tptz:ProfileToken></tptz:Stop>"
    envelope = client.build_envelope(body_xml=body_xml, include_wsse=True)

    assert "<s:Envelope" in envelope
    assert "<s:Body>" in envelope
    assert "<tptz:Stop>" in envelope
    assert "<tptz:ProfileToken>profile_0</tptz:ProfileToken>" in envelope
    assert "<wsse:Username>myuser</wsse:Username>" in envelope

    # Verify well-formed XML
    root = ET.fromstring(envelope)
    assert root.tag.endswith("Envelope")

    # Without WSSE
    envelope_no_wsse = client.build_envelope(body_xml=body_xml, include_wsse=False)
    assert "<wsse:Security" not in envelope_no_wsse
    assert "<tptz:Stop>" in envelope_no_wsse


def test_client_network_error_handling():
    """Verify that network timeouts and connection errors raise OnvifNetworkError."""
    config = CameraConfig(camera_ip="192.168.1.100", onvif_port=8899)
    client = OnvifClient(config=config, timeout=2.0)

    with patch("requests.post", side_effect=requests.exceptions.ConnectTimeout("Connection timed out")):
        with pytest.raises(OnvifNetworkError) as exc_info:
            client.send_soap("http://192.168.1.100:8899/onvif/Ptz", "<tptz:Stop/>")
        assert "timed out" in str(exc_info.value).lower()

    with patch("requests.post", side_effect=requests.exceptions.ConnectionError("Connection refused")):
        with pytest.raises(OnvifNetworkError) as exc_info:
            client.send_soap("http://192.168.1.100:8899/onvif/Ptz", "<tptz:Stop/>")
        assert "connection" in str(exc_info.value).lower()


def test_client_auth_error_handling():
    """Verify that HTTP 401/403 and SOAP NotAuthorized faults raise OnvifAuthError."""
    config = CameraConfig(camera_ip="192.168.1.100", onvif_port=8899)
    client = OnvifClient(config=config, timeout=2.0)

    # HTTP 401
    mock_resp_401 = MagicMock(spec=requests.Response)
    mock_resp_401.status_code = 401
    mock_resp_401.text = "Unauthorized"
    with patch("requests.post", return_value=mock_resp_401):
        with pytest.raises(OnvifAuthError) as exc_info:
            client.send_soap("http://192.168.1.100:8899/onvif/Ptz", "<tptz:Stop/>")
        assert "401" in str(exc_info.value)

    # HTTP 403
    mock_resp_403 = MagicMock(spec=requests.Response)
    mock_resp_403.status_code = 403
    mock_resp_403.text = "Forbidden"
    with patch("requests.post", return_value=mock_resp_403):
        with pytest.raises(OnvifAuthError) as exc_info:
            client.send_soap("http://192.168.1.100:8899/onvif/Ptz", "<tptz:Stop/>")
        assert "403" in str(exc_info.value)

    # SOAP fault with NotAuthorized subcode
    mock_resp_fault = MagicMock(spec=requests.Response)
    mock_resp_fault.status_code = 500
    mock_resp_fault.text = (
        '<s:Envelope xmlns:s="http://www.w3.org/2003/05/soap-envelope">'
        '<s:Body><s:Fault><s:Code><s:Value>s:Sender</s:Value>'
        '<s:Subcode><s:Value>ter:NotAuthorized</s:Value></s:Subcode></s:Code>'
        '<s:Reason><s:Text xml:lang="en">Sender not authorized</s:Text></s:Reason>'
        '</s:Fault></s:Body></s:Envelope>'
    )
    with patch("requests.post", return_value=mock_resp_fault):
        with pytest.raises(OnvifAuthError) as exc_info:
            client.send_soap("http://192.168.1.100:8899/onvif/Ptz", "<tptz:Stop/>")
        assert "NotAuthorized" in str(exc_info.value) or "500" in str(exc_info.value)


def test_client_send_soap_success():
    """Verify successful SOAP response returned and headers/payload correctly dispatched."""
    config = CameraConfig(camera_ip="192.168.1.77", onvif_port=8899, username="admin", password="123")
    client = OnvifClient(config=config, timeout=4.0)

    mock_resp = MagicMock(spec=requests.Response)
    mock_resp.status_code = 200
    mock_resp.text = "<tptz:ContinuousMoveResponse/>"

    with patch("requests.post", return_value=mock_resp) as mock_post:
        resp = client.send_soap(
            endpoint=config.ptz_endpoint,
            body_xml="<tptz:ContinuousMove/>",
            include_wsse=True,
        )

        assert resp.status_code == 200
        assert resp.text == "<tptz:ContinuousMoveResponse/>"

        mock_post.assert_called_once()
        call_args, call_kwargs = mock_post.call_args
        assert call_args[0] == config.ptz_endpoint
        assert call_kwargs["timeout"] == 4.0
        assert call_kwargs["headers"] == {"Content-Type": "application/soap+xml; charset=utf-8"}
        assert "<tptz:ContinuousMove/>" in call_kwargs["data"]
        assert "<wsse:Username>admin</wsse:Username>" in call_kwargs["data"]


def test_client_send_soap_defaults_endpoint():
    """Verify send_soap defaults to config.ptz_endpoint when endpoint is not specified."""
    config = CameraConfig(camera_ip="192.168.1.50", onvif_port=8899)
    client = OnvifClient(config=config)

    mock_resp = MagicMock(spec=requests.Response)
    mock_resp.status_code = 200
    mock_resp.text = "<tptz:StopResponse/>"

    with patch("requests.post", return_value=mock_resp) as mock_post:
        resp = client.send_soap(body_xml="<tptz:Stop/>")
        assert resp.status_code == 200
        call_args, _ = mock_post.call_args
        assert call_args[0] == "http://192.168.1.50:8899/onvif/Ptz"


def test_client_request_exception_handling():
    """Verify that generic requests.RequestException raises OnvifNetworkError."""
    config = CameraConfig(camera_ip="192.168.1.50", onvif_port=8899)
    client = OnvifClient(config=config)

    with patch("requests.post", side_effect=requests.exceptions.SSLError("SSL Handshake failed")):
        with pytest.raises(OnvifNetworkError) as exc_info:
            client.send_soap("http://192.168.1.50:8899/onvif/Ptz", "<tptz:Stop/>")
        assert "ssl handshake" in str(exc_info.value).lower()

