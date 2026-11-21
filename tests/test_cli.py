"""Unit tests for Camera PTZ CLI and interactive controller."""

import sys
from unittest.mock import MagicMock, call, patch
import pytest

from main import main
from src.cli.interactive import _get_char, print_banner, run_interactive_cli
from src.cli.parser import build_cli_parser
from src.config import CameraConfig
from src.ptz import Direction, PTZService, SpeedMode


# -----------------------------------------------------------------------------
# Parser Tests
# -----------------------------------------------------------------------------

def test_build_cli_parser_structure():
    """Verify CLI parser has the expected commands and descriptions."""
    parser = build_cli_parser()
    assert parser.prog == "camera_ptz"
    # Subcommands
    assert "interactive" in parser._subparsers._group_actions[0].choices
    assert "move" in parser._subparsers._group_actions[0].choices
    assert "stop" in parser._subparsers._group_actions[0].choices
    assert "status" in parser._subparsers._group_actions[0].choices
    assert "info" in parser._subparsers._group_actions[0].choices


def test_parser_interactive():
    """Verify parsing interactive command."""
    parser = build_cli_parser()
    args = parser.parse_args(["interactive"])
    assert args.command == "interactive"


def test_parser_move_valid_options():
    """Verify parsing move command with various valid options."""
    parser = build_cli_parser()

    # Minimal move
    args = parser.parse_args(["move", "up"])
    assert args.command == "move"
    assert args.direction == "up"
    assert args.speed is None
    assert args.duration is None

    # Full move with presets
    args = parser.parse_args(["move", "down", "--speed", "fast", "--duration", "2.0"])
    assert args.direction == "down"
    assert args.speed == "fast"
    assert args.duration == 2.0

    # Short options
    args = parser.parse_args(["move", "left", "-s", "0.25", "-d", "0.6"])
    assert args.direction == "left"
    assert args.speed == "0.25"
    assert args.duration == 0.6


def test_parser_move_invalid_direction():
    """Verify parser rejects invalid direction choice."""
    parser = build_cli_parser()
    with pytest.raises(SystemExit):
        parser.parse_args(["move", "diagonal"])


def test_parser_stop():
    """Verify parsing stop command."""
    parser = build_cli_parser()
    args = parser.parse_args(["stop"])
    assert args.command == "stop"


def test_parser_status():
    """Verify parsing status command."""
    parser = build_cli_parser()
    args = parser.parse_args(["status"])
    assert args.command == "status"


def test_parser_info():
    """Verify parsing info command and flags."""
    parser = build_cli_parser()
    args = parser.parse_args(["info"])
    assert args.command == "info"
    assert args.show_passwords is False

    args_plain = parser.parse_args(["info", "--plain"])
    assert args_plain.show_passwords is True

    args_show = parser.parse_args(["info", "--show-passwords"])
    assert args_show.show_passwords is True


# -----------------------------------------------------------------------------
# main() Dispatch Tests
# -----------------------------------------------------------------------------

def test_main_no_args_displays_help(capsys):
    """Running main with no args displays help and exits 0."""
    code = main([])
    assert code == 0
    captured = capsys.readouterr()
    assert "usage:" in captured.out.lower() or "camera_ptz" in captured.out


@patch("main.run_interactive_cli")
@patch("main.PTZService")
@patch("main.OnvifClient")
@patch("main.load_config")
def test_main_interactive_dispatch(mock_load, mock_client_cls, mock_ptz_cls, mock_interactive):
    """Verify main dispatches to run_interactive_cli for 'interactive' command."""
    mock_config = CameraConfig()
    mock_load.return_value = mock_config
    mock_ptz = MagicMock()
    mock_ptz_cls.return_value = mock_ptz

    code = main(["interactive"])
    assert code == 0
    mock_interactive.assert_called_once_with(mock_ptz)


@patch("main.PTZService")
@patch("main.OnvifClient")
@patch("main.load_config")
def test_main_move_default_gentle_step(mock_load, mock_client_cls, mock_ptz_cls):
    """Running move without speed/duration uses move_step with GENTLE."""
    mock_ptz = MagicMock()
    mock_ptz.move_step.return_value = True
    mock_ptz_cls.return_value = mock_ptz

    code = main(["move", "up"])
    assert code == 0
    mock_ptz.move_step.assert_called_once_with(Direction.UP, SpeedMode.GENTLE)


@patch("main.PTZService")
@patch("main.OnvifClient")
@patch("main.load_config")
def test_main_move_preset_step(mock_load, mock_client_cls, mock_ptz_cls):
    """Running move with speed=normal and no duration uses move_step(NORMAL)."""
    mock_ptz = MagicMock()
    mock_ptz.move_step.return_value = True
    mock_ptz_cls.return_value = mock_ptz

    code = main(["move", "left", "--speed", "normal"])
    assert code == 0
    mock_ptz.move_step.assert_called_once_with(Direction.LEFT, SpeedMode.NORMAL)


@patch("main.PTZService")
@patch("main.OnvifClient")
@patch("main.load_config")
def test_main_move_custom_speed_duration(mock_load, mock_client_cls, mock_ptz_cls):
    """Running move with explicit numeric speed and duration uses ptz.move()."""
    mock_ptz = MagicMock()
    mock_ptz.move.return_value = True
    mock_ptz_cls.return_value = mock_ptz

    code = main(["move", "right", "--speed", "0.45", "--duration", "1.2"])
    assert code == 0
    mock_ptz.move.assert_called_once_with(direction=Direction.RIGHT, speed=0.45, duration=1.2, auto_stop=True)


@patch("main.PTZService")
@patch("main.OnvifClient")
@patch("main.load_config")
def test_main_move_invalid_speed_returns_1(mock_load, mock_client_cls, mock_ptz_cls, capsys):
    """Invalid speed string returns exit code 1."""
    code = main(["move", "down", "--speed", "ultra_hyper"])
    assert code == 1
    err = capsys.readouterr().err
    assert "Velocidad inválida" in err


@patch("main.PTZService")
@patch("main.OnvifClient")
@patch("main.load_config")
def test_main_move_failure_returns_1(mock_load, mock_client_cls, mock_ptz_cls):
    """When move fails, main returns exit code 1."""
    mock_ptz = MagicMock()
    mock_ptz.move_step.return_value = False
    mock_ptz_cls.return_value = mock_ptz

    code = main(["move", "left"])
    assert code == 1


@patch("main.PTZService")
@patch("main.OnvifClient")
@patch("main.load_config")
def test_main_stop_command(mock_load, mock_client_cls, mock_ptz_cls):
    """Verify stop command dispatches to ptz.stop()."""
    mock_ptz = MagicMock()
    mock_ptz.stop.return_value = True
    mock_ptz_cls.return_value = mock_ptz

    assert main(["stop"]) == 0
    mock_ptz.stop.assert_called_once()

    # Failure case
    mock_ptz.stop.return_value = False
    assert main(["stop"]) == 1


@patch("main.PTZService")
@patch("main.OnvifClient")
@patch("main.load_config")
def test_main_status_command(mock_load, mock_client_cls, mock_ptz_cls, capsys):
    """Verify status command prints parsed status."""
    mock_load.return_value = CameraConfig()
    mock_ptz = MagicMock()
    mock_ptz.get_status.return_value = {"pan_tilt_status": "IDLE"}
    mock_ptz_cls.return_value = mock_ptz

    code = main(["status"])
    assert code == 0
    captured = capsys.readouterr().out
    assert "IDLE" in captured
    assert "profile_0" in captured


@patch("main.PTZService")
@patch("main.OnvifClient")
@patch("main.load_config")
def test_main_info_command_masked_and_plain(mock_load, mock_client_cls, mock_ptz_cls, capsys):
    """Verify info command displays masked info by default and plain with --plain."""
    mock_config = CameraConfig(
        camera_ip="192.168.1.77",
        username="admin",
        password="camera_secret_pwd",
        rtsp_password="rtsp_secret_pwd",
    )
    mock_load.return_value = mock_config

    # Masked output
    code = main(["info"])
    assert code == 0
    out_masked = capsys.readouterr().out
    assert "camera_secret_pwd" not in out_masked
    assert "rtsp_secret_pwd" not in out_masked
    assert "192.168.1.77" in out_masked

    # Plain output
    code = main(["info", "--plain"])
    assert code == 0
    out_plain = capsys.readouterr().out
    assert "camera_secret_pwd" in out_plain
    assert "rtsp_secret_pwd" in out_plain


# -----------------------------------------------------------------------------
# Interactive CLI Tests
# -----------------------------------------------------------------------------

def test_interactive_banner(capsys):
    """Test print_banner renders properly with active mode."""
    print_banner(SpeedMode.GENTLE)
    out = capsys.readouterr().out
    assert "GENTLE" in out
    assert "[ACTIVO]" in out


def test_interactive_wasd_movement():
    """Verify WASD keys trigger corresponding move_step directions."""
    mock_service = MagicMock()
    mock_service.move_step.return_value = True

    # Keystrokes: w, s, a, d, q
    inputs = iter(["w", "s", "a", "d", "q"])

    run_interactive_cli(mock_service, get_key_fn=lambda: next(inputs))

    expected_calls = [
        call(Direction.UP, SpeedMode.GENTLE),
        call(Direction.DOWN, SpeedMode.GENTLE),
        call(Direction.LEFT, SpeedMode.GENTLE),
        call(Direction.RIGHT, SpeedMode.GENTLE),
    ]
    assert mock_service.move_step.call_args_list == expected_calls


def test_interactive_arrow_keys():
    """Verify ANSI escape arrow keys trigger movement directions."""
    mock_service = MagicMock()
    mock_service.move_step.return_value = True

    # Arrow keys: Up (\x1b[A), Down (\x1b[B), Left (\x1b[D), Right (\x1b[C), Q
    inputs = iter(["\x1b[A", "\x1b[B", "\x1b[D", "\x1b[C", "Q"])

    run_interactive_cli(mock_service, get_key_fn=lambda: next(inputs))

    expected_calls = [
        call(Direction.UP, SpeedMode.GENTLE),
        call(Direction.DOWN, SpeedMode.GENTLE),
        call(Direction.LEFT, SpeedMode.GENTLE),
        call(Direction.RIGHT, SpeedMode.GENTLE),
    ]
    assert mock_service.move_step.call_args_list == expected_calls


def test_interactive_speed_switching():
    """Verify keys 1, 2, 3 change active SpeedMode."""
    mock_service = MagicMock()
    mock_service.move_step.return_value = True

    # Sequence: 2 (switch to normal), w, 3 (switch to fast), s, 1 (switch to gentle), a, q
    inputs = iter(["2", "w", "3", "s", "1", "a", "q"])

    run_interactive_cli(mock_service, get_key_fn=lambda: next(inputs))

    expected_calls = [
        call(Direction.UP, SpeedMode.NORMAL),
        call(Direction.DOWN, SpeedMode.FAST),
        call(Direction.LEFT, SpeedMode.GENTLE),
    ]
    assert mock_service.move_step.call_args_list == expected_calls


def test_interactive_stop_key():
    """Verify Space key triggers service.stop()."""
    mock_service = MagicMock()
    mock_service.stop.return_value = True

    inputs = iter([" ", "q"])
    run_interactive_cli(mock_service, get_key_fn=lambda: next(inputs))

    mock_service.stop.assert_called_once()


def test_interactive_exit_keys():
    """Verify 'q', 'Q', and Ctrl+C ('\x03') exit cleanly."""
    mock_service = MagicMock()

    for exit_key in ["q", "Q", "\x03"]:
        inputs = iter([exit_key])
        run_interactive_cli(mock_service, get_key_fn=lambda: next(inputs))


def test_interactive_keyboard_interrupt_handled(capsys):
    """Verify KeyboardInterrupt exception is caught and exited gracefully."""
    mock_service = MagicMock()

    def raise_kb():
        raise KeyboardInterrupt()

    run_interactive_cli(mock_service, get_key_fn=raise_kb)
    out = capsys.readouterr().out
    assert "Saliendo" in out


@patch("src.cli.interactive.sys.stdin.isatty", return_value=True)
@patch("src.cli.interactive.sys.stdin.fileno", return_value=0)
@patch("src.cli.interactive.termios.tcgetattr", return_value=[0, 1, 2, 3, 4, 5, [6]])
@patch("src.cli.interactive.termios.tcsetattr")
def test_interactive_restores_terminal_mode(mock_tcsetattr, mock_tcgetattr, mock_fileno, mock_isatty):
    """Verify terminal settings are ALWAYS restored in finally block."""
    mock_service = MagicMock()

    def blow_up():
        raise RuntimeError("Something failed")

    with pytest.raises(RuntimeError):
        run_interactive_cli(mock_service, get_key_fn=blow_up)

    # In finally, tcsetattr must have been called with the old_settings
    mock_tcsetattr.assert_called_once()


@patch("src.cli.interactive.sys.stdin.fileno", return_value=0)
@patch("src.cli.interactive.termios.tcgetattr", return_value=[0, 1, 2, 3, 4, 5, [6]])
@patch("src.cli.interactive.termios.tcsetattr")
@patch("src.cli.interactive.tty.setraw")
@patch("src.cli.interactive.sys.stdin.read", side_effect=["\x1b", "[", "A"])
@patch("src.cli.interactive.select.select", return_value=([0], [], []))
def test_get_char_arrow_sequence(mock_select, mock_read, mock_setraw, mock_tcsetattr, mock_tcgetattr, mock_fileno):
    """Verify _get_char reads multi-byte escape sequence and restores terminal."""
    ch = _get_char(0)
    assert ch == "\x1b[A"
    mock_setraw.assert_called_once_with(0)
    mock_tcsetattr.assert_called_once()


@patch("main.load_config")
@patch("main.PTZService")
def test_main_light_command_dispatch(mock_ptz_cls, mock_load, capsys):
    """Test 'light on' and 'light off' CLI dispatch."""
    mock_service = MagicMock()
    mock_service.set_light.return_value = True
    mock_ptz_cls.return_value = mock_service

    code = main(["light", "on", "--type", "white"])
    assert code == 0
    mock_service.set_light.assert_called_once_with(state=True, light_type="white")

    mock_service.set_light.reset_mock()
    code = main(["light", "off"])
    assert code == 0
    mock_service.set_light.assert_called_once_with(state=False, light_type="all")


@patch("main.load_config")
@patch("main.PTZService")
def test_main_aux_command_dispatch(mock_ptz_cls, mock_load, capsys):
    """Test 'aux <command>' CLI dispatch."""
    mock_service = MagicMock()
    mock_service.send_auxiliary.return_value = True
    mock_ptz_cls.return_value = mock_service

    code = main(["aux", "tt:Irlamp|On"])
    assert code == 0
    mock_service.send_auxiliary.assert_called_once_with("tt:Irlamp|On")


def test_interactive_light_toggle():
    """Test 'f' key toggles light in interactive CLI."""
    mock_service = MagicMock()
    mock_service.set_light.return_value = True

    keys = iter(["f", "f", "q"])
    run_interactive_cli(mock_service, get_key_fn=lambda: next(keys))

    # Should have called set_light(state=True) then set_light(state=False)
    assert mock_service.set_light.call_count == 2
    mock_service.set_light.assert_has_calls([
        call(state=True, light_type="all"),
        call(state=False, light_type="all"),
    ])

