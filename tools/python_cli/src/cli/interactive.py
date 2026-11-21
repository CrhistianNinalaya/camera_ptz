"""Interactive real-time PTZ controller for terminal navigation."""

import select
import sys
import termios
import tty
from typing import Callable, Optional

from src.ptz import Direction, PTZService, SpeedMode


def print_banner(current_mode: SpeedMode) -> None:
    """Print the interactive controller dashboard banner."""
    print("=" * 65)
    print("       CONTROLADOR INTERACTIVO PTZ - CÁMARA ONVIF")
    print("=" * 65)
    print(" Presets de Velocidad:")
    gentle_tag = " <-- [ACTIVO]" if current_mode == SpeedMode.GENTLE else ""
    normal_tag = " <-- [ACTIVO]" if current_mode == SpeedMode.NORMAL else ""
    fast_tag = " <-- [ACTIVO]" if current_mode == SpeedMode.FAST else ""
    print(f"   [1] GENTLE (Suave / Micro-pasos: vel=0.15, dur=0.4s){gentle_tag}")
    print(f"   [2] NORMAL (Normal: vel=0.35, dur=0.8s){normal_tag}")
    print(f"   [3] FAST   (Rápido: vel=0.75, dur=1.5s){fast_tag}")
    print()
    print(" Teclas de Movimiento:")
    print("   [W] o [↑] Flecha Arriba    : Mover ARRIBA")
    print("   [S] o [↓] Flecha Abajo     : Mover ABAJO")
    print("   [A] o [←] Flecha Izquierda : Mover IZQUIERDA")
    print("   [D] o [→] Flecha Derecha   : Mover DERECHA")
    print("   [Espacio]                  : Detener motor (STOP)")
    print("   [F] o [f]                  : Alternar Flash / Luz (ON/OFF; sujeto a sensor LDR)")
    print("   [Q] o [Ctrl+C]             : Salir")
    print("=" * 65)

    print(f" Modo actual: [{current_mode.value.upper()}] | Presiona una tecla para operar...")
    print()


def _get_char(fd: Optional[int] = None) -> str:
    """Read a single character or escape sequence from stdin."""
    if fd is None:
        fd = sys.stdin.fileno()
    old_settings = termios.tcgetattr(fd)
    try:
        tty.setraw(fd)
        ch = sys.stdin.read(1)
        if ch == "\x1b":
            r, _, _ = select.select([sys.stdin], [], [], 0.05)
            if r:
                ch += sys.stdin.read(1)
                r2, _, _ = select.select([sys.stdin], [], [], 0.05)
                if r2:
                    ch += sys.stdin.read(1)
        return ch
    finally:
        termios.tcsetattr(fd, termios.TCSADRAIN, old_settings)


def run_interactive_cli(
    service: PTZService,
    get_key_fn: Optional[Callable[[], str]] = None,
) -> None:
    """Run real-time interactive PTZ control loop using keyboard input.

    Reads single keystrokes on Linux using tty and termios.
    ALWAYS restores terminal mode in finally: termios.tcsetattr(fd, termios.TCSADRAIN, old_settings).
    """
    fd: Optional[int] = None
    old_settings = None

    if sys.stdin.isatty():
        try:
            fd = sys.stdin.fileno()
            old_settings = termios.tcgetattr(fd)
        except Exception:
            fd = None
            old_settings = None

    current_speed = SpeedMode.GENTLE
    light_state = False
    print_banner(current_speed)

    UP_KEYS = ("w", "W", "\x1b[A", "\x1bOA")
    DOWN_KEYS = ("s", "S", "\x1b[B", "\x1bOB")
    LEFT_KEYS = ("a", "A", "\x1b[D", "\x1bOD")
    RIGHT_KEYS = ("d", "D", "\x1b[C", "\x1bOC")

    try:
        while True:
            if get_key_fn is not None:
                key = get_key_fn()
            else:
                key = _get_char(fd)

            if not key:
                break

            if key in ("q", "Q", "\x03"):
                print("\n\nSaliendo del controlador interactivo...")
                break
            elif key == "1":
                current_speed = SpeedMode.GENTLE
                print(f"\r[MODO] Velocidad cambiada a GENTLE (0.15x)                             ", flush=True)
            elif key == "2":
                current_speed = SpeedMode.NORMAL
                print(f"\r[MODO] Velocidad cambiada a NORMAL (0.35x)                             ", flush=True)
            elif key == "3":
                current_speed = SpeedMode.FAST
                print(f"\r[MODO] Velocidad cambiada a FAST (0.75x)                               ", flush=True)
            elif key in ("f", "F"):
                light_state = not light_state
                ok = service.set_light(state=light_state, light_type="all")
                status = "OK" if ok else "ERROR"
                desc = "ENCENDIDO" if light_state else "APAGADO"
                msg = f"\r[{status}] Orden de luz: {desc}"
                if not getattr(service, "last_auxiliary_confirmed", True):
                    msg += " (⚠️ hardware gobernado por sensor LDR)"
                print(f"{msg:<80}", flush=True)
            elif key in UP_KEYS:

                print(f"\r↑ Moviendo ARRIBA [{current_speed.value.upper()}]...", end="", flush=True)
                ok = service.move_step(Direction.UP, current_speed)
                status = "OK" if ok else "ERROR"
                print(f"\r[{status}] Movimiento ARRIBA finalizado. [{current_speed.value.upper()}]        ", end="", flush=True)
            elif key in DOWN_KEYS:
                print(f"\r↓ Moviendo ABAJO [{current_speed.value.upper()}]...", end="", flush=True)
                ok = service.move_step(Direction.DOWN, current_speed)
                status = "OK" if ok else "ERROR"
                print(f"\r[{status}] Movimiento ABAJO finalizado. [{current_speed.value.upper()}]         ", end="", flush=True)
            elif key in LEFT_KEYS:
                print(f"\r← Moviendo IZQUIERDA [{current_speed.value.upper()}]...", end="", flush=True)
                ok = service.move_step(Direction.LEFT, current_speed)
                status = "OK" if ok else "ERROR"
                print(f"\r[{status}] Movimiento IZQUIERDA finalizado. [{current_speed.value.upper()}]     ", end="", flush=True)
            elif key in RIGHT_KEYS:
                print(f"\r→ Moviendo DERECHA [{current_speed.value.upper()}]...", end="", flush=True)
                ok = service.move_step(Direction.RIGHT, current_speed)
                status = "OK" if ok else "ERROR"
                print(f"\r[{status}] Movimiento DERECHA finalizado. [{current_speed.value.upper()}]       ", end="", flush=True)
            elif key == " ":
                print("\r⏹ Deteniendo motor (STOP)...", end="", flush=True)
                ok = service.stop()
                status = "OK" if ok else "ERROR"
                print(f"\r[{status}] Motor detenido.                                                    ", end="", flush=True)
    except KeyboardInterrupt:
        print("\n\nSaliendo del controlador interactivo...")
    finally:
        if fd is not None and old_settings is not None:
            termios.tcsetattr(fd, termios.TCSADRAIN, old_settings)
