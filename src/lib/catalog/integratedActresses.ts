import "server-only";

import { unstable_cache } from "next/cache";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export const INTEGRATED_ACTRESS_PILOT_NAMES = ["天馬ゆい", "皆月ひかる", "波多野結衣", "逢沢みゆ", "美園和花"] as const;

export type IntegratedActressSummary = {
  regular_work_count: number | string;
  amateur_work_count: number | string;
  sale_work_count: number | string;
  lowest_tie_or_update_count: number | string;
  max_discount_rate: number | string;
  regular_history_work_count: number | string;
  regular_history_row_count: number | string;
  regular_history_first_at: string | null;
  regular_history_last_at: string | null;
  amateur_history_work_count: number | string;
  amateur_history_row_count: number | string;
  amateur_history_first_at: string | null;
  amateur_history_last_at: string | null;
};

const getCachedIntegratedActressSummary = unstable_cache(
  async (actressName: string): Promise<IntegratedActressSummary | null> => {
    const { data: mapping, error: mappingError } = await supabaseAdmin
      .from("fanza_amateur_performer_matches")
      .select("standard_actress_name")
      .eq("standard_actress_name", actressName)
      .eq("verification_status", "confirmed")
      .limit(1)
      .maybeSingle();
    if (mappingError) throw new Error(`統合女優の対応付けを読み込めませんでした: ${mappingError.message}`);
    if (!mapping?.standard_actress_name) return null;

    let result = await supabaseAdmin.rpc("get_integrated_actress_summary", {
      p_actress_name: actressName,
    });
    if (result.error && /statement timeout|canceling statement/i.test(result.error.message)) {
      await new Promise((resolve) => setTimeout(resolve, 250));
      result = await supabaseAdmin.rpc("get_integrated_actress_summary", {
        p_actress_name: actressName,
      });
    }
    if (result.error) {
      throw new Error(`統合女優の集計を読み込めませんでした: ${result.error.message}`);
    }
    return ((result.data ?? [])[0] ?? null) as IntegratedActressSummary | null;
  },
  ["integrated-actress-summary-v1"],
  { revalidate: 3_600, tags: ["integrated-actress-pilot"] },
);

export function getIntegratedActressSummary(actressName: string) {
  const normalized = actressName.trim().slice(0, 100);
  if (!INTEGRATED_ACTRESS_PILOT_NAMES.includes(normalized as (typeof INTEGRATED_ACTRESS_PILOT_NAMES)[number])) {
    return Promise.resolve(null);
  }
  return getCachedIntegratedActressSummary(normalized);
}

export async function getIntegratedActressNames(performerNames: string[]) {
  const pilotNames = new Set<string>(INTEGRATED_ACTRESS_PILOT_NAMES);
  const names = [...new Set(performerNames.map((name) => name.trim()).filter((name) => pilotNames.has(name)))];
  if (!names.length) return [];

  const { data, error } = await supabaseAdmin
    .from("fanza_amateur_performer_matches")
    .select("standard_actress_name")
    .eq("verification_status", "confirmed")
    .not("standard_actress_name", "is", null)
    .in("performer_name", names);
  if (error) throw new Error(`統合女優リンクを読み込めませんでした: ${error.message}`);
  return [...new Set((data ?? []).map((row) => row.standard_actress_name).filter((name): name is string => Boolean(name)))];
}
