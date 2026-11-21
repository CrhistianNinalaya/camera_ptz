#!/usr/bin/env python3
"""Unified CLI entry point for Camera PTZ controller."""

import sys
from typing import List, Optional

from src.cli import build_cli_parser, run_interactive_cli
from src.config import CameraConfig, load_config
from src.onvif import OnvifClient
from src.ptz import (
    DURATION_PRESETS,
    SPEED_PRESETS,
    Direction,
    PTZService,
    SpeedMode,
)


def _mask_password(pwd: str) -> str:
    """Mask password string for safe display."""
    if not pwd:
        return ""
    if len(pwd) <= 2:
        return "***"
    return pwd[0] + "*" * (len(pwd) - 2) + pwd[-1]


def _handle_move(
    ptz: PTZService,
    config: CameraConfig,
    direction: str,
    speed_arg: Optional[str],
    duration_arg: Optional[float],
) -> int:
    """Handle the 'move' CLI command."""
    dir_str = direction.lower()
    try:
        dir_enum = Direction(dir_str)
    except ValueError:
        print(f"[ERROR] Dirección inválida '{direction}'. Opciones: up, down, left, right.", file=sys.stderr)
        return 1

    speed_mode_enum: Optional[SpeedMode] = None
    numeric_speed: Optional[float] = None

    if speed_arg is not None:
        try:
            speed_mode_enum = SpeedMode(speed_arg.lower())
        except ValueError:
            try:
                numeric_speed = float(speed_arg)
            except ValueError:
                print(
                    f"[ERROR] Velocidad inválida '{speed_arg}'. Use gentle, normal, fast o un decimal (0.0 - 1.0).",
                    file=sys.stderr,
                )
                return 1

    # If speed is preset and no explicit duration was provided, use move_step preset
    if speed_mode_enum is not None and duration_arg is None:
        ok = ptz.move_step(dir_enum, speed_mode_enum)
        preset_speed = SPEED_PRESETS[speed_mode_enum]
        preset_dur = DURATION_PRESETS[speed_mode_enum]
        if ok:
            print(f"[OK] Movimiento '{dir_enum.value}' completado con preset '{speed_mode_enum.value}' (vel={preset_speed}, dur={preset_dur}s).")
            return 0
        else:
            print(f"[ERROR] Falló el movimiento '{dir_enum.value}'.", file=sys.stderr)
            return 1

    # If neither speed nor duration is specified, default to gentle step
    if speed_arg is None and duration_arg is None:
        ok = ptz.move_step(dir_enum, SpeedMode.GENTLE)
        if ok:
            print(
                f"[OK] Movimiento '{dir_enum.value}' completado con preset 'gentle' "
                f"(vel={SPEED_PRESETS[SpeedMode.GENTLE]}, dur={DURATION_PRESETS[SpeedMode.GENTLE]}s)."
            )
            return 0
        else:
            print(f"[ERROR] Falló el movimiento '{dir_enum.value}'.", file=sys.stderr)
            return 1

    # Explicit numeric speed or preset with custom duration
    effective_speed = numeric_speed if numeric_speed is not None else SPEED_PRESETS[speed_mode_enum]  # type: ignore[index]
    effective_duration = duration_arg if duration_arg is not None else config.default_duration

    ok = ptz.move(direction=dir_enum, speed=effective_speed, duration=effective_duration, auto_stop=True)
    if ok:
        print(f"[OK] Movimiento '{dir_enum.value}' completado (vel={effective_speed}, dur={effective_duration}s).")
        return 0
    else:
        print(f"[ERROR] Falló el movimiento '{dir_enum.value}'.", file=sys.stderr)
        return 1


def _handle_stop(ptz: PTZService) -> int:
    """Handle the 'stop' CLI command."""
    ok = ptz.stop()
    if ok:
        print("[OK] Comando de parada (STOP) ejecutado correctamente.")
        return 0
    else:
        print("[ERROR] No se pudo enviar el comando STOP a la cámara.", file=sys.stderr)
        return 1


def _handle_status(ptz: PTZService, config: CameraConfig) -> int:
    """Handle the 'status' CLI command."""
    status_info = ptz.get_status()
    pt_status = status_info.get("pan_tilt_status", "UNKNOWN")
    print("=" * 50)
    print("           ESTADO PTZ DE LA CÁMARA")
    print("=" * 50)
    print(f" Estado Pan/Tilt  : {pt_status}")
    print(f" Perfil ONVIF     : {config.ptz_profile_token}")
    print(f" Endpoint SOAP    : {config.ptz_endpoint}")
    print("=" * 50)
    return 0


def _handle_info(config: CameraConfig, show_passwords: bool) -> int:
    """Handle the 'info' CLI command."""
    onvif_pwd = config.password if show_passwords else _mask_password(config.password)
    rtsp_pwd = config.rtsp_password if show_passwords else _mask_password(config.rtsp_password)

    rtsp_url = (
        config.rtsp_url
        if show_passwords
        else f"rtsp://{config.username}:{rtsp_pwd}@{config.camera_ip}:{config.rtsp_port}/live/ch0"
    )

    print("=" * 65)
    print("             INFORMACIÓN DE LA CÁMARA Y STREAMING")
    print("=" * 65)
    print(f" IP de la Cámara       : {config.camera_ip}")
    print(f" Puerto ONVIF          : {config.onvif_port}")
    print(f" Puerto RTSP           : {config.rtsp_port}")
    print(f" Perfil PTZ            : {config.ptz_profile_token}")
    print(f" Usuario               : {config.username}")
    print(f" Contraseña ONVIF      : {onvif_pwd}")
    print(f" Contraseña RTSP       : {rtsp_pwd}")
    print(f" Endpoint SOAP PTZ     : {config.ptz_endpoint}")
    print("-" * 65)
    print(" URL del Stream RTSP:")
    print(f"   {rtsp_url}")
    print()
    print(" Comando para reproducir en VLC:")
    print(f"   vlc \"{rtsp_url}\"")
    if not show_passwords:
        print()
        print(" [TIP] Usa 'python main.py info --plain' para mostrar contraseñas completas.")
    print("=" * 65)
    return 0


def _handle_light(ptz: PTZService, action: str, light_type: str) -> int:
    """Handle the 'light' CLI command."""
    state = action.lower() == "on"
    ok = ptz.set_light(state=state, light_type=light_type)
    action_desc = "ENCENDIDO" if state else "APAGADO"
    if ok:
        print(f"[OK] Orden de luz ({light_type}) enviada a la cámara: {action_desc}.")
        if not getattr(ptz, "last_auxiliary_confirmed", True):
            print("  ⚠️  NOTA DE HARDWARE (Cámara Jooan/NVT):")
            print("      La cámara devolvió una respuesta vacía (<AuxiliaryResponse/>).")
            print("      En este modelo, el encendido físico de los LEDs está controlado por")
            print("      la fotorresistencia frontal (sensor LDR) y bloqueado en habitaciones con luz.")
            print("      Para verificar los LEDs físicos (infrarrojos), cubre el frontal durante 3 segundos.")
        return 0
    else:
        print(f"[ERROR] No se pudo cambiar el estado de la luz a {action_desc}.", file=sys.stderr)
        return 1


def _handle_aux(ptz: PTZService, aux_command: str) -> int:
    """Handle raw 'aux' command."""
    ok = ptz.send_auxiliary(aux_command)
    if ok:
        print(f"[OK] Comando auxiliar '{aux_command}' enviado.")
        if not getattr(ptz, "last_auxiliary_confirmed", True):
            print("  ⚠️  ADVERTENCIA: La cámara devolvió una respuesta vacía (<AuxiliaryResponse/>).")
            print("      Es posible que el firmware no tenga conectado este comando al hardware.")
        return 0
    else:
        print(f"[ERROR] Falló el envío del comando auxiliar '{aux_command}'.", file=sys.stderr)
        return 1


def main(argv: Optional[List[str]] = None) -> int:
    """Main CLI entry point."""
    parser = build_cli_parser()

    if argv is None:
        argv = sys.argv[1:]

    # Default behavior when run with no arguments: displays --help
    if len(argv) == 0:
        parser.print_help()
        return 0

    args = parser.parse_args(argv)

    if args.command is None:
        parser.print_help()
        return 0

    config = load_config(args.env_file)
    client = OnvifClient(config)
    ptz = PTZService(client, config)

    if args.command == "interactive":
        run_interactive_cli(ptz)
        return 0
    elif args.command == "move":
        return _handle_move(ptz, config, args.direction, args.speed, args.duration)
    elif args.command == "stop":
        return _handle_stop(ptz)
    elif args.command == "status":
        return _handle_status(ptz, config)
    elif args.command == "info":
        return _handle_info(config, args.show_passwords)
    elif args.command == "light":
        return _handle_light(ptz, args.action, args.light_type)
    elif args.command == "aux":
        return _handle_aux(ptz, args.aux_command)
    else:
        parser.print_help()
        return 0



if __name__ == "__main__":
    sys.exit(main())
