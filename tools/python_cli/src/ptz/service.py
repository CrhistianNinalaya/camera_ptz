"""PTZ Service for controlling camera pan/tilt/zoom with customizable speed profiles."""

import logging
import time
from typing import Any, Optional
import xml.etree.ElementTree as ET

from src.config import CameraConfig
from src.onvif import OnvifClient, OnvifError
from src.ptz.constants import (
    AUX_IRLAMP_OFF,
    AUX_IRLAMP_ON,
    AUX_WLAMP_OFF,
    AUX_WLAMP_ON,
    DIRECTION_VECTORS,
    DURATION_PRESETS,
    ONVIF_TIMEOUT_XML,
    SPEED_PRESETS,
    Direction,
    SpeedMode,
)


logger = logging.getLogger(__name__)


class PTZService:
    """Service to control PTZ operations with gentle movement profiles."""

    def __init__(self, client: OnvifClient, config: CameraConfig) -> None:
        self.client = client
        self.config = config
        self.last_auxiliary_confirmed: bool = True

    def _resolve_direction(self, direction: Direction | str) -> Direction:
        """Resolve a direction parameter to a Direction enum member."""
        if isinstance(direction, Direction):
            return direction
        if isinstance(direction, str):
            try:
                return Direction(direction.strip().lower())
            except ValueError:
                raise ValueError(
                    f"Invalid direction '{direction}'. Valid directions: {[d.value for d in Direction]}"
                )
        raise TypeError(f"direction must be a Direction or str, got {type(direction).__name__}")

    def _resolve_speed_mode(self, mode: SpeedMode | str) -> SpeedMode:
        """Resolve a mode parameter to a SpeedMode enum member."""
        if isinstance(mode, SpeedMode):
            return mode
        if isinstance(mode, str):
            try:
                return SpeedMode(mode.strip().lower())
            except ValueError:
                raise ValueError(
                    f"Invalid speed mode '{mode}'. Valid modes: {[m.value for m in SpeedMode]}"
                )
        raise TypeError(f"mode must be a SpeedMode or str, got {type(mode).__name__}")

    def move(
        self,
        direction: Direction | str,
        speed: float,
        duration: Optional[float] = None,
        auto_stop: bool = True,
    ) -> bool:
        """Send ContinuousMove command to camera with specified direction and speed.

        Args:
            direction: Direction enum or string ('up', 'down', 'left', 'right').
            speed: Velocity magnitude scaled between 0.0 and 1.0.
            duration: Movement duration in seconds before stopping. If auto_stop is True
                      and duration is None, defaults to config.default_duration.
            auto_stop: If True and duration > 0, sleep for duration then call stop().

        Returns:
            True on HTTP 200 (and successful stop if auto_stop), False on error.
        """
        dir_enum = self._resolve_direction(direction)
        clamped_speed = max(0.0, min(1.0, float(speed)))

        vx_base, vy_base = DIRECTION_VECTORS[dir_enum]
        vx = round(vx_base * clamped_speed, 4)
        vy = round(vy_base * clamped_speed, 4)

        if auto_stop and duration is None:
            duration = self.config.default_duration

        body = (
            f"<tptz:ContinuousMove>\n"
            f"  <tptz:ProfileToken>{self.config.ptz_profile_token}</tptz:ProfileToken>\n"
            f"  <tptz:Velocity>\n"
            f'    <tt:PanTilt x="{vx}" y="{vy}" space="http://www.onvif.org/ver10/tptz/PanTiltSpaces/VelocityGenericSpace"/>\n'
            f"  </tptz:Velocity>\n"
            f"  <tt:Timeout>{ONVIF_TIMEOUT_XML}</tt:Timeout>\n"
            f"</tptz:ContinuousMove>"
        )

        try:
            resp = self.client.send_soap(self.config.ptz_endpoint, body_xml=body)
        except OnvifError as exc:
            logger.error("ONVIF error sending ContinuousMove: %s", exc)
            return False
        except Exception as exc:
            logger.error("Unexpected error sending ContinuousMove: %s", exc)
            return False

        if resp.status_code != 200:
            logger.error("ContinuousMove failed with status %d: %s", resp.status_code, resp.text)
            return False

        if auto_stop and duration is not None and duration > 0:
            time.sleep(duration)
            return self.stop()

        return True

    def move_step(
        self,
        direction: Direction | str,
        mode: SpeedMode | str = SpeedMode.GENTLE,
    ) -> bool:
        """Perform a single step movement using preset speed and duration.

        Args:
            direction: Direction enum or string ('up', 'down', 'left', 'right').
            mode: SpeedMode enum or string ('gentle', 'normal', 'fast'). Defaults to GENTLE.

        Returns:
            True on success, False on error.
        """
        mode_enum = self._resolve_speed_mode(mode)
        speed = SPEED_PRESETS[mode_enum]
        duration = DURATION_PRESETS[mode_enum]
        return self.move(direction=direction, speed=speed, duration=duration, auto_stop=True)

    def stop(self) -> bool:
        """Send Stop command to halt pan/tilt movement.

        Returns:
            True if camera returned HTTP 200, False otherwise.
        """
        body = (
            f"<tptz:Stop>\n"
            f"  <tptz:ProfileToken>{self.config.ptz_profile_token}</tptz:ProfileToken>\n"
            f"  <tptz:PanTilt>true</tptz:PanTilt>\n"
            f"</tptz:Stop>"
        )

        try:
            resp = self.client.send_soap(self.config.ptz_endpoint, body_xml=body)
            if resp.status_code == 200:
                return True
            logger.error("Stop command failed with status %d: %s", resp.status_code, resp.text)
            return False
        except OnvifError as exc:
            logger.error("ONVIF error sending Stop: %s", exc)
            return False
        except Exception as exc:
            logger.error("Unexpected error sending Stop: %s", exc)
            return False

    def get_status(self) -> dict[str, Any]:
        """Query PTZ status and parse pan/tilt moving state.

        Returns:
            dict containing at least {"pan_tilt_status": "IDLE"|"MOVING"|"UNKNOWN", "raw_xml": str}
        """
        body = (
            f"<tptz:GetStatus>\n"
            f"  <tptz:ProfileToken>{self.config.ptz_profile_token}</tptz:ProfileToken>\n"
            f"</tptz:GetStatus>"
        )

        try:
            resp = self.client.send_soap(self.config.ptz_endpoint, body_xml=body)
            if resp.status_code == 200:
                return self._parse_status_response(resp.text)
            logger.error("GetStatus failed with status %d: %s", resp.status_code, resp.text)
            return {"pan_tilt_status": "UNKNOWN", "raw_xml": resp.text}
        except OnvifError as exc:
            logger.error("ONVIF error getting status: %s", exc)
            return {"pan_tilt_status": "UNKNOWN", "raw_xml": str(exc)}
        except Exception as exc:
            logger.error("Unexpected error getting status: %s", exc)
            return {"pan_tilt_status": "UNKNOWN", "raw_xml": str(exc)}

    @staticmethod
    def _parse_status_response(xml_text: str) -> dict[str, Any]:
        """Parse GetStatus XML response into a structured dict."""
        status = "UNKNOWN"
        try:
            root = ET.fromstring(xml_text)
            # Find MoveStatus -> PanTilt
            for elem in root.iter():
                if elem.tag.endswith("MoveStatus"):
                    for child in elem:
                        if child.tag.endswith("PanTilt") and child.text:
                            status = child.text.strip().upper()
                            break
            # Fallback if MoveStatus was not explicitly nested
            if status == "UNKNOWN":
                for elem in root.iter():
                    if elem.tag.endswith("PanTilt") and elem.text and elem.text.strip().upper() in ("IDLE", "MOVING"):
                        status = elem.text.strip().upper()
                        break
        except Exception as exc:
            logger.warning("Error parsing GetStatus XML response: %s", exc)

        return {
            "pan_tilt_status": status,
            "raw_xml": xml_text,
        }

    def send_auxiliary(self, command: str) -> bool:
        """Send SendAuxiliaryCommand to camera (e.g. to toggle IR or white lights).

        Args:
            command: Auxiliary string, e.g. 'tt:Irlamp|On', 'tt:Irlamp|Off', 'tt:Wlamp|On', 'tt:Wlamp|Off'.

        Returns:
            True on HTTP 200, False on error.
        """
        body = (
            f"<tptz:SendAuxiliaryCommand>\n"
            f"  <tptz:ProfileToken>{self.config.ptz_profile_token}</tptz:ProfileToken>\n"
            f"  <tptz:AuxiliaryData>{command.strip()}</tptz:AuxiliaryData>\n"
            f"</tptz:SendAuxiliaryCommand>"
        )
        try:
            resp = self.client.send_soap(self.config.ptz_endpoint, body_xml=body)
            if resp.status_code == 200:
                resp_text = resp.text if hasattr(resp, "text") and resp.text else ""
                has_empty_response = (
                    "<tptz:AuxiliaryResponse></tptz:AuxiliaryResponse>" in resp_text
                    or "<AuxiliaryResponse></AuxiliaryResponse>" in resp_text
                    or "<tptz:AuxiliaryResponse/>" in resp_text
                    or "<AuxiliaryResponse/>" in resp_text
                )
                self.last_auxiliary_confirmed = not has_empty_response
                if has_empty_response:
                    logger.warning(
                        "Camera returned an empty AuxiliaryResponse stub: hardware LED is not controlled via ONVIF "
                        "or is locked by the ambient light sensor (LDR)."
                    )
                else:
                    self.last_auxiliary_confirmed = True
                return True
            logger.error("SendAuxiliaryCommand failed with status %d: %s", resp.status_code, resp.text)
            return False
        except OnvifError as exc:
            logger.error("ONVIF error sending SendAuxiliaryCommand: %s", exc)
            return False
        except Exception as exc:
            logger.error("Unexpected error sending SendAuxiliaryCommand: %s", exc)
            return False

    def set_light(self, state: bool, light_type: str = "all") -> bool:
        """Turn camera flash/light on or off.

        Args:
            state: True to turn on, False to turn off.
            light_type: 'white' for white LED/flash, 'ir' for infrared, 'all' for both.

        Returns:
            True if command succeeded.
        """
        mode = light_type.strip().lower()
        if mode == "white":
            cmd = AUX_WLAMP_ON if state else AUX_WLAMP_OFF
            return self.send_auxiliary(cmd)
        elif mode == "ir":
            cmd = AUX_IRLAMP_ON if state else AUX_IRLAMP_OFF
            return self.send_auxiliary(cmd)
        else:
            success_w = self.send_auxiliary(AUX_WLAMP_ON if state else AUX_WLAMP_OFF)
            success_ir = self.send_auxiliary(AUX_IRLAMP_ON if state else AUX_IRLAMP_OFF)
            return success_w or success_ir

