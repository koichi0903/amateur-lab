import { readAndCleanupTrimmedVideo, trimVideoForX } from "@/lib/xVideoTrim";
import { getBijyoManualJobsPage as getBijyoManualJobsPageLight } from "@/lib/bijyoManualJobs";
import { analyzeSampleMovie } from "@/lib/xVideoAnalysis";
import { sourceKindFor } from "@/lib/xMediaAssets";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { bijyoManualIdempotencyKey, bijyoPostTrackingKey, buildBijyoMainText, buildBijyoSaleMainText, buildBijyoReplyText, filterBijyoSalePopularWorks, filterRecentReleaseWorks, isBijyoActiveSaleCandidate, isBijyoFutureWorkSkipEligible, isBijyoManualCandidate, isBijyoManualWorkEligible, recentReleaseDateRange, resolveBijyoFutureSkipInsertRace, resolveBijyoManualJobInsertRace, resolveExistingBijyoFutureSkip, resolveExistingBijyoManualJob, tokyoDate, type BijyoManualCandidateSource, type BijyoSalePopularWork, type RecentReleaseWork } from "@/lib/bijyoReservedWorkflow";
import { calculateBijyoTrimStart } from "@/lib/bijyoTrim";
import { validateTrimStartSeconds } from "@/lib/xMediaAssets";
import { saveXPostLog } from "@/lib/xPostLogs";
import { runBijyoPreparationOnce } from "@/lib/bijyoPreparationGate";
import { cachePreparedBijyoVideo, canUseLocalBijyoVideoStore, readCachedBijyoVideo } from "@/lib/bijyoTrimmedVideoStore";
import { getBijyoHistoryPage, getBijyoReservedQueueWorks, HISTORY_PAGE_SIZE } from "@/lib/bijyoReadPages";
import { BIJYO_ACCOUNT } from "@/lib/bijyoConfig";
import { resolveBijyoTrimPlan } from "@/lib/bijyoVideoPreparation";
import { collectBijyoActiveWorkIds, hydrateBijyoActiveJobs, isPositiveSafeWorkId } from "@/lib/bijyoActiveJobProjection";

export { buildBijyoMainText, buildBijyoReplyText, tokyoDate } from "@/lib/bijyoReservedWorkflow";
export { BIJYO_ACCOUNT };
export { getBijyoHistoryPage, getBijyoReservedQueueWorks };

type Work = { id: number; title: string; stage: string; created_at: string; release_date: string; image_url: string | null; sample_movie_url: string; product_id: string | null; sale_price?: number | null; discount_rate?: number | null; sale_end_at?: string | null };
export type BijyoRecentReleasedWork = RecentReleaseWork;
export type BijyoJob = {
  id: number; work_id: number; kind: "auto" | "manual"; slot_date: string; slot_index: number | null; scheduled_at: string;
  status: string; trim_start_seconds: number; trim_status: string; trim_reason: string; trim_failure_reason: string | null;
  main_text: string; reply_text: string; x_post_id: string | null; posted_at: string | null; failure_reason: string | null; skip_reason: string | null; work?: Work | null;
};

type BijyoActionResult = { ok: boolean; error?: string; code?: string; state?: string; jobId?: number; existing?: boolean };

function conflictResult(state: string): BijyoActionResult {
  const labels: Record<string, string> = {
    posted: "この作品は投稿済みです。",
    manual_posted: "この作品は投稿済みです。",
    skipped: "この作品はスキップ済みです。",
    excluded: "この作品は対象外に設定されています。",
    pending: "この作品はすでに追加済みです。",
    trim_failed: "この作品はすでに追加済みです。動画を再生成できます。",
  };
  return { ok: false, error: labels[state] ?? "この作品はすでに選択済みです。", code: "already_selected", state };
}

const JOB_SELECT = "id,work_id,kind,slot_date,slot_index,scheduled_at,status,trim_start_seconds,trim_status,trim_reason,trim_failure_reason,main_text,reply_text,x_post_id,posted_at,failure_reason,skip_reason";

type ActiveJobsOptions = { ascending?: boolean; limit?: number; offset?: number; kind?: "auto" | "manual"; statuses?: string[]; count?: boolean };

function buildActiveJobsQuery(select: string, options: ActiveJobsOptions) {
  let query = supabaseAdmin.from("bijyo_reserved_post_jobs").select(select, options.count ? { count: "exact" } : undefined).eq("account_handle", BIJYO_ACCOUNT).order("posted_at", { ascending: options.ascending ?? false, nullsFirst: false }).order("scheduled_at", { ascending: false });
  if (options.kind === "manual") query = query.order("id", { ascending: false });
  if (options.kind) query = query.eq("kind", options.kind);
  if (options.statuses?.length) query = query.in("status", options.statuses);
  if (options.limit !== undefined) query = query.range(options.offset ?? 0, (options.offset ?? 0) + options.limit - 1);
  return query;
}

async function activeJobs(select = JOB_SELECT, options: ActiveJobsOptions = {}) {
  const query = buildActiveJobsQuery(select, options);
  const result = await query;
  if (result.error) return { jobs: [] as BijyoJob[], total: 0, error: result.error.message };
  const rows = (result.data ?? []) as unknown as Array<Record<string, unknown> & { work_id: unknown }>;
  const workIds = collectBijyoActiveWorkIds(rows);
  const worksResult = workIds.length
    ? await supabaseAdmin.from("works").select("id,title,stage,created_at,release_date,sample_movie_url,product_id").in("id", workIds)
    : { data: [], error: null };
  if (worksResult.error) return { jobs: [] as BijyoJob[], total: 0, error: worksResult.error.message };
  const jobs = hydrateBijyoActiveJobs(rows, worksResult.data as Work[], buildBijyoReplyText);
  return { jobs: jobs as unknown as BijyoJob[], total: result.count ?? rows.length, error: null };
}

async function jobRefs(workIds: number[]) {
  const batches: number[][] = [];
  for (let index = 0; index < workIds.length; index += 200) batches.push(workIds.slice(index, index + 200));
  const results = await Promise.all(batches.map((workIdBatch) => supabaseAdmin.from("bijyo_reserved_post_jobs").select("work_id,kind,slot_date,status").eq("account_handle", BIJYO_ACCOUNT).in("work_id", workIdBatch)));
  const failed = results.find((result) => result.error);
  return failed?.error
    ? { jobs: [] as Array<{ work_id: number; kind: string; slot_date: string; status: string }>, error: failed.error.message }
    : { jobs: results.flatMap((result) => (result.data ?? []) as Array<{ work_id: number; kind: string; slot_date: string; status: string }>), error: null };
}

export async function getBijyoManualJobsPage(page = 1) {
  return getBijyoManualJobsPageLight(page);
}

export async function getBijyoRecentReleasedWorks(now = new Date()) {
  const dateRange = recentReleaseDateRange(now);
  const result = await supabaseAdmin.from("works")
    .select("id,title,stage,created_at,release_date,image_url,sample_movie_url,product_id")
    .in("stage", ["RESERVED", "NEW"])
    .gte("release_date", dateRange.startDate)
    .lte("release_date", dateRange.endDate)
    .not("sample_movie_url", "is", null)
    .neq("sample_movie_url", "")
    .order("release_date", { ascending: true })
    .order("created_at", { ascending: false })
    .limit(1000);
  if (result.error) return { recentReleased: [] as BijyoRecentReleasedWork[], dateRange, error: result.error.message };
  const works = (result.data ?? []).filter((work) => sourceKindFor(work.sample_movie_url) === "official_sample") as RecentReleaseWork[];
  const refs = await jobRefs(works.map((work) => work.id));
  if (refs.error) return { recentReleased: [] as BijyoRecentReleasedWork[], dateRange, error: refs.error };
  const recentReleased = filterRecentReleaseWorks(works, refs.jobs, dateRange).map((work) => ({
    ...work,
    manualEligible: isBijyoManualCandidate(work, { officialSample: sourceKindFor(work.sample_movie_url) === "official_sample", hasExistingJob: false }),
  }));
  return { recentReleased, dateRange, error: null };
}

export async function getBijyoSalePopularWorks(now = new Date()) {
  const result = await supabaseAdmin.from("works")
    .select("id,title,stage,created_at,release_date,image_url,sample_movie_url,product_id,sale_price,discount_rate,sale_end_at,realtime_rank,review_count")
    .gt("sale_price", 0)
    .gt("discount_rate", 0)
    .gt("sale_end_at", now.toISOString())
    .order("realtime_rank", { ascending: true, nullsFirst: false })
    .order("review_count", { ascending: false, nullsFirst: false })
    .limit(100);
  if (result.error) return { salePopularWorks: [] as BijyoSalePopularWork[], error: result.error.message };
  const works = (result.data ?? []).filter((work) => sourceKindFor(work.sample_movie_url) === "official_sample") as BijyoSalePopularWork[];
  const refs = await jobRefs(works.map((work) => work.id));
  if (refs.error) return { salePopularWorks: [] as BijyoSalePopularWork[], error: refs.error };
  const salePopularWorks = filterBijyoSalePopularWorks(works, refs.jobs, now)
    .map((work) => ({ ...work, manualEligible: true }));
  return { salePopularWorks, error: null };
}

export async function getBijyoDashboard(historyPage = 1, reservedPage = 1) {
  const date = tokyoDate();
  const offset = Math.max(0, historyPage - 1) * HISTORY_PAGE_SIZE;
  try {
    const [jobsResult, reservedResult, manualJobsResult] = await Promise.all([activeJobs(JOB_SELECT, { limit: HISTORY_PAGE_SIZE, offset }), getBijyoReservedQueueWorks(reservedPage), getBijyoManualJobsPage()]);
    if (jobsResult.error) throw new Error(jobsResult.error);
    if (manualJobsResult.error) throw new Error(manualJobsResult.error);
    const jobs = jobsResult.jobs;
    const recentResult = await getBijyoRecentReleasedWorks();
    return { ok: true, date, reservedWorks: reservedResult.works, reservedHasMore: reservedResult.hasMore, reservedPage, manualJobs: manualJobsResult.jobs, manualJobTotal: manualJobsResult.total, manualJobHasMore: manualJobsResult.hasMore, recentReleased: recentResult.recentReleased, recentReleaseDateRange: recentResult.dateRange, jobs, historyPage, historyPageSize: HISTORY_PAGE_SIZE, historyHasMore: jobs.length === HISTORY_PAGE_SIZE, error: reservedResult.error ?? recentResult.error };
  } catch (error) {
    return { ok: false, date, reservedWorks: [] as Work[], reservedHasMore: false, reservedPage, manualJobs: [] as BijyoJob[], manualJobTotal: 0, manualJobHasMore: false, recentReleased: [] as BijyoRecentReleasedWork[], recentReleaseDateRange: recentReleaseDateRange(), jobs: [] as BijyoJob[], historyPage, historyPageSize: HISTORY_PAGE_SIZE, historyHasMore: false, error: error instanceof Error ? error.message : String(error) };
  }
}

class BijyoVideoNotFoundError extends Error {
  readonly status = 404;
}

class BijyoTrimValidationError extends Error {
  readonly status = 400;
}

async function loadJob(jobId: number, workId?: number) {
  let jobResult = await supabaseAdmin.from("bijyo_reserved_post_jobs").select(JOB_SELECT).eq("account_handle", BIJYO_ACCOUNT).eq("id", jobId).maybeSingle();
  if (jobResult.error) return { job: null, error: jobResult.error.message };
  if (!jobResult.data && isPositiveSafeWorkId(workId)) {
    jobResult = await supabaseAdmin.from("bijyo_reserved_post_jobs").select(JOB_SELECT).eq("account_handle", BIJYO_ACCOUNT).eq("work_id", workId).maybeSingle();
    if (jobResult.error) return { job: null, error: jobResult.error.message };
  }
  if (!jobResult.data) return { job: null, error: null };
  const job = jobResult.data as unknown as BijyoJob;
  if (isPositiveSafeWorkId(workId) && job.work_id !== workId) return { job: null, error: "jobIdとworkIdの組み合わせが不正です。" };
  const workResult = await supabaseAdmin.from("works").select("id,title,stage,created_at,release_date,sample_movie_url,product_id").eq("id", job.work_id).maybeSingle();
  if (workResult.error) return { job: null, error: workResult.error.message };
  return { job: { ...job, reply_text: buildBijyoReplyText(job.work_id), work: (workResult.data as Work | null) ?? null }, error: null };
}

function requireBijyoPreparationJob(loaded: Awaited<ReturnType<typeof loadJob>>) {
  if (loaded.error || !loaded.job || !loaded.job.work) throw new BijyoVideoNotFoundError(loaded.error ?? "投稿候補が見つかりません。");
  return { job: loaded.job, work: loaded.job.work as Work };
}

export async function getPreparedBijyoVideo(jobId: number, workId: number) {
  if (!canUseLocalBijyoVideoStore()) throw new BijyoVideoNotFoundError("動画の直接保存はWindowsのローカルアプリでのみ利用できます。");
  const loaded = await loadJob(jobId, workId);
  if (loaded.error || !loaded.job || !loaded.job.work) throw new BijyoVideoNotFoundError(loaded.error ?? "投稿候補が見つかりません。");
  if (loaded.job.trim_status !== "ready") throw new BijyoVideoNotFoundError("動画準備済みの作品だけ保存できます。");
  const bytes = await readCachedBijyoVideo(workId);
  return { bytes, filename: `bijyo_${workId}.mp4` };
}

export async function markBijyoPosted(jobId: number, xPostId: string) {
  const loaded = await loadJob(jobId);
  if (loaded.error || !loaded.job || !loaded.job.work) return { ok: false, error: loaded.error ?? "投稿候補が見つかりません。" };
  if (!["pending", "trim_failed"].includes(loaded.job.status)) return { ok: false, error: "この枠は投稿済み、スキップ済み、または対象外です。", code: "invalid_transition" };
  const postLog = await saveXPostLog({
    postKey: bijyoPostTrackingKey(loaded.job.work_id),
    workId: loaded.job.work_id,
    category: "new",
    title: loaded.job.work.title.slice(0, 300),
    postText: loaded.job.main_text,
    postDate: tokyoDate(),
    accountHandle: BIJYO_ACCOUNT,
    postIntent: "work_link",
    linkStrategy: "reply_link",
    xPostId,
  });
  if (postLog.error) return { ok: false, error: postLog.error.message };
  const result = await supabaseAdmin.from("bijyo_reserved_post_jobs").update({ status: "manual_posted", posted_at: new Date().toISOString(), failure_reason: null }).eq("account_handle", BIJYO_ACCOUNT).eq("id", jobId).in("status", ["pending", "trim_failed"]).select("id").maybeSingle();
  if (result.error) return { ok: false, error: result.error.message };
  if (!result.data) return { ok: false, error: "この枠は投稿済み、スキップ済み、または対象外です。", code: "invalid_transition" };
  return { ok: true };
}

export async function skipBijyoJob(jobId: number, reason = "手動スキップ") {
  const result = await supabaseAdmin.from("bijyo_reserved_post_jobs").update({ status: "skipped", skip_reason: reason }).eq("account_handle", BIJYO_ACCOUNT).eq("id", jobId).in("kind", ["auto", "manual"]).eq("status", "pending").select("id").maybeSingle();
  if (result.error) return { ok: false, error: result.error.message };
  if (!result.data) return { ok: false, error: "この枠はスキップ済み、投稿済み、または対象外です。", code: "invalid_transition" };
  return { ok: true };
}

export async function skipBijyoFutureWork(workId: number, reason = "発売予定一覧から手動スキップ") {
  const workResult = await supabaseAdmin.from("works").select("id,title,stage,created_at,release_date,sample_movie_url,product_id").eq("id", workId).maybeSingle();
  const work = workResult.data as Work | null;
  const dateRange = recentReleaseDateRange();
  const officialSample = work?.sample_movie_url
    ? sourceKindFor(work.sample_movie_url) === "official_sample"
    : false;
  if (workResult.error || !isBijyoFutureWorkSkipEligible(work, dateRange, officialSample)) return { ok: false, error: "発売予定一覧の対象作品ではありません。" };
  const existing = await supabaseAdmin.from("bijyo_reserved_post_jobs").select("id,status").eq("account_handle", BIJYO_ACCOUNT).eq("work_id", work.id).maybeSingle();
  if (existing.error) return { ok: false, error: existing.error.message };
  if (existing.data) return resolveExistingBijyoFutureSkip(String(existing.data.status), conflictResult);
  const inserted = await supabaseAdmin.from("bijyo_reserved_post_jobs").insert({ account_handle: BIJYO_ACCOUNT, work_id: work.id, kind: "auto", slot_date: work.release_date.slice(0, 10), slot_index: null, scheduled_at: new Date().toISOString(), idempotency_key: `bijyo1010:skip:${work.id}`, status: "skipped", main_text: buildBijyoMainText(work), reply_text: buildBijyoReplyText(work.id), skip_reason: reason }).select("id").single();
  if (!inserted.error) return { ok: true, existing: false };
  if (inserted.error.code !== "23505") return { ok: false, error: inserted.error.message };
  const raced = await supabaseAdmin.from("bijyo_reserved_post_jobs").select("id,status").eq("account_handle", BIJYO_ACCOUNT).eq("work_id", work.id).maybeSingle();
  return resolveBijyoFutureSkipInsertRace(raced.data, conflictResult);
}

export async function skipBijyoSalePopularWork(workId: number, reason = "セール人気TOP100から手動スキップ") {
  const workResult = await supabaseAdmin.from("works").select("id,title,stage,created_at,release_date,sample_movie_url,product_id,sale_price,discount_rate,sale_end_at").eq("id", workId).maybeSingle();
  const work = workResult.data as Work | null;
  const officialSample = work?.sample_movie_url
    ? sourceKindFor(work.sample_movie_url) === "official_sample"
    : false;
  if (workResult.error || !work || !isBijyoActiveSaleCandidate(work, officialSample)) return { ok: false, error: "セール人気一覧の対象作品ではありません。画面を更新してください。" };
  const existing = await supabaseAdmin.from("bijyo_reserved_post_jobs").select("id,status").eq("account_handle", BIJYO_ACCOUNT).eq("work_id", work.id).maybeSingle();
  if (existing.error) return { ok: false, error: existing.error.message };
  if (existing.data) return resolveExistingBijyoFutureSkip(String(existing.data.status), conflictResult);
  const inserted = await supabaseAdmin.from("bijyo_reserved_post_jobs").insert({ account_handle: BIJYO_ACCOUNT, work_id: work.id, kind: "auto", slot_date: tokyoDate(), slot_index: null, scheduled_at: new Date().toISOString(), idempotency_key: `bijyo1010:skip:${work.id}`, status: "skipped", main_text: buildBijyoSaleMainText({ title: work.title, sale_end_at: work.sale_end_at! }), reply_text: buildBijyoReplyText(work.id), skip_reason: reason }).select("id").single();
  if (!inserted.error) return { ok: true, existing: false };
  if (inserted.error.code !== "23505") return { ok: false, error: inserted.error.message };
  const raced = await supabaseAdmin.from("bijyo_reserved_post_jobs").select("id,status").eq("account_handle", BIJYO_ACCOUNT).eq("work_id", work.id).maybeSingle();
  return resolveBijyoFutureSkipInsertRace(raced.data, conflictResult);
}

export async function excludeBijyoJob(jobId: number) {
  const result = await supabaseAdmin.from("bijyo_reserved_post_jobs").update({ status: "excluded", failure_reason: null }).eq("account_handle", BIJYO_ACCOUNT).eq("id", jobId).not("status", "in", "(posted,manual_posted)");
  return result.error ? { ok: false, error: result.error.message } : { ok: true };
}

export async function createBijyoManualJob(workId: number, candidateSource: BijyoManualCandidateSource = "release-upcoming"): Promise<BijyoActionResult> {
  const workResult = await supabaseAdmin.from("works").select("id,title,stage,created_at,release_date,sample_movie_url,product_id,sale_price,discount_rate,sale_end_at").eq("id", workId).single();
  const work = workResult.data as Work | null;
  const officialSample = work?.sample_movie_url
    ? sourceKindFor(work.sample_movie_url) === "official_sample"
    : false;
  const eligible = candidateSource === "sale-popular"
    ? Boolean(work && isBijyoActiveSaleCandidate(work, officialSample))
    : isBijyoManualWorkEligible(work, officialSample);
  if (workResult.error || !eligible || !work) return { ok: false, error: "この候補は手動追加できません。画面を更新してください。", code: "candidate_unavailable" };
  const existing = await supabaseAdmin.from("bijyo_reserved_post_jobs").select("id,status").eq("account_handle", BIJYO_ACCOUNT).eq("work_id", work.id).maybeSingle();
  if (existing.error) return { ok: false, error: existing.error.message };
  if (existing.data) return resolveExistingBijyoManualJob(existing.data, conflictResult);
  const mainText = candidateSource === "sale-popular"
    ? buildBijyoSaleMainText({ title: work.title, sale_end_at: work.sale_end_at! })
    : buildBijyoMainText(work);
  const inserted = await supabaseAdmin.from("bijyo_reserved_post_jobs").insert({ account_handle: BIJYO_ACCOUNT, work_id: work.id, kind: "manual", slot_date: tokyoDate(), scheduled_at: new Date().toISOString(), idempotency_key: bijyoManualIdempotencyKey(work.id), status: "pending", main_text: mainText, reply_text: buildBijyoReplyText(work.id) }).select("id").single();
  if (!inserted.error) return { ok: true, jobId: Number(inserted.data.id), existing: false };
  if (inserted.error.code !== "23505") return { ok: false, error: inserted.error.message };
  const raced = await supabaseAdmin.from("bijyo_reserved_post_jobs").select("id,status").eq("account_handle", BIJYO_ACCOUNT).eq("work_id", work.id).maybeSingle();
  return resolveBijyoManualJobInsertRace(raced.data, Boolean(raced.error), conflictResult);
}

// Scheduler compatibility entry point. The Bijyo admin page no longer creates daily candidates.
export async function runBijyoReservedSlot(...args: number[]) { void args; return { ok: true, skipped: true, status: "manual_only" as const }; }

type PrepareBijyoVideoOptions = { mode?: "auto" | "manual"; trimStartSeconds?: unknown };

async function loadBijyoPreparationJob(jobId: number, workId?: number) {
  let loaded = await loadJob(jobId, workId);
  const resolvedWorkId = isPositiveSafeWorkId(workId) ? workId : undefined;
  if (!loaded.job && !loaded.error && resolvedWorkId !== undefined) {
    const ensured = await createBijyoManualJob(resolvedWorkId);
    if (!ensured.ok || !ensured.jobId) throw new BijyoVideoNotFoundError(ensured.error ?? "投稿候補が見つかりません。");
    loaded = await loadJob(ensured.jobId, workId);
  }
  return requireBijyoPreparationJob(loaded);
}

async function claimBijyoVideoPreparation(job: BijyoJob) {
  const previousTrimStatus = job.trim_status;
  const preparing = await supabaseAdmin.from("bijyo_reserved_post_jobs").update({ trim_status: "preparing", trim_failure_reason: null })
    .eq("account_handle", BIJYO_ACCOUNT).eq("id", job.id).in("trim_status", ["not_ready", "trim_failed", "ready"]).select("id").maybeSingle();
  if (preparing.error) throw new Error(preparing.error.message);
  if (!preparing.data) {
    const latest = await supabaseAdmin.from("bijyo_reserved_post_jobs").select("trim_status").eq("account_handle", BIJYO_ACCOUNT).eq("id", job.id).maybeSingle();
    if (latest.data?.trim_status === "preparing") throw new Error("動画準備はすでに実行中です。完了後に画面を更新してください。");
    throw new BijyoVideoNotFoundError("動画準備の対象ジョブが見つかりません。画面を更新してください。");
  }
  return previousTrimStatus;
}

async function buildPreparedBijyoVideo(job: BijyoJob, work: Work, options: PrepareBijyoVideoOptions) {
  const trimPlan = await resolveBijyoTrimPlan({
    mode: options.mode,
    trimStartSeconds: job.trim_start_seconds,
    requestedTrimStartSeconds: options.trimStartSeconds,
    trimReason: job.trim_reason,
    sourceUrl: work.sample_movie_url,
  }, {
    validate: validateTrimStartSeconds,
    analyze: analyzeSampleMovie,
    calculate: calculateBijyoTrimStart,
  });
  const { trimStartSeconds, reason } = trimPlan;
  const trimmed = await trimVideoForX({ sourceUrl: work.sample_movie_url, trimStartSeconds });
  if (trimmed.trimStartSeconds !== trimStartSeconds) throw new Error("トリム開始位置の検証に失敗しました。");
  const bytes = await readAndCleanupTrimmedVideo(trimmed);
  await cachePreparedBijyoVideo(work.id, bytes);
  const saved = await supabaseAdmin.from("bijyo_reserved_post_jobs").update({ trim_start_seconds: trimStartSeconds, trim_reason: reason, trim_status: "ready", trim_failure_reason: null }).eq("account_handle", BIJYO_ACCOUNT).eq("id", job.id);
  if (saved.error) throw new Error(saved.error.message);
  return { bytes, filename: `bijyo1010-${work.id}-trim-${trimStartSeconds.toFixed(1)}s.mp4` };
}

async function recordBijyoPreparationFailure(job: BijyoJob, previousTrimStatus: string, error: unknown): Promise<never> {
  const reason = error instanceof Error ? error.message : String(error);
  await supabaseAdmin.from("bijyo_reserved_post_jobs").update({ trim_status: previousTrimStatus === "ready" ? "ready" : "trim_failed", trim_failure_reason: reason }).eq("id", job.id);
  if (reason.includes("開始秒")) throw new BijyoTrimValidationError(reason);
  throw new Error(reason);
}

async function performBijyoVideoPreparation(jobId: number, workId?: number, options: PrepareBijyoVideoOptions = {}) {
  const { job, work } = await loadBijyoPreparationJob(jobId, workId);
  const previousTrimStatus = await claimBijyoVideoPreparation(job);
  try {
    return await buildPreparedBijyoVideo(job, work, options);
  } catch (error) {
    return recordBijyoPreparationFailure(job, previousTrimStatus, error);
  }
}



export function prepareBijyoVideo(jobId: number, workId?: number, options: PrepareBijyoVideoOptions = {}) {
  return runBijyoPreparationOnce(jobId, () => performBijyoVideoPreparation(jobId, workId, options));
}
