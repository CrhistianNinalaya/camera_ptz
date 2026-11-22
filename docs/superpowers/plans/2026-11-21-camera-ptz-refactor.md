# Refactorización y Modularización de Control PTZ de Cámara

> [!NOTE]
> **Estado:** **100% COMPLETADO Y VERIFICADO (57/57 tests pytest en verde)**.  
> Esta modularización fue ejecutada con éxito y se conserva intacta bajo el directorio `tools/python_cli` como suite de consola interactiva y utilidades de rescate.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Modularizar el proyecto `camera_ptz` aplicando arquitectura por características, gestión segura de credenciales mediante variables de entorno (`.env` / `.env.example`), higiene de git (`.gitignore`), y control de velocidad para movimientos suaves/graduales.

**Architecture:** El código se estructurará bajo el paquete `src/` dividido por dominios de responsabilidad (`config`, `onvif`, `ptz`, `cli`), desacoplando la comunicación de red, el cálculo criptográfico WS-Security, la lógica de movimiento PTZ y las interfaces de usuario. Las credenciales se gestionarán mediante `python-dotenv` y se incorporarán pruebas unitarias con `pytest`.

**Tech Stack:** Python 3.14, `requests`, `python-dotenv`, `pytest`, ONVIF Profile T (SOAP/XML + WS-Security), RTSP (live555 / H.264).

**Spec:** Requerimientos del usuario: .env / .env.example, .gitignore, separación por features, movimientos no tan drásticos (suaves/micro-pulsos), ejecución mediante superpowers y subagentes.

## Global Constraints

- Nunca commitear credenciales o archivos `.env` a git.
- Mantener compatibilidad con la cámara JOOAN JA-A1A (Timeout ONVIF mínimo de 3.6s: `PT4S`).
- Credenciales por defecto documentadas en `.env.example` usando placeholders.
- Todas las funciones deben incluir type hints y manejo de excepciones estructurado.
- El movimiento suave debe permitir velocidades bajas (`0.1` a `0.2`) con duraciones cortas para evitar giros bruscos.

## Review Focus

1. **Credenciales en git**: Verificar que `.gitignore` ignore `.env` y que `git status` no rastree secretos ni `.jpg`.
2. **Cálculo de WS-Security**: Validar que el Nonce sea aleatorio de 16 bytes y el timestamp sea UTC ISO-8601 compatible.
3. **Restricción de Timeout ONVIF**: Asegurar que ningún payload de `ContinuousMove` envíe `<tt:Timeout>` inferior a `PT3.6S` para que el hardware no descarte la orden.
4. **Manejo de desconexiones / Timeout de red**: Garantizar que las llamadas HTTP capturen `requests.exceptions.RequestException` sin crashear el programa interactivo.
5. **Mapeo de teclas interactivo**: Asegurar que la salida del modo interactivo restablezca correctamente los atributos de la terminal (`termios.tcsetattr`).

---

### Task 1: Configuración de Entorno, Git Hygiene y Dependencias

**Files:**
- Create: `/home/crhis/.gemini/antigravity/scratch/camera_ptz/.gitignore`
- Create: `/home/crhis/.gemini/antigravity/scratch/camera_ptz/.env.example`
- Create: `/home/crhis/.gemini/antigravity/scratch/camera_ptz/.env`
- Create: `/home/crhis/.gemini/antigravity/scratch/camera_ptz/requirements.txt`
- Create: `/home/crhis/.gemini/antigravity/scratch/camera_ptz/src/__init__.py`
- Create: `/home/crhis/.gemini/antigravity/scratch/camera_ptz/src/config.py`
- Create: `/home/crhis/.gemini/antigravity/scratch/camera_ptz/tests/__init__.py`
- Create: `/home/crhis/.gemini/antigravity/scratch/camera_ptz/tests/test_config.py`

**Interfaces:**
- Produces: `CameraConfig` dataclass en `src/config.py` con atributos:
  `camera_ip: str`, `onvif_port: int`, `rtsp_port: int`, `username: str`, `password: str`, `rtsp_password: str`, `ptz_endpoint: str`, `default_speed: float`, `default_duration: float`.

- [ ] **Step 1: Escribir el test que valida la carga de configuración**
  Crear `tests/test_config.py` validando la lectura de variables de entorno y valores por defecto.

- [ ] **Step 2: Ejecutar test para verificar que falla**
  Run: `/home/crhis/.gemini/antigravity/scratch/camera_ptz/venv/bin/pytest tests/test_config.py -v`
  Expected: FAIL (módulo no existe).

- [ ] **Step 3: Implementar `.gitignore`, `.env.example`, `.env`, `requirements.txt` y `src/config.py`**
  - Desetiquetar archivos temporales (`git rm --cached snap_*.jpg __pycache__/*.pyc`).
  - Escribir `.gitignore` completo.
  - Implementar `CameraConfig` en `src/config.py` utilizando `python-dotenv`.

- [ ] **Step 4: Ejecutar test para verificar que pasa**
  Run: `/home/crhis/.gemini/antigravity/scratch/camera_ptz/venv/bin/pytest tests/test_config.py -v`
  Expected: PASS.

- [ ] **Step 5: Commit inicial limpio**
  ```bash
  git add .gitignore .env.example requirements.txt src/ tests/
  git commit -m "chore: setup project structure, gitignore, and config management"
  ```

---

### Task 2: Capa de Comunicación ONVIF y Seguridad WS-Security

**Files:**
- Create: `/home/crhis/.gemini/antigravity/scratch/camera_ptz/src/onvif/__init__.py`
- Create: `/home/crhis/.gemini/antigravity/scratch/camera_ptz/src/onvif/security.py`
- Create: `/home/crhis/.gemini/antigravity/scratch/camera_ptz/src/onvif/client.py`
- Create: `/home/crhis/.gemini/antigravity/scratch/camera_ptz/tests/test_onvif.py`

**Interfaces:**
- Consumes: `CameraConfig` de `src/config.py`
- Produces: `build_wsse_header(username: str, password: str) -> str` en `src/onvif/security.py`
- Produces: `OnvifClient` class en `src/onvif/client.py` con método `send_soap(endpoint: str, body_xml: str) -> requests.Response`

- [ ] **Step 1: Escribir pruebas unitarias para WS-Security y cliente ONVIF**
  Crear `tests/test_onvif.py` verificando estructura de header WSSE (UsernameToken, PasswordDigest SHA1, Nonce Base64, Created UTC).

- [ ] **Step 2: Ejecutar test para verificar que falla**
  Run: `/home/crhis/.gemini/antigravity/scratch/camera_ptz/venv/bin/pytest tests/test_onvif.py -v`
  Expected: FAIL.

- [ ] **Step 3: Implementar `src/onvif/security.py` y `src/onvif/client.py`**
  Modularizar la generación criptográfica de WS-Security y el cliente SOAP con headers HTTP y control de timeouts.

- [ ] **Step 4: Ejecutar test para verificar que pasa**
  Run: `/home/crhis/.gemini/antigravity/scratch/camera_ptz/venv/bin/pytest tests/test_onvif.py -v`
  Expected: PASS.

- [ ] **Step 5: Commit**
  ```bash
  git add src/onvif/ tests/test_onvif.py
  git commit -m "feat(onvif): modularize ws-security and soap client layer"
  ```

---

### Task 3: Servicio de Dominio PTZ con Movimientos Suaves y Perfiles de Velocidad

**Files:**
- Create: `/home/crhis/.gemini/antigravity/scratch/camera_ptz/src/ptz/__init__.py`
- Create: `/home/crhis/.gemini/antigravity/scratch/camera_ptz/src/ptz/constants.py`
- Create: `/home/crhis/.gemini/antigravity/scratch/camera_ptz/src/ptz/service.py`
- Create: `/home/crhis/.gemini/antigravity/scratch/camera_ptz/tests/test_ptz.py`

**Interfaces:**
- Consumes: `CameraConfig` de `src/config.py`, `OnvifClient` de `src/onvif/client.py`
- Produces: `PTZService` class con métodos:
  - `move(direction: str, speed: float, duration: float) -> bool`
  - `move_step(direction: str, speed_mode: str) -> bool` (donde `speed_mode` in `['gentle', 'normal', 'fast']`)
  - `stop() -> bool`
  - `get_status() -> dict`

- [ ] **Step 1: Escribir pruebas para el servicio PTZ**
  Crear `tests/test_ptz.py` probando generación de payloads XML (`ContinuousMove`, `Stop`, `GetStatus`) y mapeo de direcciones y velocidades suaves.

- [ ] **Step 2: Ejecutar test para verificar que falla**
  Run: `/home/crhis/.gemini/antigravity/scratch/camera_ptz/venv/bin/pytest tests/test_ptz.py -v`
  Expected: FAIL.

- [ ] **Step 3: Implementar `src/ptz/constants.py` y `src/ptz/service.py`**
  - Definir velocidades: `GENTLE = 0.15` (suave), `NORMAL = 0.35`, `FAST = 0.75`.
  - Definir duraciones de pulso: `0.4s` a `0.8s` para evitar giros drásticos.
  - Asegurar `Timeout="PT4S"` en el envelope SOAP.

- [ ] **Step 4: Ejecutar test para verificar que pasa**
  Run: `/home/crhis/.gemini/antigravity/scratch/camera_ptz/venv/bin/pytest tests/test_ptz.py -v`
  Expected: PASS.

- [ ] **Step 5: Commit**
  ```bash
  git add src/ptz/ tests/test_ptz.py
  git commit -m "feat(ptz): implement PTZ service with customizable gentle speed profiles"
  ```

---

### Task 4: CLI, Controlador Interactivo y Punto de Entrada Unificado

**Files:**
- Create: `/home/crhis/.gemini/antigravity/scratch/camera_ptz/src/cli/__init__.py`
- Create: `/home/crhis/.gemini/antigravity/scratch/camera_ptz/src/cli/interactive.py`
- Create: `/home/crhis/.gemini/antigravity/scratch/camera_ptz/main.py`
- Create: `/home/crhis/.gemini/antigravity/scratch/camera_ptz/README.md`
- Delete: Scripts temporales obsoletos (`interactive_ptz.py`, `ptz_controller.py`, `test_media_profiles.py`, `probe_camera.py`)

**Interfaces:**
- Consumes: `PTZService` de `src/ptz/service.py`, `CameraConfig` de `src/config.py`
- Produces: `main.py` CLI con subcomandos `interactive`, `move`, `status`, `stop`.

- [ ] **Step 1: Implementar `src/cli/interactive.py`**
  Controlador WASD y flechas con opción en tiempo real para alternar velocidad:
  - Tecla `1`: Modo Suave (GENTLE - giro muy leve)
  - Tecla `2`: Modo Normal (NORMAL)
  - Tecla `3`: Modo Rápido (FAST)
  - Restablecimiento seguro de terminal con `try/finally`.

- [ ] **Step 2: Implementar `main.py` con `argparse`**
  Soporte para:
  - `python main.py interactive`
  - `python main.py move left --speed gentle --duration 0.5`
  - `python main.py status`
  - `python main.py stop`

- [ ] **Step 3: Redactar `README.md` y limpiar scripts planos antiguos**
  Explicar cómo iniciar el entorno, configurar `.env`, ver el video en VLC y ejecutar el controlador.

- [ ] **Step 4: Ejecutar suite de pruebas completa**
  Run: `/home/crhis/.gemini/antigravity/scratch/camera_ptz/venv/bin/pytest -v`
  Expected: 100% PASS.

- [ ] **Step 5: Commit final**
  ```bash
  git add -A
  git commit -m "feat(cli): add unified CLI, interactive controller with speed toggle, and README"
  ```
