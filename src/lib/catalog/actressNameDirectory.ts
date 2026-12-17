import "server-only";

import { gunzipSync, gzipSync } from "node:zlib";
import { unstable_cache } from "next/cache";
import { getEntityIndexSummaries } from "@/lib/catalog/entityIndexSummaries";
import { getIntegratedActressStandardNames } from "@/lib/catalog/integratedActresses";
import { getActressProfiles, type ActressProfile } from "@/lib/catalog/actressProfiles";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export type ActressDirectoryEntry = { name: string; ruby: string | null; href: string };
export type ActressDirectoryRow = { id: string; label: string; entries: ActressDirectoryEntry[] };

export const ACTRESS_DIRECTORY_ROWS = [
  { id: "a", label: "あ行" }, { id: "ka", label: "か行" }, { id: "sa", label: "さ行" },
  { id: "ta", label: "た行" }, { id: "na", label: "な行" }, { id: "ha", label: "は行" },
  { id: "ma", label: "ま行" }, { id: "ya", label: "や行" }, { id: "ra", label: "ら行" },
  { id: "wa", label: "わ行" }, { id: "other", label: "その他" },
] as const;

const ROW_FIRST_KANA: Record<string, string> = {
  a: "あいうえおゔ", ka: "かきくけこがぎぐげご", sa: "さしすせそざじずぜぞ", ta: "たちつてとだぢづでど",
  na: "なにぬねの", ha: "はひふへほばびぶべぼぱぴぷぺぽ", ma: "まみむめも", ya: "やゆよ",
  ra: "らりるれろ", wa: "わをん",
};

function firstKana(value: string | null) {
  if (!value?.trim()) return null;
  const first = value.trim().normalize("NFKC")[0];
  const code = first.charCodeAt(0);
  const hira = code >= 0x30a1 && code <= 0x30f6 ? String.fromCharCode(code - 0x60) : first;
  const smallToFull: Record<string, string> = { ぁ: "あ", ぃ: "い", ぅ: "う", ぇ: "え", ぉ: "お", ゃ: "や", ゅ: "ゆ", ょ: "よ", っ: "つ", ゎ: "わ" };
  return smallToFull[hira] ?? hira;
}

function rowFor(ruby: string | null) {
  const kana = firstKana(ruby);
  if (!kana) return "other";
  return Object.entries(ROW_FIRST_KANA).find(([, chars]) => chars.includes(kana))?.[0] ?? "other";
}

async function loadActressNameDirectory(): Promise<ActressDirectoryRow[]> {
  const [regularSummaries, integratedNames] = await Promise.all([
    getEntityIndexSummaries("actress"),
    getIntegratedActressStandardNames(),
  ]);
  const regularNames = new Set(regularSummaries.map((item) => item.name));
  for (const name of integratedNames) regularNames.add(name);

  const amateurRows: Array<{ name: string; ruby: string | null }> = [];
  const pageSize = 48;
  const cacheStatus = await supabaseAdmin.rpc("get_fanza_amateur_actress_index_cache_status");
  const cacheReady = !cacheStatus.error && (cacheStatus.data?.[0] as { is_ready?: unknown } | undefined)?.is_ready === true;
  const rpcName = cacheReady ? "get_fanza_amateur_actress_index_cached" : "get_fanza_amateur_actress_index";
  const first = await supabaseAdmin.rpc(rpcName, {
    p_query: null, p_sort: "count-desc", p_offset: 0, p_limit: pageSize,
  });
  if (first.error) throw new Error(`アマチュア出演者一覧を取得できません: ${first.error.message}`);
  amateurRows.push(...((first.data ?? []) as Array<{ name: string; ruby: string | null; total_count: number | string }>).map((row) => ({ name: row.name, ruby: row.ruby })));
  const totalCount = Number(first.data?.[0]?.total_count ?? 0);
  const totalPages = Math.ceil(totalCount / pageSize);
  for (let start = 1; start < totalPages; start += 24) {
    const offsets = Array.from({ length: Math.min(24, totalPages - start) }, (_, index) => (start + index) * pageSize);
    const results = await Promise.all(offsets.map((offset) => supabaseAdmin.rpc(rpcName, {
      p_query: null, p_sort: "count-desc", p_offset: offset, p_limit: pageSize,
    })));
    for (const result of results) {
      if (result.error) throw new Error(`アマチュア出演者一覧を取得できません: ${result.error.message}`);
      amateurRows.push(...((result.data ?? []) as Array<{ name: string; ruby: string | null; total_count: number | string }>).map((row) => ({ name: row.name, ruby: row.ruby })));
    }
  }

  const standardNameList = [...new Set(integratedNames)];
  const performerToStandard = new Map<string, Set<string>>();
  for (let start = 0; start < standardNameList.length; start += 100) {
    const names = standardNameList.slice(start, start + 100);
    let offset = 0;
    while (true) {
      const { data, error } = await supabaseAdmin.from("fanza_amateur_performer_matches")
        .select("performer_name,standard_actress_name")
        .eq("verification_status", "confirmed")
        .in("standard_actress_name", names)
        .not("performer_name", "is", null)
        .order("performer_name", { ascending: true })
        .range(offset, offset + 999);
      if (error) throw new Error(`統合女優の対応表を取得できません: ${error.message}`);
      for (const row of data ?? []) {
        const performer = row.performer_name as string;
        const standard = row.standard_actress_name as string;
        const values = performerToStandard.get(performer) ?? new Set<string>();
        values.add(standard);
        performerToStandard.set(performer, values);
      }
      if ((data ?? []).length < 1_000) break;
      offset += 1_000;
    }
  }

  const canonicalRuby = new Map<string, string | null>();
  for (const row of amateurRows) {
    const standards = performerToStandard.get(row.name);
    if (standards?.size === 1) {
      const standard = [...standards][0];
      if (!canonicalRuby.has(standard) || !canonicalRuby.get(standard)) canonicalRuby.set(standard, row.ruby);
    }
  }
  const profiles = await loadActressProfiles([...regularNames]);
  const rubyByName = new Map(profiles.map((profile) => [profile.name, profile.ruby]));
  const entriesByIdentity = new Map<string, ActressDirectoryEntry>();
  for (const name of regularNames) {
    entriesByIdentity.set(`actress:${name}`, { name, ruby: rubyByName.get(name) || canonicalRuby.get(name) || null, href: `/actress/${encodeURIComponent(name)}` });
  }
  for (const row of amateurRows) {
    const standards = performerToStandard.get(row.name);
    if (standards?.size === 1) {
      const standard = [...standards][0];
      entriesByIdentity.set(`actress:${standard}`, { name: standard, ruby: rubyByName.get(standard) || row.ruby || canonicalRuby.get(standard) || null, href: `/actress/${encodeURIComponent(standard)}` });
    } else {
      entriesByIdentity.set(`amateur:${row.name}`, { name: row.name, ruby: row.ruby, href: `/actress/amateur/${encodeURIComponent(row.name)}` });
    }
  }

  const rows = ACTRESS_DIRECTORY_ROWS.map(({ id, label }) => ({ id, label, entries: [] as ActressDirectoryEntry[] }));
  const rowMap = new Map<string, ActressDirectoryRow>(rows.map((row) => [row.id, row]));
  for (const entry of entriesByIdentity.values()) rowMap.get(rowFor(entry.ruby))!.entries.push(entry);
  for (const row of rows) row.entries.sort((a, b) => (a.ruby ?? "").localeCompare(b.ruby ?? "", "ja") || a.name.localeCompare(b.name, "ja"));
  return rows;
}

async function loadActressProfiles(names: string[]) {
  const profiles: ActressProfile[] = [];
  const batches = Array.from({ length: Math.ceil(names.length / 100) }, (_, index) => names.slice(index * 100, (index + 1) * 100));
  for (let start = 0; start < batches.length; start += 16) {
    const results = await Promise.all(batches.slice(start, start + 16).map((batch) => getActressProfiles(batch)));
    profiles.push(...results.flat());
  }
  return profiles;
}

const getCompressedActressNameDirectory = unstable_cache(async () => {
  const json = JSON.stringify(await loadActressNameDirectory());
  return gzipSync(Buffer.from(json)).toString("base64");
}, ["actress-name-directory-v4"], {
  revalidate: 43_200,
  tags: ["integrated-actress", "fanza-amateur-actress"],
});

export async function getActressNameDirectory() {
  const compressed = await getCompressedActressNameDirectory();
  return JSON.parse(gunzipSync(Buffer.from(compressed, "base64")).toString("utf8")) as ActressDirectoryRow[];
}

export function getActressDirectoryRow(rows: ActressDirectoryRow[], id: string) {
  return rows.find((row) => row.id === id) ?? null;
}
