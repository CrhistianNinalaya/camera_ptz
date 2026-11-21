"""API and streaming routes for the web controller."""

import logging
from typing import Optional
from fastapi import APIRouter, HTTPException, Query, Response
from fastapi.responses import FileResponse, StreamingResponse
from pydantic import BaseModel

from src.config import CameraConfig
from src.ptz import PTZService
from src.web.stream_bridge import StreamBridge

logger = logging.getLogger(__name__)


class MoveRequest(BaseModel):
    direction: str
    speed: str = "gentle"


class ChannelRequest(BaseModel):
    channel: str


def register_routes(
    router: APIRouter,
    config: CameraConfig,
    ptz: PTZService,
    bridge: StreamBridge,
    static_dir: str,
) -> None:
    """Register all web routes onto the provided APIRouter."""

    @router.get("/", include_in_schema=False)
    async def serve_index():
        """Serve the main web dashboard HTML page."""
        index_file = f"{static_dir}/index.html"
        return FileResponse(index_file)

    @router.get("/api/stream")
    def stream_video(channel: Optional[str] = Query(None, description="Channel: 'main' or 'sub'")):
        """Stream real-time MJPEG video from the camera."""
        target_ch = channel or bridge.current_channel
        return StreamingResponse(
            bridge.iter_mjpeg(target_ch),
            media_type="multipart/x-mixed-replace; boundary=frame",
        )

    @router.get("/api/audio")
    def stream_audio(channel: Optional[str] = Query(None, description="Channel: 'main' or 'sub'")):
        """Stream real-time MP3 audio from the camera's microphone."""
        target_ch = channel or bridge.current_channel
        return StreamingResponse(
            bridge.iter_audio(target_ch),
            media_type="audio/mpeg",
        )

    @router.get("/api/stream/channel")
    def get_current_channel():
        """Get the active streaming channel name."""
        return {
            "channel": bridge.current_channel,
            "rtsp_url": bridge.get_rtsp_url(),
        }

    @router.post("/api/stream/switch")
    def switch_channel(req: ChannelRequest):
        """Switch the active streaming channel between 'main' and 'sub'."""
        new_ch = bridge.set_channel(req.channel)
        return {
            "status": "ok",
            "channel": new_ch,
            "rtsp_url": bridge.get_rtsp_url(),
        }

    @router.post("/api/ptz/move")
    def ptz_move(req: MoveRequest):
        """Move the camera in the given direction with specified speed."""
        try:
            ok = ptz.move_step(direction=req.direction, mode=req.speed)
            if ok:
                return {"status": "ok", "direction": req.direction, "speed": req.speed}
            raise HTTPException(status_code=502, detail="Camera rejected movement order")
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc))
        except Exception as exc:
            logger.error("Error executing PTZ move: %s", exc)
            raise HTTPException(status_code=500, detail=str(exc))

    @router.post("/api/ptz/stop")
    def ptz_stop():
        """Stop any active PTZ motor movement."""
        try:
            ok = ptz.stop()
            if ok:
                return {"status": "ok", "action": "stopped"}
            raise HTTPException(status_code=502, detail="Camera rejected stop order")
        except Exception as exc:
            logger.error("Error executing PTZ stop: %s", exc)
            raise HTTPException(status_code=500, detail=str(exc))

    @router.get("/api/ptz/status")
    def ptz_status():
        """Query camera PTZ motor status."""
        try:
            status = ptz.get_status()
            return status
        except Exception as exc:
            logger.error("Error getting PTZ status: %s", exc)
            raise HTTPException(status_code=500, detail=str(exc))

    @router.get("/api/snapshot")
    def get_snapshot(channel: Optional[str] = Query(None)):
        """Capture and download a full-resolution JPEG snapshot."""
        try:
            target_ch = channel or bridge.current_channel
            jpeg_bytes = bridge.capture_snapshot(target_ch)
            return Response(
                content=jpeg_bytes,
                media_type="image/jpeg",
                headers={"Content-Disposition": "inline; filename=snapshot.jpg"},
            )
        except Exception as exc:
            logger.error("Error capturing snapshot: %s", exc)
            raise HTTPException(status_code=500, detail=str(exc))

    @router.get("/api/info")
    def get_info():
        """Return camera and streaming metadata."""
        return {
            "camera_ip": config.camera_ip,
            "onvif_port": config.onvif_port,
            "rtsp_port": config.rtsp_port,
            "active_channel": bridge.current_channel,
            "main_stream": {
                "resolution": "2304x1296 (3MP)",
                "fps": 15,
                "url": config.rtsp_url,
            },
            "sub_stream": {
                "resolution": "640x360 (nHD)",
                "fps": 15,
                "url": config.rtsp_sub_url,
            },
        }
