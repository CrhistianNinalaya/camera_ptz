#!/usr/bin/env python3
import sys
import tty
import termios
from ptz_controller import move, stop

def get_char():
    fd = sys.stdin.fileno()
    old_settings = termios.tcgetattr(fd)
    try:
        tty.setraw(sys.stdin.fileno())
        ch = sys.stdin.read(1)
        if ch == '\x1b':
            ch2 = sys.stdin.read(1)
            ch3 = sys.stdin.read(1)
            ch = ch + ch2 + ch3
    finally:
        termios.tcsetattr(fd, termios.TCSADRAIN, old_settings)
    return ch

def main():
    print("=" * 55)
    print("   CONTROLADOR EN TIEMPO REAL DE LA CAMARA JOOAN (PTZ)")
    print("=" * 55)
    print("Presiona una tecla para mover el motor:")
    print("   [W] o [↑] Flecha arriba   : Mover ARRIBA")
    print("   [S] o [↓] Flecha abajo    : Mover ABAJO")
    print("   [A] o [←] Flecha izquierda: Mover IZQUIERDA")
    print("   [D] o [→] Flecha derecha  : Mover DERECHA")
    print("   [Espacio]                 : Detener (STOP)")
    print("   [Q]                       : Salir")
    print("=" * 55)

    while True:
        key = get_char()
        if key in ('w', 'W', '\x1b[A'):
            print("\r↑ Moviendo ARRIBA...", end="", flush=True)
            move(x=0.0, y=1.0, duration=1.5)
            print("\rListo.                      ", end="", flush=True)
        elif key in ('s', 'S', '\x1b[B'):
            print("\r↓ Moviendo ABAJO...", end="", flush=True)
            move(x=0.0, y=-1.0, duration=1.5)
            print("\rListo.                      ", end="", flush=True)
        elif key in ('a', 'A', '\x1b[D'):
            print("\r← Moviendo IZQUIERDA...", end="", flush=True)
            move(x=-1.0, y=0.0, duration=1.5)
            print("\rListo.                      ", end="", flush=True)
        elif key in ('d', 'D', '\x1b[C'):
            print("\r→ Moviendo DERECHA...", end="", flush=True)
            move(x=1.0, y=0.0, duration=1.5)
            print("\rListo.                      ", end="", flush=True)
        elif key == ' ':
            print("\r⏹ DETENIENDO...", end="", flush=True)
            stop()
        elif key in ('q', 'Q', '\x03'):
            print("\nSaliendo del controlador...")
            break

if __name__ == "__main__":
    main()
