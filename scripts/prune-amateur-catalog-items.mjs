import { config as loadEnv } from "dotenv";
import { createHash } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

loadEnv({ path: ".env.local", quiet: true });

const args = process.argv.slice(2);
const applyMode = args.includes("--apply");
const modeArg = args.find((arg) => arg.startsWith("--mode="));
const mode = modeArg ? modeArg.slice("--mode=".length) : "batch";
const maxRowsArg = args.find((arg) => arg.startsWith("--max-rows="));
const maxRows = maxRowsArg ? Number(maxRowsArg.slice("--max-rows=".length)) : 0;
const maxRunsArg = args.find((arg) => arg.startsWith("--max-runs="));
const maxRuns = maxRunsArg ? Number(maxRunsArg.slice("--max-runs=".length)) : 0;
const confirmArg = args.find((arg) => arg.startsWith("--confirm-plan="));
const confirmPlan = confirmArg?.slice("--confirm-plan=".length);
const help = args.includes("--help") || args.includes("-h");

if (help) {
  console.log(`Usage:\n  node scripts/prune-amateur-catalog-items.mjs --dry-run [--mode=batch|run]\n  node scripts/prune-amateur-catalog-items.mjs --apply --max-rows=20000 --confirm-plan=<sha256>\n  node scripts/prune-amateur-catalog-items.mjs --apply --mode=run [--max-runs=500] --confirm-plan=<sha256>\n\nBatch mode uses the existing two-argument RPC and --max-rows stage limit. Run mode uses the run-specific RPC, deletes one oldest eligible run per call, and reads back the catalog item row count after each run. Omit --max-runs to continue until has_more is false.`);
  process.exit(0);
}

if (mode !== "batch" && mode !== "run") {
  throw new Error("--mode must be either batch or run");
}
if (mode === "batch" && maxRunsArg) {
  throw new Error("--max-runs is only valid with --mode=run");
}
if (mode === "run" && maxRowsArg) {
  throw new Error("--max-rows is only valid with --mode=batch");
}
if (maxRunsArg && (!Number.isSafeInteger(maxRuns) || maxRuns < 1)) {
  throw new Error("--max-runs must be a positive integer");
}
if (applyMode && mode === "batch" && (!Number.isSafeInteger(maxRows) || maxRows < 2_000 || maxRows % 2_000 !== 0)) {
  throw new Error("--apply requires --max-rows=N where N is a positive multiple of 2000 (for example, 20000)");
}
if (applyMode && !/^[a-f0-9]{64}$/i.test(confirmPlan ?? "")) {
  throw new Error("--apply requires --confirm-plan=<sha256> copied from a fresh --dry-run output");
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !serviceRoleKey) {
  throw new Error("Set NEXT_PUBLIC_SUPABASE_URL (or SUPABASE_URL) and SUPABASE_SERVICE_ROLE_KEY in .env.local");
}

const supabase = createClient(url, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

async function callPrune(dryRun, selectedMode = mode) {
  const rpcName = selectedMode === "run"
    ? "prune_fanza_amateur_api_catalog_items_by_run"
    : "prune_fanza_amateur_api_catalog_items";
  const rpcArgs = selectedMode === "run"
    ? { p_dry_run: dryRun }
    : { p_batch_size: 2_000, p_dry_run: dryRun };
  const { data, error } = await supabase.rpc(rpcName, rpcArgs);
  if (error) throw new Error(`Prune RPC failed: ${error.message}`);
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new Error("Prune RPC returned an unexpected response");
  }
  return data;
}

const plan = await callPrune(true);
const fingerprintInput = JSON.stringify({
  mode,
  planned_run_count: plan.planned_run_count,
  planned_item_count: plan.planned_item_count,
  protected_run_count: plan.protected_run_count,
  retained_runs: plan.retained_runs,
  processed_run_id: plan.processed_run_id ?? null,
  latest_completed_run_id: plan.latest_completed_run_id,
});
const planFingerprint = createHash("sha256").update(fingerprintInput).digest("hex");
const initial = plan;
console.log(JSON.stringify(initial, null, 2));
console.log(`Dry-run plan fingerprint: ${planFingerprint}`);

if (applyMode) {
  if (confirmPlan.toLowerCase() !== planFingerprint) {
    throw new Error("The fresh dry-run plan does not match --confirm-plan; no rows were deleted.");
  }
  if (mode === "run") {
    let runCount = 0;
    let deletedTotal = 0;
    let lastResult = plan;
    while (lastResult.has_more === true && (maxRuns === 0 || runCount < maxRuns)) {
      lastResult = await callPrune(false, "run");
      const deleted = Number(lastResult.deleted_count);
      if (!Number.isSafeInteger(deleted) || deleted < 0) throw new Error("Prune RPC returned an invalid deleted_count");
      if (typeof lastResult.processed_run_id !== "string" || !lastResult.processed_run_id) {
        throw new Error("Run-mode RPC reported has_more but did not return processed_run_id");
      }
      runCount += 1;
      deletedTotal += deleted;

      const { count, error } = await supabase
        .from("fanza_amateur_api_catalog_items")
        .select("content_id", { count: "exact", head: true })
        .eq("run_id", lastResult.processed_run_id);
      if (error) throw new Error(`Catalog item count readback failed after run ${lastResult.processed_run_id}: ${error.message}`);
      if (count !== 0) throw new Error(`Processed run ${lastResult.processed_run_id} still has ${count} items after deletion`);
      console.log(JSON.stringify({ ...lastResult, processed_run_remaining_items: count }, null, 2));
      if (deleted === 0) {
        console.warn("Run-mode prune made no progress; stopping for operator review.");
        break;
      }
    }
    console.log(`Run-mode stage stopped after ${runCount} runs and deleting ${deletedTotal} rows${maxRuns ? ` (configured maximum ${maxRuns} runs)` : " (no run limit configured)"}.`);
  } else {
    let lastResult = await callPrune(false, "batch");
    console.log(JSON.stringify(lastResult, null, 2));
    let deletedTotal = Number(lastResult.deleted_count);
    if (!Number.isSafeInteger(deletedTotal) || deletedTotal < 0) throw new Error("Prune RPC returned an invalid deleted_count");
    while (deletedTotal < maxRows && lastResult.has_more === true) {
      lastResult = await callPrune(false, "batch");
      const deleted = Number(lastResult.deleted_count);
      if (!Number.isSafeInteger(deleted) || deleted < 0) throw new Error("Prune RPC returned an invalid deleted_count");
      deletedTotal += deleted;
      console.log(JSON.stringify(lastResult, null, 2));
      if (deleted === 0) {
        console.warn("Prune made no progress while has_more is true; stopping this stage for operator review.");
        break;
      }
    }
    console.log(`Stage stopped after deleting ${deletedTotal} rows (configured maximum ${maxRows}).`);
  }
  console.log("Run this readback in the Supabase SQL Editor before starting another stage:");
  console.log(`
select 'fanza_amateur_api_catalog_items' as table_name,
       (select count(*) from public.fanza_amateur_api_catalog_items) as row_count,
       pg_total_relation_size('public.fanza_amateur_api_catalog_items'::regclass) as total_bytes
union all
select 'fanza_amateur_api_catalog_runs',
       (select count(*) from public.fanza_amateur_api_catalog_runs),
       pg_total_relation_size('public.fanza_amateur_api_catalog_runs'::regclass)
union all
select 'fanza_amateur_api_catalog_run_items',
       (select count(*) from public.fanza_amateur_api_catalog_run_items),
       pg_total_relation_size('public.fanza_amateur_api_catalog_run_items'::regclass);`);
}
