"""Configuration module for Camera PTZ controller."""

from dataclasses import dataclass
import os
from typing import Any, Dict, Optional
from dotenv import load_dotenv

DEFAULT_CAMERA_IP = "192.168.1.77"
DEFAULT_ONVIF_PORT = 8899
DEFAULT_RTSP_PORT = 554
DEFAULT_USERNAME = "admin"
DEFAULT_PASSWORD = "admin123"
DEFAULT_RTSP_PASSWORD = "123456"
DEFAULT_PTZ_PROFILE_TOKEN = "profile_0"
DEFAULT_SPEED = 0.2
DEFAULT_DURATION = 0.5


DEFAULT_WEB_PORT = 8000
DEFAULT_WEB_HOST = "0.0.0.0"


@dataclass
class CameraConfig:
    """Configuration settings for camera connection and PTZ control."""

    camera_ip: str = DEFAULT_CAMERA_IP
    onvif_port: int = DEFAULT_ONVIF_PORT
    rtsp_port: int = DEFAULT_RTSP_PORT
    username: str = DEFAULT_USERNAME
    password: str = DEFAULT_PASSWORD
    rtsp_password: str = DEFAULT_RTSP_PASSWORD
    ptz_profile_token: str = DEFAULT_PTZ_PROFILE_TOKEN
    default_speed: float = DEFAULT_SPEED
    default_duration: float = DEFAULT_DURATION
    web_port: int = DEFAULT_WEB_PORT
    web_host: str = DEFAULT_WEB_HOST

    @property
    def ptz_endpoint(self) -> str:
        """Return the ONVIF PTZ SOAP service URL."""
        return f"http://{self.camera_ip}:{self.onvif_port}/onvif/Ptz"

    @property
    def rtsp_url(self) -> str:
        """Return the RTSP stream URL (Main Stream: 2304x1296)."""
        return f"rtsp://{self.username}:{self.rtsp_password}@{self.camera_ip}:{self.rtsp_port}/live/ch0"

    @property
    def rtsp_sub_url(self) -> str:
        """Return the RTSP substream URL (Sub Stream: 640x360)."""
        return f"rtsp://{self.username}:{self.rtsp_password}@{self.camera_ip}:{self.rtsp_port}/live/ch00_1"

    def get_rtsp_url(self, channel: str = "main") -> str:
        """Return the RTSP URL for the specified channel ('main' or 'sub')."""
        if str(channel).strip().lower() in ("sub", "secondary", "substream", "low"):
            return self.rtsp_sub_url
        return self.rtsp_url

    @classmethod
    def from_dict(cls, data: Dict[str, Any]) -> "CameraConfig":
        """Create a CameraConfig instance from a dictionary of overrides."""
        return cls(
            camera_ip=str(data.get("camera_ip", DEFAULT_CAMERA_IP)),
            onvif_port=int(data.get("onvif_port", DEFAULT_ONVIF_PORT)),
            rtsp_port=int(data.get("rtsp_port", DEFAULT_RTSP_PORT)),
            username=str(data.get("username", DEFAULT_USERNAME)),
            password=str(data.get("password", DEFAULT_PASSWORD)),
            rtsp_password=str(data.get("rtsp_password", DEFAULT_RTSP_PASSWORD)),
            ptz_profile_token=str(data.get("ptz_profile_token", DEFAULT_PTZ_PROFILE_TOKEN)),
            default_speed=float(data.get("default_speed", DEFAULT_SPEED)),
            default_duration=float(data.get("default_duration", DEFAULT_DURATION)),
            web_port=int(data.get("web_port", DEFAULT_WEB_PORT)),
            web_host=str(data.get("web_host", DEFAULT_WEB_HOST)),
        )

    @classmethod
    def from_env(cls, env_path: Optional[str] = None) -> "CameraConfig":
        """Create a CameraConfig instance by loading from environment variables."""
        return load_config(env_path)


def load_config(env_path: Optional[str] = None) -> CameraConfig:
    """Load configuration from environment variables, optionally reading from an env file."""
    if env_path is not None:
        load_dotenv(dotenv_path=env_path, override=True)
    else:
        load_dotenv()

    return CameraConfig(
        camera_ip=os.getenv("CAMERA_IP", DEFAULT_CAMERA_IP),
        onvif_port=int(os.getenv("CAMERA_ONVIF_PORT", str(DEFAULT_ONVIF_PORT))),
        rtsp_port=int(os.getenv("CAMERA_RTSP_PORT", str(DEFAULT_RTSP_PORT))),
        username=os.getenv("CAMERA_USER", DEFAULT_USERNAME),
        password=os.getenv("CAMERA_PASS", DEFAULT_PASSWORD),
        rtsp_password=os.getenv("CAMERA_RTSP_PASS", DEFAULT_RTSP_PASSWORD),
        ptz_profile_token=os.getenv("PTZ_PROFILE_TOKEN", DEFAULT_PTZ_PROFILE_TOKEN),
        default_speed=float(os.getenv("PTZ_DEFAULT_SPEED", str(DEFAULT_SPEED))),
        default_duration=float(os.getenv("PTZ_DEFAULT_DURATION", str(DEFAULT_DURATION))),
        web_port=int(os.getenv("WEB_PORT", str(DEFAULT_WEB_PORT))),
        web_host=os.getenv("WEB_HOST", DEFAULT_WEB_HOST),
    )
