import { config as loadEnv } from "dotenv";
import { createClient } from "@supabase/supabase-js";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

loadEnv({ path: resolve(process.cwd(), ".env.local"), quiet: true });
const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
if (!url || !key) throw new Error("Supabase credentials are unavailable in .env.local");
const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const apply = process.argv.includes("--apply");
const inputPath = process.argv.slice(2).find((arg) => !arg.startsWith("--"));
if (!inputPath) throw new Error("Usage: node scripts/register-myfans-work-affiliate-links.mjs <csv-path> [--apply]");

function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;
  const input = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < input.length; i++) {
    const char = input[i];
    if (char === '"' && quoted && input[i + 1] === '"') { cell += '"'; i++; }
    else if (char === '"') quoted = !quoted;
    else if (char === "," && !quoted) { row.push(cell.trim()); cell = ""; }
    else if ((char === "\n" || char === "\r") && !quoted) {
      if (char === "\r" && input[i + 1] === "\n") i++;
      row.push(cell.trim());
      if (row.some((value) => value !== "")) rows.push(row);
      row = []; cell = "";
    } else cell += char;
  }
  if (quoted) throw new Error("CSV has an unterminated quoted field");
  row.push(cell.trim());
  if (row.some((value) => value !== "")) rows.push(row);
  if (rows.length < 2) throw new Error("CSV must have a header and at least one data row");
  const headers = rows.shift().map((header) => header.trim());
  for (const required of ["post_id", "affiliate_url"]) {
    if (!headers.includes(required)) throw new Error(`CSV is missing required column: ${required}`);
  }
  return rows.map((cells, index) => Object.fromEntries(headers.map((header, column) => [header, cells[column] ?? ""])))
    .map((row, index) => ({ ...row, csvRow: index + 2 }));
}

function creatorHandle(row) {
  try { return new URL(row.myfans_url).pathname.split("/").filter(Boolean).at(-1) ?? null; } catch { return null; }
}

const input = parseCsv(await readFile(resolve(process.cwd(), inputPath), "utf8"));
const postIds = new Set();
const normalized = input.map((row) => {
  const postId = row.post_id.trim();
  if (!postId) throw new Error(`CSV row ${row.csvRow}: post_id is empty`);
  if (postIds.has(postId)) throw new Error(`CSV row ${row.csvRow}: duplicate post_id ${postId}`);
  postIds.add(postId);
  let affiliateUrl;
  try { affiliateUrl = new URL(row.affiliate_url.trim()); } catch { throw new Error(`CSV row ${row.csvRow}: affiliate_url is not a valid URL`); }
  if (affiliateUrl.protocol !== "https:" || affiliateUrl.hostname.toLowerCase() !== "mfco.link") {
    throw new Error(`CSV row ${row.csvRow}: affiliate_url must use the https://mfco.link domain`);
  }
  if (!affiliateUrl.pathname || affiliateUrl.pathname === "/") throw new Error(`CSV row ${row.csvRow}: affiliate_url path is empty`);
  return { post_id: postId, affiliate_url: affiliateUrl.toString(), creator_handle: row.creator_handle?.trim() ?? "", csvRow: row.csvRow };
});

const { data: creators, error: creatorsError } = await db.from("myfans_creators")
  .select("id,myfans_url,roster_role").eq("roster_role", "primary16");
if (creatorsError) throw creatorsError;
const creatorByHandle = new Map((creators ?? []).map((creator) => [creatorHandle(creator)?.toLowerCase(), creator]).filter(([handle]) => handle));
const { data: snapshots, error: snapshotsError } = await db.from("myfans_public_work_daily_snapshots")
  .select("external_work_key,creator_id").in("external_work_key", normalized.map(({ post_id }) => post_id));
if (snapshotsError) throw snapshotsError;

const creatorIdsByPost = new Map();
for (const snapshot of snapshots ?? []) {
  const ids = creatorIdsByPost.get(snapshot.external_work_key) ?? new Set();
  ids.add(snapshot.creator_id);
  creatorIdsByPost.set(snapshot.external_work_key, ids);
}
const rows = normalized.map(({ post_id, affiliate_url, creator_handle, csvRow }) => {
  const snapshotCreatorIds = [...(creatorIdsByPost.get(post_id) ?? [])];
  if (snapshotCreatorIds.length > 1) throw new Error(`CSV row ${csvRow}: post_id ${post_id} maps to multiple creators in snapshots`);
  const bySnapshot = snapshotCreatorIds.length === 1 ? snapshotCreatorIds[0] : null;
  const byHandle = creator_handle ? creatorByHandle.get(creator_handle.toLowerCase())?.id ?? null : null;
  if (creator_handle && byHandle === null) throw new Error(`CSV row ${csvRow}: creator_handle ${creator_handle} is not in the primary roster`);
  if (bySnapshot !== null && byHandle !== null && bySnapshot !== byHandle) throw new Error(`CSV row ${csvRow}: creator_handle conflicts with snapshot creator for ${post_id}`);
  const creator_id = bySnapshot ?? byHandle;
  if (creator_id === null) throw new Error(`CSV row ${csvRow}: no snapshot creator found; provide creator_handle`);
  const creator = creators.find((item) => item.id === creator_id);
  if (!creator) throw new Error(`CSV row ${csvRow}: creator_id ${creator_id} is outside the primary roster`);
  if (creatorHandle(creator)?.toLowerCase() === "runa_06") throw new Error(`CSV row ${csvRow}: Runa_06 is excluded from work affiliate link issuance`);
  return { post_id, creator_id, affiliate_url };
});

const { data: existing, error: existingError } = await db.from("myfans_work_affiliate_links")
  .select("post_id,creator_id,affiliate_url").in("post_id", rows.map(({ post_id }) => post_id));
if (existingError) throw existingError;
const existingByPost = new Map((existing ?? []).map((row) => [row.post_id, row]));
const conflicts = rows.filter((row) => {
  const saved = existingByPost.get(row.post_id);
  return saved && (saved.creator_id !== row.creator_id || saved.affiliate_url !== row.affiliate_url);
});
if (conflicts.length) throw new Error(`Refusing to reissue or replace links for post_id: ${conflicts.map(({ post_id }) => post_id).join(", ")}`);
const newRows = rows.filter(({ post_id }) => !existingByPost.has(post_id));

if (apply && newRows.length) {
  const { error } = await db.from("myfans_work_affiliate_links")
    .upsert(newRows.map((row) => ({ ...row, issued_at: new Date().toISOString(), updated_at: new Date().toISOString() })), { onConflict: "post_id", ignoreDuplicates: true });
  if (error) throw error;
}

const { data: readback, error: readbackError } = await db.from("myfans_work_affiliate_links")
  .select("post_id,creator_id,affiliate_url").in("post_id", rows.map(({ post_id }) => post_id));
if (readbackError) throw readbackError;
const readbackByPost = new Map((readback ?? []).map((row) => [row.post_id, row]));
const mismatches = rows.filter((row) => {
  const saved = readbackByPost.get(row.post_id);
  return !saved || saved.creator_id !== row.creator_id || saved.affiliate_url !== row.affiliate_url;
});
if (apply && (mismatches.length || (readback ?? []).length !== rows.length)) {
  throw new Error(`Readback verification failed: input=${rows.length}, readback=${readback?.length ?? 0}, mismatches=${mismatches.map(({ post_id }) => post_id).join(",")}`);
}
console.log(JSON.stringify({
  mode: apply ? "apply" : "inspect",
  inputCount: rows.length,
  insertedCount: apply ? newRows.length : 0,
  alreadyRegisteredCount: rows.length - newRows.length,
  readbackCount: readback.length,
  exactMatchCount: rows.length - mismatches.length,
  readbackVerified: apply,
  verifiedPostIds: rows.map(({ post_id }) => post_id),
}, null, 2));
