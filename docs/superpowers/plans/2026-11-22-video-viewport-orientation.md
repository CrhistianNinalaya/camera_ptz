# Video Viewport Orientation Controls (Option C) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement client-side video feed orientation controls (90° cyclic rotation, 180° rapid flip toggle, and horizontal mirroring) in the dashboard video player to overcome camera inverted mounting/tilt angles.

**Architecture:** Encapsulate orientation state and matrix/CSS transforms in a dedicated `useVideoOrientation` hook. Integrate with `useDigitalZoom` so drag interactions automatically adapt coordinate axes to rotation and mirroring. Expose accessible HUD controls in `VideoViewport` adhering to project CSS module tokens and SonarJS quality rules.

**Tech Stack:** React 19, TypeScript, CSS Modules with custom properties/tokens, Lucide React icons, Vitest.

**Spec:** Option C approved in brainstorm companion: 90° rotation cycle + 180° inversion toggle + horizontal mirror toggle + orientation indicator HUD.

## Global Constraints

- Monorepo Nx with pnpm.
- Zero external CSS libraries (100% CSS Modules + CSS variables only).
- Zero external networking libraries.
- Do NOT use `React.FC` in any React components.
- ESLint with `eslint-plugin-sonarjs` and TypeScript must pass with 0 errors (`pnpm lint`).
- All existing tests in camera-api, python-cli, and dashboard must continue passing.

## Review Focus

- 90° and 270° rotations in a 16:9 viewport must scale (`scale(0.5625)`) to prevent vertical clipping outside the 16:9 container.
- Dragging to pan while zoomed at 180° rotation must move the image in the intuitive screen drag direction, not backwards.
- When AMD CAS WebGL enhancer is active (zoom > 1), rotation and mirror transforms must apply seamlessly to the `<canvas>` without breaking WebGL context or existing test assertions in `tests/viewport-cas.spec.tsx`.
- All buttons must have explicit `type="button"`, `aria-label`, and `aria-pressed` attributes per Modern Web Guidance accessibility standards.
- Reset button or action must cleanly restore 0° angle and unmirrored state.

---

### Task 1: `useVideoOrientation` Hook & Transform Math

**Files:**
- Create: `apps/dashboard/src/hooks/useVideoOrientation.ts`
- Test: `apps/dashboard/tests/useVideoOrientation.spec.ts`

- [ ] **Step 1: Write unit tests for `useVideoOrientation`**
  Define tests covering:
  - Initial state: `rotation = 0`, `isMirrored = false`, `isModified = false`.
  - `rotateClockwise`: 0 -> 90 -> 180 -> 270 -> 0.
  - `rotateCounterClockwise`: 0 -> 270 -> 180 -> 90 -> 0.
  - `toggleFlip180`: toggles between current angle and (current + 180) % 360 (e.g. 0 <-> 180).
  - `toggleMirror`: toggles `isMirrored`.
  - `resetOrientation`: restores 0° and unmirrored.
  - `getTransformStyle(zoom, pan)`: produces correct CSS transform string with rotation, mirror, and 16:9 aspect correction factor for 90°/270°.
  - `getCanvasTransformStyle()`: produces matching transform for WebGL canvas.

- [ ] **Step 2: Run test to verify failure**
  Run `pnpm --filter dashboard test tests/useVideoOrientation.spec.ts`.

- [ ] **Step 3: Implement `useVideoOrientation` hook**
  Create `apps/dashboard/src/hooks/useVideoOrientation.ts`.

- [ ] **Step 4: Run test to verify it passes**
  Run `pnpm --filter dashboard test tests/useVideoOrientation.spec.ts`.

- [ ] **Step 5: Commit changes**
  Commit Task 1 deliverables.

---

### Task 2: Coordinate Adaptation in `useDigitalZoom`

**Files:**
- Modify: `apps/dashboard/src/hooks/useDigitalZoom.ts`
- Test: `apps/dashboard/tests/useDigitalZoom.spec.ts`

- [ ] **Step 1: Write tests for rotated/mirrored drag handling**
  Create test verifying that dragging pointer deltas are transformed according to rotation angle (e.g., at 180°, mouse right drags frame right; mirrored inverts X).

- [ ] **Step 2: Update `useDigitalZoom`**
  Allow passing optional orientation options `{ rotation?: number, isMirrored?: boolean }` so pan delta calculations map correctly from screen space to frame space.

- [ ] **Step 3: Run dashboard tests to verify passing**
  Run `pnpm --filter dashboard test`.

- [ ] **Step 4: Commit changes**
  Commit Task 2 deliverables.

---

### Task 3: HUD UI Integration in `VideoViewport` & CSS Modules

**Files:**
- Modify: `apps/dashboard/src/components/VideoViewport/VideoViewport.tsx`
- Modify: `apps/dashboard/src/components/VideoViewport/VideoViewport.module.css`
- Test: `apps/dashboard/tests/viewport-orientation.spec.tsx`

- [ ] **Step 1: Write integration tests for orientation controls**
  Verify presence of rotation buttons (90°, 180°, Mirror, Reset), accessibility attributes (`aria-label`, `aria-pressed`, `type="button"`), and orientation badge when modified.
  Ensure existing `tests/viewport-cas.spec.tsx` passes without regression.

- [ ] **Step 2: Add CSS module classes in `VideoViewport.module.css`**
  Add styles for:
  - `.orientationControlGroup`
  - `.orientationBtn`
  - `.activeOrientationBtn`
  - `.orientationBadge`
  All using CSS variables and existing theme tokens.

- [ ] **Step 3: Integrate controls in `VideoViewport.tsx`**
  Import `useVideoOrientation` and Lucide icons (`FlipHorizontal`, `RotateCw`, `RefreshCcw`).
  Hook into `useDigitalZoom`, `<video>`, `<canvas>`, and `<img>`.
  Render the controls in `.rightControls` before zoom selector.

- [ ] **Step 4: Run all dashboard tests**
  Run `pnpm --filter dashboard test`.

- [ ] **Step 5: Verify dashboard build**
  Run `pnpm --filter dashboard build`.

- [ ] **Step 6: Commit changes**
  Commit Task 3 deliverables.

---

### Task 4: Monorepo Verification & Quality Gate

**Files:**
- Repository-wide verification

- [ ] **Step 1: Run all test suites across the monorepo**
  Run:
  - `pnpm --filter dashboard test`
  - `pnpm --filter camera-api test`
  - `pnpm test:python`
- [ ] **Step 2: Run linter and typecheck**
  Run `pnpm lint` and resolve any SonarJS warnings or TS errors.
- [ ] **Step 3: Final commit and worktree readiness check**
