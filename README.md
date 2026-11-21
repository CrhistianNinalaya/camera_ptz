# Camera PTZ Controller (ONVIF)

Controlador modular y profesional en Python para cámaras IP de seguridad con capacidades PTZ (Pan/Tilt/Zoom), compatible con el estándar ONVIF y optimizado para cámaras tipo **Jooan / Xiongmai** y similares.

El proyecto implementa una arquitectura desacoplada y robusta, autenticación **WS-Security PasswordDigest** pura (sin dependencias incompatibles con Python 3.14+), perfiles de velocidad suave (*gentle*) para evitar giros bruscos, interfaz por línea de comandos (CLI) unificada y controlador interactivo por teclado en tiempo real.

---

## 🏛️ Arquitectura del Proyecto

El sistema está estructurado en capas limpias y testeables:

```text
camera_ptz/
├── .env.example              # Plantilla de variables de entorno
├── main.py                   # Punto de entrada unificado para CLI e interactivo
├── requirements.txt          # Dependencias mínimas del proyecto
├── src/
│   ├── config.py             # Carga y validación tipada de configuración (.env)
│   ├── cli/
│   │   ├── __init__.py       # Exporta run_interactive_cli y build_cli_parser
│   │   ├── interactive.py   # Controlador interactivo en tiempo real (WASD / Flechas / 1,2,3)
│   │   └── parser.py        # Definición de comandos y opciones con argparse
│   ├── onvif/
│   │   ├── __init__.py       # Exporta OnvifClient, OnvifError, etc.
│   │   ├── client.py         # Cliente HTTP SOAP con manejo de errores de red y auth
│   │   ├── exceptions.py     # Jerarquía de excepciones (OnvifAuthError, OnvifNetworkError)
│   │   └── security.py       # Generador de cabeceras WS-Security (Digest SHA-1, Nonce, Timestamp)
│   └── ptz/
│       ├── __init__.py       # Exporta PTZService, SpeedMode, Direction, etc.
│       ├── constants.py      # Enums, constantes SOAP (PT4S) y presets de velocidad
│       └── service.py        # Métodos de alto nivel: move(), move_step(), stop(), get_status()
└── tests/
    ├── test_cli.py           # Pruebas unitarias del CLI y modo interactivo
    ├── test_config.py        # Pruebas de carga y defaults de configuración
    ├── test_onvif.py         # Pruebas de cliente SOAP y autenticación WSSE
    └── test_ptz.py           # Pruebas de lógica de movimiento PTZ y velocidad
```

### Invariantes Críticos del Hardware/Firmware
- **Timeout ONVIF XML**: El firmware de las cámaras exige un atributo `Timeout` mayor o igual a 3.6 segundos (configurado a `PT4S` en las peticiones SOAP de movimiento continuo); valores inferiores son ignorados por la cámara.
- **Micro-pasos por Software**: Como el firmware continúa moviendo el motor durante el timeout si no recibe una orden explícita, `PTZService` implementa pulsos temporizados automáticos (`auto_stop`) enviando la orden `Stop` tras la duración calibrada de cada preset.

---

## ⚙️ Instalación y Requisitos

### Requisitos Previos
- Linux (probado en Fedora / Ubuntu / Debian)
- Python 3.10 o superior (compatible con Python 3.14+)
- Cámara IP conectada a la misma red local (ej. `192.168.1.77`)

### Pasos de Instalación

1. **Clonar o ubicarse en el directorio del proyecto:**
   ```bash
   cd /home/crhis/.gemini/antigravity/scratch/camera_ptz
   ```

2. **Crear y activar el entorno virtual:**
   ```bash
   python3 -m venv venv
   source venv/bin/activate
   ```

3. **Instalar dependencias:**
   ```bash
   pip install -r requirements.txt
   ```

---

## 🔧 Configuración (`.env`)

Copia la plantilla `.env.example` y crea tu archivo `.env`:

```bash
cp .env.example .env
```

Edita `.env` con los parámetros de red y credenciales de tu cámara:

```env
# Configuración de Red
CAMERA_IP=192.168.1.77
CAMERA_ONVIF_PORT=8899
CAMERA_RTSP_PORT=554

# Credenciales de Autenticación
CAMERA_USER=admin
CAMERA_PASS=admin123
CAMERA_RTSP_PASS=123456

# Configuración PTZ
PTZ_PROFILE_TOKEN=profile_0
PTZ_DEFAULT_SPEED=0.15
PTZ_DEFAULT_DURATION=0.4
```

> **Nota:** La contraseña web ONVIF (`CAMERA_PASS`) puede diferir de la contraseña de transmisión RTSP (`CAMERA_RTSP_PASS`) según la configuración de fábrica de la cámara.

---

## 📺 Visualización en Tiempo Real con VLC

Para ver la transmisión de video en vivo mientras operas el motor PTZ:

- **URL del stream RTSP:**
  ```text
  rtsp://admin:123456@192.168.1.77:554/live/ch0
  ```

- **Ejecutar VLC desde la terminal (con baja latencia):**
  ```bash
  vlc --network-caching=300 "rtsp://admin:123456@192.168.1.77:554/live/ch0"
  ```

---

## 🚀 Uso del CLI Unificado (`main.py`)

El archivo `main.py` proporciona una interfaz de comandos unificada:

### 1. Ver Ayuda General
```bash
python main.py --help
```

### 2. Consultar Información y URL RTSP
Muestra los parámetros de red, endpoints SOAP y comando VLC:
```bash
python main.py info
```
Para mostrar las contraseñas sin asteriscos:
```bash
python main.py info --plain
```

### 3. Consultar Estado PTZ de la Cámara
Verifica si el motor está libre o en movimiento:
```bash
python main.py status
```

### 4. Mover la Cámara
Mueve la cámara en una dirección (`up`, `down`, `left`, `right`).

- **Movimiento suave por defecto (GENTLE: vel=0.15, dur=0.4s):**
  ```bash
  python main.py move left
  ```

- **Especificando un preset de velocidad (`gentle`, `normal`, `fast`):**
  ```bash
  python main.py move up --speed normal
  python main.py move right --speed fast
  ```

- **Especificando velocidad numérica y duración personalizada:**
  ```bash
  python main.py move down --speed 0.5 --duration 1.2
  ```

### 5. Detener el Motor (STOP)
Envía la orden inmediata de parada:
```bash
python main.py stop
```

### 6. Controlar el Flash / Luces LED (`light`)
Enciende o apaga el flash / reflector LED o la luz infrarroja de la cámara:
```bash
# Encender todas las luces / reflector blanco
python main.py light on

# Apagar el flash / luces
python main.py light off

# Controlar específicamente luz blanca (reflector) o infrarroja (IR)
python main.py light on --type white
python main.py light off --type ir
```

### 7. Comandos Auxiliares ONVIF (`aux`)
Envía comandos auxiliares directos declarados por el firmware de la cámara:
```bash
python main.py aux "tt:Wlamp|On"
python main.py aux "tt:Irlamp|Off"
```

---

## 🎮 Modo Interactivo en Tiempo Real

El modo interactivo permite controlar la orientación de la cámara directamente desde el teclado sin pulsar `Enter` en cada orden:

```bash
python main.py interactive
```

### Controles de Teclado

| Tecla / Combinación | Acción | Descripción |
| :--- | :--- | :--- |
| **`W`** o **`↑`** (Flecha Arriba) | Mover ARRIBA | Pulso de movimiento vertical ascendente |
| **`S`** o **`↓`** (Flecha Abajo) | Mover ABAJO | Pulso de movimiento vertical descendente |
| **`A`** o **`←`** (Flecha Izquierda) | Mover IZQUIERDA | Pulso de giro horizontal a la izquierda |
| **`D`** o **`→`** (Flecha Derecha) | Mover DERECHA | Pulso de giro horizontal a la derecha |
| **`1`** | Modo **GENTLE** (0.15x) | Micro-movimientos muy suaves (vel=0.15, dur=0.4s) |
| **`2`** | Modo **NORMAL** (0.35x) | Movimiento estándar (vel=0.35, dur=0.8s) |
| **`3`** | Modo **FAST** (0.75x) | Desplazamientos rápidos (vel=0.75, dur=1.5s) |
| **`F`** | **Flash / Luz** | Alterna (toggle) encendido / apagado del flash en vivo |
| **`Espacio`** | **STOP** | Detiene de inmediato cualquier movimiento |
| **`Q`** o **`Ctrl+C`** | Salir | Restaura de forma segura el modo de la terminal |

> **Seguridad de la Terminal:** El controlador utiliza `termios` y `tty` en Linux y asegura la restauración del modo canónico de la terminal bajo cualquier circunstancia mediante bloques `finally`.

---

## 🧪 Pruebas Automatizadas

El proyecto cuenta con una cobertura completa de pruebas unitarias implementadas con `pytest`:

```bash
# Ejecutar todas las pruebas del proyecto
pytest tests/ -v
```

Las suites cubren:
- **`tests/test_config.py`**: Carga de configuración desde `.env`, variables del sistema y defaults.
- **`tests/test_onvif.py`**: Cabeceras WS-Security, Digest SHA-1, Nonces y manejo de respuestas SOAP.
- **`tests/test_ptz.py`**: Construcción de payloads `ContinuousMove`, clamping de velocidad y auto-stop.
- **`tests/test_cli.py`**: Argument parser, subcomandos CLI, modo interactivo, atajos y restauración de terminal.

---

## 🔍 Auditoría del Hardware y Roadmap

Para un análisis exhaustivo del hardware de la cámara (Jooan JA-A1A / SoC Novatek), codecs RTSP, detección de movimiento ONVIF, comportamiento del sensor crepuscular y roadmap de nuevas features, consulta el documento:
- 📖 [**docs/FINDINGS.md**](file:///home/crhis/.gemini/antigravity/scratch/camera_ptz/docs/FINDINGS.md)

---

## 📄 Licencia

Código desarrollado para el control de dispositivos ONVIF PTZ de código abierto.
