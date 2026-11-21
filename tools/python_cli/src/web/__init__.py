"""Web package for Camera PTZ control and live streaming."""

from src.web.app import create_app, run_web_server

__all__ = ["create_app", "run_web_server"]
