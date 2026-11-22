# Plan de Implementación: Panel de Control Web y Streaming RTSP en Navegador

> [!NOTE]
> **Estado:** **HISTÓRICO / SUPERADO (2026-11-21)**.  
> Esta propuesta inicial basada en FastAPI/Python fue superada por la arquitectura definitiva en **Nx Monorepo (Node.js/Fastify + React 19 SPA)**. Toda la funcionalidad descrita (streaming 2K/360p, control PTZ suave, snapshots y audio) se encuentra implementada y operativa en el monorepo. Ver [docs/FINDINGS.md](FINDINGS.md) y [README.md](../README.md).

**Proyecto:** `camera_ptz`  
**Objetivo:** Permitir al usuario visualizar el video en vivo con audio, conmutar entre flujos (Main Stream 2K vs Sub Stream 360p) y controlar el movimiento PTZ de la cámara directamente desde cualquier navegador web (Chrome, Firefox, Safari, Edge, móvil).  
**Fecha:** 2026-11-21  

---

## 1. Viabilidad Técnica: ¿Es posible ver RTSP y controlar la cámara en el navegador?

**SÍ, es totalmente posible y viable.**

### El Desafío del Streaming RTSP en Navegadores
Los navegadores web modernos no soportan el protocolo `rtsp://` de forma nativa por restricciones de seguridad y arquitectura de red. La etiqueta `<video src="rtsp://...">` no funciona directamente en HTML5.

### La Solución de Arquitectura: Puente Ligero de Streaming (*Streaming Bridge*)
Implementaremos un servidor web local en Python utilizando **FastAPI** y **Uvicorn**, respaldado por un puente de procesos con **FFmpeg** que realiza la conversión de protocolos en tiempo real con latencia ultra-baja (~150 ms):

```
+-------------------+            RTSP (H.264 + PCMA)            +----------------------+
| Cámara IP Jooan   | --------------------------------------->  | Backend Python       |
| 192.168.1.77      |   /live/ch0 (2K) o /live/ch00_1 (360p)   | (FastAPI + FFmpeg)   |
+-------------------+                                           +----------------------+
                                                                           |
                                                                           | HTTP Streaming
                                                                           | (/api/stream + /api/audio)
                                                                           v
                                                                +----------------------+
                                                                | Navegador Web        |
                                                                | (HTML5 + CSS + JS)   |
                                                                | - Video en vivo      |
                                                                | - Audio ambiental    |
                                                                | - Control PTZ (WASD) |
                                                                +----------------------+
```

1. **Video en Vivo de Baja Latencia:** Transmisión de fotogramas continuos multipart (`multipart/x-mixed-replace`) o WebRTC/MSE, permitiendo visualización instantánea sin retardo de buffering.
2. **Audio en Vivo Sincronizado:** Endpoint de audio HTML5 (`/api/audio`) que transcodifica el audio entrante PCM A-law a AAC/MP3 de alta fidelidad.
3. **Conmutación Instantánea de Flujos:** El usuario puede alternar con un botón entre el canal principal (**Main Stream 2K / 2304x1296**) para máxima nitidez y el canal secundario (**Sub Stream 360p / 640x360**) para mínimo consumo de ancho de banda y menor consumo de recursos.
4. **Control PTZ en Tiempo Real:** Botones virtuales en pantalla (D-Pad) y soporte completo de atajos de teclado (`WASD`, flechas, selector de velocidad suave/normal/rápida y parada de emergencia).

---

## 2. Decisiones de Diseño y Dependencias

* **Framework Web:** `FastAPI` + `uvicorn` (asíncrono, liviano, de alto rendimiento y con documentación Swagger interactiva automática en `/docs`).
* **Frontend:** HTML5 semántico, CSS3 moderno (interfaz oscura con estética *glassmorphism*) y JavaScript nativo vanilla (sin bundlers ni dependencias pesadas de Node.js/npm).
* **Gestión de Procesos:** La clase `StreamBridge` administra de forma segura el ciclo de vida del subproceso `ffmpeg`, asegurando que al cerrar la pestaña o detener el servidor no queden procesos huérfanos.
* **Integración con el Core:** El servidor web reutiliza directamente las capas existentes `CameraConfig`, `OnvifClient` y `PTZService`.

---

## 3. Arquitectura de Archivos Propuesta

```text
camera_ptz/
├── requirements.txt           # Se agregan fastapi>=0.115.0 y uvicorn>=0.30.0
├── main.py                    # Nuevo subcomando: python main.py web [--port 8000] [--host 0.0.0.0]
├── src/
│   ├── config.py              # Añadir propiedades para URLs RTSP principal y secundaria
│   ├── ptz/
│   │   └── service.py         # Métodos existentes move_step(), stop(), etc.
│   └── web/
│       ├── __init__.py        # Exporta create_app() y run_web_server()
│       ├── app.py             # Instancia FastAPI y registro de rutas y estáticos
│       ├── stream_bridge.py   # Gestor de streaming RTSP -> HTTP (video y audio)
│       ├── routes.py          # Endpoints API: /api/ptz, /api/stream, /api/snapshot, /api/status
│       └── static/
│           ├── index.html     # Dashboard web moderno con visor y controles
│           ├── style.css      # Estilos oscuros responsivos (móvil y escritorio)
│           └── app.js         # Controlador frontend (Fetch API, teclado, D-Pad, conmutación)
└── tests/
    └── test_web.py            # Pruebas unitarias de las rutas API y streaming bridge
```

---

## 4. Especificación de la API Web REST

### Endpoints de Control y Movimiento:
* `POST /api/ptz/move`:
  - Body JSON: `{"direction": "up|down|left|right", "speed": "gentle|normal|fast"}`
  - Ejecuta el micro-paso calibrado y retorna el estado.
* `POST /api/ptz/stop`:
  - Detiene de inmediato los motores de la cámara.
* `GET /api/ptz/status`:
  - Retorna estado actual del motor (`IDLE` o `MOVING`).

### Endpoints de Streaming y Medios:
* `GET /api/stream`:
  - Parámetro query: `?channel=main|sub`
  - Transmite el video en vivo en formato MJPEG de baja latencia.
* `GET /api/audio`:
  - Parámetro query: `?channel=main|sub`
  - Transmite el audio del micrófono ambiental en formato AAC/MP3.
* `POST /api/stream/switch`:
  - Body JSON: `{"channel": "main|sub"}`
  - Conmuta la fuente activa de streaming del puente.
* `GET /api/snapshot`:
  - Captura y descarga un fotograma JPEG en alta resolución (2304x1296).

### Endpoints de Información y Sistema:
* `GET /api/info`:
  - Retorna IP, puertos, canal activo, resolución y datos de conexión de la cámara.

---

## 5. Diseño de la Interfaz Web de Usuario (UI)

La interfaz se estructurará en tres paneles modulares:

1. **Panel Superior (Barra de Estado y Controles de Flujo):**
   - Indicador en vivo de conexión (`ONLINE` / `CONECTADO`).
   - Selector de canal con botones activos:
     - `[🎬 2K Principal (2304x1296)]`
     - `[⚡ 360p Ligero (640x360)]`
   - Botón de audio: `[🔊 Escuchar Audio]` (conmutador Silenciar / Activar y deslizador de volumen).
   - Botón de foto: `[📸 Capturar Foto 2K]`.

2. **Panel Central (Visor de Video):**
   - Lienzo de video responsivo con relación de aspecto 16:9.
   - Botón de pantalla completa (*fullscreen*).
   - Superposición (*overlay*) sutil con información de FPS y canal activo.

3. **Panel Inferior / Lateral (Controlador PTZ Virtual):**
   - **D-Pad Direccional Táctil:** Botones ergonómicos para Arriba, Abajo, Izquierda, Derecha y Stop central.
   - **Selector de Velocidad Suave:**
     - `[1] Suave (0.15x)` (seleccionado por defecto para evitar giros bruscos).
     - `[2] Normal (0.35x)`.
     - `[3] Rápido (0.75x)`.
   - **Atajos de Teclado:** Integración transparente con las teclas `W`, `A`, `S`, `D`, flechas de dirección y barra espaciadora para operar con la misma fluidez que en la terminal.

---

## 6. Plan de Verificación y Pruebas

### Pruebas Automatizadas (`pytest`):
* `test_web.py`:
  - Verificación de rutas `/api/ptz/move` y `/api/ptz/stop` con mock de `PTZService`.
  - Verificación del selector de canal `/api/stream/switch`.
  - Prueba de descarga de instantáneas `/api/snapshot`.
  - Prueba de entrega de archivos estáticos (`index.html`, `style.css`, `app.js`).

### Verificación Manual en Navegador:
1. Iniciar el servidor local:
   ```bash
   python main.py web --port 8000
   ```
2. Abrir en el navegador: `http://localhost:8000` (o desde el teléfono en la misma red `http://192.168.1.42:8000`).
3. Comprobar la reproducción fluida del video en 2K.
4. Conmutar al flujo de 360p y comprobar la reducción inmediata de ancho de banda.
5. Activar el audio ambiental y comprobar la recepción de voz.
6. Mover la cámara con el D-Pad y verificar que los giros suaves responden sin sacudidas.
