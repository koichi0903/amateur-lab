# ActressSearch prefix-grid implementation report

Date: 2026-12-16 (JST)

## What changed

- `src/lib/admin/updateActressProfiles.ts` now walks the 123 positive-count leaves from the final design: 55 two-character children under `あ`, all measured positive one-character cells, and the measured full-width katakana cells `ア` and `ペ`. The code checks the design total (60,889), leaf count (123), and per-cell 4,900 ceiling before a sweep.
- Each POST processes one `hits=100&sort=id` page. Cell cursors (`cell_key`, `next_offset`, `done`) and run state are designed to persist in Supabase tables defined in `supabase/migrations/20261216120000_actress_profile_prefix_grid_sweeps.sql`. The cursor advances only after profile upsert and ID-set persistence. The 5,000 offset cap remains as a defensive check.
- Actress IDs are stored under a `(run_id, actress_id)` primary key, so the reconciliation uses a run-scoped union across cells and pages rather than the existing profile table's total row count.
- A run records an unconditional count at start and again at finish. It returns the deduped union count, signed delta, residual count, coverage flag, cell count discrepancies, and an explicit disposition. Missing IDs are reported as unavailable because an unconditional `total_count` response does not enumerate them. Full coverage is reported only when the residual is zero and the baseline/end counts and cell checks agree.
- `actress_id` direct lookup remains available. Grid requests are spaced by at least 2.1 seconds. HTTP 400 with `api_id: Invalid Request Error` is not retried; the run is marked failed and its cursor is retained.
- `src/lib/admin/updateGuard.ts` and the route add a narrow `ENABLE_VERCEL_ACTRESS_PROFILE_GRID=true` option for this one-page grid endpoint. The broad `ENABLE_VERCEL_ADMIN_UPDATES` switch is not required for this endpoint.
- Both admin UI entry points now call the stateful grid route until completion and show the final deduped count and residual.

## Build and typecheck

- `npm.cmd run build`: passed. Next.js compiled and TypeScript completed successfully. Static generation also logged that this checkout has no `.env.local`, so local DMM/Supabase reads were unavailable during page generation; this did not fail the build.
- No tests were added or run.

## Commit, deployment, and production sweep

- Implementation commit on local `main`: `6c294a9d` (`feat: sweep actress profiles with prefix grid`).
- Deployment ID and production alias verification: not run.
- Production ActressSearch sweep: not run. Start count remains the design's 60,891 observation; end count, per-run totals, deduped union, residual, elapsed time, and API errors are therefore unobserved. The design residual of 2 remains unresolved.

## Blocking issue and deviation

The Supabase schema migration is required before the new route can persist its resume cursor or run-scoped ID set. The connected Supabase `apply_migration` call was cancelled with: `interactive approval is unavailable in exec mode`. The local Supabase CLI is installed through `npx`, but this machine has no Supabase access token. I did not substitute raw SQL execution or deploy code that depends on tables that do not exist. Consequently, the requested production deployment and single full production sweep remain pending this migration approval/application. The production Vercel environment also needs the new narrow `ENABLE_VERCEL_ACTRESS_PROFILE_GRID=true` setting before a deployment can run the endpoint.

No other implementation deviation from the final design is intended.
