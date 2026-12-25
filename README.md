# Camera PTZ Fullstack Suite (Nx Monorepo)

Proyecto personal (hobby) para controlar cámaras IP mediante PTZ, visualizar video de baja latencia y monitorear el dispositivo en red local. Desarrollado y probado con una cámara **Jooan A2R-U** (identificada internamente vía ONVIF como modelo `JA-A1A` sobre SoC **Novatek NVT**, firmware `05.02.31.72`), y compatible con dispositivos **ONVIF Profile S**.

El proyecto nació como una herramienta de consola en Python y evolucionó hacia un **monorepo en Nx** con **TypeScript Fullstack**, conservando la CLI original:
* **Frontend Web:** React 19 + Vite + CSS Modules nativos (cero dependencias de CSS externas, cero librerías externas de red; Web APIs nativas).
* **Backend de Streaming y Control:** Node.js + TypeScript con Fastify, puente FFmpeg multiplexado 1-a-N para video MJPEG y audio ambiental MP3, y cliente SOAP ONVIF con WS-Security nativo (`node:crypto`).
* **Contratos Compartidos:** Librería `@camera/shared` con contratos DTO, enums y tipos unificados entre cliente y servidor.
* **Herramientas de Consola:** CLI en Python con 57 pruebas unitarias (`pytest`) bajo `tools/python_cli`.

---

## 🏛️ Arquitectura del Monorepo

```text
camera_ptz/
├── apps/
│   ├── dashboard/               # Frontend React 19 + CSS Modules (Puerto 3000)
│   │   ├── src/components/      # VideoViewport, DPad, MediaToolbar, Header, InfoPanel
│   │   └── src/hooks/           # usePTZCommand, useKeyboardPTZ, useCameraInfo
│   └── camera-api/              # Backend Fastify + TypeScript (Puerto 8000)
│       ├── src/onvif/           # Cliente SOAP, WS-Security, liveness pasivo
│       ├── src/ptz/             # Servicio PTZ con buffers seguros inter-request >=120ms
│       ├── src/routes/          # Endpoints REST: /api/ptz, /api/stream, /api/audio, etc.
│       └── src/stream/          # MJPEGBroadcaster multiplexado y snapshot service
├── libs/
│   └── shared/                  # Contratos y tipos TypeScript compartidos (@camera/shared)
├── tools/
│   └── python_cli/              # CLI interactiva de consola (main.py y 57 tests pytest)
├── docs/
│   └── FINDINGS.md              # Auditoría técnica exhaustiva de hardware y roadmap
├── package.json                 # Scripts pnpm unificados (dev, build, lint, test)
├── pnpm-workspace.yaml
└── nx.json
```

### Invariantes Críticos del Hardware/Firmware
- **Daemon ONVIF Monohilo (Puerto 8899):** La cámara ejecuta un daemon monohilo que cierra los sockets TCP inmediatamente (`Connection: close`). El backend utiliza `agent: false` para evitar reutilización conflictiva de conexiones HTTP que provocaban errores `ECONNREFUSED`.
- **Buffer de Seguridad Inter-peticiones (>= 120ms):** El servicio PTZ encola y espacia las solicitudes consecutivas para no saturar el chip de la cámara.
- **Timeout ONVIF XML (`PT4S`):** El firmware descarta peticiones con `<tt:Timeout>` inferior a 3.6s. Los micro-pasos calibrados se gestionan enviando una orden `Stop` tras la duración asignada a cada velocidad.
- **Streaming Bajo Demanda:** Solo existe **un único subproceso FFmpeg** activo a la vez. Si ningún navegador está conectado, FFmpeg se apaga automáticamente tras 5s (tráfico de red = 0 kbps).
- **Liveness Pasivo:** El estado de conexión se verifica pasivamente mediante la recepción de cuadros de video y fallback a ping ICMP a nivel de kernel, eliminando sondeos agresivos a puertos de usuario.

---

## ⚙️ Instalación y Requisitos

### Requisitos Previos
- **Sistema Operativo:** Linux (Ubuntu, Debian, Fedora, Arch) o macOS
- **Node.js:** v20 o superior
- **Gestor de Paquetes:** `pnpm` 10 (`packageManager` fijado en `10.26.0`)
- **FFmpeg:** Instalado en el sistema (`sudo apt install ffmpeg` o equivalente)
- **Python:** 3.10+ (opcional, solo necesario para las herramientas de consola en `tools/python_cli`)
- Cámara IP conectada a la misma red local (ej. `192.168.1.77`)

### Pasos de Instalación

1. **Instalar dependencias del Monorepo:**
   ```bash
   pnpm install
   ```

2. **Configurar variables de entorno (`.env`):**
   Copia las plantillas de configuración en la raíz y para la CLI de Python:
   ```bash
   cp .env.example .env
   cp tools/python_cli/.env.example tools/python_cli/.env
   ```

   Edita ambos archivos con la IP, puertos y credenciales de tu cámara (`CAMERA_IP`, `CAMERA_ONVIF_PORT`, `CAMERA_RTSP_PORT`, `CAMERA_USER`, `CAMERA_PASS`, `CAMERA_RTSP_PASS`).

---

## 🚀 Comandos del Monorepo

El proyecto cuenta con scripts unificados en la raíz gestionados con `pnpm` y `nx`:

| Comando | Descripción |
| :--- | :--- |
| **`pnpm dev`** | Inicia concurrentemente el backend Fastify (`:8000`) y el Dashboard React (`:3000`). |
| **`pnpm lint`** | Ejecuta la verificación estricta de código con ESLint y `eslint-plugin-sonarjs`. |
| **`pnpm lint:fix`** | Corrige automáticamente problemas de formato y reglas de linteo. |
| **`pnpm --filter camera-api test`** | Ejecuta las pruebas unitarias y de integración de la API Fastify con Vitest. |
| **`pnpm test:python`** | Ejecuta la suite de 57 pruebas unitarias de la CLI en Python con `pytest`. |
| **`pnpm --filter dashboard build`** | Compila la aplicación web frontend para producción con TypeScript y Vite. |

---

## 🖥️ Panel de Control Web (`apps/dashboard`)

Una vez iniciado `pnpm dev`, accede al panel desde cualquier navegador de tu red local:
```text
http://localhost:3000   (o http://<IP_DE_TU_PC>:3000 desde un móvil o tablet)
```

### Características de la Interfaz Web:
* **Streaming de Video de Baja Latencia:** Transmisión continua mediante HTTP multipart MJPEG multiplexado con reconexión automática.
* **Zoom Digital Interactivo por GPU (1x / 2x / 4x):**
  - Selector de magnificación en el visor (`1x`, `2x`, `4x`) y botón de restablecimiento rápido.
  - Arrastre fluido (*pan dragging*) con `PointerEvents` limitado matemáticamente al encuadre 16:9.
  - Acelerado por hardware con CSS `translate3d` y `will-change: transform` (cero impacto en la CPU de la cámara).
* **Conmutación en Caliente de Canales:**
  - **2K HD (2304x1296):** Máxima nitidez para vigilancia detallada (~741 kbps).
  - **360p Fluido (640x360):** Ahorro del 68% de ancho de banda (~238 kbps), ideal para redes débiles o acceso móvil.
* **Audio Ambiental en Vivo:** Reproducción con HTML5 `<audio>` sincronizada con el micrófono ambiental de la cámara (G.711A transcodificado a MP3 en tiempo real).
* **Control PTZ Suave:**
  - **D-Pad Visual:** Cruceta táctil con `PointerEvents` (`setPointerCapture`) para control gradual sin pérdidas de foco.
  - **Botón STOP de Emergencia:** Detiene cualquier movimiento en curso de forma idempotente con protección ante peticiones en vuelo (`isMoveInFlight`).
  - **Selector de Velocidad:** Modos `Suave` (0.15x), `Normal` (0.35x) y `Rápido` (0.75x).
* **Atajos de Teclado:**
  - `W` o `↑`: Mover Arriba
  - `S` o `↓`: Mover Abajo
  - `A` o `←`: Mover Izquierda
  - `D` o `→`: Mover Derecha
  - `1`, `2`, `3`: Cambiar velocidad (Gentle / Normal / Fast)
  - `Espacio`: Parada inmediata (STOP)
* **Descarga Instantánea de Fotos 2K (0 ms):** Endpoint `/api/snapshot` que sirve el último fotograma directamente desde el buffer de memoria del broadcaster sin abrir sesiones RTSP concurrentes.
* **Modo Privacidad / Standby (F14):** Botón `Shield` en la barra multimedia que detiene de inmediato el subproceso FFmpeg (0 kbps de red y CPU), bloquea el movimiento mecánico PTZ (HTTP 403), silencia el audio y despliega una cortina visual de privacidad glassmorphic con reactivación en 1 clic.
* **Reinicio Remoto Físico de la Cámara (F8):** Botón en `InfoPanel` con modal accesible (`role="dialog"`, trampa de foco y `Escape`) que envía la orden ONVIF `tds:SystemReboot` vía `/api/camera/reboot`. Incluye cuenta regresiva animada de 25 segundos, sondeo de salud pasivo a `/api/info` hasta reconectar y protección ante peticiones concurrentes (`409 Conflict`).
* **Detección de Conexión Pasiva:** Monitorea la disponibilidad de la cámara sin saturar los puertos de usuario ni provocar reinicios de watchdog.
* **Iconografía CCTV Profesional:** Vectorial, limpia y tree-shakeable con `lucide-react` respetando el invariante de cero dependencias de CSS externo.

---

## 🌐 Acceso Remoto (Cloudflare Tunnel)

Puedes probar el dashboard desde fuera de tu red local o desde el móvil sin abrir puertos en el router mediante un túnel rápido de Cloudflare:

```bash
# Iniciar el túnel rápido hacia el Frontend
cloudflared tunnel --url http://localhost:3000
```

Cloudflare genera una URL HTTPS temporal (`https://xxxx.trycloudflare.com`). Ten en cuenta que un túnel rápido no incluye autenticación por sí solo (cualquiera con el enlace podría acceder al panel), por lo que para un uso continuo conviene protegerlo con Cloudflare Access o autenticación adicional.

---

## 🐍 Herramientas de Consola en Python (`tools/python_cli`)

Se conserva el controlador modular en Python como suite de rescate y depuración:

```bash
cd tools/python_cli
source venv/bin/activate
```

### 1. Modo Interactivo en Tiempo Real
Controla la cámara directamente desde la terminal con las teclas `WASD`:
```bash
python main.py interactive
```

### 2. Comandos CLI Directos
```bash
# Consultar parámetros y URLs RTSP
python main.py info

# Mover la cámara con velocidad suave
python main.py move left --speed gentle

# Detener el motor
python main.py stop

# Tomar una foto instantánea
python main.py snapshot
```

---

## 🔍 Auditoría Técnica y Roadmap

Para un análisis a nivel de silicio del hardware de la cámara (Jooan JA-A1A / SoC Novatek), codecs RTSP, eventos de movimiento ONVIF, comportamiento crepuscular LDR y catálogo de nuevas features web, consulta:
- 📖 [**docs/FINDINGS.md**](docs/FINDINGS.md)

---

## 📄 Reglas de Desarrollo y Calidad

El proyecto exige el cumplimiento estricto de las directrices documentadas en [AGENTS.md](AGENTS.md):
- **Linteo Obligatorio:** Antes de finalizar cualquier tarea, `pnpm lint` debe pasar con 0 errores y 0 advertencias de SonarJS.
- **Frontend Sin Dependencias Externas:** 100% CSS Modules + CSS Variables nativas. Cero bibliotecas de terceros para estilos o red.
- **Integridad de Pruebas:** Todas las suites de Fastify Vitest y Python Pytest deben mantenerse en verde.
