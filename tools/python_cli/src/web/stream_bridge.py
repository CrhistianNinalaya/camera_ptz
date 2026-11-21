"""StreamBridge: Real-time RTSP to HTTP MJPEG and Audio bridge."""

import logging
import subprocess
from typing import Iterator, Optional

from src.config import CameraConfig

logger = logging.getLogger(__name__)


class StreamBridge:
    """Manages real-time transcoding of RTSP video and audio streams for web browsers."""

    def __init__(self, config: CameraConfig) -> None:
        self.config = config
        self._current_channel: str = "main"

    @property
    def current_channel(self) -> str:
        """Return the active streaming channel ('main' or 'sub')."""
        return self._current_channel

    def set_channel(self, channel: str) -> str:
        """Set the active streaming channel."""
        normalized = channel.strip().lower()
        if normalized in ("sub", "secondary", "substream", "low"):
            self._current_channel = "sub"
        else:
            self._current_channel = "main"
        logger.info("Streaming channel switched to: %s", self._current_channel)
        return self._current_channel

    def get_rtsp_url(self, channel: Optional[str] = None) -> str:
        """Resolve RTSP URL for requested channel or current channel."""
        target = channel if channel is not None else self._current_channel
        return self.config.get_rtsp_url(target)

    def iter_mjpeg(self, channel: Optional[str] = None) -> Iterator[bytes]:
        """Stream continuous multipart MJPEG frames from the RTSP stream."""
        rtsp_url = self.get_rtsp_url(channel)
        cmd = [
            "ffmpeg",
            "-loglevel", "error",
            "-rtsp_transport", "tcp",
            "-i", rtsp_url,
            "-f", "image2pipe",
            "-vcodec", "mjpeg",
            "-q:v", "4",
            "-r", "15",
            "-",
        ]

        proc = None
        try:
            logger.info("Starting MJPEG stream from RTSP URL: %s", rtsp_url)
            proc = subprocess.Popen(
                cmd,
                stdout=subprocess.PIPE,
                stderr=subprocess.DEVNULL,
                bufsize=10**6,
            )

            buffer = bytearray()
            while True:
                chunk = proc.stdout.read(4096)
                if not chunk:
                    break
                buffer.extend(chunk)

                # Search for JPEG Start of Image (SOI) and End of Image (EOI)
                while True:
                    start = buffer.find(b"\xff\xd8")
                    if start == -1:
                        # Keep only last byte in case marker was split
                        if len(buffer) > 0:
                            buffer = buffer[-1:]
                        break
                    end = buffer.find(b"\xff\xd9", start + 2)
                    if end == -1:
                        # Wait for remaining frame data
                        if start > 0:
                            buffer = buffer[start:]
                        break

                    # Extract complete JPEG frame
                    frame = bytes(buffer[start : end + 2])
                    buffer = buffer[end + 2 :]

                    yield (
                        b"--frame\r\n"
                        b"Content-Type: image/jpeg\r\n"
                        b"Content-Length: " + str(len(frame)).encode() + b"\r\n\r\n"
                        + frame
                        + b"\r\n"
                    )
        except GeneratorExit:
            logger.debug("MJPEG client disconnected.")
        except Exception as exc:
            logger.error("Error during MJPEG streaming: %s", exc)
        finally:
            if proc is not None:
                try:
                    proc.terminate()
                    proc.wait(timeout=1.0)
                except Exception:
                    proc.kill()
                    proc.wait()

    def iter_audio(self, channel: Optional[str] = None) -> Iterator[bytes]:
        """Stream live MP3 audio transcoded from RTSP PCM A-law audio."""
        rtsp_url = self.get_rtsp_url(channel)
        cmd = [
            "ffmpeg",
            "-loglevel", "error",
            "-rtsp_transport", "tcp",
            "-i", rtsp_url,
            "-vn",
            "-c:a", "libmp3lame",
            "-ar", "22050",
            "-ac", "1",
            "-b:a", "64k",
            "-f", "mp3",
            "-",
        ]

        proc = None
        try:
            logger.info("Starting live audio stream from RTSP URL: %s", rtsp_url)
            proc = subprocess.Popen(
                cmd,
                stdout=subprocess.PIPE,
                stderr=subprocess.DEVNULL,
                bufsize=64 * 1024,
            )

            while True:
                chunk = proc.stdout.read(4096)
                if not chunk:
                    break
                yield chunk
        except GeneratorExit:
            logger.debug("Audio client disconnected.")
        except Exception as exc:
            logger.error("Error during audio streaming: %s", exc)
        finally:
            if proc is not None:
                try:
                    proc.terminate()
                    proc.wait(timeout=1.0)
                except Exception:
                    proc.kill()
                    proc.wait()

    def capture_snapshot(self, channel: Optional[str] = None) -> bytes:
        """Capture a single high-quality JPEG frame from the camera."""
        rtsp_url = self.get_rtsp_url(channel)
        cmd = [
            "ffmpeg",
            "-y",
            "-loglevel", "error",
            "-rtsp_transport", "tcp",
            "-i", rtsp_url,
            "-vframes", "1",
            "-q:v", "2",
            "-f", "image2",
            "-",
        ]
        result = subprocess.run(
            cmd,
            stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL,
            timeout=10,
        )
        if result.returncode != 0 or len(result.stdout) == 0:
            raise RuntimeError(f"FFmpeg failed to capture snapshot (exit code {result.returncode})")
        return result.stdout
