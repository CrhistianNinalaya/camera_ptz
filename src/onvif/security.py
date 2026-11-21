"""WS-Security header builder for ONVIF SOAP requests."""

import base64
from datetime import datetime, timezone
import hashlib
import os
from typing import Optional


def build_wsse_header(
    username: str,
    password: str,
    nonce: Optional[bytes] = None,
    created: Optional[str] = None,
) -> str:
    """Build a WS-Security header with UsernameToken and PasswordDigest.

    Args:
        username: ONVIF user name.
        password: ONVIF password.
        nonce: 16-byte raw nonce (generated randomly if None).
        created: ISO-8601 UTC timestamp (current UTC time if None).

    Returns:
        XML string containing <s:Header> with WS-Security UsernameToken.
    """
    if created is None:
        created = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.000Z")

    if nonce is None:
        nonce_raw = os.urandom(16)
    else:
        nonce_raw = nonce

    nonce_b64 = base64.b64encode(nonce_raw).decode("utf-8")

    sha1 = hashlib.sha1()
    sha1.update(nonce_raw + created.encode("utf-8") + password.encode("utf-8"))
    digest = base64.b64encode(sha1.digest()).decode("utf-8")

    return (
        '  <s:Header xmlns:s="http://www.w3.org/2003/05/soap-envelope">\n'
        '    <wsse:Security s:mustUnderstand="1" '
        'xmlns:wsse="http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-wssecurity-secext-1.0.xsd" '
        'xmlns:wsu="http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-wssecurity-utility-1.0.xsd">\n'
        '      <wsse:UsernameToken>\n'
        f'        <wsse:Username>{username}</wsse:Username>\n'
        f'        <wsse:Password Type="http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-username-token-profile-1.0#PasswordDigest">{digest}</wsse:Password>\n'
        f'        <wsse:Nonce EncodingType="http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-soap-message-security-1.0#Base64Binary">{nonce_b64}</wsse:Nonce>\n'
        f'        <wsu:Created>{created}</wsu:Created>\n'
        '      </wsse:UsernameToken>\n'
        '    </wsse:Security>\n'
        '  </s:Header>'
    )
