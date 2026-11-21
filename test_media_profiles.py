import base64
import datetime
import hashlib
import os
import requests
import xml.etree.ElementTree as ET

USER = 'admin'
PASS = 'admin123'
IP = '192.168.1.77'
PORT = 8899

def make_wsse_header(username, password):
    created = datetime.datetime.utcnow().strftime('%Y-%m-%dT%H:%M:%S.000Z')
    nonce_raw = os.urandom(16)
    nonce_b64 = base64.b64encode(nonce_raw).decode('utf-8')
    
    sha1 = hashlib.sha1()
    sha1.update(nonce_raw + created.encode('utf-8') + password.encode('utf-8'))
    digest = base64.b64encode(sha1.digest()).decode('utf-8')

    header = f'''
  <s:Header>
    <Security s:mustUnderstand="1" xmlns="http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-wssecurity-secext-1.0.xsd">
      <UsernameToken>
        <Username>{username}</Username>
        <Password Type="http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-username-token-profile-1.0#PasswordDigest">{digest}</Password>
        <Nonce EncodingType="http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-soap-message-security-1.0#Base64Binary">{nonce_b64}</Nonce>
        <Created xmlns="http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-wssecurity-utility-1.0.xsd">{created}</Created>
      </UsernameToken>
    </Security>
  </s:Header>'''
    return header

def get_profiles():
    wsse = make_wsse_header(USER, PASS)
    soap = f'''<?xml version="1.0" encoding="utf-8"?>
<s:Envelope xmlns:s="http://www.w3.org/2003/05/soap-envelope" xmlns:trt="http://www.onvif.org/ver10/media/wsdl">
  {wsse}
  <s:Body>
    <trt:GetProfiles />
  </s:Body>
</s:Envelope>'''

    headers = {'Content-Type': 'application/soap+xml; charset=utf-8'}
    r = requests.post(f'http://{IP}:{PORT}/onvif/Media', data=soap, headers=headers)
    print("Media GetProfiles status:", r.status_code)
    print("Response snippet:\n", r.text[:1500])

if __name__ == '__main__':
    get_profiles()
