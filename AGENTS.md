# Project Rules & Guidelines - camera_ptz

## Mandatory Verification: Linting
- **Always run linting before finishing any work**: Every agent must run `pnpm lint` (or `pnpm lint:fix`) before completing any task, commit, or pull request.
- Ensure that ESLint with `eslint-plugin-sonarjs` and TypeScript passes cleanly with 0 errors.
- If lint issues or SonarJS cognitive/code quality warnings are detected, resolve them before claiming completion.

## Architectural and Development Invariants
- **Monorepo**: Nx monorepo managed with `pnpm`.
- **PTZ Socket Safety**: Respect the single-threaded camera daemon on port 8899. Maintain inter-request buffers >= 120ms and ensure `stop` operations remain idempotent.
- **Frontend Guidelines**:
  - Zero external CSS libraries (100% CSS Modules + CSS variables only).
  - Zero external networking libraries (native `fetch`, `AbortController`, HTML5 audio/img only).
  - Do NOT use `React.FC` in any React components.
- **Test Integrity**:
  - All Fastify API tests must pass with `pnpm --filter camera-api test`.
  - All Python CLI tests must pass with `pnpm test:python`.
  - Frontend builds must pass with `pnpm --filter dashboard build`.
