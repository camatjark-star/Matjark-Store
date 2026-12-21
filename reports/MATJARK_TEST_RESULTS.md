# Matjark Test Results

**Audit date:** 2026-12-21

## Passed locally

- `npm run typecheck` — passed.
- `npm run lint` — passed after excluding the preserved generated audit output; one React-hook warning was fixed and the final run had no warnings.
- All top-level `tests/*.test.ts` via `npx tsx --test ...` — 66 passed, 0 failed.
- `npm run test:localization` — passed (4 tests plus source-integrity check).
- `npm run test:media` — passed (6 tests).
- `npm run test:storage-audit` — passed (4 tests).
- `npm run test:realtime` — passed (4 tests).
- `npm run test:products` — passed (19 tests).
- `npm run test:delivery-fees` — passed (6 tests).
- `git diff --check` — passed; Git reports only existing LF-to-CRLF normalization notices.

Two Playwright product-image tests were added (normal interaction and image request failure). Neither was executed because the environment is not an isolated local Supabase setup.

## Not run

- Playwright desktop/mobile suites: not run; they require `MATJARK_RUN_LOCAL_E2E=1`, local Supabase on the guarded port, and test-only service/publishable keys. The current URL is remote and opt-in is false.
- pgTAP shipping integration test and all RLS/runtime tests: not run without isolated local Supabase.
- Production build/browser timing: not run; no comparable safe local build environment was established and no before/after baseline is available.
- No production database writes, purchases, cache deletion, or active dev-server shutdown occurred.
