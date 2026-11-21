"""CLI argument parser for Camera PTZ."""

import argparse


def build_cli_parser() -> argparse.ArgumentParser:
    """Build and return the argument parser for the PTZ camera CLI."""
    parser = argparse.ArgumentParser(
        prog="camera_ptz",
        description="Controlador ONVIF PTZ para cámaras IP de seguridad.",
    )
    parser.add_argument(
        "--env-file",
        dest="env_file",
        default=None,
        help="Ruta a un archivo .env personalizado.",
    )

    subparsers = parser.add_subparsers(
        dest="command",
        title="Comandos",
        description="Comandos disponibles para controlar la cámara",
    )

    # 1. interactive
    subparsers.add_parser(
        "interactive",
        help="Iniciar controlador interactivo en tiempo real por teclado (WASD / Flechas / Modos 1, 2, 3).",
    )

    # 2. move
    move_parser = subparsers.add_parser(
        "move",
        help="Mover la cámara en una dirección específica.",
    )
    move_parser.add_argument(
        "direction",
        choices=["up", "down", "left", "right"],
        help="Dirección del movimiento: up, down, left, right.",
    )
    move_parser.add_argument(
        "--speed",
        "-s",
        dest="speed",
        default=None,
        help="Velocidad: 'gentle', 'normal', 'fast' o valor decimal entre 0.0 y 1.0 (ej: 0.25).",
    )
    move_parser.add_argument(
        "--duration",
        "-d",
        dest="duration",
        type=float,
        default=None,
        help="Duración del pulso en segundos (ej: 0.5). Si se omite, usa el preset correspondiente.",
    )

    # 3. stop
    subparsers.add_parser(
        "stop",
        help="Detener inmediatamente cualquier movimiento activo de la cámara.",
    )

    # 4. status
    subparsers.add_parser(
        "status",
        help="Consultar el estado del motor PTZ (IDLE / MOVING).",
    )

    # 5. info
    info_parser = subparsers.add_parser(
        "info",
        help="Mostrar configuración de red, endpoints ONVIF y URL RTSP para reproducir en VLC.",
    )
    info_parser.add_argument(
        "--plain",
        "--show-passwords",
        dest="show_passwords",
        action="store_true",
        help="Mostrar las credenciales y la URL RTSP en texto plano.",
    )

    # 6. light
    light_parser = subparsers.add_parser(
        "light",
        help="Encender o apagar el flash / luz de la cámara.",
    )
    light_parser.add_argument(
        "action",
        choices=["on", "off"],
        help="Acción: on (encender) u off (apagar).",
    )
    light_parser.add_argument(
        "--type",
        "-t",
        dest="light_type",
        choices=["all", "white", "ir"],
        default="all",
        help="Tipo de iluminación: all (ambas), white (foco/flash blanco), ir (infrarrojo). Por defecto: all.",
    )

    # 7. aux
    aux_parser = subparsers.add_parser(
        "aux",
        help="Enviar un comando auxiliar ONVIF directo (ej: tt:Irlamp|On).",
    )
    aux_parser.add_argument(
        "aux_command",
        help="Comando ONVIF auxiliar en texto plano.",
    )

    return parser

