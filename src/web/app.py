"""FastAPI application factory and server runner for camera web control."""

import os
from typing import Optional
from fastapi import APIRouter, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from src.config import CameraConfig, load_config
from src.onvif import OnvifClient
from src.ptz import PTZService
from src.web.routes import register_routes
from src.web.stream_bridge import StreamBridge


def create_app(
    config: Optional[CameraConfig] = None,
    ptz: Optional[PTZService] = None,
    bridge: Optional[StreamBridge] = None,
) -> FastAPI:
    """Create and configure the FastAPI web application."""
    if config is None:
        config = load_config()

    if ptz is None:
        client = OnvifClient(config)
        ptz = PTZService(client=client, config=config)

    if bridge is None:
        bridge = StreamBridge(config=config)

    app = FastAPI(
        title="Camera PTZ & Streaming Web Dashboard",
        description="Panel de control en navegador para cámara IP ONVIF con transmisión en vivo y conmutación de flujos.",
        version="1.0.0",
    )

    # Enable CORS for local development/testing
    app.add_middleware(
        CORSMiddleware,
        allow_origins=["*"],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    static_dir = os.path.join(os.path.dirname(__file__), "static")
    os.makedirs(static_dir, exist_ok=True)

    router = APIRouter()
    register_routes(
        router=router,
        config=config,
        ptz=ptz,
        bridge=bridge,
        static_dir=static_dir,
    )
    app.include_router(router)

    # Mount static assets
    app.mount("/static", StaticFiles(directory=static_dir), name="static")

    # Store references in app.state
    app.state.config = config
    app.state.ptz = ptz
    app.state.bridge = bridge

    return app


def run_web_server(
    config: Optional[CameraConfig] = None,
    host: Optional[str] = None,
    port: Optional[int] = None,
) -> None:
    """Run Uvicorn ASGI server with the FastAPI application."""
    import uvicorn

    if config is None:
        config = load_config()

    bind_host = host or config.web_host
    bind_port = port or config.web_port

    app = create_app(config=config)
    print("=" * 65)
    print("        INICIANDO SERVIDOR WEB DE CONTROL PTZ Y STREAMING")
    print("=" * 65)
    print(f" URL Local        : http://localhost:{bind_port}")
    print(f" Acceso en Red    : http://{config.camera_ip.rsplit('.', 1)[0]}.X:{bind_port}")
    print(f" Flujo Principal  : {config.rtsp_url}")
    print(f" Flujo Secundario : {config.rtsp_sub_url}")
    print("=" * 65)
    print(" Presiona Ctrl+C para detener el servidor.\n")

    uvicorn.run(app, host=bind_host, port=bind_port, log_level="info")
