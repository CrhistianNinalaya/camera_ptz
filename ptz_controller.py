#!/usr/bin/env python3
import sys
import time
import base64
import os
import datetime
import hashlib
import requests

CAMERA_IP = "192.168.1.77"
CAMERA_PORT = 8899
USER = "admin"
PASS = "admin123"
PROFILE_TOKEN = "profile_0"
PTZ_ENDPOINT = f"http://{CAMERA_IP}:{CAMERA_PORT}/onvif/Ptz"

def make_wsse_header(username, password):
    created = datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%S.000Z')
    nonce_raw = os.urandom(16)
    nonce_b64 = base64.b64encode(nonce_raw).decode('utf-8')
    
    sha1 = hashlib.sha1()
    sha1.update(nonce_raw + created.encode('utf-8') + password.encode('utf-8'))
    digest = base64.b64encode(sha1.digest()).decode('utf-8')

    return f'''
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

def send_ptz_soap(body_xml):
    wsse = make_wsse_header(USER, PASS)
    soap = f'''<?xml version="1.0" encoding="utf-8"?>
<s:Envelope xmlns:s="http://www.w3.org/2003/05/soap-envelope"
            xmlns:tptz="http://www.onvif.org/ver20/ptz/wsdl"
            xmlns:tt="http://www.onvif.org/ver10/schema">
  {wsse}
  <s:Body>
    {body_xml}
  </s:Body>
</s:Envelope>'''

    headers = {'Content-Type': 'application/soap+xml; charset=utf-8'}
    return requests.post(PTZ_ENDPOINT, data=soap, headers=headers, timeout=5)

def move(x, y, duration=1.8):
    """
    ContinuousMove requiring Timeout >= 3.6s as enforced by camera firmware
    """
    body = f'''
    <tptz:ContinuousMove>
      <tptz:ProfileToken>{PROFILE_TOKEN}</tptz:ProfileToken>
      <tptz:Velocity>
        <tt:PanTilt x="{x}" y="{y}" space="http://www.onvif.org/ver10/tptz/PanTiltSpaces/VelocityGenericSpace"/>
      </tptz:Velocity>
      <tptz:Timeout>PT4S</tptz:Timeout>
    </tptz:ContinuousMove>
    '''
    r = send_ptz_soap(body)
    if r.status_code == 200:
        time.sleep(duration)
        stop()
        return True
    else:
        print(f"Error ({r.status_code}): {r.text[:300]}")
        return False

def stop():
    body = f'''
    <tptz:Stop>
      <tptz:ProfileToken>{PROFILE_TOKEN}</tptz:ProfileToken>
      <tptz:PanTilt>true</tptz:PanTilt>
    </tptz:Stop>
    '''
    r = send_ptz_soap(body)
    return r.status_code == 200

if __name__ == "__main__":
    if len(sys.argv) < 2:
        print("Usage: python3 ptz_controller.py [left|right|up|down|stop]")
        sys.exit(1)

    cmd = sys.argv[1].lower()
    dur = float(sys.argv[2]) if len(sys.argv) > 2 else 1.8

    if cmd == "left":
        move(x=-1.0, y=0.0, duration=dur)
        print(f"Moved LEFT for {dur}s.")
    elif cmd == "right":
        move(x=1.0, y=0.0, duration=dur)
        print(f"Moved RIGHT for {dur}s.")
    elif cmd == "up":
        move(x=0.0, y=1.0, duration=dur)
        print(f"Moved UP for {dur}s.")
    elif cmd == "down":
        move(x=0.0, y=-1.0, duration=dur)
        print(f"Moved DOWN for {dur}s.")
    elif cmd == "stop":
        stop()
        print("STOP command sent.")
    else:
        print(f"Unknown command: {cmd}")
