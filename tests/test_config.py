"""Unit tests for configuration management in src.config."""

import pytest
from src.config import CameraConfig, load_config


def test_camera_config_defaults():
    """Verify default values when instantiating CameraConfig without arguments."""
    config = CameraConfig()
    assert config.camera_ip == "192.168.1.77"
    assert config.onvif_port == 8899
    assert config.rtsp_port == 554
    assert config.username == "admin"
    assert config.password == "admin123"
    assert config.rtsp_password == "123456"
    assert config.ptz_profile_token == "profile_0"
    assert config.default_speed == 0.2
    assert config.default_duration == 0.5


def test_properties_ptz_endpoint_and_rtsp_url():
    """Verify computed properties ptz_endpoint and rtsp_url."""
    config = CameraConfig(
        camera_ip="10.10.10.20",
        onvif_port=8080,
        rtsp_port=5544,
        username="operator",
        rtsp_password="stream_password",
    )
    assert config.ptz_endpoint == "http://10.10.10.20:8080/onvif/Ptz"
    assert config.rtsp_url == "rtsp://operator:stream_password@10.10.10.20:5544/live/ch0"
    assert config.rtsp_sub_url == "rtsp://operator:stream_password@10.10.10.20:5544/live/ch00_1"
    assert config.get_rtsp_url("main") == config.rtsp_url
    assert config.get_rtsp_url("sub") == config.rtsp_sub_url


def test_load_config_from_env_file(tmp_path):
    """Verify loading configuration from an explicit .env file path."""
    env_file = tmp_path / ".env.test"
    env_file.write_text(
        "CAMERA_IP=172.16.0.10\n"
        "CAMERA_ONVIF_PORT=9000\n"
        "CAMERA_RTSP_PORT=1554\n"
        "CAMERA_USER=custom_user\n"
        "CAMERA_PASS=custom_pass\n"
        "CAMERA_RTSP_PASS=custom_rtsp_pass\n"
        "PTZ_DEFAULT_SPEED=0.75\n"
        "PTZ_DEFAULT_DURATION=1.2\n"
        "PTZ_PROFILE_TOKEN=profile_hd\n"
    )

    config = load_config(env_path=str(env_file))
    assert config.camera_ip == "172.16.0.10"
    assert config.onvif_port == 9000
    assert config.rtsp_port == 1554
    assert config.username == "custom_user"
    assert config.password == "custom_pass"
    assert config.rtsp_password == "custom_rtsp_pass"
    assert config.default_speed == 0.75
    assert config.default_duration == 1.2
    assert config.ptz_profile_token == "profile_hd"
    assert config.ptz_endpoint == "http://172.16.0.10:9000/onvif/Ptz"
    assert config.rtsp_url == "rtsp://custom_user:custom_rtsp_pass@172.16.0.10:1554/live/ch0"


def test_load_config_with_env_overrides(monkeypatch, tmp_path):
    """Verify that environment variables override defaults."""
    empty_env = tmp_path / "empty.env"
    empty_env.write_text("")

    monkeypatch.setenv("CAMERA_IP", "192.168.100.5")
    monkeypatch.setenv("CAMERA_ONVIF_PORT", "8888")
    monkeypatch.setenv("CAMERA_RTSP_PORT", "5554")
    monkeypatch.setenv("CAMERA_USER", "admin_override")
    monkeypatch.setenv("CAMERA_PASS", "pass_override")
    monkeypatch.setenv("CAMERA_RTSP_PASS", "rtsp_override")
    monkeypatch.setenv("PTZ_DEFAULT_SPEED", "0.4")
    monkeypatch.setenv("PTZ_DEFAULT_DURATION", "0.8")
    monkeypatch.setenv("PTZ_PROFILE_TOKEN", "token_test")

    config = load_config(env_path=str(empty_env))
    assert config.camera_ip == "192.168.100.5"
    assert config.onvif_port == 8888
    assert config.rtsp_port == 5554
    assert config.username == "admin_override"
    assert config.password == "pass_override"
    assert config.rtsp_password == "rtsp_override"
    assert config.default_speed == 0.4
    assert config.default_duration == 0.8
    assert config.ptz_profile_token == "token_test"


def test_camera_config_from_dict():
    """Verify loading CameraConfig from an explicit dictionary."""
    data = {
        "camera_ip": "10.0.0.15",
        "onvif_port": 8800,
        "rtsp_port": 5540,
        "username": "dict_user",
        "password": "dict_pass",
        "rtsp_password": "dict_rtsp_pass",
        "ptz_profile_token": "token_dict",
        "default_speed": 0.35,
        "default_duration": 0.65,
    }
    config = CameraConfig.from_dict(data)
    assert config.camera_ip == "10.0.0.15"
    assert config.onvif_port == 8800
    assert config.rtsp_port == 5540
    assert config.username == "dict_user"
    assert config.password == "dict_pass"
    assert config.rtsp_password == "dict_rtsp_pass"
    assert config.ptz_profile_token == "token_dict"
    assert config.default_speed == 0.35
    assert config.default_duration == 0.65


def test_camera_config_from_dict_partial_defaults():
    """Verify from_dict applies defaults when fields are missing."""
    data = {"camera_ip": "192.168.1.99"}
    config = CameraConfig.from_dict(data)
    assert config.camera_ip == "192.168.1.99"
    assert config.onvif_port == 8899
    assert config.username == "admin"
