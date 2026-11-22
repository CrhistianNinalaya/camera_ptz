# Technical Specification: Ultra-Low Latency Video Streaming via WebRTC (Option 3)

## 1. Executive Summary & Motivation

### 1.1 Context & Problem Statement
During operational testing, a marked disparity in playback latency was observed when comparing direct media player playback (VLC via RTSP) against the web dashboard UI:
- **VLC Direct RTSP (`rtsp://<camera-ip>:554/live/ch0`):** ~200ms – 400ms end-to-end latency.
- **Web Dashboard UI (`/api/stream` via MJPEG over HTTP):** ~1,500ms – 4,000ms+ latency, with noticeable temporal drift (lag accumulating over time during active sessions).

For a motorized PTZ security camera, this latency causes severe **control overshoot**: the operator sends a pan/tilt command, perceives no immediate feedback on screen, holds the control key longer than intended, and the physical camera rotates past the target before the video feed reflects the movement.

### 1.2 Root Cause Analysis
1. **Transcoding Bottleneck:** The Jooan JA-A1A camera outputs native H.264 High Profile video at 15 fps (bitrate ~677 Kbps). The current backend pipeline decodes this H.264 stream and re-encodes each frame into JPEG (`-vcodec mjpeg -q:v 4`), exploding the outbound stream to **~11.3 Mbps** (a 16x bandwidth increase) and burdening the server CPU.
2. **Buffer Drift in Browser `<img />` Tags:** Chromium and WebKit do not provide jitter buffers or frame-dropping policies for `multipart/x-mixed-replace` streams loaded inside `<img />` tags. Any momentary rendering pause or TCP window adjustment causes frames to queue up in the browser's HTTP buffer; the browser renders them chronologically without ever skipping stale frames, causing perpetual latency drift.
3. **Separate Audio Pipeline:** Audio is transcoded to MP3 in an independent FFmpeg process (`/api/audio`), causing audio/video desynchronization.

### 1.3 Target Objective
Transition the live video and audio streaming pipeline to **WebRTC (Option 3)**, utilizing **zero-transcode H.264 passthrough** to achieve:
- **Sub-150ms glass-to-glass latency** (real-time feedback matching or beating VLC).
- **Zero buffer drift:** Real-time RTP packet delivery over UDP with automatic stale-packet dropping.
- **Microsecond A/V synchronization:** Audio and video delivered synchronously inside a single `MediaStream`.
- **~94% bandwidth reduction:** Dropping from ~11.3 Mbps (MJPEG) back to ~0.7 Mbps (native H.264).
- **Negligible server CPU load:** Eliminating software JPEG re-encoding.

---

## 2. Architectural Design & Invariants

### 2.1 WebRTC Protocol Standard: WHEP (RFC 9619)
Streaming will use the **WebRTC HTTP Egress Protocol (WHEP - RFC 9619)**. With frontend logic and networking libraries permitted (only external CSS libraries are prohibited), the implementation benefits from flexible client architecture:
- **Path A (Recommended - Lightweight WHEP Client Library):** Use a battle-tested, headless WHEP client library such as `@eyevinn/whep-client` (~3KB, zero CSS). This library manages Trickle ICE, SDP renegotiation, connection timeouts, and automatic reconnection out of the box with zero boilerplate.
- **Path B (Zero-dependency Native WebRTC):** Alternatively, implement via native `RTCPeerConnection` and standard `fetch()` if a zero-dependency approach is preferred.

```
┌─────────────────┐       RTSP (H.264 + G.711a)        ┌────────────────────────────┐
│ Jooan JA-A1A    │ ─────────────────────────────────> │ WebRTC Media Gateway       │
│ Camera (:554)   │                                    │ (go2rtc / embedded bridge) │
└─────────────────┘                                    └────────────────────────────┘
                                                                 ▲          │
                                                WHEP Signaling   │          │ RTP Media
                                            (HTTP POST SDP / ICE)│          │ (SRTP over UDP)
                                                                 │          ▼
┌──────────────────────────────────────────────────────┐       ┌────────────────────────────┐
│ Fastify API (/api/webrtc/whep)                       │ <───> │ Web Browser Dashboard      │
│ Orchestrates Channel Switch & Privacy Standby Lockout│       │ VideoViewport (<video>)    │
│                                                      │       │ + @eyevinn/whep-client     │
└──────────────────────────────────────────────────────┘       └────────────────────────────┘
```

### 2.2 System Invariants & Constraints Compliance
1. **PTZ Socket Safety (Port 8899):** The ONVIF daemon on port 8899 remains completely isolated and single-threaded. WebRTC affects only media egress (port 554 RTSP and WebRTC UDP ports). Inter-request delays (>= 120ms) and PTZ safety guarantees remain intact.
2. **Frontend Architecture & Library Rules:**
   - **Frontend libraries are permitted:** Logic, networking, utility, and media streaming libraries are fully allowed (e.g., `@eyevinn/whep-client`, `lucide-react`, headless helpers).
   - **Zero external CSS libraries:** No Tailwind, Bootstrap, component frameworks with bundled CSS, or styled-components (100% CSS Modules + CSS variables only).
   - **No `React.FC`:** Standard function component declarations only.
   - **Standard HTML5 `<video>` element:** Explicit `playsInline`, `muted` by default (with user un-mute control compliant with WCAG 1.4.2 Audio Control), and integer dimensions preventing layout shift.
3. **Monorepo Invariants:** Managed in Nx with `pnpm`. Fastify API unit tests, Python CLI tests, and frontend build must pass with 0 errors and 0 lint warnings.

---

## 3. WebRTC Media Gateway Architecture

### 3.1 Gateway Selection
Two architectural models were evaluated for bridging the camera's RTSP stream to browser WebRTC:

| Option | Architecture | Pros | Cons | Recommendation |
| :--- | :--- | :--- | :--- | :--- |
| **Option 3A: `go2rtc` Sidecar Binary** | Standalone single-binary Go daemon managed as a local process/service | Industry standard (Home Assistant, Frigate); zero-transcode H.264 passthrough; native WHEP support; microsecond remuxing; <15MB RAM. | Additional binary artifact to package in deployments. | **Primary / Recommended** |
| **Option 3B: Pure TypeScript WebRTC Gateway (`werift`)** | Embedded TypeScript library inside `apps/camera-api` | 100% in-process Node.js; no external sidecar process needed. | Higher Node.js CPU overhead handling RTP packet parsing; newer codebase. | Fallback / Alternative |

### 3.2 Stream Ingestion & Codec Handling
* **Video:** Passthrough (`copy`). The camera's main channel (`/live/ch0`) delivers `H.264 High Profile, 2304x1296 @ 15fps`. Browsers natively support H.264 decode via hardware acceleration.
* **Audio:** The camera delivers `PCM A-law (G.711a)` at 8000 Hz. WebRTC natively supports `PCMA` (payload type 8). If client SDP requires Opus, lightweight audio-only transcoding (`pcm_alaw` -> `opus` 48kHz mono) is performed with minimal CPU (<1%).

---

## 4. API Contracts & Backend Specifications (`camera-api`)

### 4.1 WHEP Endpoints (`apps/camera-api/src/routes/webrtc.routes.ts`)

#### 1. Initiate Stream Session
* **Method:** `POST /api/webrtc/whep?channel=main|sub`
* **Headers:**
  - `Content-Type: application/sdp`
* **Body:** Client SDP Offer generated by `peerConnection.createOffer()`.
* **Behavior:**
  1. If `isStandby()` is active, immediately return `HTTP 503 Service Unavailable`.
  2. Forward/exchange SDP with the WebRTC Gateway.
  3. Return server SDP Answer.
* **Response:**
  - `HTTP 201 Created`
  - `Content-Type: application/sdp`
  - `Location: /api/webrtc/whep/<sessionId>` (used for session termination / trickle ICE)
  - Body: Server SDP Answer.

#### 2. Terminate Stream Session
* **Method:** `DELETE /api/webrtc/whep/:sessionId`
* **Behavior:** Frees WebRTC peer connection resources immediately upon unmount, channel switch, or tab closure.
* **Response:** `HTTP 200 OK` or `HTTP 204 No Content`.

### 4.2 Integration with Privacy Standby Mode
When `POST /api/stream/standby` is called with `{ enabled: true }`:
1. The backend immediately dispatches `DELETE` to all active WebRTC sessions.
2. WebRTC gateway disconnects the incoming RTSP pull from the camera.
3. Network traffic between server and camera drops to 0 Kbps.
4. Incoming WHEP offers return `HTTP 503`.

---

## 5. Frontend Implementation Specification (`dashboard`)

### 5.1 Component Upgrade: `VideoViewport.tsx`
Replace the legacy `<img />` tag with a modern, accessible `<video>` player:

```tsx
<video
  ref={videoRef}
  className={styles.videoFeed}
  autoPlay
  playsInline
  muted={isMuted}
  style={transformStyle}
  aria-label="Transmisión en vivo cámara PTZ WebRTC"
/>
```

### 5.2 Hook Architecture: `useWebRTCStream.ts`

Given that frontend logic/streaming libraries are permitted, the hook can leverage a dedicated headless client or implement native WebRTC:

#### Path A: Utilizing `@eyevinn/whep-client` (Recommended)
`@eyevinn/whep-client` is the industry-standard, lightweight (~3KB), headless WHEP client:
```typescript
import { WhepClient } from '@eyevinn/whep-client';

// Simple, robust lifecycle managed by the library:
const client = new WhepClient({
  endpoint: `/api/webrtc/whep?channel=${channel}`,
  videoElement: videoRef.current,
  opts: {
    iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
  },
});
await client.load();
```
**Benefits:**
- Automatically manages RFC 9619 compliant SDP exchange, Trickle ICE (`PATCH` requests), ICE restarts, and connection recovery.
- Cuts frontend WebRTC custom boilerplate from ~150 lines down to ~40 lines.
- Zero CSS footprint (100% logic and networking).

#### Path B: Native `RTCPeerConnection` (Zero-dependency Alternative)
If avoiding third-party packages is preferred, implement directly via native WebRTC APIs:
- **Connection Lifecycle:**
  1. Instantiates `new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] })`.
  2. Adds transceivers for incoming video and audio (`direction: 'recvonly'`).
  3. Calls `peerConnection.createOffer()`, sets `setLocalDescription()`.
  4. Dispatches SDP to `/api/webrtc/whep?channel=${channel}` via native `fetch()` with `AbortController`.
  5. Applies SDP Answer via `setRemoteDescription()`.
  6. Attaches `event.streams[0]` to `videoRef.current.srcObject`.
- **ICE Disconnection & Auto-Recovery:**
  - Listens to `connectionstatechange` and `iceconnectionstatechange`.
  - Reconnects automatically with exponential backoff on failure.

#### Fallback Strategy (Applicable to both Paths)
If WebRTC fails to establish a media track within 4.5 seconds (e.g., restrictive corporate NAT blocking UDP), automatically fallback to the legacy `/api/stream` MJPEG stream and display an indicator: `Streaming: MJPEG (Fallback)`.

### 5.3 Modern Web Standards & Audio Policy Handling
1. **WCAG 1.4.2 Audio Control & Browser Autoplay Compliance:**
   - Browsers block unmuted autoplay without prior user interaction.
   - The `<video>` element starts `muted={true}`.
   - The microphone button in `MediaToolbar` toggles `videoRef.current.muted = false` directly on the active WebRTC stream, removing the secondary `<audio>` element and achieving frame-accurate lipsync.
2. **Digital Zoom & Pan Continuity:**
   - The CSS transform matrix in `useDigitalZoom` applies cleanly to `<video>` exactly as it did to `<img />`, maintaining 1x/2x/4x digital pan/zoom functionality.
3. **Reduced Motion Adaptation:**
   - Respects `prefers-reduced-motion: reduce` for UI HUD transitions and overlays.

---

## 6. Performance & Telemetry Validation Metrics

| Metric | Legacy MJPEG (`/api/stream`) | Target WebRTC (Option 3) | Target Verification Command / Tool |
| :--- | :--- | :--- | :--- |
| **Glass-to-Glass Latency** | 1,500ms – 4,000ms | **< 150ms** | Stopwatch video frame comparison against VLC |
| **Frame Drift (after 10 min)** | +1,000ms – 3,000ms | **0ms (Constant)** | In-browser timestamp burn-in delta measurement |
| **Bandwidth (Main 2K)** | ~11.3 Mbps | **~0.68 Mbps** | Browser DevTools Network tab transfer rate |
| **Server CPU Load (Stream)** | 35% – 70% of 1 core | **< 2% of 1 core** | `top` / `htop` during 2K active streaming |
| **Audio/Video Sync Delta** | 800ms – 2,500ms | **< 20ms** | Chrome `chrome://webrtc-internals` audio/video jitter buffer |

---

## 7. Migration Plan & Step-by-Step Implementation Roadmap

```mermaid
graph TD
    A["Fase 1: Gateway Integration & WHEP Endpoint"] --> B["Fase 2: useWebRTCStream Hook in Dashboard"]
    B --> C["Fase 3: Unified Audio & Video Controls"]
    C --> D["Fase 4: Privacy Standby & Channel Switching"]
    D --> E["Fase 5: Verification, Benchmarking & Fallback Gate"]
```

1. **Step 1: Gateway Setup & Contracts:** Configure the WHEP ingress/egress proxy inside `apps/camera-api` and define shared schemas in `libs/shared`.
2. **Step 2: Client Hook & Viewport Refactor:** Implement `useWebRTCStream` in `apps/dashboard`, integrating `<video>` with digital zoom.
3. **Step 3: Unified Audio Integration:** Route audio through the WebRTC `MediaStreamTrack`, deprecating the separate `/api/audio` pipeline.
4. **Step 4: Standby & Channel Controls:** Wire stream termination on privacy mode and renegotiation on 2K / 360p toggle.
5. **Step 5: Automated & Manual Verification:** Execute `pnpm lint`, Vitest tests, Pytest suite, and measure real-world latency against VLC.

---

## 8. Implementation Status & Deliverables Record

| Component / Task | Status | Implementation Details |
| :--- | :---: | :--- |
| **Media Gateway (`go2rtc`)** | **COMPLETED** | Deployed `go2rtc v1.9.8 linux/amd64` in `tools/go2rtc/`. Registered as `streaming-gateway` Nx project in `tools/go2rtc/project.json`. Launcher script `tools/scripts/start-go2rtc.sh` handles default camera env vars (`CAMERA_IP=192.168.1.77`, port 554, `admin`). Integrated into `pnpm dev` (`--parallel=3`). |
| **Shared Schemas (`libs/shared`)** | **COMPLETED** | Exported `WHEPQuerySchema`, `WHEPSessionParamsSchema`, `WebRTCConnectionState`, `StreamProtocol`, and `StreamTelemetry` in `libs/shared/src/schemas.ts` and `stream.types.ts`. |
| **Fastify WHEP Proxy (`apps/camera-api`)** | **COMPLETED** | Implemented `POST`, `PATCH`, `DELETE` at `/api/webrtc/whep` in `apps/camera-api/src/routes/webrtc.routes.ts`. Upstream target correctly routed to `go2rtc` `/api/webrtc?src=camera_<channel>`. Returns `503 Service Unavailable` on Privacy Standby. Auto-pruning session reaper enabled. |
| **Privacy Standby Integration** | **COMPLETED** | `onStandbyChange` hook in `apps/camera-api/src/main.ts` immediately terminates active WebRTC sessions with `terminateAllWebRTCSessions()`. |
| **Frontend Hook (`useWebRTCStream`)** | **COMPLETED** | Implemented in `apps/dashboard/src/hooks/useWebRTCStream.ts`. Native `RTCPeerConnection` (Path B per Section 2.1) with 4.5s fallback guard, ICE candidate gathering, periodic telemetry polling (RTT/FPS), in-flight unmount abort cleanup, and `pagehide` session termination with `keepalive: true`. |
| **HTML5 `<video>` Viewport** | **COMPLETED** | `VideoViewport.tsx` upgraded from `<img>` to HTML5 `<video autoPlay playsInline muted width={1920} height={1080}>`. Integrates `useDigitalZoom` CSS transform matrix seamlessly across WebRTC video and MJPEG fallback `<img>`. Badges: `⚡ WebRTC` (green) and `⚠️ MJPEG (Fallback)`. |
| **Unified Audio Controls** | **COMPLETED** | Removed redundant `<audio>` element from `MediaToolbar.tsx`. Mute toggle and volume slider connect directly to the active WebRTC `<video>` audio track. Audio controls automatically disable with tooltip when in MJPEG fallback. |
| **Cloudflare Remote Tunnel** | **COMPLETED** | Exposed development workstation on public HTTPS via `cloudflared tunnel --url http://localhost:3000`. |

### Verification Gate Results
- **ESLint & SonarJS (`pnpm lint`):** PASS (0 errors, 0 warnings).
- **Fastify API Test Suite (`pnpm --filter camera-api test`):** PASS (28/28 tests green).
- **Python CLI Test Suite (`pnpm test:python`):** PASS (57/57 tests green).
- **Dashboard Production Build (`pnpm --filter dashboard build`):** PASS (Clean Vite/TypeScript build in 2.11s).

