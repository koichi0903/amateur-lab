import { supabaseAdmin } from "@/lib/supabaseAdmin";
import type { DmmActressProfile } from "@/types/dmm";

const DMM_ENDPOINT = "https://api.dmm.com/affiliate/v3/ActressSearch";
const PAGE_SIZE = 100;
const DMM_OFFSET_CAP = 5_000;
const MAX_CELL_COUNT = 4_900;
const DMM_REQUEST_TIMEOUT_MS = 30_000;
const MIN_REQUEST_INTERVAL_MS = 2_100;
const SWEEP_KEY = "actress-search-prefix-grid-v1";

type GridCell = { key: string; initial: string; count: number };

// Positive-count leaves measured in actress-search-grid-design-final-2026-12-16.md.
// Keep the katakana cells and the 55 positive two-character children of ぁE
const GRID_CELLS: GridCell[] = [
  ["ア", 1], ["あ�E", 12], ["あい", 1109], ["あう", 12], ["あえ", 1], ["あお", 690],
  ["あか", 206], ["あが", 16], ["あき", 394], ["あぎ", 3], ["あく", 15], ["あぐ", 2],
  ["あけ", 9], ["あげ", 4], ["あこ", 1], ["あさ", 900], ["あざ", 13], ["あし", 107],
  ["あじ", 2], ["あす", 63], ["あず", 79], ["あせ", 1], ["あそ", 130], ["あた", 1],
  ["あだ", 89], ["あっ", 5], ["あつ", 8], ["あづ", 11], ["あて", 4], ["あで", 6],
  ["あと", 5], ["あど", 10], ["あな", 23], ["あに", 27], ["あぬ", 1], ["あ�E", 9],
  ["あ�E", 5], ["あ�E", 1], ["あ�E", 6], ["あ�E", 2], ["あべ", 79], ["あぽ", 1],
  ["あま", 396], ["あみ", 20], ["あ�E", 9], ["あめ", 33], ["あも", 2], ["あや", 355],
  ["あゆ", 102], ["あら", 190], ["あり", 328], ["ある", 7], ["あれ", 68], ["あろ", 1],
  ["あわ", 8], ["あん", 418],
  ["ぁE, 2961], ["ぁE, 1091], ["ぁE, 625], ["ぁE, 2648], ["ぁE, 3733], ["ぁE, 22],
  ["ぁE, 2084], ["ぁE, 13], ["ぁE, 1514], ["ぁE, 18], ["ぁE, 133], ["ぁE, 4],
  ["ぁE, 1787], ["ぁE, 137], ["ぁE, 3740], ["ぁE, 12], ["ぁE, 2445], ["ぁE, 432],
  ["ぁE, 1242], ["ぁE, 2], ["ぁE, 592], ["ぁE, 3], ["ぁE, 239], ["ぁE, 20],
  ["ぁE, 2822], ["だ", 104], ["ち", 273], ["つ", 751], ["て", 247], ["で", 70],
  ["と", 744], ["ど", 50], ["な", 2811], ["に", 967], ["ぬ", 14], ["ね", 84],
  ["の", 466], ["は", 2424], ["ば", 57], ["ぱ", 44], ["ひ", 1377], ["び", 33],
  ["ぴ", 8], ["ふ", 1699], ["ぶ", 108], ["ぷ", 16], ["へ", 53], ["べ", 59],
  ["ぺ", 29], ["チE, 1], ["ほ", 1245], ["ぼ", 16], ["ぽ", 9], ["ま", 2282],
  ["み", 3760], ["む", 332], ["めE, 126], ["めE, 1442], ["めE, 1475], ["めE, 995],
  ["めE, 1028], ["めE, 102], ["めE, 339], ["めE, 93], ["めE, 188], ["めE, 100], ["めE, 549],
].map(([key, count]) => ({ key: String(key), initial: String(key), count: Number(count) }));

const DESIGN_TOTAL = GRID_CELLS.reduce((sum, cell) => sum + cell.count, 0);

function asNumber(value: unknown) {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && /^\d+(?:\.\d+)?$/.test(value.trim())) return Number(value);
  return null;
}

function asId(value: unknown) {
  const number = asNumber(value);
  return number !== null ? String(number) : null;
}

function httpsUrl(value: string | null | undefined) {
  return value?.replace(/^http:/i, "https:") ?? null;
}

function normalizeProfile(value: DmmActressProfile) {
  const dmmId = asId(value.actress_id ?? value.id);
  const name = typeof value.name === "string" ? value.name.trim() : "";
  if (!dmmId || !name) return null;

  return {
    dmm_actress_id: dmmId,
    name,
    ruby: value.ruby?.trim() || null,
    birthday: value.birthday || null,
    height_cm: asNumber(value.height),
    bust_cm: asNumber(value.bust),
    waist_cm: asNumber(value.waist),
    hip_cm: asNumber(value.hip),
    cup: value.cup?.trim() || null,
    blood_type: value.blood_type?.trim() || null,
    hobby: value.hobby?.trim() || null,
    prefectures: value.prefectures?.trim() || null,
    image_url_small: httpsUrl(value.imageURL?.small),
    image_url_large: httpsUrl(value.imageURL?.large),
    fanza_digital_url: value.listURL?.digital || null,
    updated_at: new Date().toISOString(),
  };
}

type ActressSearchResult = {
  result?: { status?: string | number; actress?: DmmActressProfile[]; total_count?: string | number };
};

async function fetchActressSearch(params: Record<string, string>) {
  const apiId = process.env.DMM_API_ID?.trim();
  const affiliateId = process.env.DMM_AFFILIATE_ID?.trim();
  if (!apiId || !affiliateId) throw new Error("DMM APIの設定がありません、E);

  const query = new URLSearchParams({ api_id: apiId, affiliate_id: affiliateId, output: "json", ...params });
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), DMM_REQUEST_TIMEOUT_MS);
  let response: Response;
  try {
    response = await fetch(`${DMM_ENDPOINT}?${query.toString()}`, { cache: "no-store", signal: controller.signal });
  } finally {
    clearTimeout(timeout);
  }

  const body = await response.text();
  if (!response.ok) {
    const message = `DMM女優APIがHTTP ${response.status}を返しました、E{body.slice(0, 400)}`;
    const error = new Error(message) as Error & { status?: number; apiIdInvalid?: boolean };
    error.status = response.status;
    error.apiIdInvalid = response.status === 400 && body.includes("Invalid Request Error");
    throw error;
  }

  let payload: ActressSearchResult;
  try {
    payload = JSON.parse(body) as ActressSearchResult;
  } catch {
    throw new Error("DMM女優APIのJSON応答を解析できません、E);
  }
  const result = payload.result;
  if (!result || String(result.status ?? "200") !== "200") throw new Error("DMM女優APIの応答が不正です、E);
  const totalCount = Number(result.total_count);
  if (!Number.isSafeInteger(totalCount) || totalCount < 0) throw new Error("DMM女優APIのtotal_countが不正です、E);
  return { profiles: result.actress ?? [], totalCount };
}

async function waitForRequestSlot(lastRequestAt: string | null) {
  if (!lastRequestAt) return;
  const elapsed = Date.now() - new Date(lastRequestAt).getTime();
  const waitMs = MIN_REQUEST_INTERVAL_MS - elapsed;
  if (waitMs > 0) await new Promise((resolve) => setTimeout(resolve, waitMs));
}

async function readOrCreateRun() {
  const { data: activeRuns, error: activeError } = await supabaseAdmin
    .from("actress_profile_sweep_runs")
    .select("id,status,baseline_count,last_api_request_at")
    .in("status", ["running", "failed"])
    .order("started_at", { ascending: false })
    .limit(1);
  if (activeError) throw activeError;
  const active = activeRuns?.[0];
  if (active) {
    if (active.status === "failed") {
      const { error } = await supabaseAdmin.from("actress_profile_sweep_runs").update({ status: "running", api_error: null }).eq("id", active.id);
      if (error) throw error;
    }
    return active;
  }

  const { data, error } = await supabaseAdmin
    .from("actress_profile_sweep_runs")
    .insert({ sweep_key: SWEEP_KEY, status: "running", design_total_count: DESIGN_TOTAL })
    .select("id,status,baseline_count,last_api_request_at")
    .single();
  if (error) throw error;
  const cellRows = GRID_CELLS.map((cell, cell_order) => ({ run_id: data.id, cell_key: cell.key, initial_value: cell.initial, cell_order, expected_count: cell.count, next_offset: 1, done: false, fetched_count: 0 }));
  const { error: cellsError } = await supabaseAdmin.from("actress_profile_sweep_cells").insert(cellRows);
  if (cellsError) throw cellsError;
  return data;
}

async function recordRequestTime(runId: string) {
  const requestedAt = new Date().toISOString();
  const { error } = await supabaseAdmin.from("actress_profile_sweep_runs").update({ last_api_request_at: requestedAt, updated_at: requestedAt }).eq("id", runId);
  if (error) throw error;
  return requestedAt;
}

async function markRunFailed(runId: string, error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  await supabaseAdmin.from("actress_profile_sweep_runs").update({ status: "failed", api_error: message, updated_at: new Date().toISOString() }).eq("id", runId);
}

async function finishSweep(runId: string, baselineCount: number) {
  const { count: uniqueIdCount, error: idsError } = await supabaseAdmin
    .from("actress_profile_sweep_ids").select("actress_id", { count: "exact", head: true }).eq("run_id", runId);
  if (idsError) throw idsError;
  const { data: cellRows, error: cellsError } = await supabaseAdmin
    .from("actress_profile_sweep_cells").select("cell_key,expected_count,observed_count,fetched_count,done").eq("run_id", runId);
  if (cellsError) throw cellsError;

  await waitForRequestSlot((await supabaseAdmin.from("actress_profile_sweep_runs").select("last_api_request_at").eq("id", runId).single()).data?.last_api_request_at ?? null);
  await recordRequestTime(runId);
  let endCount: number;
  try {
    ({ totalCount: endCount } = await fetchActressSearch({ hits: "1", sort: "id" }));
  } catch (error) {
    await markRunFailed(runId, error);
    throw error;
  }

  const dedupedUnionCount = uniqueIdCount ?? 0;
  const signedDelta = baselineCount - dedupedUnionCount;
  const residualCount = Math.abs(signedDelta);
  const coverageLimited = residualCount !== 0 || endCount !== baselineCount || cellRows?.some((row) => row.done !== true || (row.observed_count ?? row.expected_count) !== row.expected_count) === true;
  const discrepancyCells = (cellRows ?? []).filter((row) => row.observed_count != null && row.observed_count !== row.expected_count).map((row) => ({ cell: row.cell_key, designCount: row.expected_count, observedCount: row.observed_count }));
  const { error: finishError } = await supabaseAdmin.from("actress_profile_sweep_runs").update({
    status: "completed", end_count: endCount, deduped_union_count: dedupedUnionCount,
    residual_count: residualCount, signed_delta: signedDelta, coverage_limited: coverageLimited,
    unaccounted_count: Math.max(0, signedDelta), excess_count: Math.max(0, -signedDelta),
    finished_at: new Date().toISOString(), updated_at: new Date().toISOString(),
  }).eq("id", runId);
  if (finishError) throw finishError;

  return {
    mode: "grid_complete" as const,
    processedCount: Number((cellRows ?? []).reduce((sum, row) => sum + (row.fetched_count ?? 0), 0)),
    totalCount: baselineCount,
    endCount,
    dedupedUnionCount,
    residualCount,
    signedDelta,
    unaccountedCount: Math.max(0, signedDelta),
    unaccountedActressIds: [] as string[],
    unaccountedDisposition: signedDelta > 0
      ? "未解決。無条件total_countがID一覧を返さなぁE��め、不足IDは特定できません、E
      : signedDelta < 0 ? "無条件countを上回るIDを観測。重褁E��件また�EcountスナップショチE��差として未解決です、E : "残差なし、E,
    designLeafCount: GRID_CELLS.length,
    designLeafTotal: DESIGN_TOTAL,
    discrepancyCells,
    coverageLimited,
    completed: true,
    runId,
    apiError: null,
  };
}

export async function updateActressProfiles(options: { actressId?: string | null } = {}) {
  if (options.actressId) {
    const safeId = asId(options.actressId);
    if (!safeId) throw new Error("actress_idが不正です、E);
    const { profiles, totalCount } = await fetchActressSearch({ actress_id: safeId, hits: "1", sort: "id" });
    const normalizedProfiles = profiles.map(normalizeProfile).filter((profile): profile is NonNullable<ReturnType<typeof normalizeProfile>> => Boolean(profile));
    if (normalizedProfiles.length) {
      const { error } = await supabaseAdmin.from("actress_profiles").upsert(normalizedProfiles, { onConflict: "dmm_actress_id" });
      if (error) throw error;
    }
    return { mode: "actress_id" as const, processedCount: normalizedProfiles.length, totalCount, completed: true, coverageLimited: false, residualCount: 0, nextOffset: null };
  }

  if (DESIGN_TOTAL !== 60_889 || GRID_CELLS.length !== 123 || GRID_CELLS.some((cell) => cell.count > MAX_CELL_COUNT)) {
    throw new Error("ActressSearch prefix grid invariant failed.");
  }

  const run = await readOrCreateRun();
  let baselineCount = run.baseline_count as number | null;
  if (baselineCount == null) {
    await waitForRequestSlot(run.last_api_request_at as string | null);
    await recordRequestTime(run.id);
    try {
      ({ totalCount: baselineCount } = await fetchActressSearch({ hits: "1", sort: "id" }));
      const { error } = await supabaseAdmin.from("actress_profile_sweep_runs").update({ baseline_count: baselineCount, updated_at: new Date().toISOString() }).eq("id", run.id);
      if (error) throw error;
    } catch (error) {
      await markRunFailed(run.id, error);
      throw error;
    }
  }

  const { data: cells, error: cellsError } = await supabaseAdmin.from("actress_profile_sweep_cells")
    .select("cell_key,initial_value,expected_count,observed_count,next_offset,done,fetched_count")
    .eq("run_id", run.id).eq("done", false).order("cell_order", { ascending: true }).limit(1);
  if (cellsError) throw cellsError;
  const cell = cells?.[0];
  if (!cell) return finishSweep(run.id, baselineCount);

  const offset = Number(cell.next_offset ?? 1);
  const cellCount = Number(cell.observed_count ?? cell.expected_count);
  if (offset < 1 || offset > cellCount || offset > DMM_OFFSET_CAP || cellCount > MAX_CELL_COUNT) {
    const error = new Error(`ActressSearch cell ${cell.cell_key} has unsafe paging bounds (offset=${offset}, count=${cellCount}).`);
    await markRunFailed(run.id, error);
    throw error;
  }

  const { data: runState, error: stateError } = await supabaseAdmin.from("actress_profile_sweep_runs").select("last_api_request_at").eq("id", run.id).single();
  if (stateError) throw stateError;
  await waitForRequestSlot(runState?.last_api_request_at ?? null);
  await recordRequestTime(run.id);

  let response: Awaited<ReturnType<typeof fetchActressSearch>>;
  try {
    response = await fetchActressSearch({ initial: String(cell.initial_value), hits: String(PAGE_SIZE), offset: String(offset), sort: "id" });
  } catch (error) {
    await markRunFailed(run.id, error);
    throw error;
  }

  if (response.totalCount > MAX_CELL_COUNT) {
    const error = new Error(`ActressSearch cell ${cell.cell_key} now has ${response.totalCount} records, above the grid safety threshold ${MAX_CELL_COUNT}.`);
    await markRunFailed(run.id, error);
    throw error;
  }
  const profiles = response.profiles.map(normalizeProfile).filter((profile): profile is NonNullable<ReturnType<typeof normalizeProfile>> => Boolean(profile));
  const rawIds = response.profiles.map((profile) => asId(profile.actress_id ?? profile.id)).filter((id): id is string => id !== null);
  if (profiles.length) {
    const { error } = await supabaseAdmin.from("actress_profiles").upsert(profiles, { onConflict: "dmm_actress_id" });
    if (error) throw error;
  }
  if (rawIds.length) {
    const idRows = rawIds.map((actress_id) => ({ run_id: run.id, actress_id, cell_key: cell.cell_key, page_offset: offset }));
    const { error } = await supabaseAdmin.from("actress_profile_sweep_ids").upsert(idRows, { onConflict: "run_id,actress_id", ignoreDuplicates: true });
    if (error) throw error;
  }

  const nextOffset = offset + PAGE_SIZE;
  const done = nextOffset > response.totalCount;
  if (profiles.length === 0 || (!done && profiles.length !== PAGE_SIZE)) {
    const error = new Error(`ActressSearch returned an unexpected page for ${cell.cell_key} at offset ${offset}: ${profiles.length} profiles of ${response.totalCount}.`);
    await markRunFailed(run.id, error);
    throw error;
  }
  const { error: progressError } = await supabaseAdmin.from("actress_profile_sweep_cells").update({
    observed_count: response.totalCount,
    next_offset: done ? null : nextOffset,
    done,
    fetched_count: Number(cell.fetched_count ?? 0) + profiles.length,
    updated_at: new Date().toISOString(),
  }).eq("run_id", run.id).eq("cell_key", cell.cell_key).eq("next_offset", offset);
  if (progressError) throw progressError;

  return {
    mode: "grid_page" as const,
    runId: run.id,
    cellKey: cell.cell_key,
    offset,
    processedCount: profiles.length,
    totalCount: baselineCount,
    cellTotalCount: response.totalCount,
    nextOffset: 1,
    completed: false,
    coverageLimited: false,
    residualCount: null,
    apiError: null,
  };
}
