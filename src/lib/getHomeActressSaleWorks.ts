import "server-only";

import { unstable_cache } from "next/cache";
import { supabase } from "@/lib/supabase";
import { isNonVrWork } from "@/lib/vr";

export type HomeActressSaleWork = {
  id: number;
  title: string;
  actress: string | null;
  image_url: string | null;
};

const getCachedHomeActressSaleWorks = unstable_cache(
  async (): Promise<HomeActressSaleWork[]> => {
    const nowUtc = new Date().toISOString().replace(/Z$/, "");
    const { data, error } = await supabase
      .from("works")
      .select("id,title,actress,image_url,genre,sale_end_at")
      .eq("is_on_sale", true)
      .gt("sale_price", 0)
      .gt("discount_rate", 0)
      .not("affiliate_url", "is", null)
      .neq("affiliate_url", "")
      .or(`sale_end_at.is.null,sale_end_at.gt.${nowUtc}`)
      .order("discount_rate", { ascending: false, nullsFirst: false })
      .order("id", { ascending: true })
      .limit(100);

    if (error) throw new Error(`Failed to load home actress sale works: ${error.message}`);

    return ((data ?? []) as Array<HomeActressSaleWork & { genre: string | null; sale_end_at: string | null }>)
      .filter((work) => isNonVrWork(work) && !/\bvr\b|VR|ＶＲ|バーチャルリアリティ/i.test(work.title))
      .filter((work) => Boolean(work.actress?.trim()))
      .slice(0, 20)
      .map(({ id, title, actress, image_url }) => ({ id, title, actress, image_url }));
  },
  ["home-actress-sale-works-v1"],
  { revalidate: 1800, tags: ["home-actress-sale"] },
);

export function getHomeActressSaleWorks() {
  return getCachedHomeActressSaleWorks();
}
