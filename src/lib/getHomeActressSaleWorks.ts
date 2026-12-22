import "server-only";

import { supabase } from "@/lib/supabase";
import { isNonVrWork } from "@/lib/vr";
import { getActressProfiles } from "@/lib/catalog/actressProfiles";

export type HomeActressSaleWork = {
  id: number;
  title: string;
  actress: string | null;
  image_url: string | null;
  actress_image_urls: Record<string, string>;
};

export async function getHomeActressSaleWorks(): Promise<HomeActressSaleWork[]> {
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

    const works = ((data ?? []) as Array<HomeActressSaleWork & { genre: string | null; sale_end_at: string | null }>)
      .filter((work) => isNonVrWork(work) && !/\bvr\b|VR|ＶＲ|バーチャルリアリティ/i.test(work.title))
      .filter((work) => Boolean(work.actress?.trim()))
      .slice(0, 20)
      .map(({ id, title, actress, image_url }) => ({ id, title, actress, image_url }));

    const actressNames = [...new Set(works.flatMap((work) => (work.actress ?? "").split(" / ").map((name) => name.trim()).filter(Boolean)))];
    let profileImages = new Map<string, string>();
    try {
      const profiles = await getActressProfiles(actressNames);
      profileImages = new Map(profiles.map((profile) => [profile.name, profile.image_url_large || profile.image_url_small]).filter((entry): entry is [string, string] => Boolean(entry[1])));
    } catch (profileError) {
      console.warn("[home] actress profile images are temporarily unavailable", profileError instanceof Error ? profileError.message : "unknown error");
    }

    return works.map((work) => ({
      ...work,
      actress_image_urls: Object.fromEntries(
        (work.actress ?? "").split(" / ")
          .map((name) => name.trim())
          .filter((name) => profileImages.has(name))
          .map((name) => [name, profileImages.get(name)!]),
      ),
    }));
}
