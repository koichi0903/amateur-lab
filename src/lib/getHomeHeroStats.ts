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

export async function getHomeHeroMakerCount(regularMakerCount: number) {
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

async function countAmateurDailyUpdatedWorks(day: string) {
  // The daily batch writes one summary history row per work and JST date.
  // Count that persisted batch output directly instead of re-reading all work
  // prices and their complete histories on a homepage cache refresh.
  const { count, error } = await supabaseAdmin
    .from("fanza_amateur_price_history")
    .select("content_id", { count: "exact", head: true })
    .eq("observed_date_jst", day)
    .eq("price_type", "summary");
  if (error) throw error;
  return count ?? 0;
}

function positiveYen(value: unknown) {
  const digits = String(value ?? "").replace(/[^0-9]/g, "");
  const amount = Number(digits);
  return Number.isSafeInteger(amount) && amount > 0 ? amount : null;
}

async function countAmateurTodayRecordLowWorks(day: string) {
  const changedContentIds = new Set<string>();
  for (let offset = 0; offset < HOME_HERO_SCAN_MAX_ROWS; offset += PAGE_SIZE) {
    const { data, error } = await supabaseAdmin
      .from("fanza_amateur_price_history")
      .select("content_id")
      .eq("observed_date_jst", day)
      .eq("price_type", "summary")
      .order("content_id", { ascending: true })
      .range(offset, offset + PAGE_SIZE - 1);
    if (error) throw error;
    for (const row of data ?? []) changedContentIds.add(row.content_id);
    if (!data || data.length < PAGE_SIZE) break;
    if (offset + PAGE_SIZE >= HOME_HERO_SCAN_MAX_ROWS) throw new Error("Homepage amateur record-low scan reached its row cap");
  }

  const ids = [...changedContentIds];
  if (!ids.length) return 0;

  const currentPriceById = new Map<string, number>();
  for (let offset = 0; offset < ids.length; offset += 100) {
    const { data, error } = await supabaseAdmin
      .from("fanza_amateur_works")
      .select("content_id,prices")
      .in("content_id", ids.slice(offset, offset + 100))
      .eq("is_listed", true)
      .is("missing_since", null);
    if (error) throw error;
    for (const row of data ?? []) {
      const price = positiveYen(row.prices?.price);
      if (price != null) currentPriceById.set(row.content_id, price);
    }
  }

  const currentIds = [...currentPriceById.keys()];
  const lowestPriceById = new Map<string, number>();
  for (let offset = 0; offset < currentIds.length; offset += 100) {
    const batch = currentIds.slice(offset, offset + 100);
    for (let pageOffset = 0; pageOffset < HOME_HERO_SCAN_MAX_ROWS; pageOffset += PAGE_SIZE) {
      const { data, error } = await supabaseAdmin
        .from("fanza_amateur_price_history")
        .select("content_id,price")
        .in("content_id", batch)
        .eq("price_type", "summary")
        .range(pageOffset, pageOffset + PAGE_SIZE - 1);
      if (error) throw error;
      for (const row of data ?? []) {
        const price = positiveYen(row.price);
        if (price != null) {
          lowestPriceById.set(row.content_id, Math.min(lowestPriceById.get(row.content_id) ?? Infinity, price));
        }
      }
      if (!data || data.length < PAGE_SIZE) break;
      if (pageOffset + PAGE_SIZE >= HOME_HERO_SCAN_MAX_ROWS) throw new Error("Homepage price history scan reached its row cap");
    }
  }

  let count = 0;
  for (const [contentId, currentPrice] of currentPriceById) {
    const lowestPrice = lowestPriceById.get(contentId);
    if (lowestPrice != null && currentPrice <= lowestPrice) count += 1;
  }
  return count;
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
  const [regular, amateur] = await Promise.all([
    getHomeDailyUpdatedWorkCount(),
    getCachedAmateurDailyUpdatedWorkCount(day),
  ]);
  return regular + amateur;
}

export async function getHomeHeroDailyRecordLowCount() {
  const day = jstTodayDate();
  const [regular, amateur] = await Promise.all([
    getHomeDailyRecordLowCount(),
    getCachedAmateurTodayRecordLowCount(day),
  ]);
  return regular + amateur;
}
