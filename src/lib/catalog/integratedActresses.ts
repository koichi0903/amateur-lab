import "server-only";

import { unstable_cache } from "next/cache";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

const getCachedIntegratedActressStandardNames = unstable_cache(
  async () => {
    const { data: rpcNames, error: rpcError } = await supabaseAdmin.rpc("get_integrated_actress_names");
    if (!rpcError) {
      return Array.isArray(rpcNames)
        ? (rpcNames as unknown[]).filter((name): name is string => typeof name === "string")
        : [];
    }
    if (rpcError.code !== "PGRST202") {
      throw new Error(`Failed to load integrated actress names: ${rpcError.message}`);
    }

    const names = new Set<string>();
    for (let offset = 0; ; offset += 1_000) {
      const { data, error } = await supabaseAdmin
        .from("fanza_amateur_performer_matches")
        .select("standard_actress_name")
        .eq("verification_status", "confirmed")
        .not("standard_actress_name", "is", null)
        .order("standard_actress_name", { ascending: true })
        .range(offset, offset + 999);
      if (error) throw new Error(`邨ｱ蜷亥･ｳ蜆ｪ蜷阪ｒ隱ｭ縺ｿ霎ｼ繧√∪縺帙ｓ縺ｧ縺励◆: ${error.message}`);
      for (const row of data ?? []) if (row.standard_actress_name) names.add(row.standard_actress_name);
      if ((data ?? []).length < 1_000) break;
    }
    return [...names];
  },
  ["integrated-actress-standard-names-v1"],
  { revalidate: 21_600, tags: ["integrated-actress"] },
);

export function getIntegratedActressStandardNames() {
  return getCachedIntegratedActressStandardNames();
}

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

export type IntegratedActressWorkRow = {
  source_type: "regular" | "amateur";
  regular_work: Record<string, unknown> | null;
  amateur_item: unknown;
  amateur_fetched_at: string | null;
  amateur_image_url: unknown;
  amateur_sample_image_url: unknown;
  total_count: number | string;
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
    if (mappingError) throw new Error(`邨ｱ蜷亥･ｳ蜆ｪ縺ｮ蟇ｾ蠢應ｻ倥￠繧定ｪｭ縺ｿ霎ｼ繧√∪縺帙ｓ縺ｧ縺励◆: ${mappingError.message}`);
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
    if (result.error) throw new Error(`邨ｱ蜷亥･ｳ蜆ｪ縺ｮ髮・ｨ医ｒ隱ｭ縺ｿ霎ｼ繧√∪縺帙ｓ縺ｧ縺励◆: ${result.error.message}`);
    return ((result.data ?? [])[0] ?? null) as IntegratedActressSummary | null;
  },
  ["integrated-actress-summary-v2"],
  { revalidate: 3_600, tags: ["integrated-actress"] },
);

export function getIntegratedActressSummary(actressName: string) {
  const normalized = actressName.trim().slice(0, 100);
  return normalized ? getCachedIntegratedActressSummary(normalized) : Promise.resolve(null);
}

const getCachedIntegratedActressWorksPage = unstable_cache(
  async (actressName: string, offset: number, limit: number) => {
    const { data, error } = await supabaseAdmin.rpc("get_integrated_actress_works_page", {
      p_actress_name: actressName,
      p_offset: offset,
      p_limit: limit,
    });
    if (error) throw new Error(`邨ｱ蜷亥･ｳ蜆ｪ縺ｮ菴懷刀荳隕ｧ繧定ｪｭ縺ｿ霎ｼ繧√∪縺帙ｓ縺ｧ縺励◆: ${error.message}`);
    return (data ?? []) as IntegratedActressWorkRow[];
  },
  ["integrated-actress-works-page-v1"],
  { revalidate: 3_600, tags: ["integrated-actress"] },
);

export async function getIntegratedActressWorksPage(actressName: string, page: number, pageSize: number) {
  const safeName = actressName.trim().slice(0, 100);
  const safePage = Math.max(1, Math.trunc(page));
  const safePageSize = Math.min(120, Math.max(1, Math.trunc(pageSize)));
  if (!safeName) return { rows: [] as IntegratedActressWorkRow[], totalCount: 0 };
  const rows = await getCachedIntegratedActressWorksPage(safeName, (safePage - 1) * safePageSize, safePageSize);
  return { rows, totalCount: Number(rows[0]?.total_count ?? 0) };
}

export async function getIntegratedActressNames(performerNames: string[]) {
  const names = [...new Set(performerNames.map((name) => name.trim()).filter(Boolean))];
  if (!names.length) return [];

  const { data, error } = await supabaseAdmin
    .from("fanza_amateur_performer_matches")
    .select("standard_actress_name")
    .eq("verification_status", "confirmed")
    .not("standard_actress_name", "is", null)
    .in("performer_name", names);
  if (error) throw new Error(`邨ｱ蜷亥･ｳ蜆ｪ繝ｪ繝ｳ繧ｯ繧定ｪｭ縺ｿ霎ｼ繧√∪縺帙ｓ縺ｧ縺励◆: ${error.message}`);
  return [...new Set((data ?? []).map((row) => row.standard_actress_name).filter((name): name is string => Boolean(name)))];
}

const getCachedActressProfileHrefMap = unstable_cache(
  async (performerNames: string[]) => {
    if (!performerNames.length) return {} as Record<string, string>;
    const { data, error } = await supabaseAdmin
      .from("fanza_amateur_performer_matches")
      .select("performer_name,standard_actress_name")
      .eq("verification_status", "confirmed")
      .not("standard_actress_name", "is", null)
      .in("performer_name", performerNames);
    if (error) throw new Error(`邨ｱ蜷亥･ｳ蜆ｪ繝ｪ繝ｳ繧ｯ繧定ｪｭ縺ｿ霎ｼ繧√∪縺帙ｓ縺ｧ縺励◆: ${error.message}`);
    const standardNamesByPerformer = new Map<string, Set<string>>();
    for (const row of data ?? []) {
      if (row.performer_name && row.standard_actress_name) {
        const standardNames = standardNamesByPerformer.get(row.performer_name) ?? new Set<string>();
        standardNames.add(row.standard_actress_name);
        standardNamesByPerformer.set(row.performer_name, standardNames);
      }
    }
    const hrefs: Record<string, string> = {};
    for (const [performerName, standardNames] of standardNamesByPerformer) {
      if (standardNames.size === 1) hrefs[performerName] = `/actress/${encodeURIComponent([...standardNames][0])}`;
    }
    return hrefs;
  },
  ["integrated-actress-hrefs-v1"],
  { revalidate: 3_600, tags: ["integrated-actress"] },
);

export async function getAmateurActressProfileHrefs(performerNames: string[]) {
  const names = [...new Set(performerNames.map((name) => name.trim()).filter(Boolean))].sort();
  if (!names.length) return {} as Record<string, string>;
  const linked = await getCachedActressProfileHrefMap(names);
  return Object.fromEntries(names.map((name) => [name, linked[name] ?? `/actress/amateur/${encodeURIComponent(name)}`]));
}

export async function getAmateurActressProfileHref(performerName: string) {
  const name = performerName.trim().slice(0, 100);
  if (!name) return "/actress/amateur";
  const [href] = Object.values(await getAmateurActressProfileHrefs([name]));
  return href ?? `/actress/amateur/${encodeURIComponent(name)}`;
}
