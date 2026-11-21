"""Unit tests for PTZ domain service with gentle speed profiles and presets."""

from unittest.mock import MagicMock, call, patch
import xml.etree.ElementTree as ET

import pytest

from src.config import CameraConfig
from src.onvif import OnvifClient, OnvifError, OnvifNetworkError
from src.ptz import (
    DIRECTION_VECTORS,
    DURATION_PRESETS,
    ONVIF_TIMEOUT_XML,
    SPEED_PRESETS,
    Direction,
    PTZService,
    SpeedMode,
)


@pytest.fixture
def camera_config() -> CameraConfig:
    """Fixture providing a default CameraConfig for testing."""
    return CameraConfig(
        camera_ip="192.168.1.77",
        onvif_port=8899,
        username="admin",
        password="password123",
        ptz_profile_token="profile_0",
        default_speed=0.2,
        default_duration=0.5,
    )


@pytest.fixture
def mock_client(camera_config: CameraConfig) -> MagicMock:
    """Fixture providing a mocked OnvifClient."""
    client = MagicMock(spec=OnvifClient)
    client.config = camera_config
    return client


@pytest.fixture
def ptz_service(mock_client: MagicMock, camera_config: CameraConfig) -> PTZService:
    """Fixture providing a PTZService wired with mock_client and camera_config."""
    return PTZService(client=mock_client, config=camera_config)


def test_continuous_move_payload_structure(ptz_service: PTZService, mock_client: MagicMock):
    """Verify that ContinuousMove sends proper SOAP payload with token, pan/tilt, and PT4S timeout."""
    mock_resp = MagicMock()
    mock_resp.status_code = 200
    mock_resp.text = "<tptz:ContinuousMoveResponse/>"
    mock_client.send_soap.return_value = mock_resp

    success = ptz_service.move(Direction.RIGHT, speed=0.5, auto_stop=False)

    assert success is True
    assert mock_client.send_soap.call_count == 1
    call_args, call_kwargs = mock_client.send_soap.call_args
    body_xml = call_kwargs.get("body_xml") or call_args[1]

    # Verify required elements are present
    assert "ContinuousMove" in body_xml
    assert "ProfileToken" in body_xml
    assert "profile_0" in body_xml
    assert "PanTilt" in body_xml
    assert "PT4S" in body_xml
    assert ONVIF_TIMEOUT_XML in body_xml


def test_speed_scaling_gentle(ptz_service: PTZService, mock_client: MagicMock):
    """Verify gentle mode scales velocity to 0.15 and sets 0.4s duration."""
    mock_resp = MagicMock()
    mock_resp.status_code = 200
    mock_resp.text = "<tptz:ContinuousMoveResponse/>"
    mock_client.send_soap.return_value = mock_resp

    with patch("time.sleep") as mock_sleep:
        success = ptz_service.move_step(Direction.RIGHT, SpeedMode.GENTLE)

        assert success is True
        # Verify preset values
        assert SPEED_PRESETS[SpeedMode.GENTLE] == 0.15
        assert DURATION_PRESETS[SpeedMode.GENTLE] == 0.4

        # ContinuousMove called first, Stop called second
        assert mock_client.send_soap.call_count == 2
        first_call = mock_client.send_soap.call_args_list[0]
        body_xml = first_call.kwargs.get("body_xml") or first_call.args[1]

        # Velocity in XML must have x="0.15" and y="0.0"
        assert 'x="0.15"' in body_xml
        assert 'y="0.0"' in body_xml

        # Sleep duration must match GENTLE preset
        mock_sleep.assert_called_once_with(0.4)


def test_direction_vectors(ptz_service: PTZService, mock_client: MagicMock):
    """Verify all directions (LEFT, RIGHT, UP, DOWN) produce correct vector velocities."""
    mock_resp = MagicMock()
    mock_resp.status_code = 200
    mock_resp.text = "<tptz:ContinuousMoveResponse/>"
    mock_client.send_soap.return_value = mock_resp

    # Check constant definition vectors
    assert DIRECTION_VECTORS[Direction.LEFT] == (-1.0, 0.0)
    assert DIRECTION_VECTORS[Direction.RIGHT] == (1.0, 0.0)
    assert DIRECTION_VECTORS[Direction.UP] == (0.0, 1.0)
    assert DIRECTION_VECTORS[Direction.DOWN] == (0.0, -1.0)

    test_cases = [
        (Direction.LEFT, 'x="-0.5"', 'y="0.0"'),
        (Direction.RIGHT, 'x="0.5"', 'y="0.0"'),
        (Direction.UP, 'x="0.0"', 'y="0.5"'),
        (Direction.DOWN, 'x="0.0"', 'y="-0.5"'),
        # String representations
        ("left", 'x="-0.5"', 'y="0.0"'),
        ("RIGHT", 'x="0.5"', 'y="0.0"'),
        ("up", 'x="0.0"', 'y="0.5"'),
        ("DOWN", 'x="0.0"', 'y="-0.5"'),
    ]

    for direction_val, expected_x, expected_y in test_cases:
        mock_client.send_soap.reset_mock()
        success = ptz_service.move(direction_val, speed=0.5, auto_stop=False)
        assert success is True

        body_xml = mock_client.send_soap.call_args.kwargs.get("body_xml") or mock_client.send_soap.call_args.args[1]
        assert expected_x in body_xml
        assert expected_y in body_xml


def test_stop_payload_structure(ptz_service: PTZService, mock_client: MagicMock):
    """Verify stop() sends proper Stop SOAP payload with ProfileToken and PanTilt=true."""
    mock_resp = MagicMock()
    mock_resp.status_code = 200
    mock_resp.text = "<tptz:StopResponse/>"
    mock_client.send_soap.return_value = mock_resp

    success = ptz_service.stop()

    assert success is True
    assert mock_client.send_soap.call_count == 1
    body_xml = mock_client.send_soap.call_args.kwargs.get("body_xml") or mock_client.send_soap.call_args.args[1]

    assert "<tptz:Stop>" in body_xml
    assert "<tptz:ProfileToken>profile_0</tptz:ProfileToken>" in body_xml
    assert "<tptz:PanTilt>true</tptz:PanTilt>" in body_xml


def test_auto_stop_behavior(ptz_service: PTZService, mock_client: MagicMock):
    """Verify that auto_stop sleeps for duration and dispatches stop() command."""
    mock_resp = MagicMock()
    mock_resp.status_code = 200
    mock_resp.text = "<Response/>"
    mock_client.send_soap.return_value = mock_resp

    with patch("time.sleep") as mock_sleep:
        success = ptz_service.move(Direction.UP, speed=0.3, duration=0.6, auto_stop=True)
        assert success is True
        mock_sleep.assert_called_once_with(0.6)
        assert mock_client.send_soap.call_count == 2

        # When auto_stop is False, sleep and stop() must not be called
        mock_sleep.reset_mock()
        mock_client.send_soap.reset_mock()
        success_manual = ptz_service.move(Direction.UP, speed=0.3, duration=0.6, auto_stop=False)
        assert success_manual is True
        assert mock_sleep.call_count == 0
        assert mock_client.send_soap.call_count == 1


def test_get_status_parsing(ptz_service: PTZService, mock_client: MagicMock):
    """Verify GetStatus parses response XML for IDLE and MOVING states."""
    # Test IDLE state
    idle_xml = (
        '<s:Envelope xmlns:s="http://www.w3.org/2003/05/soap-envelope"\n'
        '            xmlns:tptz="http://www.onvif.org/ver20/ptz/wsdl"\n'
        '            xmlns:tt="http://www.onvif.org/ver10/schema">\n'
        '  <s:Body>\n'
        '    <tptz:GetStatusResponse>\n'
        '      <tptz:PTZStatus>\n'
        '        <tt:MoveStatus>\n'
        '          <tt:PanTilt>IDLE</tt:PanTilt>\n'
        '        </tt:MoveStatus>\n'
        '      </tptz:PTZStatus>\n'
        '    </tptz:GetStatusResponse>\n'
        '  </s:Body>\n'
        '</s:Envelope>'
    )
    mock_resp = MagicMock()
    mock_resp.status_code = 200
    mock_resp.text = idle_xml
    mock_client.send_soap.return_value = mock_resp

    status = ptz_service.get_status()
    assert status["pan_tilt_status"] == "IDLE"
    assert status["raw_xml"] == idle_xml

    # Test MOVING state
    moving_xml = idle_xml.replace("<tt:PanTilt>IDLE</tt:PanTilt>", "<tt:PanTilt>MOVING</tt:PanTilt>")
    mock_resp.text = moving_xml
    status_moving = ptz_service.get_status()
    assert status_moving["pan_tilt_status"] == "MOVING"
    assert status_moving["raw_xml"] == moving_xml


def test_speed_modes_presets(ptz_service: PTZService, mock_client: MagicMock):
    """Verify NORMAL and FAST speed presets scale velocity and sleep accordingly."""
    mock_resp = MagicMock()
    mock_resp.status_code = 200
    mock_resp.text = "<Response/>"
    mock_client.send_soap.return_value = mock_resp

    with patch("time.sleep") as mock_sleep:
        # NORMAL mode
        ptz_service.move_step(Direction.DOWN, SpeedMode.NORMAL)
        assert mock_sleep.call_args == call(0.8)
        first_call = mock_client.send_soap.call_args_list[0]
        body = first_call.kwargs.get("body_xml") or first_call.args[1]
        assert 'y="-0.35"' in body

        # FAST mode
        mock_sleep.reset_mock()
        mock_client.send_soap.reset_mock()
        ptz_service.move_step(Direction.LEFT, SpeedMode.FAST)
        assert mock_sleep.call_args == call(1.5)
        first_call = mock_client.send_soap.call_args_list[0]
        body = first_call.kwargs.get("body_xml") or first_call.args[1]
        assert 'x="-0.75"' in body


def test_speed_clamping(ptz_service: PTZService, mock_client: MagicMock):
    """Verify velocity magnitude is clamped between 0.0 and 1.0."""
    mock_resp = MagicMock()
    mock_resp.status_code = 200
    mock_resp.text = "<Response/>"
    mock_client.send_soap.return_value = mock_resp

    # Over-speed: speed=2.5 clamped to 1.0
    ptz_service.move(Direction.RIGHT, speed=2.5, auto_stop=False)
    body = mock_client.send_soap.call_args.kwargs.get("body_xml") or mock_client.send_soap.call_args.args[1]
    assert 'x="1.0"' in body

    # Negative speed: clamped to 0.0
    mock_client.send_soap.reset_mock()
    ptz_service.move(Direction.RIGHT, speed=-0.5, auto_stop=False)
    body = mock_client.send_soap.call_args.kwargs.get("body_xml") or mock_client.send_soap.call_args.args[1]
    assert 'x="0.0"' in body


def test_invalid_direction_raises_value_error(ptz_service: PTZService):
    """Verify invalid direction string raises ValueError."""
    with pytest.raises(ValueError) as exc:
        ptz_service.move("diagonal", speed=0.5)
    assert "Invalid direction" in str(exc.value)


def test_invalid_speed_mode_raises_value_error(ptz_service: PTZService):
    """Verify invalid speed mode string raises ValueError."""
    with pytest.raises(ValueError) as exc:
        ptz_service.move_step(Direction.UP, "hyper_speed")
    assert "Invalid speed mode" in str(exc.value)


def test_onvif_error_handling(ptz_service: PTZService, mock_client: MagicMock):
    """Verify that OnvifError exceptions are caught and handled returning False or fallback dict."""
    mock_client.send_soap.side_effect = OnvifNetworkError("Network unreachable")

    # move returns False
    assert ptz_service.move(Direction.UP, speed=0.2) is False

    # stop returns False
    assert ptz_service.stop() is False

    # get_status returns fallback dict
    status = ptz_service.get_status()
    assert status["pan_tilt_status"] == "UNKNOWN"
    assert "Network unreachable" in status["raw_xml"]


def test_send_auxiliary_command(ptz_service: PTZService, mock_client: MagicMock):
    """Verify SendAuxiliaryCommand payload structure and token."""
    mock_resp = MagicMock()
    mock_resp.status_code = 200
    mock_client.send_soap.return_value = mock_resp

    success = ptz_service.send_auxiliary("tt:Irlamp|On")
    assert success is True
    assert mock_client.send_soap.call_count == 1
    call_kwargs = mock_client.send_soap.call_args.kwargs
    body = call_kwargs.get("body_xml") or mock_client.send_soap.call_args.args[1]
    assert "<tptz:SendAuxiliaryCommand>" in body
    assert "<tptz:AuxiliaryData>tt:Irlamp|On</tptz:AuxiliaryData>" in body
    assert f"<tptz:ProfileToken>{ptz_service.config.ptz_profile_token}</tptz:ProfileToken>" in body


def test_set_light_modes(ptz_service: PTZService, mock_client: MagicMock):
    """Verify set_light sends correct commands for white, ir, and all."""
    mock_resp = MagicMock()
    mock_resp.status_code = 200
    mock_client.send_soap.return_value = mock_resp

    # White light ON
    assert ptz_service.set_light(state=True, light_type="white") is True
    body = mock_client.send_soap.call_args.kwargs.get("body_xml")
    assert "<tptz:AuxiliaryData>tt:Wlamp|On</tptz:AuxiliaryData>" in body

    # IR light OFF
    assert ptz_service.set_light(state=False, light_type="ir") is True
    body = mock_client.send_soap.call_args.kwargs.get("body_xml")
    assert "<tptz:AuxiliaryData>tt:Irlamp|Off</tptz:AuxiliaryData>" in body

    # All lights ON (sends both Wlamp and Irlamp)
    mock_client.send_soap.reset_mock()
    assert ptz_service.set_light(state=True, light_type="all") is True
    assert mock_client.send_soap.call_count == 2


def test_auxiliary_response_stub_detection(ptz_service: PTZService, mock_client: MagicMock):
    """Verify that empty AuxiliaryResponse stubs set last_auxiliary_confirmed to False."""
    mock_resp = MagicMock()
    mock_resp.status_code = 200
    mock_resp.text = "<tptz:SendAuxiliaryCommandResponse><tptz:AuxiliaryResponse></tptz:AuxiliaryResponse></tptz:SendAuxiliaryCommandResponse>"
    mock_client.send_soap.return_value = mock_resp

    success = ptz_service.send_auxiliary("tt:Wlamp|On")
    assert success is True
    assert ptz_service.last_auxiliary_confirmed is False

    # Populated response sets it back to True
    mock_resp.text = "<tptz:SendAuxiliaryCommandResponse><tptz:AuxiliaryResponse>tt:Wlamp|On</tptz:AuxiliaryResponse></tptz:SendAuxiliaryCommandResponse>"
    success = ptz_service.send_auxiliary("tt:Wlamp|On")
    assert success is True
    assert ptz_service.last_auxiliary_confirmed is True


