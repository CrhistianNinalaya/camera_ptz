# Option A Implementation Plan: Remote Reboot & Privacy Standby

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement remote physical camera reboot (`POST /api/camera/reboot` with 25s countdown and auto-reconnection) and privacy standby mode (zero-bandwidth stream stop with dark overlay curtain), adhering strictly to monorepo rules.

**Architecture:** 
1. Backend (`camera-api` & `libs/shared`): Add ONVIF `SystemReboot` method in `OnvifClient` (`device_service`) with fallback to GoAhead `/goform/reboot`; add `POST /api/camera/reboot` route. Add `isStandby` state to `MJPEGBroadcaster` and `POST /api/stream/standby` with TypeBox schema.
2. Frontend (`dashboard`): Add Standby toggle in `MediaToolbar` / `Header` with privacy curtain on `VideoViewport`; add Reboot button in `InfoPanel` with accessible confirmation modal, 25-second countdown timer, and automatic reconnection polling.

**Tech Stack:** Fastify 5.x, TypeBox, React 19, CSS Modules, Lucide React, ONVIF SOAP (`node:crypto`), Vitest, Pytest.

**Spec:** [`docs/FINDINGS.md`](file:///home/crhis/Documents/Dev/camera_ptz/docs/FINDINGS.md) (Features F8 and F14).

## Global Constraints

- Monorepo Nx managed with `pnpm`.
- Frontend: Zero external CSS libraries (100% CSS Modules + CSS variables only).
- Frontend: Zero external networking libraries (`fetch`, `AbortController`, native `EventSource`, HTML5 only).
- Do NOT use `React.FC` in any React components.
- Camera hardware invariants: Port 8899 single-threaded ONVIF daemon (`agent: false`, `Connection: close`), inter-request buffer >= 120ms.
- Mandatory quality gate: `pnpm lint` (ESLint + SonarJS) must pass with 0 errors and 0 warnings before finishing any task.
- All Fastify API tests (`pnpm --filter camera-api test`) and Python tests (`pnpm test:python`) must pass cleanly.

## Review Focus

1. **Reboot idempotency and race condition:** Ensure multiple rapid reboot requests are rejected while a reboot sequence is already in-flight.
2. **Standby stream cleanup:** Verify FFmpeg child process is completely killed via `tree-kill` when standby is enabled, reducing network traffic to 0 kbps.
3. **PTZ lockout during Standby:** Prevent PTZ continuous moves from executing while camera is in privacy standby mode.
4. **Modal accessibility & focus trap:** Ensure the confirmation dialog can be cancelled cleanly with Escape or cancel button without DOM leaks.
5. **Reconnection polling timeout:** If camera does not recover within 60s, show a clear warning banner without crashing the UI.

---

### Task 1: Contracts & Backend Reboot / Standby Services

**Files:**
- Modify: `libs/shared/src/schemas.ts`
- Modify: `libs/shared/src/index.ts`
- Modify: `apps/camera-api/src/onvif/client.ts`
- Modify: `apps/camera-api/src/stream/mjpeg-broadcaster.ts`
- Modify: `apps/camera-api/src/routes/stream.routes.ts`
- Create: `apps/camera-api/src/routes/camera.routes.ts`
- Modify: `apps/camera-api/src/main.ts`
- Test: `apps/camera-api/tests/reboot-standby.spec.ts`

**Interfaces:**
- Produces:
  - `StandbyPayloadSchema = Type.Object({ enabled: Type.Boolean() })`
  - `CameraRebootResponseSchema = Type.Object({ success: Type.Boolean(), message: Type.String(), estimatedSeconds: Type.Number() })`
  - `OnvifClient.systemReboot(): Promise<{ success: boolean; rawResponse: string }>`
  - `MJPEGBroadcaster.setStandby(enabled: boolean): void`
  - `MJPEGBroadcaster.isStandby(): boolean`
  - Route: `POST /api/stream/standby`
  - Route: `POST /api/camera/reboot`

- [ ] **Step 1: Write failing test in `apps/camera-api/tests/reboot-standby.spec.ts`**
  Validate `POST /api/stream/standby` sets standby state and terminates active streaming; validate `POST /api/camera/reboot` returns status and countdown estimation.

- [ ] **Step 2: Run test to verify failure**
  Run: `pnpm --filter camera-api test`
  Expected: FAIL with route not found.

- [ ] **Step 3: Implement schemas in `libs/shared` and routes in `apps/camera-api`**
  - Add `StandbyPayloadSchema` and `CameraRebootResponseSchema` in `libs/shared/src/schemas.ts`.
  - Add `systemReboot()` in `apps/camera-api/src/onvif/client.ts` sending `tds:SystemReboot` to `getOnvifDeviceUrl()`.
  - Add `setStandby(enabled: boolean)` in `mjpeg-broadcaster.ts` that triggers `stopProcess()` when `enabled === true`.
  - Register `POST /api/stream/standby` in `stream.routes.ts` and `POST /api/camera/reboot` in `camera.routes.ts`.
  - Wire routes in `main.ts`.

- [ ] **Step 4: Run tests and verify they pass**
  Run: `pnpm --filter camera-api test`
  Expected: PASS (all tests green).

- [ ] **Step 5: Run lint gate**
  Run: `pnpm lint`
  Expected: 0 errors, 0 warnings.

- [ ] **Step 6: Commit**
  ```bash
  git add libs/shared apps/camera-api
  git commit -m "feat(api): implement remote reboot and privacy standby endpoints"
  ```

---

### Task 2: Frontend Privacy Standby Mode (`VideoViewport` & `MediaToolbar`)

**Files:**
- Modify: `apps/dashboard/src/components/MediaToolbar/MediaToolbar.tsx`
- Modify: `apps/dashboard/src/components/MediaToolbar/MediaToolbar.module.css`
- Modify: `apps/dashboard/src/components/VideoViewport/VideoViewport.tsx`
- Modify: `apps/dashboard/src/components/VideoViewport/VideoViewport.module.css`
- Modify: `apps/dashboard/src/App.tsx`

**Interfaces:**
- Consumes: `POST /api/stream/standby`
- Produces:
  - `isStandby: boolean` state managed in `App.tsx`
  - Privacy curtain overlay in `VideoViewport.tsx`
  - Standby toggle button (`Shield` / `ShieldAlert` from `lucide-react`) in `MediaToolbar.tsx`

- [ ] **Step 1: Implement Standby state and toggle in `App.tsx` and `MediaToolbar.tsx`**
  - Add `isStandby` and `onToggleStandby` prop to `MediaToolbar`.
  - Add Standby action button in `MediaToolbar` with `Shield` icon.
  - Disable PTZ movement when `isStandby === true`.

- [ ] **Step 2: Implement Privacy Curtain in `VideoViewport.tsx` & CSS Modules**
  - When `isStandby === true`, render privacy curtain with `EyeOff` / `Shield` icon, text "MODO PRIVACIDAD ACTIVO", and "Reanudar Vigilancia" button.
  - Stop audio playback when entering standby mode.

- [ ] **Step 3: Verify frontend build and linting**
  Run: `pnpm --filter dashboard build && pnpm lint`
  Expected: 0 errors, 0 warnings.

- [ ] **Step 4: Commit**
  ```bash
  git add apps/dashboard
  git commit -m "feat(dashboard): add privacy standby curtain and controls"
  ```

---

### Task 3: Frontend Remote Camera Reboot Modal & Reconnection Flow

**Files:**
- Create: `apps/dashboard/src/components/RebootModal/RebootModal.tsx`
- Create: `apps/dashboard/src/components/RebootModal/RebootModal.module.css`
- Modify: `apps/dashboard/src/components/InfoPanel/InfoPanel.tsx`
- Modify: `apps/dashboard/src/components/InfoPanel/InfoPanel.module.css`

**Interfaces:**
- Consumes: `POST /api/camera/reboot` and `GET /api/info`
- Produces:
  - `RebootModal` component: confirmation dialog, 25-second countdown progress bar, active health polling until reconnect.
  - "Reiniciar Cámara" button in `InfoPanel.tsx` with `Power` icon from `lucide-react`.

- [ ] **Step 1: Create `RebootModal.tsx` and `RebootModal.module.css`**
  - Accessible modal dialog using 100% CSS Modules + CSS variables.
  - Cancel and Confirm buttons.
  - Animated 25s countdown timer with progress bar.
  - Automatic reconnection polling calling `/api/info` until `isOnline` is true.

- [ ] **Step 2: Connect `RebootModal` to `InfoPanel.tsx`**
  - Add "Reiniciar Cámara" button in `InfoPanel`.
  - Wire modal trigger state and confirmation API call.

- [ ] **Step 3: Verify build and lint gates**
  Run: `pnpm --filter dashboard build && pnpm lint`
  Expected: Clean pass with 0 errors, 0 SonarJS warnings.

- [ ] **Step 4: Commit**
  ```bash
  git add apps/dashboard
  git commit -m "feat(dashboard): implement remote reboot modal with countdown and auto-reconnect"
  ```

---

### Task 4: End-to-End Verification & Documentation Status Sync

**Files:**
- Modify: `docs/FINDINGS.md`
- Modify: `README.md`
- Create/Update: Artifact walkthrough

**Step 1: Run comprehensive monorepo verification suite**
- `pnpm lint` (0 errors, 0 warnings)
- `pnpm --filter camera-api test` (Vitest)
- `pnpm test:python` (57 tests Pytest)
- `pnpm --filter dashboard build` (Vite)

**Step 2: Update documentation statuses**
- In `docs/FINDINGS.md`: Mark `F8 (Reinicio Remoto)` and `F14 (Modo Privacidad)` as `[IMPLEMENTADA]` in Table 1, Section 3/4, and Roadmap.
- In `README.md`: Document `/api/camera/reboot` and Standby Mode features.

**Step 3: Commit and push documentation sync**
```bash
git add docs/ README.md
git commit -m "docs: mark F8 remote reboot and F14 privacy mode as completed in roadmap"
```
