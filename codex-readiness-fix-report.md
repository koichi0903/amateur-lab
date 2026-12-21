# Local update readiness fix report

Date: 2026-12-21 (Asia/Tokyo)

## Diagnosis confirmation

The 2026-12-20 `sunday-1800` log confirms the server readiness request exhausted the 180,000 ms budget. The process reported Next.js `Ready in 35.6s`, while a later health request timed out after 124,332 ms; the same readiness loop had made 74 attempts. The route is `GET /api/admin/server-health`, and the readiness helper gave each connected request the entire remaining phase budget. These observations match the supplied diagnosis.

## Pre-server phase

The runner first checks whether `.next-local-update-production-scheduled` can be reused. `shouldBuildProductionServer` checks the prior successful-build marker, recursively reads latest modification times under `src` and `public`, compares those with the marker and config/package timestamps, and checks that the build output exists. The log shows the prior build was reused. No rebuild was triggered, so the log does not support claiming source changes caused a rebuild.

The run started at 18:00:31 JST and logged the existing-build reuse before readiness began at 18:07:14 JST, an observed gap of about 6 minutes 42 seconds. The run log has no finer timing for the individual checks; the recursive timestamp walk is a plausible contributor, not a separately measured cause.

## Changes

- Server readiness budget: `180_000` to `600_000` ms. Browser readiness remains `60_000` ms.
- Readiness helper caps each HTTP request at `READINESS_ATTEMPT_TIMEOUT_MS = 45_000`; the existing loop retries within the overall budget and keeps its `[readiness:...]` log formats.
- Added a focused fake-fetch test covering a capped failed attempt followed by a successful retry.
- No task group definitions, mutex behavior, or monitor calls changed.

## Verification

- `npm.cmd run test:scheduled-update`: passed, including all 26 `local-admin-update-helpers` tests and the schedule status and ended-sale tests.
- `npx.cmd tsc --noEmit` in scheduled-current: passed (exit code 0).

## Checkout and sync state

- Mainline source: `scripts/local-admin-update.mjs`, `scripts/local-admin-update-helpers.mjs`, and `scripts/local-admin-update-helpers.test.mjs` in a clean worktree based on `origin/main` at `863efa61cd50c2785e49de80a57feb620c2b645c`.
- Scheduled runner checkout: `F:\HakkutsuLAB\workspace\Users\DELL\projects\amateur-lab-scheduled-current`, branch `scheduled-current`, baseline `8971cbd97914fc2f1190183a7fbf12d48a9445de`. It is a pinned/dedicated branch, not a main-tracking checkout (40 commits ahead of the then-local main). The same readiness changes are applied there; its two pre-existing untracked `scripts/run-*-20261216.ps1` files were left untouched.
- No production deployment was performed. Tomorrow's run can be identified by the scheduled checkout's `scripts/local-admin-update.mjs` containing `waitForHttpReady("/api/admin/server-health", "server", 600_000)`.
