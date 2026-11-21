import sys
import time
from onvif import ONVIFCamera

WSDL_DIR = '/home/crhis/.gemini/antigravity/scratch/camera_ptz/venv/lib/python3.14/site-packages/wsdl'
CAMERA_IP = '192.168.1.77'
CAMERA_PORT = 8899
USER = 'admin'
PASS = '123456'

print(f"Connecting to ONVIF camera at {CAMERA_IP}:{CAMERA_PORT}...")
try:
    cam = ONVIFCamera(CAMERA_IP, CAMERA_PORT, USER, PASS, WSDL_DIR)
    
    # 1. Device Info
    resp = cam.devicemgmt.GetDeviceInformation()
    print("\n--- Device Information ---")
    print(f"Manufacturer: {resp.Manufacturer}")
    print(f"Model: {resp.Model}")
    print(f"FirmwareVersion: {resp.FirmwareVersion}")
    print(f"SerialNumber: {resp.SerialNumber}")
    print(f"HardwareId: {resp.HardwareId}")

    # 2. Media Service & Profiles
    media = cam.create_media_service()
    profiles = media.GetProfiles()
    print(f"\nFound {len(profiles)} media profile(s).")
    for i, profile in enumerate(profiles):
        print(f"Profile {i}: {profile.Name} (Token: {profile.token})")
        if hasattr(profile, 'PTZConfiguration') and profile.PTZConfiguration:
            print(f"  -> PTZ Supported on profile: {profile.PTZConfiguration.Name}")

    # 3. PTZ Service
    try:
        ptz = cam.create_ptz_service()
        print("\n[SUCCESS] PTZ Service is AVAILABLE!")
        
        # Test moving
        profile_token = profiles[0].token
        print(f"\nTesting PTZ with profile token: {profile_token}")
        
        status = ptz.GetStatus({'ProfileToken': profile_token})
        print(f"Current PTZ Status Position: {status.Position if hasattr(status, 'Position') else 'N/A'}")

    except Exception as e:
        print(f"\n[INFO] PTZ service probe error: {e}")

except Exception as e:
    print(f"\n[ERROR] Connection failed: {e}")
    sys.exit(1)
