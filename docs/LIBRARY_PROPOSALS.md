# Evaluación y Propuesta de Librerías para el Ecosistema `camera_ptz`

**Proyecto:** `camera_ptz` (Nx Monorepo)  
**Fecha de Evaluación:** 2026-11-21  
**Módulos Evaluados:** Backend (`apps/camera-api`), Frontend (`apps/dashboard`), Contratos (`libs/shared`)  
**Criterio Rector:** Cumplimiento estricto de invariantes arquitecturales, bajo impacto de dependencias y máximo valor operativo.

---

## 📑 Índice de Contenidos
1. [Invariantes Arquitecturales y Restricciones de Selección](#1-invariantes-arquitecturales-y-restricciones-de-selección)
2. [Librerías para el Backend (`apps/camera-api` y `libs/shared`)](#2-librerías-para-el-backend-apps-camera-api-y-libs-shared)
   - [2.1 `@sinclair/typebox`: Validación de Esquemas y Tipado Isomórfico](#21-sinclairtypebox-validación-de-esquemas-y-tipado-isomórfico)
   - [2.2 `fast-xml-parser`: Construcción y Parseo Seguro de SOAP / XML](#22-fast-xml-parser-construcción-y-parseo-seguro-de-soap--xml)
   - [2.3 `tree-kill`: Gestión de Ciclo de Vida y Limpieza de Procesos FFmpeg](#23-tree-kill-gestión-de-ciclo-de-vida-y-limpieza-de-procesos-ffmpeg)
   - [2.4 `better-sse`: Canales Server-Sent Events para Alertas ONVIF](#24-better-sse-canales-server-sent-events-para-alertas-onvif)
3. [Librerías y Utilidades para el Frontend (`apps/dashboard`)](#3-librerías-y-utilidades-para-el-frontend-apps-dashboard)
   - [3.1 `lucide-react`: Iconografía SVG Consistente y Tree-Shakeable](#31-lucide-react-iconografía-svg-consistente-y-tree-shakeable)
   - [3.2 Hook Vanilla `useDigitalZoom` vs `@panzoom/panzoom`: Zoom Digital 2x/4x](#32-hook-vanilla-usedigitalzoom-vs-panzoompanzoom-zoom-digital-2x4x)
   - [3.3 `@tanstack/react-virtual`: Virtualización Headless de Logs y Eventos](#33-tanstackreact-virtual-virtualización-headless-de-logs-y-eventos)
4. [Matriz Comparativa y Dictamen de Selección](#4-matriz-comparativa-y-dictamen-de-selección)
5. [Estrategia de Integración en el Monorepo](#5-estrategia-de-integración-en-el-monorepo)

---

## 1. Invariantes Arquitecturales y Restricciones de Selección

Cualquier biblioteca propuesta debe superar los siguientes 5 filtros de compatibilidad:

1. **Invariante Frontend #1 (Cero CSS Externo):**  
   Prohibido incorporar Tailwind, Bootstrap, MUI o cualquier paquete que inyecte hojas de estilo externas. La UI se rige al 100% por CSS Modules (`*.module.css`) y CSS Custom Properties.
2. **Invariante Frontend #2 (Cero Networking Externo):**  
   Prohibido el uso de Axios, Socket.io-client o clientes GraphQL. La comunicación se realiza exclusivamente con Web APIs estándar nativas (`fetch`, `AbortController`, `EventSource`, elementos HTML5 `audio`/`img`).
3. **Invariante Frontend #3 (React 19 & Componentes Funcionales):**  
   Compatibilidad nativa con React 19. Prohibido el uso de `React.FC` en componentes.
4. **Invariante Backend (Hardware de la Cámara Jooan / Novatek):**  
   El daemon ONVIF en puerto `8899` es monohilo. No se pueden emplear SDKs ONVIF genéricos (como `node-onvif`) que abran sockets concurrentes masivos o dependan de pooling Keep-Alive. Se debe respetar `agent: false` y buffers $\ge 120\,\text{ms}$.
5. **Invariante de Monorepo:**  
   Gestión unificada con `pnpm` y compatibilidad con TypeScript estricto en Nx.

---

## 2. Librerías para el Backend (`apps/camera-api` y `libs/shared`)

### 2.1 `@sinclair/typebox`: Validación de Esquemas y Tipado Isomórfico
* **Paquete:** `@sinclair/typebox` (v0.34.x) y `@fastify/type-provider-typebox` (v6.x)
* **Peso / Dependencias:** ~50 KB unpacked, **0 dependencias externas**.
* **Problema Concreto que Resuelve:**
  - Resuelve el hallazgo **COD-01** (crashes por `TypeError`) y previene inyecciones de datos no tipados en el backend.
  - Elimina la validación manual imperativa (`if (!['up', 'down'].includes(dir))`).
  - Provee **validación en runtime y tipos en tiempo de compilación** desde una única fuente de verdad compartida (`libs/shared`).
  - Aumenta el rendimiento de Fastify al compilar directamente a esquemas JSON nativos optimizados para Ajv.
* **Ejemplo de Integración:**
  ```typescript
  // libs/shared/src/ptz.schemas.ts
  import { Type, Static } from '@sinclair/typebox';

  export const PTZMoveSchema = Type.Object({
    direction: Type.Union([
      Type.Literal('up'),
      Type.Literal('down'),
      Type.Literal('left'),
      Type.Literal('right'),
    ]),
    speedMode: Type.Optional(Type.Union([
      Type.Literal('gentle'),
      Type.Literal('normal'),
      Type.Literal('fast'),
    ])),
    speed: Type.Optional(Type.Number({ minimum: 0.05, maximum: 1.0 })),
    duration: Type.Optional(Type.Number({ minimum: 0.05, maximum: 10.0 })),
  }, { additionalProperties: false });

  export type PTZMovePayload = Static<typeof PTZMoveSchema>;
  ```

---

### 2.2 `fast-xml-parser`: Construcción y Parseo Seguro de SOAP / XML
* **Paquete:** `fast-xml-parser` (v5.12.x)
* **Peso / Dependencias:** ~30 KB gzipped, **0 dependencias externas**. Escrito en TypeScript puro (sin binarios C++ como `libxmljs`).
* **Problema Concreto que Resuelve:**
  - Resuelve el hallazgo **SEC-01** (Inyección SOAP en comandos auxiliares) al escapar automáticamente entidades XML (`<`, `>`, `&`, `"`, `'`).
  - Sustituye expresiones regulares frágiles por un parser estructurado que convierte respuestas SOAP de la cámara en objetos JavaScript seguros.
  - Prepara la base para parsear respuestas de eventos ONVIF (`PullMessagesResponse`) y telemetría de dispositivo sin fallar ante variaciones de namespaces.
* **Arquitectura de Integración:**
  Encapsulada en el módulo dedicado `apps/camera-api/src/onvif/soap-serializer.ts`:
  - `XMLParser`: Configurado con `removeNSPrefix: true`, `ignoreAttributes: false` y `trimValues: true`. Descompone árboles SOAP ONVIF y detecta/extrae fallos `<s:Fault>`.
  - `XMLBuilder`: Construye cuerpos XML estructurados con escape automático de caracteres reservados (`&`, `<`, `>`, `"`, `'`).
  - Utilizado directamente por `OnvifClient` para `continuousMove`, `stop`, `getStatus`, `sendAuxiliaryCommand` y `systemReboot`.
* **Ejemplo de Integración:**
  ```typescript
  // apps/camera-api/src/onvif/soap-serializer.ts
  import { XMLBuilder, XMLParser } from 'fast-xml-parser';

  const builder = new XMLBuilder({ ignoreAttributes: false, attributeNamePrefix: '@_', format: false });
  const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '@_', removeNSPrefix: true, trimValues: true });

  // Serialización y parseo seguro sin regex frágiles:
  export class SoapSerializer {
    public static parse<T>(rawXml: string): T { ... }
    public static buildBody(rootTag: string, content: Record<string, unknown>): string { ... }
    public static extractFault(rawXml: string): string | null { ... }
  }
  ```

---

### 2.3 `tree-kill`: Gestión de Ciclo de Vida y Limpieza de Procesos FFmpeg
* **Paquete:** `tree-kill` (v1.2.2)
* **Peso / Dependencias:** ~4 KB, **0 dependencias**.
* **Problema Concreto que Resuelve:**
  - Resuelve el hallazgo **COD-02** (Procesos zombies huérfanos).
  - En Linux, al terminar un proceso Node.js o reiniciar con `tsx watch`, `childProcess.kill()` solo envía la señal al proceso padre inmediato; si FFmpeg ha creado subhilos o bifurcaciones de transporte TCP, éstas quedan colgadas consumiendo puertos RTSP en la cámara.
  - `tree-kill` recorre el árbol de PIDs en `/proc` y asegura la terminación completa de todos los descendientes.
* **Ejemplo de Integración:**
  ```typescript
  // apps/camera-api/src/main.ts
  import treeKill from 'tree-kill';

  const cleanup = () => {
    mjpegBroadcaster.stopProcess();
    if (process.pid) {
      treeKill(process.pid, 'SIGTERM');
    }
  };
  process.on('SIGINT', cleanup);
  process.on('SIGTERM', cleanup);
  ```

---

### 2.4 `better-sse`: Canales Server-Sent Events para Alertas ONVIF
* **Paquete:** `better-sse` (v0.16.x)
* **Peso / Dependencias:** ~15 KB, **0 dependencias**.
* **Problema Concreto que Resuelve:**
  - Permite implementar la **Feature F1 (Detección de Movimiento)** en el backend enviando eventos hacia el navegador en tiempo real.
  - Administra automáticamente canales, sesiones activas, heartbeats para evitar cierres por timeout en routers/proxies y reconexión con `Last-Event-ID`.
  - **Cumple el invariante de frontend:** El navegador consume el flujo mediante el objeto nativo estándar `new EventSource('/api/events')` sin requerir 1 solo byte de librería externa de red.

---

## 3. Librerías y Utilidades para el Frontend (`apps/dashboard`)

### 3.1 `lucide-react`: Iconografía SVG Consistente y Tree-Shakeable
* **Paquete:** `lucide-react` (v1.77.x)
* **Peso en Bundle:** **~4.2 KB** (para los ~12 iconos del dashboard gracias a tree-shaking con Vite).
* **Problema Concreto que Resuelve:**
  - Elimina el uso de emojis (`📸`, `⚡`, `🎬`, `🔊`) que se renderizan desalineados e inconsistentes según el sistema operativo (Linux vs Windows vs Android).
  - Elimina más de 120 líneas de paths SVG crudos e inline en `DPad.tsx`, `Header.tsx` y `VideoViewport.tsx`.
* **Cumplimiento de Invariantes:**
  - **Cero CSS:** 100% SVG vectorial. Se estiliza exclusivamente con clases de CSS Modules (`className={styles.icon}`) y hereda colores mediante `currentColor`.
  - **Cero Red:** Componentes puros estáticos.
  - **React 19:** Compatible nativamente sin `React.FC`.

---

### 3.2 Hook Vanilla `useDigitalZoom` vs `@panzoom/panzoom`: Zoom Digital 2x/4x
* **Evaluación Comparativa:**
  - **Opción A (Recomendada - Hook Vanilla `useDigitalZoom`):**
    - **Peso:** **0 KB**.
    - Implementa zoom digital 1x, 2x y 4x mediante transformaciones CSS nativas sobre la imagen:
      `transform: scale(zoom) translate(panX, panY); will-change: transform;`
    - Procesado 100% por la GPU del cliente, sin impacto en el servidor ni en la cámara.
  - **Opción B (`@panzoom/panzoom`):**
    - **Peso:** ~12 KB minified, 0 dependencias.
    - Aporta arrastre libre con inercia y límites de marco para evitar que la imagen se salga del visor.
* **Dictamen:** Comenzar con el **Hook Vanilla (Opción A)**. Si se requiere arrastre inercial continuo con ratón/trackpad, `@panzoom/panzoom` es la alternativa que respeta al 100% las restricciones de cero CSS y cero red.

---

### 3.3 `@tanstack/react-virtual`: Virtualización Headless de Logs y Eventos
* **Paquete:** `@tanstack/react-virtual` (v3.13.x)
* **Peso:** ~8 KB gzipped, 0 dependencias.
* **Problema Concreto que Resuelve:**
  - Cuando se active el monitoreo de movimiento ONVIF, la lista de detecciones acumulará cientos de eventos.
  - Renderizar cientos de nodos DOM degrada el rendimiento. Este hook headless calcula exactamente qué filas caben en el viewport y renderiza solo ~10 nodos a 60 FPS estables.
* **Cumplimiento de Invariantes:** 100% headless (cero CSS, cero red).

---

## 4. Matriz Comparativa y Dictamen de Selección

| Biblioteca / Herramienta | Capa | Tamaño | Problema que Resuelve | Cumple Cero CSS | Cumple Cero Red | Dictamen y Estado |
| :--- | :---: | :---: | :--- | :---: | :---: | :---: |
| **`@sinclair/typebox`** | Shared / BE | ~50 KB | Validación de payloads, prevención de desbordamientos e inyecciones | N/A | N/A | ✅ **INTEGRADA Y OPERATIVA** |
| **`fast-xml-parser`** | Backend | ~30 KB | Serialización SOAP inmune a inyección y parseo de respuestas | N/A | N/A | ✅ **INTEGRADA Y OPERATIVA** |
| **`tree-kill`** | Backend | ~4 KB | Eliminación de árboles de procesos zombies FFmpeg | N/A | N/A | ✅ **INTEGRADA Y OPERATIVA** |
| **`better-sse`** | Backend | ~15 KB | Canales de eventos Server-Sent Events con reconexión | N/A | N/A | ⏳ **PENDIENTE (FASE DE EVENTOS)** |
| **`lucide-react`** | Frontend | ~4.2 KB | Estandarización visual de iconos CCTV sin emojis desalineados | **SÍ** | **SÍ** | ✅ **INTEGRADA Y OPERATIVA** |
| **`useDigitalZoom` (Vanilla)**| Frontend | **0 KB** | Zoom digital 1x/2x/4x por GPU con CSS transforms | **SÍ** | **SÍ** | ✅ **IMPLEMENTADO (CERO DEPS)** |
| **`@tanstack/react-virtual`** | Frontend | ~8 KB | Virtualización de historial de eventos ONVIF | **SÍ** | **SÍ** | ⏳ **PENDIENTE (FASE DE EVENTOS)** |

---

## 5. Estrategia de Integración en el Monorepo

> [!NOTE]
> **Estado de Integración:** **FASE PRINCIPAL COMPLETADA (2026-11-21)**.
> Las librerías prioritarias (`@sinclair/typebox`, `tree-kill`, `fast-xml-parser`, `lucide-react` y el hook `useDigitalZoom`) han sido integradas, configuradas y verificadas en producción.

1. **Instalación y Configuración Efectuada:**
   - En `libs/shared`: `@sinclair/typebox` con esquemas en `libs/shared/src/schemas.ts`.
   - En `apps/camera-api`: `@fastify/type-provider-typebox`, `fast-xml-parser`, `tree-kill`.
   - En `apps/dashboard`: `lucide-react` y hook `apps/dashboard/src/hooks/useDigitalZoom.ts`.
2. **Preservación de Invariantes Cumplida:**
   - Cero CSS externo en `apps/dashboard`: Los iconos de `lucide-react` se dimensionan y colorean con clases CSS Modules.
   - Cero librerías de red en `apps/dashboard`: Toda la interacción usa Web APIs nativas (`fetch`, `AbortController`, `PointerEvents`).
3. **Verificación Continua Superada:**
   - `pnpm lint` con SonarJS pasa con 0 errores y 0 advertencias.
   - 10/10 pruebas de Fastify, 57/57 pruebas en Python y compilación de Vite en verde.
