import "server-only";

import { unstable_cache } from "next/cache";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import {
  recordAmateurPriceMinimum,
  selectAmateurActiveSale,
  summarizeAmateurSales,
  type AmateurActiveSale,
} from "@/lib/dmm/amateurSaleSummary";

const PAGE_SIZE = 1_000;
const HISTORY_ID_BATCH = 300;
const HISTORY_CONCURRENCY = 5;
const HISTORY_WINDOW_MS = 90 * 24 * 60 * 60 * 1_000;

async function loadActiveSales(now: number) {
  const sales: AmateurActiveSale[] = [];
  for (let offset = 0; ; offset += PAGE_SIZE) {
    // Use the catalog snapshot, not the optional campaign index or the home carousel.
    const { data, error } = await supabaseAdmin.from("fanza_amateur_works")
      .select("content_id,title,affiliate_url,sample_movie_url,mp4_url,campaign,current_price:prices->>price,list_price:prices->>list_price,fetched_at")
      .eq("is_listed", true)
      .not("campaign", "is", null)
      .neq("campaign", "[]")
      .not("affiliate_url", "is", null)
      .neq("affiliate_url", "")
      .order("content_id", { ascending: true })
      .range(offset, offset + PAGE_SIZE - 1);
    if (error) throw new Error(`Amateur sale catalog: ${error.message}`);
    for (const row of data ?? []) {
      const sale = selectAmateurActiveSale(row, now);
      if (sale) sales.push(sale);
    }
    if ((data?.length ?? 0) < PAGE_SIZE) return sales;
  }
}

async function loadBatchMinima(sales: AmateurActiveSale[], since: number) {
  const saleById = new Map(sales.map(sale => [sale.contentId, sale]));
  const ids = [...saleById.keys()];
  const oldest = new Date(since).toISOString();
  const newest = new Date(Math.max(...sales.map(sale => sale.observedAt))).toISOString();
  const minima = new Map<string, number>();
  const loadHistory = async (source: "changes" | "weekly") => {
    for (let offset = 0; ; offset += PAGE_SIZE) {
      const builder = source === "changes"
        ? supabaseAdmin.from("fanza_amateur_price_history").select("content_id,observed_at,price").eq("price_type", "summary")
        : supabaseAdmin.from("fanza_amateur_price_weekly_snapshots").select("content_id,observed_at,price:prices->>price");
      const { data, error } = await builder.in("content_id", ids)
        .gte("observed_at", oldest)
        .lt("observed_at", newest)
        .order("content_id", { ascending: true })
        .order("observed_at", { ascending: true })
        .order("source_run_id", { ascending: true })
        .range(offset, offset + PAGE_SIZE - 1);
      if (error) throw new Error(`Amateur sale price history (${source}): ${error.message}`);
      for (const row of data ?? []) recordAmateurPriceMinimum(minima, saleById, row, since);
      if ((data?.length ?? 0) < PAGE_SIZE) return;
    }
  };
  await Promise.all([loadHistory("changes"), loadHistory("weekly")]);
  return minima;
}

export const getAmateurSaleSummary = unstable_cache(async () => {
  const now = Date.now();
  const sales = await loadActiveSales(now);
  const batches: AmateurActiveSale[][] = [];
  for (let offset = 0; offset < sales.length; offset += HISTORY_ID_BATCH) {
    batches.push(sales.slice(offset, offset + HISTORY_ID_BATCH));
  }
  const minima = new Map<string, number>();
  for (let offset = 0; offset < batches.length; offset += HISTORY_CONCURRENCY) {
    const group = await Promise.all(
      batches.slice(offset, offset + HISTORY_CONCURRENCY).map(batch => loadBatchMinima(batch, now - HISTORY_WINDOW_MS)),
    );
    for (const batch of group) for (const [id, price] of batch) minima.set(id, price);
  }
  return summarizeAmateurSales(sales, minima);
}, ["fanza-amateur-mobile-sale-summary-v1"], {
  revalidate: false,
  tags: ["fanza-amateur-home", "fanza-amateur-catalog"],
});
