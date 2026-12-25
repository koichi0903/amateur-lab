import fs from "node:fs/promises";
import path from "node:path";
import dotenv from "dotenv";
import { createClient } from "@supabase/supabase-js";

dotenv.config({ path: path.resolve(".env.local"), quiet: true });
if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
  throw new Error(".env.local must contain the Supabase URL and service role key.");
}

const client = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const outputPath = path.resolve(process.argv[2] ?? "C:/Users/DELL/mf-fix-2026-12-23/qa-captures3/live-db-snapshot.json");
const creatorSelection = "id,display_name,myfans_url,affiliate_profile_url,genre,is_active,roster_role";
const [roster, extras] = await Promise.all([
  client.from("myfans_creators").select(creatorSelection).eq("roster_role", "primary16").eq("is_active", true).order("id"),
  client.from("myfans_creators").select(creatorSelection).in("id", [429, 434]).eq("is_active", true),
]);
if (roster.error || extras.error) throw new Error(`Creator roster read failed: ${roster.error?.message ?? extras.error?.message}`);
const creators = [...new Map([...(roster.data ?? []), ...(extras.data ?? [])].map((creator) => [creator.id, creator])).values()]
  .filter((creator) => !new URL(creator.myfans_url).pathname.toLowerCase().includes("maskdehame"))
  .sort((a, b) => a.id - b.id);
const creatorIds = creators.map((creator) => creator.id);

async function readAll(table, select, order = "snapshot_date") {
  const rows = [];
  for (let start = 0; ; start += 1000) {
    const { data, error } = await client.from(table).select(select).in("creator_id", creatorIds)
      .order(order, { ascending: order === "id" }).range(start, start + 999);
    if (error) throw new Error(`${table} read failed: ${error.message}`);
    rows.push(...(data ?? []));
    if (!data || data.length < 1000) return rows;
  }
}

const [creatorSnapshots, captureRuns, workSnapshots, gachaResult, linksResult, bucketsResult] = await Promise.all([
  readAll("myfans_creator_daily_snapshots", "snapshot_date,creator_id,follower_count,post_count,plan_composition,single_price_min,single_price_max,capture_status"),
  readAll("myfans_public_work_daily_capture_runs", "snapshot_date,creator_id,status,discovered_works,recorded_works,observed_at"),
  readAll("myfans_public_work_daily_snapshots", "id,snapshot_date,creator_id,external_work_key,title,work_url,price,is_on_sale,view_count,likes_count,saves_count,field_notes,capture_status", "id"),
  client.from("myfans_public_gacha_daily_snapshots").select("snapshot_date,creator_id,price,included_work_count").in("creator_id", creatorIds).order("snapshot_date", { ascending: false }),
  client.from("myfans_work_affiliate_links").select("post_id,creator_id,affiliate_url").in("creator_id", creatorIds),
  client.storage.listBuckets(),
]);
if (gachaResult.error && gachaResult.error.code !== "PGRST205") throw new Error(`Gacha snapshot read failed: ${gachaResult.error.message}`);
if (linksResult.error && linksResult.error.code !== "PGRST205") throw new Error(`Affiliate link read failed: ${linksResult.error.message}`);
if (bucketsResult.error) throw new Error(`Storage bucket read failed: ${bucketsResult.error.message}`);

const mediaHandles = new Map([[27, "alain"], [198, "hentaicouplejp"], [194, "msr_466"], [434, "mitoakane"], [429, "airi_yanooo"]]);
const hasMediaBucket = (bucketsResult.data ?? []).some((bucket) => bucket.name === "myfans-public-media");
const assets = [];
if (hasMediaBucket) {
  for (const creator of creators) {
    const handle = mediaHandles.get(creator.id);
    if (!handle) continue;
    async function visit(folder) {
      const { data, error } = await client.storage.from("myfans-public-media").list(folder, { limit: 1000, sortBy: { column: "name", order: "asc" } });
      if (error) throw new Error(`Storage listing failed: ${error.message}`);
      for (const item of data ?? []) {
        const key = `${folder}/${item.name}`;
        const metadata = item.metadata && typeof item.metadata === "object" ? item.metadata : {};
        if (!item.id) { await visit(key); continue; }
        const mimeType = metadata.mime_type ?? metadata.mimetype ?? (item.name.toLowerCase().endsWith(".mp4") ? "video/mp4" : "");
        if (!String(mimeType).startsWith("image/") && !String(mimeType).startsWith("video/")) continue;
        const { data: publicUrl } = client.storage.from("myfans-public-media").getPublicUrl(key);
        assets.push({ id: item.id, asset_key: key, public_url: metadata.public_url ?? publicUrl.publicUrl,
          media_type: String(mimeType).startsWith("video/") ? "video" : "image", mime_type: mimeType,
          alt_text: typeof metadata.alt_text === "string" ? metadata.alt_text : `${handle} ${String(mimeType).startsWith("video/") ? "video" : "image"}`,
          created_at: item.created_at ?? null });
      }
    }
    await visit(handle);
  }
}

const snapshot = {
  snapshot_source: "Supabase production read-only snapshot",
  snapshot_created_at: new Date().toISOString(),
  creators,
  creatorSnapshots,
  workSnapshots,
  captureRuns,
  workAffiliateLinks: linksResult.data ?? [],
  gachaSnapshots: gachaResult.data ?? [],
  assets: assets.sort((a, b) => (b.created_at ?? "").localeCompare(a.created_at ?? "")),
};
await fs.mkdir(path.dirname(outputPath), { recursive: true });
await fs.writeFile(outputPath, JSON.stringify(snapshot), "utf8");
console.log(JSON.stringify({ outputPath, snapshotCreatedAt: snapshot.snapshot_created_at, creatorCount: creators.length,
  creatorSnapshotCount: creatorSnapshots.length, captureRunCount: captureRuns.length, workSnapshotCount: workSnapshots.length,
  affiliateLinkCount: snapshot.workAffiliateLinks.length, gachaSnapshotCount: snapshot.gachaSnapshots.length, assetCount: assets.length }));
