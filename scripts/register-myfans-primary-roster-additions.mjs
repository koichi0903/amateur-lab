import { config as loadEnv } from "dotenv";
import { createClient } from "@supabase/supabase-js";
import { resolve } from "node:path";

loadEnv({ path: resolve(process.cwd(), ".env.local"), quiet: true });
const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
if (!url || !key) throw new Error("Supabase credentials are unavailable in .env.local");
const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const apply = process.argv.includes("--apply");
const targets = [
  { display_name: "人妻あやか", handle: "hentai_ayaka", xHandle: "marriedwoman35", minPlanYen: 2000 },
  { display_name: "ティアくん", handle: "tiakun_404", xHandle: "tia_holdings", minPlanYen: 2500 },
];
const targetUrls = targets.map(({ handle }) => `https://myfans.jp/${handle}`);
const snapshotDate = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Tokyo", year: "numeric", month: "2-digit", day: "2-digit",
}).format(new Date());

const { data: sample, error: sampleError } = await db.from("myfans_creators")
  .select("*").eq("roster_role", "primary16").order("id").limit(1).single();
if (sampleError) throw sampleError;
const { data: roster, error: rosterError } = await db.from("myfans_creators")
  .select("id,display_name,myfans_url,roster_role").eq("roster_role", "primary16").order("id");
if (rosterError) throw rosterError;
const { data: existingRows, error: existingError } = await db.from("myfans_creators")
  .select("*").in("myfans_url", targetUrls);
if (existingError) throw existingError;
const { data: dailyRuns, error: dailyRunsError } = existingRows.length
  ? await db.from("myfans_public_work_daily_capture_runs")
    .select("snapshot_date,creator_id,status,attempts,discovered_works,recorded_works,error_message,observed_at")
    .eq("snapshot_date", snapshotDate).in("creator_id", existingRows.map(({ id }) => id)).order("creator_id")
  : { data: [], error: null };
if (dailyRunsError) throw dailyRunsError;
console.log(JSON.stringify({ mode: apply ? "apply" : "inspect", snapshotDate, samplePrimary16Row: sample, primary16CountBefore: roster.length, targetRowsBefore: existingRows, targetDailyRuns: dailyRuns }, null, 2));
if (existingRows.length && !apply) process.exit(0);
if (existingRows.length) throw new Error("Target URL already exists; refusing to modify an existing row.");
if (!apply) process.exit(0);

const rows = targets.map(({ display_name, handle, xHandle, minPlanYen }) => ({
  display_name,
  myfans_url: `https://myfans.jp/${handle}`,
  x_url: `https://x.com/${xHandle}`,
  creator_x_url: `https://x.com/${xHandle}`,
  source_x_handle: `@${xHandle}`,
  genre: sample.genre,
  activity_note: `単品報酬率50%; 加入報酬率50%以上; 継続報酬率50%; 最安プラン¥${minPlanYen.toLocaleString("ja-JP")}`,
  is_active: true,
  roster_role: "primary16",
  updated_at: new Date().toISOString(),
}));
const { data: upserted, error: upsertError } = await db.from("myfans_creators")
  .upsert(rows, { onConflict: "id", ignoreDuplicates: true }).select("id,display_name,myfans_url,x_url,creator_x_url,source_x_handle,genre,activity_note,is_active,roster_role");
if (upsertError) throw upsertError;
const { data: readback, error: readbackError } = await db.from("myfans_creators")
  .select("id,display_name,myfans_url,x_url,creator_x_url,source_x_handle,genre,activity_note,is_active,roster_role")
  .in("myfans_url", targetUrls).order("id");
if (readbackError) throw readbackError;
const { data: finalRoster, error: finalRosterError } = await db.from("myfans_creators")
  .select("id").eq("roster_role", "primary16");
if (finalRosterError) throw finalRosterError;
console.log(JSON.stringify({ upserted, readback, primary16CountAfter: finalRoster.length }, null, 2));
