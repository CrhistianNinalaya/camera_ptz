# Image Enhancement & Real-Time CAS Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement real-time visual definition enhancements and contrast-adaptive sharpening (AMD CAS) on the PTZ camera dashboard, optimizing base 1x presentation, sharp digital zoom (2x, 4x) via WebGL, and high-fidelity snapshot capture.

**Architecture:**
1. **Frontend Base (`dashboard`):** Configure optimal video texture rendering and color calibration in CSS (`image-rendering: crisp-edges`, subtle contrast/saturation curves) on the native `<video>` element.
2. **Frontend WebGL Enhancer (`dashboard`):** Implement a modular WebGL Contrast Adaptive Sharpening (CAS) shader engine (`casShader.ts`) and hook (`useVideoCanvasEnhancer.ts`) using standard `requestVideoFrameCallback()`. Active strictly when `zoom > 1` with lifecycle suspension on idle/background tabs to ensure 0% overhead at 1x.
3. **Backend Snapshot Enhancement (`camera-api`):** Upgrade `captureSnapshot` to generate high-definition frames with `-q:v 2` and FFmpeg CAS filtering for forensic clarity.

**Tech Stack:** React 19, WebGL 1/2, GLSL Fragment Shaders (AMD CAS), CSS Modules, Fastify 5.x, FFmpeg, Vitest.

**Spec:** [`docs/WEBRTC_IMAGE_ENHANCEMENT_RECOMMENDATIONS.md`](file:///home/crhis/Documents/Dev/camera_ptz/docs/WEBRTC_IMAGE_ENHANCEMENT_RECOMMENDATIONS.md)

---

## Global Constraints

- Monorepo Nx managed with `pnpm`.
- Frontend: Zero external CSS libraries (100% CSS Modules + CSS variables only).
- Frontend: Zero external networking libraries (`fetch`, native `RTCPeerConnection`, `AbortController`).
- Do NOT use `React.FC` in any React components.
- PTZ socket safety: Daemon on port 8899 remains isolated with inter-request buffer >= 120ms.
- WebRTC zero-transcode integrity: Backend must NOT decode or transcode live WebRTC video frames.
- Mandatory quality gate: `pnpm lint` (ESLint + SonarJS) must pass with 0 errors and 0 warnings before finishing any task.
- Test suites must pass cleanly: `pnpm --filter camera-api test`, `pnpm test:python`, and `pnpm --filter dashboard build`.

## Review Focus

1. **Zero Overhead at 1x Zoom:** Verify that the WebGL rendering loop and `requestVideoFrameCallback` are completely dormant when `zoom === 1`, leaving `<video>` playing at native hardware decode performance.
2. **Tab Visibility Suspension:** When the browser tab is hidden or backgrounded, cancel animation/frame callbacks to prevent battery or GPU drain.
3. **Digital Pan/Zoom Coordinate Parity:** Ensure panning offsets (`pan.x`, `pan.y`) in the WebGL canvas texture matrix match the CSS transform coordinates identically without visual jumping.
4. **WebGL Context Loss Graceful Recovery:** If WebGL context is lost (`webglcontextlost`), the viewport must fall back seamlessly to standard CSS scaling without crashing.
5. **Snapshot Endpoint Non-blocking:** Snapshot capture with CAS must not interfere with or delay active WebRTC video streaming.

---

### Task 1: Base Video Rendering & Color Calibration in CSS

**Files:**
- Modify: `apps/dashboard/src/components/VideoViewport/VideoViewport.module.css:15-22`
- Test: `apps/dashboard/tests/viewport-render.spec.ts`

**Interfaces:**
- Produces: CSS rules for `.videoFeed` with high-performance texture scaling and tonal compensation.

- [ ] **Step 1: Write failing test in `apps/dashboard/tests/viewport-render.spec.ts`**
  Verify that CSS class `.videoFeed` contains texture optimization directives and color calibration rules.

- [ ] **Step 2: Run test to verify failure**
  Run: `pnpm --filter dashboard test viewport-render`
  Expected: FAIL (file or rule not found).

- [ ] **Step 3: Update `VideoViewport.module.css`**
  Add `image-rendering: -webkit-optimize-contrast; image-rendering: crisp-edges;` and `filter: contrast(1.06) saturate(1.05) brightness(1.01);` to `.videoFeed`.

- [ ] **Step 4: Run test to verify it passes**
  Run: `pnpm --filter dashboard test viewport-render`
  Expected: PASS.

- [ ] **Step 5: Commit**
  ```bash
  git add apps/dashboard/src/components/VideoViewport/VideoViewport.module.css apps/dashboard/tests/viewport-render.spec.ts
  git commit -m "feat(dashboard): add base video texture rendering and tonal calibration"
  ```

---

### Task 2: WebGL Contrast Adaptive Sharpening (CAS) Engine & Hook

**Files:**
- Create: `apps/dashboard/src/utils/casShader.ts`
- Create: `apps/dashboard/src/hooks/useVideoCanvasEnhancer.ts`
- Test: `apps/dashboard/tests/cas-shader.spec.ts`

**Interfaces:**
- Produces:
  - `createCasRenderer(gl: WebGLRenderingContext | WebGL2RenderingContext): CasRenderer`
  - `CasRenderer.render(video: HTMLVideoElement, zoom: number, pan: { x: number; y: number }, sharpness: number): void`
  - `CasRenderer.destroy(): void`
  - `useVideoCanvasEnhancer(options: VideoEnhancerOptions): { canvasRef: RefObject<HTMLCanvasElement>, isEnhancedActive: boolean }`

- [ ] **Step 1: Write failing test in `apps/dashboard/tests/cas-shader.spec.ts`**
  Test shader initialization, texture coordinate transformation math for zoom (2x, 4x) and pan offsets, and cleanup.

- [ ] **Step 2: Run test to verify failure**
  Run: `pnpm --filter dashboard test cas-shader`
  Expected: FAIL.

- [ ] **Step 3: Implement `apps/dashboard/src/utils/casShader.ts`**
  Implement GLSL vertex and fragment shaders for AMD CAS (sample cardinal neighbors, compute contrast weight, apply sharpening kernel without clipping or ringing). Compute UV bounds based on `zoom` and `pan` percentages.

- [ ] **Step 4: Implement `apps/dashboard/src/hooks/useVideoCanvasEnhancer.ts`**
  Handle canvas resizing, WebGL context creation with fallbacks, `requestVideoFrameCallback` integration, suspension when `zoom === 1` or `document.hidden`, and context loss listeners.

- [ ] **Step 5: Run test to verify it passes**
  Run: `pnpm --filter dashboard test cas-shader`
  Expected: PASS.

- [ ] **Step 6: Commit**
  ```bash
  git add apps/dashboard/src/utils/casShader.ts apps/dashboard/src/hooks/useVideoCanvasEnhancer.ts apps/dashboard/tests/cas-shader.spec.ts
  git commit -m "feat(dashboard): implement WebGL CAS shader engine and video enhancer hook"
  ```

---

### Task 3: Integrate WebGL Enhancer into VideoViewport Component

**Files:**
- Modify: `apps/dashboard/src/components/VideoViewport/VideoViewport.tsx`
- Modify: `apps/dashboard/src/components/VideoViewport/VideoViewport.module.css`
- Test: `apps/dashboard/tests/viewport-cas.spec.tsx`

**Interfaces:**
- Consumes: `useVideoCanvasEnhancer`, `useDigitalZoom`.
- Produces: Seamless switching between hardware `<video>` at 1x and WebGL `<canvas>` with CAS at 2x/4x, complete with HUD badge indicator `✨ CAS`.

- [ ] **Step 1: Write failing test in `apps/dashboard/tests/viewport-cas.spec.tsx`**
  Verify canvas is mounted and displayed when `zoom > 1` in WebRTC mode, and `<video>` remains active as source.

- [ ] **Step 2: Run test to verify failure**
  Run: `pnpm --filter dashboard test viewport-cas`
  Expected: FAIL.

- [ ] **Step 3: Integrate enhancer hook in `VideoViewport.tsx`**
  - Wire `useVideoCanvasEnhancer` to the effective video element and zoom/pan state.
  - Mount `<canvas>` with pointer handlers so digital drag-to-pan and double-click zoom work identically.
  - Add `✨ CAS` badge to the top HUD when enhanced mode is active.

- [ ] **Step 4: Run test to verify it passes**
  Run: `pnpm --filter dashboard test viewport-cas`
  Expected: PASS.

- [ ] **Step 5: Commit**
  ```bash
  git add apps/dashboard/src/components/VideoViewport/VideoViewport.tsx apps/dashboard/src/components/VideoViewport/VideoViewport.module.css apps/dashboard/tests/viewport-cas.spec.tsx
  git commit -m "feat(dashboard): integrate WebGL CAS enhancement overlay for digital zoom"
  ```

---

### Task 4: High-Definition Snapshot Capture with CAS

**Files:**
- Modify: `apps/camera-api/src/stream/snapshot-service.ts`
- Test: `apps/camera-api/tests/snapshot.spec.ts`

**Interfaces:**
- Modifies: `captureSnapshot(channel?: StreamChannel, enhanced?: boolean): Promise<Buffer>`
- Produces: High-quality snapshot with minimal quantization `-q:v 2` and FFmpeg `-vf "cas=0.6"`.

- [ ] **Step 1: Write failing test in `apps/camera-api/tests/snapshot.spec.ts`**
  Verify `captureSnapshot` invokes FFmpeg with `-q:v 2` and `cas=0.6` filter when enhanced capture is requested.

- [ ] **Step 2: Run test to verify failure**
  Run: `pnpm --filter camera-api test snapshot`
  Expected: FAIL.

- [ ] **Step 3: Update `apps/camera-api/src/stream/snapshot-service.ts`**
  Enhance FFmpeg snapshot command with `-vf "cas=0.6"` and `-q:v 2` parameters.

- [ ] **Step 4: Run test to verify it passes**
  Run: `pnpm --filter camera-api test snapshot`
  Expected: PASS.

- [ ] **Step 5: Commit**
  ```bash
  git add apps/camera-api/src/stream/snapshot-service.ts apps/camera-api/tests/snapshot.spec.ts
  git commit -m "feat(camera-api): enhance snapshot service with high-definition CAS filtering"
  ```

---

### Task 5: Monorepo Verification & Quality Gate

**Files:**
- None (Verification of entire codebase).

- [ ] **Step 1: Run mandatory linter**
  Run: `pnpm lint`
  Expected: Clean exit (0 errors, 0 warnings).

- [ ] **Step 2: Run Fastify API test suite**
  Run: `pnpm --filter camera-api test`
  Expected: All tests pass.

- [ ] **Step 3: Run Python CLI test suite**
  Run: `pnpm test:python`
  Expected: All 57 tests pass.

- [ ] **Step 4: Run Dashboard production build**
  Run: `pnpm --filter dashboard build`
  Expected: Clean build.

- [ ] **Step 5: Final review and commit / tag**
