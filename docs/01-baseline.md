# 01 — Baseline Verification

Recorded against the working tree on `main` (`fdc289e`) with the `.env.example` working-tree changes present.

## Runtime observed

| Tool | Version / status |
|------|------------------|
| Node.js | `v26.13.0` |
| npm | `11.20.0` |
| Bun | not installed globally; tests run via `npx bun@latest` (`1.4.5`) |
| Next.js | resolved `15.5.29` (from `^15.4.9`) |
| OS | Windows (PowerShell) |

## Gates executed

| Gate | Command | Result |
|------|---------|--------|
| Dependency install | `npm install --no-audit --no-fund` | ✅ 1025 packages in ~4m |
| Type check | `node node_modules/typescript/bin/tsc --noEmit` | ✅ no output |
| Lint | `node node_modules/eslint/bin/eslint.js .` | ✅ no output |
| Production build | `next build` | ✅ compiled, 40 routes generated |
| Unit/API tests | `npx bun@latest test` | ✅ 14 pass, 0 fail, 88 assertions |

## Install-time warnings (must be addressed for reproducible deploys)

- `npm warn EBADENGINE superstatic@10.0.0` requires Node `20 || 22 || 24`; environment is Node `26`.
- Install scripts were **not run** for:
  - `@tailwindcss/oxide` (Tailwind native binary)
  - `re2` (native regex build)
  - `protobufjs`
  - `@google/genai`
- There is no committed `package-lock.json`; the repo ships `bun.lock` while the README documents `npm install`.

> **Risk:** a clean deployment may build differently from this machine, and Tailwind/`re2` native binaries may be missing under a locked-down installer.

## Test-run warnings

- `bun test` emitted repeated `[zustand persist middleware] Unable to update item ... storage is currently unavailable` messages (no browser `localStorage` in the test process).
- `tests/api-backend.test.ts` attempts a **real Supabase network call** for the invalid-token case because the app always resolves a Supabase config (see SEC-006). This makes the suite network-dependent and flaky in CI/offline.

## Build-time warnings

- Next build reported `Skipping linting` (expected: `eslint.ignoreDuringBuilds: true`).
- Node emitted `ExperimentalWarning: localStorage is not available because --localstorage-file was not provided` during static generation.

## What "green" does and does not mean

The gates passing confirms the app compiles and the existing happy-path tests pass. It does **not** confirm production safety:

- No test covers reset-token disclosure, login CSRF, account merging, billing bypass, rate limiting, or account deletion.
- The auth flow depends on a hardcoded live Supabase project.
- The build skips lint by configuration.

## Reproduce locally

```powershell
cmd /c "npm install --no-audit --no-fund"
node node_modules/typescript/bin/tsc --noEmit
node node_modules/eslint/bin/eslint.js .
node node_modules/next/dist/bin/next build
cmd /c "npx --yes bun@latest test"
```

> Bun is the test runner (`bun:test` imports). Either add Bun to the toolchain or migrate tests to Vitest so `npm test` works without a global Bun install.
