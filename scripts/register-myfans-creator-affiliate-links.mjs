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
  ["maskdeHAME", "https://mfco.link/r/5iyp732776Gc6ZPcRgtaxuV3"],
  ["fanzazz", "https://mfco.link/r/S49MtnPbKdjmPUDAj44B69yF"],
  ["kuzu_v0", "https://mfco.link/r/PfrsCyz62oNjUSZH8AquLyr5"],
  ["alain", "https://mfco.link/r/u3AFzTRYi186jYwkBmhsR3in"],
  ["_072q", "https://mfco.link/r/gx4XDDWztcFdxUVAWHEcz8Lo"],
  ["jukiya_erotame", "https://mfco.link/r/CQu9TcJpyBHdEzEAzRsSEosF"],
  ["airi_yanooo", "https://mfco.link/r/R58j8aSJVQWfMqBwrX2WNsLu"],
  ["dwa8jt", "https://mfco.link/r/pnYn4wCzUpeGiPM9VYANj7Sx"],
  ["adult_circle", "https://mfco.link/r/gWEQBkmNRc1AaMgH31Qnorro"],
  ["kuritinty", "https://mfco.link/r/jeTc2gj3ZwPRKXxnikj6XiG9"],
  ["msr_466", "https://mfco.link/r/21ky67jP3QwjsvVvB94WZfH8"],
  ["japan_taishi", "https://mfco.link/r/enFFQXs8TMPbesyNjJnLhpNt"],
  ["hentaicouplejp", "https://mfco.link/r/k8ptUHyUg3UfuMN8wpMtSXvK"],
  ["aijin_boshu", "https://mfco.link/r/8jL5QfmYP3RYXStWbB4X7uM1"],
  ["pjseibai", "https://mfco.link/r/Ufa67fHHK6CwSwGVLzLGtZfq"],
  ["hentai_ayaka", "https://mfco.link/r/bksD9nGYkM8umxGAVnzACyjL"],
  ["tiakun_404", "https://mfco.link/r/pYg3SbzLd2kqXEh3Jm5249t6"],
].map(([handle, affiliate_profile_url]) => ({ handle, affiliate_profile_url }));
const handles = targets.map(({ handle }) => handle);

const { data: allRows, error: allError } = await db.from("myfans_creators").select("*")
  .eq("roster_role", "primary16");
if (allError) throw allError;
const columns = Object.keys(allRows?.[0] ?? {});
if (!columns.includes("affiliate_profile_url")) {
  console.log(JSON.stringify({ mode: apply ? "apply" : "inspect", columns, requiredColumn: "affiliate_profile_url", missingColumn: true }));
  process.exitCode = 2;
} else {
  const getHandle = (row) => {
    try { return new URL(row.myfans_url).pathname.split("/").filter(Boolean).at(-1); } catch { return null; }
  };
  const byHandle = new Map((allRows ?? []).map((row) => [getHandle(row), row]));
  const missingHandles = handles.filter((handle) => !byHandle.has(handle));
  if (missingHandles.length) throw new Error(`Active primary roster is missing handles: ${missingHandles.join(", ")}`);
  const before = targets.map(({ handle, affiliate_profile_url }) => {
    const row = byHandle.get(handle);
    return { id: row.id, handle, current: row.affiliate_profile_url ?? "", expected: affiliate_profile_url };
  });
  const conflicts = before.filter(({ current, expected }) => current && current !== expected);
  if (conflicts.length) throw new Error(`Refusing to overwrite conflicting affiliate URLs for: ${conflicts.map(({ handle }) => handle).join(", ")}`);

  if (apply) {
    for (const { id, expected } of before) {
      const { error } = await db.from("myfans_creators").update({ affiliate_profile_url: expected, updated_at: new Date().toISOString() }).eq("id", id);
      if (error) throw error;
    }
  }

  const { data: readback, error: readbackError } = await db.from("myfans_creators")
    .select("id,myfans_url,affiliate_profile_url,roster_role,is_active")
    .eq("roster_role", "primary16");
  if (readbackError) throw readbackError;
  const readbackByHandle = new Map((readback ?? []).map((row) => [getHandle(row), row]));
  const mismatches = targets.filter(({ handle, affiliate_profile_url }) => readbackByHandle.get(handle)?.affiliate_profile_url !== affiliate_profile_url);
  if (mismatches.length) throw new Error(`Affiliate URL readback mismatch: ${mismatches.map(({ handle }) => handle).join(", ")}`);
  console.log(JSON.stringify({
    mode: apply ? "apply" : "inspect",
    totalPrimary: readback.length,
    targetCount: targets.length,
    readbackExactCount: targets.length - mismatches.length,
    runa06: { present: byHandle.has("Runa_06"), affiliateProfileUrl: readbackByHandle.get("Runa_06")?.affiliate_profile_url ?? null },
    verifiedHandles: handles,
  }, null, 2));
}
