# Auditoría Técnica de la Cámara y Roadmap de Nuevas Features

**Dispositivo Analizado:** Cámara de Seguridad IP Jooan JA-A1A (SoC Novatek NVT)  
**Dirección IP:** `192.168.1.77` | **MAC:** `e8:f4:94:xx:xx:xx` (AltoBeam Inc.)  
**Versión de Firmware:** `05.02.31.72` (Build 5.2.0)  
**Puertos Abiertos:** 80 (HTTP GoAhead), 443 (HTTPS), 554 (RTSP Live555), 8899 (ONVIF Daemon monohilo), 3702 (WS-Discovery UDP), 9898 y 24569 (Daemons propietarios CAM720)  
**Credenciales:** ONVIF/Web: `admin` / `admin123` | RTSP: `admin` / `123456`  
**Arquitectura Actual:** Nx Monorepo (`apps/dashboard` en React 19 + `apps/camera-api` en Fastify + `libs/shared` + `tools/python_cli`)

---

## 📑 Índice de Contenidos
1. [Resumen Ejecutivo de Capacidades y Estado de Implementación](#1-resumen-ejecutivo-de-capacidades-y-estado-de-implementación)
2. [Hallazgos Técnicos e Invariantes Críticos del Hardware](#2-hallazgos-técnicos-e-invariantes-críticos-del-hardware)
   - [2.1 Flujos de Video y Audio (RTSP)](#21-flujos-de-video-y-audio-rtsp)
   - [2.2 Movimiento PTZ, Sockets y Limitaciones de Hardware](#22-movimiento-ptz-sockets-y-limitaciones-de-hardware)
   - [2.3 Detección de Movimiento y Eventos ONVIF](#23-detección-de-movimiento-y-eventos-onvif)
   - [2.4 Iluminación, Flash y Sensor Fotosensible (LDR)](#24-iluminación-flash-y-sensor-fotosensible-ldr)
   - [2.5 Servidor Web GoAhead y Utilidades Internas](#25-servidor-web-goahead-y-utilidades-internas)
   - [2.6 Descubrimiento por Red (WS-Discovery)](#26-descubrimiento-por-red-ws-discovery)
3. [Catálogo de Features: Evaluación de Viabilidad y Estado](#3-catálogo-de-features-evaluación-de-viabilidad-y-estado)
   - [F1: Monitor de Detección de Movimiento ONVIF](#feature-1-monitor-de-detección-de-movimiento-onvif-motion-listener)
   - [F2: Capturador Rápido de Instantáneas (Snapshots) [IMPLEMENTADA]](#feature-2-capturador-rápido-de-instantáneas-snapshots-implementada)
   - [F3: Grabador Local de Clips de Video MP4](#feature-3-grabador-local-de-clips-de-video-mp4)
   - [F4: Presets Lógicos / Puntos de Guardia por Software](#feature-4-presets-lógicos--puntos-de-guardia-por-software)
   - [F5: Modo Patrulla / Ronda Automática](#feature-5-modo-patrulla--ronda-automática-auto-patrol)
   - [F6: Autodescubrimiento por Red (WS-Discovery)](#feature-6-autodescubrimiento-de-cámaras-por-red-ws-discovery)
   - [F7: Conmutación Mainstream / Substream [IMPLEMENTADA]](#feature-7-conmutación-mainstream--substream-de-bajo-consumo-implementada)
   - [F8: Utilidad de Reinicio Remoto de la Cámara](#feature-8-utilidad-de-reinicio-remoto-de-la-cámara-reboot)
4. [Nuevas Features Potenciadas por el Entorno Web / Navegador](#4-nuevas-features-potenciadas-por-el-entorno-web--navegador)
   - [F9: Zoom Digital Suave en Pantalla (GPU Canvas/CSS)](#feature-9-zoom-digital-suave-en-pantalla-gpu-canvascss)
   - [F10: Grabación Directa en el Cliente (MediaRecorder API)](#feature-10-grabación-directa-en-el-cliente-html5-mediarecorder-api)
   - [F11: Alertas y Chime Web por Movimiento (Web Notifications & Audio)](#feature-11-alertas-y-chime-web-por-movimiento-web-notifications--audio)
   - [F12: Modo Imagen en Imagen (Picture-in-Picture)](#feature-12-modo-imagen-en-imagen-pip)
   - [F13: Gestos Táctiles Directos sobre el Video (Mobile & Tablet UX)](#feature-13-gestos-táctiles-directos-sobre-el-video-mobile--tablet-ux)
   - [F14: Modo Privacidad / Standby (Apagado de Streaming)](#feature-14-modo-privacidad--standby-apagado-de-streaming)
5. [Hoja de Ruta Recomendada (Roadmap Priorizado)](#5-hoja-de-ruta-recomendada-roadmap-priorizado)

---

## 1. Resumen Ejecutivo de Capacidades y Estado de Implementación

Tras una prospección integral sobre el hardware físico y el posterior desarrollo del stack fullstack en **Nx Monorepo**, se consolida la siguiente matriz:

| Componente / Servicio | Protocolo / Endpoint | Estado Hardware | Estado en Software | Diagnóstico y Comportamiento |
| :--- | :--- | :---: | :---: | :--- |
| **Video Principal (2K)** | RTSP (`/live/ch0`) | **100% Funcional** | **OPERATIVO** | 2304x1296 @ 15fps, H.264 High Profile, ~677 kbps. Transmitido vía Fastify MJPEG multiplexado. |
| **Video Secundario (360p)** | RTSP (`/live/ch00_1`) | **100% Funcional** | **OPERATIVO** | 640x360 @ 15fps, H.264, ~174 kbps. Ahorro de 68% de ancho de banda. Conmutable con 1 clic. |
| **Audio Ambiental (Mic)** | RTSP trackID=2 | **100% Funcional** | **OPERATIVO** | G.711 PCM A-law a 8000 Hz transcodificado a MP3 en vivo por Fastify y reproducido en HTML5 `<audio>`. |
| **Instantáneas (Snapshots)** | En memoria (`getLastFrame`) | **100% Funcional** | **OPERATIVO** | Servido instantáneamente (0 ms) en memoria desde el buffer activo de video, eliminando sesiones RTSP redundantes. |
| **Zoom Digital (GPU)** | CSS Transform (`useDigitalZoom`) | **100% Funcional** | **OPERATIVO** | Zoom interactivo 1x/2x/4x por GPU con arrastre multitáctil/ratón y límites automáticos de encuadre. Cero impacto en hardware. |
| **Control PTZ Suave** | ONVIF `/onvif/Ptz` | **100% Funcional** | **OPERATIVO** | Micro-pasos calibrados (Gentle 0.15x, Normal 0.35x, Fast 0.75x) con auto-stop, `isMoveInFlight` y `Connection: close`. |
| **Detección Liveness** | ICMP + Frames | **100% Funcional** | **OPERATIVO** | Detección pasiva sin consumo de red (frames activos) con fallback a ICMP kernel-level para proteger el puerto 8899. |
| **Reinicio Remoto Físico (F8)** | ONVIF `tds:SystemReboot` | **100% Funcional** | **OPERATIVO** | Reinicio físico con modal accesible, cuenta regresiva animada de 25s, reconexión pasiva y protección contra peticiones concurrentes (409 Conflict). |
| **Modo Privacidad / Standby (F14)** | `POST /api/stream/standby` | **100% Funcional** | **OPERATIVO** | Apagado instantáneo de FFmpeg (0 kbps de red/CPU), cortina visual de privacidad glassmorphic, silenciado de audio y bloqueo de PTZ con 403 Forbidden. |
| **Detección de Movimiento** | ONVIF `/onvif/Events` | **100% Funcional** | **Pendiente** | Soporta `PullPointSubscription` con `MotionAlarm` y `CellMotionDetector`. Listo para puente SSE. |
| **Audio Saliente (Two-Way)** | RTSP / ONVIF | **No Soportado** | **Descartado** | Firmware declara `AudioOutputs=0`. No existe altavoz en red. |
| **Presets de Cámara (PTZ)** | ONVIF `/onvif/Ptz` | **No Soportado** | **Eval. Lógica** | `SetPreset` devuelve `ActionNotSupported`. Requiere emulación por software con deriva mecánica. |
| **Posición y Odometría** | ONVIF `GetStatus` | **Dummy** | **Invariable** | Retorna siempre `0.0, 0.0`. Motores paso a paso sin encoder físico. |
| **Iluminación / Flash LED** | ONVIF `AuxiliaryCommand` | **Stub / LDR** | **Documentado** | Los LEDs se gobiernan por la fotorresistencia física (LDR) frontal. |
| **Grabación en Micro-SD** | ONVIF Profile G | **No Soportado** | **Descartado** | `StorageTypesSupported="nothing"`. Solo accesible por app móvil propietaria. |

---

## 2. Hallazgos Técnicos Detallados

### 2.1 Flujos de Video y Audio (RTSP)
* **Servidor de Streaming:** LIVE555 Streaming Media integrado.
* **Autenticación RTSP:** Digest (`realm="ipc"`). La cámara valida indistintamente la contraseña RTSP por defecto (`123456`) y la contraseña del usuario web (`admin123`).
* **Flujo Principal (`/live/ch0` o `/live/ch00_0`):**
  - Resolución nativa: **2304 x 1296 (16:9, ~3 Megapíxeles)**.
  - Video H.264 High Profile, NAL units paquetizadas en modo 1.
  - Audio G.711A (PCM A-law) a 8000 Hz, mono, 64 kbps.
  - Bitrate total medido en red: **~741 kbps**.
* **Flujo Secundario (`/live/ch00_1`):**
  - **Convención obligatoria:** Debe utilizarse la ruta con doble cero: `/live/ch00_1` (revelada mediante la inspección del perfil ONVIF `profile_1`).
  - Resolución: **640 x 360 (nHD)** a 15 fps.
  - Bitrate total: **~238 kbps**.
  - **Beneficio:** Reduce el consumo de datos y ancho de banda en un **68%**, perfecto para monitoreo liviano o conexiones remotas.
* **Captura de Fotos (Snapshots):**
  - La URL HTTP que reporta ONVIF (`/cgi-bin/net_jpeg.cgi?ch=1`) devuelve un fallo interno HTTP 500 del servidor GoAhead.
  - La extracción de fotogramas directamente del stream RTSP vía FFmpeg (`-vframes 1 -q:v 2`) tarda **~1.1s a 1.2s** y entrega una imagen JPEG perfecta de 118 KB en 2K.
* **Grabación de Video Local (MP4 / MKV):**
  - Para empaquetar video y audio en un archivo `.mp4` estándar reproducible en cualquier navegador, se debe copiar el video y transcodificar solo el audio a AAC (`-c:v copy -c:a aac`), requiriendo apenas 0.1% de CPU.
  - En contenedores `.mkv`, se puede realizar copia directa pura sin transcodificación (`-c:v copy -c:a copy`).

### 2.2 Movimiento PTZ y Presets
* **Comportamiento de Motores:**
  - Los motores paso a paso responden al comando ONVIF `ContinuousMove` con el vector de velocidad $(x, y)$.
  - **Invariante de Firmware:** Requiere forzosamente un atributo `<tt:Timeout>PT4S</tt:Timeout>`. Tiempos inferiores son ignorados por el microcódigo.
  - **Ausencia de Encoders:** El sensor no cuenta con retroalimentación de posición angular absoluta. Por tanto, `GetStatus` siempre responde con coordenadas `0.0, 0.0`.
* **Presets ONVIF:**
  - `GetPresets` responde HTTP 200 con una lista vacía.
  - `SetPreset` es rechazado por el firmware con error `ActionNotSupported`.
  - `GotoHomePosition` es rechazado porque el nodo declara `<tt:HomeSupported>false</tt:HomeSupported>`.

### 2.3 Detección de Movimiento y Eventos ONVIF (Gran Descubrimiento)
El servicio de eventos ONVIF (`/onvif/Events`) está **100% implementado y operativo**:
* **Suscripción PullPoint:** Soporta la especificación WS-BaseNotification mediante `CreatePullPointSubscription`.
* **TopicSet Publicado:**
  - `tns1:VideoSource/MotionAlarm`: Alarma directa del sensor de video (`State = true | false`).
  - `tns1:RuleEngine/CellMotionDetector/Motion`: Detección por celdas del motor analítico interno (`IsMotion = true | false`).
* **Utilidad:** Podemos crear un demonio o worker en segundo plano que escuche estos eventos y dispare alertas sonoras, envíe notificaciones o grabe clips automáticamente cuando alguien pase frente a la cámara.

### 2.4 Iluminación, Flash y Sensor Fotosensible (LDR)
* En el frontal de la cámara existe una fotorresistencia física (LDR).
* Durante el día o en habitaciones iluminadas, el circuito de control de hardware corta la energía a los LEDs para proteger el sensor CMOS y evitar quemar la imagen.
* La llamada ONVIF `SendAuxiliaryCommand` es un *stub* que devuelve HTTP 200 pero sin cuerpo XML operativo.
* Al cubrir el sensor frontal durante 3 segundos en un entorno oscuro, se activa el interruptor mecánico (clic del filtro IR-Cut) y se encienden automáticamente los LEDs infrarrojos (850 nm).

### 2.5 Servidor Web GoAhead y Utilidades Internas
El puerto 80 ejecuta un servidor GoAhead embebido que responde a consultas autenticadas mediante `userkey = md5(admin123)`:
* `/goform/getVideoSettings`: Información de resolución y tasas de refresco.
* `/goform/getOtherSetttings`: Configuración RTSP y plantillas de respaldo JSON.
* `/goform/reboot`: Ejecuta un reinicio físico del microcontrolador de la cámara. El ciclo completo de reinicio y reconexión tarda **25 a 30 segundos**.

### 2.6 Descubrimiento por Red (WS-Discovery)
* La cámara responde a paquetes UDP de sondeo WS-Discovery en el puerto **3702**.
* Funciona tanto por Unicast como por Multicast (`239.255.255.250:3702`), permitiendo implementar una función para encontrar automáticamente cualquier cámara Jooan/NVT en la red local sin necesidad de conocer su IP de antemano.

---

## 3. Catálogo de Features: Evaluación de Viabilidad y Estado

A continuación se evalúa el estado real y viabilidad técnica de las funcionalidades originalmente catalogadas para la CLI de Python tras la transición al ecosistema web del Monorepo Nx:

---

### Feature 1: Monitor de Detección de Movimiento ONVIF (`motion-listener`)
* **Estado:** Pendiente de integración.
* **Viabilidad Técnica:** **ALTA**.
* **Arquitectura para Entorno Web:**
  - Fastify suscribe el canal ONVIF `PullPointSubscription` con un bucle no bloqueante cada 2 segundos.
  - Expone un canal de **Server-Sent Events (SSE)** en `/api/events/motion`.
  - El dashboard web en React reacciona en tiempo real activando alertas visuales y sonoras en el navegador.

---

### Feature 2: Capturador Rápido de Instantáneas (Snapshots) [IMPLEMENTADA]
* **Estado:** **100% OPERATIVA**.
* **Implementación:** Endpoint Fastify `GET /api/snapshot?channel=main|sub` respaldado por `apps/camera-api/src/stream/snapshot-service.ts`.
* **Interfaz:** Botón `[📸 Foto 2K]` en `MediaToolbar.tsx` que descarga automáticamente una imagen JPEG en resolución nativa (2304x1296) directamente al almacenamiento del usuario.

---

### Feature 3: Grabador Local de Clips de Video MP4 (`record`)
* **Estado:** Pendiente.
* **Viabilidad Técnica:** **MUY ALTA**.
* **Diseño:**
  - **En Backend:** Endpoint `POST /api/record/start` que lanza FFmpeg con `-c:v copy -c:a aac` (0% impacto de CPU) para empaquetar clips de 10s o 30s en disco.
  - **En Frontend (Alternativa ligera):** Grabación directa en el cliente mediante la API nativa de HTML5 `MediaRecorder` sobre el stream activo, sin saturar el almacenamiento del servidor.

---

### Feature 4: Presets Lógicos / Puntos de Guardia por Software
* **Estado:** Evaluada.
* **Viabilidad Técnica:** **MEDIA CON ADVERTENCIA DE DERIVA (DRIFT)**.
* **Limitación física:** La cámara responde siempre `0.0, 0.0` y rechaza `SetPreset`. Calibrar movimientos cronometrados por software (ej. 3 segundos a la izquierda) acumula holgura y deslizamiento mecánico progresivo tras múltiples giros.
* **Recomendación:** Implementar como atajos de movimiento relativo (ej. "Girar 90°", "Barrido Rápido") en lugar de posiciones absolutas de seguridad garantizadas.

---

### Feature 5: Modo Patrulla / Ronda Automática (`auto-patrol`)
* **Estado:** Evaluada.
* **Viabilidad Técnica:** **MEDIA-BAJA (Riesgo de desgaste mecánico y saturación)**.
* **Advertencia:** El movimiento continuo en vaivén desgasta rápidamente los engranajes plásticos de la cámara y puede congelar el microcódigo ONVIF si los comandos se solapan.
* **Recomendación:** Solo admisible con pausas largas (mínimo 20-30s estacionada en cada punto) y con un temporizador de auto-apagado de patrulla (máximo 5 minutos activo).

---

### Feature 6: Autodescubrimiento de Cámaras por Red (`ws-discovery`)
* **Estado:** Evaluada.
* **Viabilidad Técnica:** **MEDIA (Baja prioridad)**.
* **Diagnóstico:** Responde a UDP 3702, pero en redes con IP fija o reserva DHCP para la cámara, aporta poco valor en el día a día una vez configurado el archivo `.env`.

---

### Feature 7: Conmutación Mainstream / Substream de Bajo Consumo [IMPLEMENTADA]
* **Estado:** **100% OPERATIVA**.
* **Implementación:** Endpoint `POST /api/stream/switch` conmutando el proceso único de FFmpeg entre `/live/ch0` y `/live/ch00_1`.
* **Interfaz:** Selector visual en `MediaToolbar.tsx` que permite alternar con 1 clic entre **2K HD** (~741 kbps) y **360p Fluido** (~238 kbps, ahorro del 68% de ancho de banda).

---

### Feature 8: Utilidad de Reinicio Remoto de la Cámara (`reboot`) [IMPLEMENTADA]
* **Estado:** **100% IMPLEMENTADA Y OPERATIVA**.
* **Viabilidad Técnica:** **100% ALTA Y SEGURA**.
* **Diseño:** Endpoint `POST /api/camera/reboot` enviando la orden SOAP ONVIF autenticada (`tds:SystemReboot`) al servicio de dispositivo en puerto 8899. Concurrencia protegida con `409 Conflict` si ya hay un reinicio en marcha.
* **Interfaz:** Botón en `InfoPanel.tsx` con diálogo modal accesible `RebootModal.tsx` ("¿Reiniciar cámara física?"). Muestra un contador animado de 25 segundos, barra de progreso interactiva y sondeo activo a `/api/info` hasta reconectar el video y la telemetría automáticamente.

---

## 4. Nuevas Features Potenciadas por el Entorno Web / Navegador

Con la interfaz web en React y acceso desde computadoras, tablets y teléfonos móviles en la red local, se incorporan al catálogo las siguientes capacidades:

### Feature 9: Zoom Digital Suave en Pantalla (GPU Canvas/CSS) [IMPLEMENTADA]
* **Estado:** **100% IMPLEMENTADA Y OPERATIVA**.
* **Implementación:** Hook vanilla [`useDigitalZoom`](../apps/dashboard/src/hooks/useDigitalZoom.ts) en React 19 con niveles 1x, 2x y 4x.
* **Características:**
  - Aceleración por hardware mediante GPU (`translate3d` y `will-change: transform`).
  - Detección de arrastre con `PointerEvents` (`setPointerCapture`) restringido matemáticamente dentro de los límites del contenedor 16:9 (evita revelar bordes negros).
  - Doble clic para alternar zoom cíclico (1x -> 2x -> 4x -> 1x) y botón de restablecimiento rápido.
* **Beneficio:** Inspección de detalles de la imagen sin mover físicamente el motor ni desgastar los engranajes mecánicos. Cero impacto en la CPU de la cámara.

### Feature 10: Grabación Directa en el Cliente (HTML5 MediaRecorder API)
* **Descripción:** Botón `[⏺ Grabar]` en el visor que captura el canvas/flujo de video y genera un archivo `.webm` o `.mp4` descargable directamente en el dispositivo del usuario.
* **Beneficio:** Cero almacenamiento en el servidor y portabilidad total para guardar fragmentos en el celular o la computadora.

### Feature 11: Alertas y Chime Web por Movimiento (Web Notifications & Audio)
* **Descripción:** Cuando el backend detecta movimiento mediante ONVIF, el navegador:
  1. Emite una notificación del sistema operativo (`new Notification("Movimiento detectado")`) si la pestaña está en segundo plano.
  2. Reproduce un tono acústico sutil mediante Web Audio API (`AudioContext`).
  3. Muestra un borde pulsante de alerta roja en el visor de video.

### Feature 12: Modo Imagen en Imagen (Picture-in-Picture - PiP)
* **Descripción:** Desacopla el video en una ventana flotante del sistema operativo mediante la API nativa de Picture-in-Picture, permitiendo vigilar mientras se trabaja en otras ventanas.

### Feature 13: Gestos Táctiles Directos sobre el Video (Mobile & Tablet UX)
* **Descripción:** Permite arrastrar el dedo (swipe) sobre la superficie del video para enviar comandos de giro proporcional a la dirección del gesto, optimizado para celulares y tablets.

### Feature 14: Modo Privacidad / Standby (Apagado de Streaming) [IMPLEMENTADA]
* **Estado:** **100% IMPLEMENTADA Y OPERATIVA**.
* **Implementación:** Endpoint `POST /api/stream/standby` en Fastify y control interactivo en `MediaToolbar` / `VideoViewport`.
* **Características:**
  - Desconexión inmediata de FFmpeg mediante `tree-kill` en el backend (tráfico de red y CPU = 0 kbps).
  - Bloqueo de nuevos suscriptores con HTTP 503 (`Camera is in privacy standby mode`).
  - Bloqueo de movimientos mecánicos PTZ continuos con HTTP 403 Forbidden mientras standby esté activo.
  - Pausa y corte total de audio ambiental en el frontend.
  - Cortina visual de privacidad glassmorphic en `VideoViewport` con botón de reactivación directa ("Reanudar Vigilancia").

---

## 5. Hoja de Ruta Recomendada (Roadmap Priorizado)

```text
[COMPLETADO]
├── Monorepo Nx con Fastify + React + @camera/shared
├── Transmisión de Video 2K/360p en vivo con FFmpeg multiplexado
├── Audio ambiental en vivo (G.711A -> MP3)
├── Control PTZ suave con calibración y teclado (WASD, flechas, 1/2/3)
├── Descarga instantánea de fotos 2K (/api/snapshot en memoria 0ms)
├── Detección de Liveness pasiva (sin saturar puerto 8899)
├── Higiene de sockets y linteo estricto (ESLint + SonarJS)
├── F9: Zoom Digital 1x/2x/4x por GPU con arrastre multitáctil
├── Iconografía moderna unificada con lucide-react (cero CSS externo)
├── Validación estricta de esquemas con @sinclair/typebox
├── Protección de ciclo de vida contra procesos zombies con tree-kill
├── Mitigación de inyecciones SOAP (escapeXml) y CORS restringido
├── Acceso remoto seguro mediante Cloudflare Tunnel (cloudflared)
├── F8: Reinicio Remoto Físico (/api/camera/reboot) con modal accesible, cuenta regresiva 25s y reconexión
└── F14: Modo Privacidad / Standby con apagado instantáneo de streaming (0 kbps) y bloqueo PTZ

[SPRINT 1 - Alertas Inteligentes]
├── F1: Servicio de Eventos ONVIF con puente SSE (/api/events/motion)
└── F11: Notificaciones nativas de escritorio y timbre acústico en el navegador

[SPRINT 2 - Grabación y Multimedia]
├── F10: Grabación de video directamente en el cliente (MediaRecorder)
└── F12: Modo Picture-in-Picture (PiP) flotante
```

---
*Documento actualizado tras la implementación del Monorepo Nx y la prospección técnica sobre el hardware Jooan JA-A1A.*
