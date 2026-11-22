# Plan de Implementación: Nx Monorepo Fullstack (React + CSS Modules + Node.js/Fastify)

> [!NOTE]
> **Estado de Implementación:** **100% COMPLETADO Y OPERATIVO (2026-11-21)**.  
> La migración completa a Nx Monorepo, la API de Fastify, la SPA de React 19 con CSS Modules nativos y la preservación del CLI en Python se encuentran en funcionamiento estable. Ver [README.md](../README.md).

Transición de la solución de control y streaming de la cámara IP (Jooan JA-A1A) hacia una arquitectura moderna de **Monorepo en Nx** con **Fullstack TypeScript**:
* **Frontend:** React + Vite + CSS Modules puros (cero librerías CSS, cero librerías de comunicación externa; Web APIs nativas).
* **Backend:** Node.js + TypeScript con Fastify (SOAP ONVIF con WS-Security nativo `node:crypto`, Streaming Bridge FFmpeg no bloqueante con multiplexación 1-a-N).
* **Contratos Compartidos:** Librería `@camera/shared` en Nx con tipos, interfaces y enums compartidos en tiempo real entre cliente y servidor.
* **Ubicación:** Traslado del proyecto a `~/Documents/Dev/camera_ptz`.

---

## Decisiones de Arquitectura y Reglas del Proyecto

> [!IMPORTANT]
> 1. **Cero Librerías de CSS en Frontend:** Prohibido instalar Tailwind, MUI, Bootstrap, styled-components o similares. El 100% de los componentes visuales usarán CSS Modules nativos (`*.module.css`) con CSS Variables para el tema oscuro industrial.
> 2. **Cero Dependencias Externas de Comunicación:** No se usará Axios ni Socket.io. Toda la comunicación REST y streaming usará Web APIs nativas del navegador (`fetch` con `AbortController` para cancelación de peticiones PTZ en vuelo, `HTML5 <audio>` y `<img src="...">`).
> 3. **Nx Monorepo Unificado:** Un solo gestor de paquetes (`pnpm`), arranque unificado con `npx nx run-many -t serve`, compilación incremental con caché de Nx.
> 4. **Preservación del Código Python Actual:** El código Python desarrollado (57 tests pasando, CLI interactivo) se mantendrá dentro del repositorio (bajo `tools/python_cli` o `legacy/python`) como utilidad de consola de rescate y documentación técnica de referencia.

---

## Fases de Implementación Propuestas

### Fase 1: Traslado del Proyecto y Creación del Monorepo Nx
1. [COMPLETADO] Repositorio trasladado a `/home/crhis/Documents/Dev/camera_ptz` (entorno virtual y 57 tests verificados en la nueva ruta).
2. Inicializar el workspace de Nx integrado (`pnpm-workspace.yaml`, `nx.json`).
3. Estructurar las carpetas:
   ```text
   camera_ptz/
   ├── apps/
   │   ├── dashboard/          # Frontend React + CSS Modules (Vite)
   │   └── camera-api/         # Backend Node.js + TypeScript (Fastify)
   ├── libs/
   │   └── shared/             # DTOs, tipos PTZ y contratos de streaming
   ├── docs/                   # Documentación técnica, FINDINGS.md y planes
   ├── tools/
   │   └── python_cli/         # Preservación de main.py, CLI y tests en pytest
   ├── nx.json
   └── package.json
   ```

---

### Fase 2: Librería de Contratos Compartidos (`libs/shared`)
Crear `@camera/shared` con:
* `ptz.types.ts`:
  - `Direction = 'up' | 'down' | 'left' | 'right'`
  - `SpeedMode = 'gentle' | 'normal' | 'fast'`
  - `PTZMovePayload`, `PTZStatus`
* `stream.types.ts`:
  - `StreamChannel = 'main' | 'sub'`
  - `CameraInfo`, `StreamMetadata`
* `events.types.ts`:
  - `MotionEventPayload`

---

### Fase 3: Backend Node.js / TypeScript (`apps/camera-api`)
Replicar y optimizar la lógica en TypeScript:
1. **Configuración (`src/config/index.ts`):** Variables de entorno (`.env`) con IP `192.168.1.77`, puertos ONVIF (`8899`), RTSP (`554`) y contraseñas.
2. **Criptografía WS-Security (`src/onvif/ws-security.ts`):** Módulo nativo `node:crypto` generando SHA-1 PasswordDigest y Nonce en Base64.
3. **Servicio ONVIF SOAP (`src/onvif/client.ts`):** Envío de envelopes `ContinuousMove` (preservando el invariante `Timeout="PT4S"`), `Stop`, `GetStatus` y `SendAuxiliaryCommand`.
4. **Streaming Bridge con Multiplexación (`src/stream/mjpeg-broadcaster.ts`):**
   - Lanza **1 único proceso FFmpeg** continuo hacia RTSP TCP.
   - Trocea los delimitadores JPEG `0xFF 0xD8` a `0xFF 0xD9`.
   - Reparte los frames a todos los clientes HTTP conectados mediante `TransformStream` (multiplexación 1-a-N).
5. **Audio Bridge (`src/stream/audio-streamer.ts`):** Transcodificación de audio PCM A-law a MP3/AAC en vivo.
6. **Servidor Fastify (`src/main.ts`):** Rutas `/api/ptz/move`, `/api/ptz/stop`, `/api/stream`, `/api/audio`, `/api/stream/switch`, `/api/snapshot`, `/api/info`.

---

### Fase 4: Frontend React + CSS Modules (`apps/dashboard`)
Construcción de la Single Page Application (SPA):
1. **Tokens Globales (`styles/tokens.css`):** Variables CSS para modo oscuro industrial (azul/cian/verde, grises grafito, elevaciones, bordes).
2. **Componente `VideoViewport` (`VideoViewport.tsx` + `VideoViewport.module.css`):**
   - Visor `<img src="/api/stream?channel=main" />` con recarga por timestamp en reconexión.
   - Badges superpuestos: Resolución (2K vs 360p), REC pulsante, botón pantalla completa nativo.
3. **Componente `MediaToolbar` (`MediaToolbar.tsx` + `MediaToolbar.module.css`):**
   - Conmutador con botones activos: `[🎬 2K Principal]` vs `[⚡ 360p Ligero]`.
   - Control de audio con `<audio>` HTML5 nativo: botón `[🔊 Silenciar / Activar]` y deslizador de volumen.
   - Botón `[📸 Foto 2K]` para descarga instantánea.
4. **Componente `DPad` (`DPad.tsx` + `DPad.module.css`):**
   - Cruceta táctil virtual con `PointerEvents` (`setPointerCapture`) para movimiento continuo o micro-pasos sin fugas de foco.
   - Botón central de STOP de emergencia.
   - Selector de velocidad suave (`Suave 0.15x`, `Normal 0.35x`, `Rápido 0.75x`).
5. **Hook `usePTZCommand` (`hooks/usePTZCommand.ts`):**
   - `fetch()` con `AbortController` cancelando peticiones en tránsito ante pulsaciones rápidas.
6. **Hook `useKeyboardPTZ` (`hooks/useKeyboardPTZ.ts`):**
   - Captura de teclas `WASD`, flechas de dirección, `Espacio`, `1, 2, 3` y `C`.

---

### Fase 5: Pruebas Automatizadas y Verificación
* **Backend:** Pruebas unitarias con Vitest o Jest sobre `ws-security`, cliente SOAP y rutas Fastify.
* **Frontend:** Pruebas de componentes React con React Testing Library y Vitest.
* **Integración:** Ejecución simultánea `npx nx run-many -t serve` y verificación física contra la cámara `192.168.1.77`.

---

## Verification Plan

### Automated Tests
```bash
# Ejecutar todas las pruebas del monorepo
npx nx run-many -t test
```

### Manual Verification
1. `npx nx run-many -t serve` inicia `dashboard` en `:3000` y `camera-api` en `:8000`.
2. Acceder a `http://localhost:3000` en navegador.
3. Probar rotación física con D-Pad y teclado.
4. Conmutar entre 2K y 360p y verificar el cambio inmediato en pantalla.
5. Comprobar audio del micrófono en vivo.
