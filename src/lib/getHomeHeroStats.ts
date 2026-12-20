import "server-only";

import { unstable_cache } from "next/cache";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { getFanzaAmateurTaxonomy } from "@/lib/dmm/fanzaAmateurCatalog";
import { getHomeDailyRecordLowCount, getHomeDailyUpdatedWorkCount } from "@/lib/getHomePriceInsights";

const PAGE_SIZE = 1000;
const MAKER_BATCH_SIZE = 80;
const HOME_HERO_SCAN_MAX_ROWS = 5000;

const getCachedAmateurMakerNames = unstable_cache(
  async () => {
    const makers = await getFanzaAmateurTaxonomy("maker");
    return [...new Set(makers.map(({ name }) => name.trim()).filter(Boolean))];
  },
  ["home-hero-amateur-maker-names-v1"],
  { revalidate: 1800, tags: ["fanza-amateur-taxonomy", "fanza-amateur-catalog"] },
);

async function findRegularMakerOverlaps(amateurMakerNames: string[]) {
  const matches = new Set<string>();
  for (let start = 0; start < amateurMakerNames.length; start += MAKER_BATCH_SIZE) {
    const batch = amateurMakerNames.slice(start, start + MAKER_BATCH_SIZE);
    for (let offset = 0; offset < HOME_HERO_SCAN_MAX_ROWS; offset += PAGE_SIZE) {
      const { data, error } = await supabaseAdmin
        .from("works")
        .select("maker")
        .in("maker", batch)
        .order("id", { ascending: true })
        .range(offset, offset + PAGE_SIZE - 1);
      if (error) throw error;
      for (const row of data ?? []) {
        if (row.maker) matches.add(row.maker);
      }
      if (!data || data.length < PAGE_SIZE || matches.size === amateurMakerNames.length) break;
      if (offset + PAGE_SIZE >= HOME_HERO_SCAN_MAX_ROWS) throw new Error("Homepage maker overlap scan reached its row cap");
    }
  }
  return matches.size;
}

export async function getHomeHeroMakerCount(regularMakerCount?: number) {
  if (regularMakerCount == null) {
    const { data, error } = await supabaseAdmin.rpc("get_work_maker_count");
    if (error) throw error;
    regularMakerCount = Number(data ?? 0);
  }
  const amateurMakerNames = await getCachedAmateurMakerNames();
  const overlap = await findRegularMakerOverlaps(amateurMakerNames);
  return regularMakerCount + amateurMakerNames.length - overlap;
}

function jstTodayDate() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Tokyo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

async function countAmateurDailyUpdatedWorks(day: string): Promise<number | null> {
  const { data, error } = await supabaseAdmin.rpc("get_fanza_amateur_daily_updated_count", { p_day: day });
  if (error) throw error;
  return data == null ? null : Number(data);
}

async function countAmateurTodayRecordLowWorks(day: string) {
  const { data, error } = await supabaseAdmin.rpc("get_fanza_amateur_daily_record_low_count", { p_day: day });
  if (error) throw error;
  return Number(data ?? 0);
}

const getCachedAmateurTodayRecordLowCount = unstable_cache(
  async (day: string) => countAmateurTodayRecordLowWorks(day),
  ["home-hero-amateur-daily-record-low-count-v1"],
  { revalidate: 1800, tags: ["home-price-insights", "fanza-amateur-catalog"] },
);

const getCachedAmateurDailyUpdatedWorkCount = unstable_cache(
  async (day: string) => countAmateurDailyUpdatedWorks(day),
  ["home-hero-amateur-daily-updated-work-count-v1"],
  { revalidate: 1800, tags: ["home-price-insights", "fanza-amateur-catalog"] },
);

export async function getHomeHeroDailyUpdatedWorkCount() {
  const day = jstTodayDate();
  const { data: regular, error } = await supabaseAdmin.rpc("get_work_daily_updated_count", { p_day: day });
  if (error) throw error;
  const amateur = await getCachedAmateurDailyUpdatedWorkCount(day);
  if (regular == null || amateur == null) return null;
  return Number(regular) + amateur;
}

export async function getHomeHeroDailyRecordLowCount() {
  const day = jstTodayDate();
  const [regular, amateur] = await Promise.all([
    getHomeDailyRecordLowCount(),
    getCachedAmateurTodayRecordLowCount(day),
  ]);
  return regular + amateur;
}
