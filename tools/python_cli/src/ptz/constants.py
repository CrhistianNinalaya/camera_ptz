"""Constants and enumerations for PTZ service."""

from enum import Enum


class SpeedMode(str, Enum):
    """Preset speed modes for PTZ movements."""

    GENTLE = "gentle"
    NORMAL = "normal"
    FAST = "fast"


class Direction(str, Enum):
    """PTZ movement directions."""

    UP = "up"
    DOWN = "down"
    LEFT = "left"
    RIGHT = "right"


SPEED_PRESETS: dict[SpeedMode, float] = {
    SpeedMode.GENTLE: 0.15,
    SpeedMode.NORMAL: 0.35,
    SpeedMode.FAST: 0.75,
}

DURATION_PRESETS: dict[SpeedMode, float] = {
    SpeedMode.GENTLE: 0.4,
    SpeedMode.NORMAL: 0.8,
    SpeedMode.FAST: 1.5,
}

DIRECTION_VECTORS: dict[Direction, tuple[float, float]] = {
    Direction.LEFT: (-1.0, 0.0),
    Direction.RIGHT: (1.0, 0.0),
    Direction.UP: (0.0, 1.0),
    Direction.DOWN: (0.0, -1.0),
}

# MANDATORY: Camera firmware ignores timeouts < 3.6 seconds!
ONVIF_TIMEOUT_XML = "PT4S"

# Auxiliary commands for camera illumination (IR lamp, White light/flash)
AUX_IRLAMP_ON = "tt:Irlamp|On"
AUX_IRLAMP_OFF = "tt:Irlamp|Off"
AUX_WLAMP_ON = "tt:Wlamp|On"
AUX_WLAMP_OFF = "tt:Wlamp|Off"
AUX_LIGHT_ON = "tt:Light|On"
AUX_LIGHT_OFF = "tt:Light|Off"

