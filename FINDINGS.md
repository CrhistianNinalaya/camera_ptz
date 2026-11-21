# Auditoría Técnica de la Cámara y Roadmap de Nuevas Features

**Dispositivo Analizado:** Cámara de Seguridad IP Jooan JA-A1A (SoC Novatek NVT)  
**Dirección IP:** `192.168.1.77` | **MAC:** `e8:f4:94:xx:xx:xx` (AltoBeam Inc.)  
**Versión de Firmware:** `05.02.31.72` (Build 5.2.0)  
**Puertos Abiertos:** 80 (HTTP), 443 (HTTPS), 554 (RTSP), 8899 (ONVIF), 3702 (WS-Discovery UDP), 9898 y 24569 (Daemons propietarios CAM720)  
**Credenciales:** ONVIF/Web: `admin` / `admin123` | RTSP: `admin` / `123456`  

---

## 📑 Índice de Contenidos
1. [Resumen Ejecutivo de Capacidades](#1-resumen-ejecutivo-de-capacidades)
2. [Hallazgos Técnicos Detallados](#2-hallazgos-técnicos-detallados)
   - [2.1 Flujos de Video y Audio (RTSP)](#21-flujos-de-video-y-audio-rtsp)
   - [2.2 Movimiento PTZ y Presets](#22-movimiento-ptz-y-presets)
   - [2.3 Detección de Movimiento y Eventos ONVIF (Gran Descubrimiento)](#23-detección-de-movimiento-y-eventos-onvif-gran-descubrimiento)
   - [2.4 Iluminación, Flash y Sensor Fotosensible (LDR)](#24-iluminación-flash-y-sensor-fotosensible-ldr)
   - [2.5 Servidor Web GoAhead y Utilidades Internas](#25-servidor-web-goahead-y-utilidades-internas)
   - [2.6 Descubrimiento por Red (WS-Discovery)](#26-descubrimiento-por-red-ws-discovery)
3. [Catálogo de Nuevas Features para el Proyecto](#3-catálogo-de-nuevas-features-para-el-proyecto)
   - [F1: Monitor de Detección de Movimiento en Tiempo Real](#feature-1-monitor-de-detección-de-movimiento-en-tiempo-real-motion-listener)
   - [F2: Capturador Rápido de Instantáneas (Snapshots)](#feature-2-capturador-rápido-de-instantáneas-snapshots)
   - [F3: Grabador Local de Clips de Video MP4](#feature-3-grabador-local-de-clips-de-video-mp4)
   - [F4: Presets Lógicos / Puntos de Guardia por Software](#feature-4-presets-lógicos--puntos-de-guardia-por-software)
   - [F5: Modo Patrulla / Ronda Automática](#feature-5-modo-patrulla--ronda-automática-auto-patrol)
   - [F6: Autodescubrimiento de Cámara por Red (WS-Discovery)](#feature-6-autodescubrimiento-de-cámaras-por-red-ws-discovery)
   - [F7: Conmutación Mainstream / Substream](#feature-7-conmutación-mainstream--substream-de-bajo-consumo)
   - [F8: Utilidad de Reinicio Remoto de la Cámara](#feature-8-utilidad-de-reinicio-remoto-de-la-cámara)
4. [Priorización y Próximos Pasos Recomendados](#4-priorización-y-próximos-pasos-recomendados)

---

## 1. Resumen Ejecutivo de Capacidades

Tras una prospección integral y automatizada con subagentes independientes en vivo sobre el hardware real, se obtuvo la siguiente matriz de compatibilidad:

| Componente / Servicio | Protocolo / Endpoint | Estado | Diagnóstico y Comportamiento |
| :--- | :--- | :---: | :--- |
| **Video Principal (Main Stream)** | RTSP (`/live/ch0`) | **100% Funcional** | 2304x1296 (3MP / 2K) @ 15fps, H.264 High Profile, ~677 kbps. |
| **Video Secundario (Sub Stream)** | RTSP (`/live/ch00_1`) | **100% Funcional** | 640x360 @ 15fps, H.264, ~174 kbps. Ahorro de 68% de ancho de banda. |
| **Audio Entrante (Micrófono)** | RTSP trackID=2 | **100% Funcional** | G.711 PCM A-law, 8000 Hz, mono, 64 kbps. Audio nítido y sincronizado. |
| **Audio Saliente (Two-Way Talk)** | RTSP Backchannel / HTTP | **No Soportado** | Live555 y ONVIF DeviceIO declaran `AudioOutputs=0`. Sin altavoz en red. |
| **Control de Movimiento PTZ** | ONVIF `/onvif/Ptz` | **100% Funcional** | `ContinuousMove` + `Stop`. Requiere `Timeout="PT4S"` en firmware. |
| **Detección de Movimiento** | ONVIF `/onvif/Events` | **100% Funcional** | `PullPointSubscription` emite eventos `MotionAlarm` y `CellMotionDetector`. |
| **Instantáneas (Snapshots)** | HTTP CGI (`net_jpeg.cgi`) | **Roto en Firmware** | ONVIF devuelve `net_jpeg.cgi`, pero GoAhead responde HTTP 500. Se soluciona al 100% extrayendo frames vía RTSP/FFmpeg. |
| **Presets de Cámara (PTZ)** | ONVIF `/onvif/Ptz` | **No Soportado** | `SetPreset` rechazado con `ter:ActionNotSupported`. Viable solo como preset lógico por software. |
| **Posición y Odometría** | ONVIF `GetStatus` | **Dummy** | Retorna siempre `x="0.0" y="0.0"`. Motores paso a paso sin encoder físico. |
| **Iluminación / Flash LED** | ONVIF `AuxiliaryCommand` | **Stub / LDR** | `AuxiliaryResponse` vacía. Los LEDs se gobiernan por la fotorresistencia física (LDR) frontal. |
| **Grabación en Micro-SD** | ONVIF `/onvif/Recording` | **No Soportado** | ONVIF Profile G ausente (`StorageTypesSupported="nothing"`). Gestionado solo por la app móvil. |
| **Descubrimiento de Red** | WS-Discovery UDP (3702) | **100% Funcional** | Responde a sondeos Unicast y Multicast `239.255.255.250`. |
| **Reinicio Remoto** | HTTP `/goform/reboot` | **100% Funcional** | Reinicia físicamente el dispositivo en 25-30 segundos. |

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

## 3. Catálogo de Nuevas Features para el Proyecto

Con base en la evidencia técnica obtenida, se propone el siguiente roadmap de funcionalidades modulares para expandir el proyecto `camera_ptz`:

---

### Feature 1: Monitor de Detección de Movimiento en Tiempo Real (`motion-listener`)
* **Descripción:** Un servicio que suscribe un canal ONVIF `PullPointSubscription` y escucha eventos en vivo. Al detectar movimiento, ejecuta una acción configurada (ej. registrar en log, emitir un sonido o tomar una foto instantánea).
* **Comando CLI propuesto:**
  ```bash
  python main.py motion --snapshot --alert
  ```
* **Arquitectura:**
  - Nuevo módulo `src/events/listener.py`.
  - Bucle de sondeo `PullMessages` no bloqueante con timeout de 5 segundos.
  - Callback de evento que se dispara cuando `IsMotion == True`.

---

### Feature 2: Capturador Rápido de Instantáneas (`snapshots`)
* **Descripción:** Permite capturar fotos instantáneas en alta resolución (2K) directamente desde la línea de comandos o mediante la tecla `C` en el modo interactivo.
* **Comandos CLI propuestos:**
  ```bash
  # Captura en resolución completa (2304x1296)
  python main.py snapshot

  # Guardar con nombre específico en un directorio
  python main.py snapshot --output capturas/sala.jpg

  # Captura rápida desde el substream liviano
  python main.py snapshot --sub
  ```
* **Integración en modo interactivo:**
  - Pulsar la tecla **`C`** para tomar una captura instantánea mientras se navega con el teclado.

---

### Feature 3: Grabador Local de Clips de Video MP4 (`record`)
* **Descripción:** Graba fragmentos de video con audio sincronizado de duración especificada (ej. 10 segundos) o bajo demanda, utilizando FFmpeg con copia directa de video y audio AAC (0% impacto de CPU).
* **Comandos CLI propuestos:**
  ```bash
  # Graba un clip de 10 segundos en MP4
  python main.py record --duration 10 --output clips/evento.mp4

  # Grabar continuamente hasta pulsar Ctrl+C
  python main.py record --output clips/en_vivo.mp4
  ```

---

### Feature 4: Presets Lógicos / Puntos de Guardia por Software
* **Descripción:** Dado que el firmware bloquea `SetPreset` en ONVIF, se implementa un **sistema de presets virtuales gestionado por el cliente**. El sistema calibra secuencias temporizadas de micro-pasos (ej. "Punto Puerta": 3 pasos a la izquierda + 1 paso arriba) y permite volver a la posición con un solo comando.
* **Comandos CLI propuestos:**
  ```bash
  # Guardar la posición actual en un archivo local de presets (presets.json)
  python main.py preset save "puerta_principal"

  # Ir a la posición guardada
  python main.py preset goto "puerta_principal"

  # Listar presets guardados
  python main.py preset list
  ```

---

### Feature 5: Modo Patrulla / Ronda Automática (`auto-patrol`)
* **Descripción:** Realiza un barrido continuo o cíclico automático de vigilancia (ej. giro izquierda -> pausa de 5s -> giro derecha -> pausa de 5s), útil para vigilar una habitación completa sin intervención humana.
* **Comandos CLI propuestos:**
  ```bash
  # Iniciar patrulla suave de vaivén horizontal
  python main.py patrol --cycles 5 --pause 3.0

  # Patrulla entre presets guardados
  python main.py patrol --presets "puerta,ventana,pasillo"
  ```

---

### Feature 6: Autodescubrimiento de Cámaras por Red (`ws-discovery`)
* **Descripción:** Envía un paquete UDP de sondeo WS-Discovery a la subred para detectar automáticamente la IP, puertos y fabricante de cualquier cámara conectada, permitiendo autoconfigurar el archivo `.env` sin necesidad de escaneos manuales con `nmap` o `arp`.
* **Comando CLI propuesto:**
  ```bash
  python main.py discover
  ```
* **Salida esperada:**
  ```text
  [+] 1 cámara detectada en la red local:
      - IP: 192.168.1.77 (NVT JA-A1A)
      - ONVIF: http://192.168.1.77:8899/onvif/device_service
      - MAC: e8:f4:94:xx:xx:xx
  ```

---

### Feature 7: Conmutación Mainstream / Substream de Bajo Consumo
* **Descripción:** Añade la opción de seleccionar el perfil de streaming secundario (`/live/ch00_1`) para reducir el ancho de banda a solo 238 kbps.
* **Comandos propuestos:**
  ```bash
  # Muestra el comando de VLC listo para el substream liviano
  python main.py info --sub

  # Ejecutar VLC directamente en modo de baja latencia
  python main.py view --sub
  ```

---

### Feature 8: Utilidad de Reinicio Remoto de la Cámara (`reboot`)
* **Descripción:** Envía la solicitud al endpoint validado `/goform/reboot` para reiniciar la cámara a distancia cuando presente lentitud o tras cortes de energía, con confirmación interactiva para evitar reinicios accidentales.
* **Comando CLI propuesto:**
  ```bash
  python main.py reboot
  ```

---

## 4. Priorización y Próximos Pasos Recomendados

Para continuar el desarrollo del proyecto de forma ordenada y modular, se recomienda el siguiente orden de implementación:

1. **Fase 1 (Inmediata / Alto Valor Operativo):**
   - **Feature 2 (Snapshots):** Añadir comando `main.py snapshot` y tecla `C` en modo interactivo.
   - **Feature 7 (Substream):** Integrar la URL `/live/ch00_1` en `config.py` y `main.py info`.
2. **Fase 2 (Seguridad y Alertas):**
   - **Feature 1 (Detección de Movimiento):** Servicio de eventos ONVIF para alertar y tomar foto ante movimiento.
   - **Feature 3 (Grabación de clips):** Comando `main.py record`.
3. **Fase 3 (Automatización de Movimiento):**
   - **Feature 4 & 5 (Presets lógicos y Patrullaje automático).**
   - **Feature 6 (Autodescubrimiento WS-Discovery).**

---
*Documento generado tras la prospección técnica automatizada del dispositivo 192.168.1.77.*
