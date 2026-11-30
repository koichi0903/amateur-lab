import "server-only";

import { unstable_cache } from "next/cache";
import { supabase } from "@/lib/supabase";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export const SALE_SAMPLE_FEED_PAGE_SIZE = 50;

export type SaleSampleFeedWork = {
  id: number;
  title: string;
  actress: string | null;
  image_url: string | null;
  sample_movie_url: string;
  price: number;
  sale_price: number;
  list_price: number | null;
  discount_rate: number;
  lowest_price: number | null;
  is_lowest_price: boolean | null;
  sale_end_at: string | null;
  affiliate_url: string;
};

export type SaleSampleFeedPage = {
  items: SaleSampleFeedWork[];
  total: number;
  nextOffset: number;
  hasMore: boolean;
};

function hasRecordedLow(work: SaleSampleFeedWork) {
  return work.is_lowest_price === true ||
    (work.lowest_price != null && work.lowest_price > 0 && work.sale_price <= work.lowest_price);
}

const getEligibleSaleSampleWorks = unstable_cache(
  async (): Promise<SaleSampleFeedWork[]> => {
    const nowUtc = new Date().toISOString().replace(/Z$/, "");
    const pageSize = 1000;
    const columns = "id,title,actress,image_url,sample_movie_url,price,sale_price,list_price,discount_rate,lowest_price,is_lowest_price,sale_end_at,affiliate_url";

    const fetchPage = async (from: number, includeCount = false) => {
      const { data, error, count } = await supabase
        .from("works")
        .select(columns, includeCount ? { count: "exact" } : undefined)
        .eq("is_on_sale", true)
        .gt("sale_price", 0)
        .gt("discount_rate", 0)
        .not("sample_movie_url", "is", null)
        .neq("sample_movie_url", "")
        .not("affiliate_url", "is", null)
        .neq("affiliate_url", "")
        .or(`sale_end_at.is.null,sale_end_at.gt.${nowUtc}`)
        .order("id", { ascending: true })
        .range(from, from + pageSize - 1);

      if (error) throw new Error("Failed to load sale sample feed works.");
      return {
        items: (data ?? []) as unknown as SaleSampleFeedWork[],
        count,
      };
    };

    const firstPage = await fetchPage(0, true);
    const rows = [...firstPage.items];

    if (firstPage.count == null) {
      for (let from = pageSize; ; from += pageSize) {
        const page = await fetchPage(from);
        rows.push(...page.items);
        if (page.items.length < pageSize) break;
      }
    } else {
      const remainingOffsets = Array.from(
        { length: Math.ceil(Math.max(0, firstPage.count - pageSize) / pageSize) },
        (_, index) => (index + 1) * pageSize,
      );

      for (let index = 0; index < remainingOffsets.length; index += 4) {
        const batch = remainingOffsets.slice(index, index + 4);
        const pages = await Promise.all(batch.map((from) => fetchPage(from)));
        for (const page of pages) rows.push(...page.items);
      }
    }

    return rows.sort((left, right) => {
      const leftLow = hasRecordedLow(left);
      const rightLow = hasRecordedLow(right);
      if (leftLow !== rightLow) return leftLow ? -1 : 1;
      const discountDifference = (right.discount_rate ?? 0) - (left.discount_rate ?? 0);
      return discountDifference || left.id - right.id;
    });
  },
  ["public-sale-sample-feed-v1"],
  { revalidate: 120, tags: ["sale-sample-feed"] },
);

export async function getSaleSampleFeedPage(offset: number): Promise<SaleSampleFeedPage> {
  const works = await getEligibleSaleSampleWorks();
  return {
    items: works.slice(offset, offset + SALE_SAMPLE_FEED_PAGE_SIZE),
    total: works.length,
    nextOffset: Math.min(offset + SALE_SAMPLE_FEED_PAGE_SIZE, works.length),
    hasMore: offset + SALE_SAMPLE_FEED_PAGE_SIZE < works.length,
  };
}

export async function getLatestSalePriceBatchFinishedAt(): Promise<string | null> {
  const { data, error } = await supabaseAdmin
    .from("jobs")
    .select("finished_at")
    .eq("job_name", "sale")
    .eq("status", "completed")
    .not("finished_at", "is", null)
    .order("started_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    console.warn("[sale-sample-feed] unable to read latest completed sale batch", error.message);
    return null;
  }
  return data?.finished_at ?? null;
}
