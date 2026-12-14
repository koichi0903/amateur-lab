export function bijyoManualIdempotencyKey(workId: number) {
  return `bijyo1010:manual:${workId}`;
}

export function bijyoPostTrackingKey(workId: number) {
  return `bijyo1010-${workId}`;
}

export type BijyoJobStatus = "pending" | "posted" | "manual_posted" | "skipped" | "excluded" | "trim_failed";

export type Candidate = { id: number; created_at: string };
export type ExistingJob = { work_id: number; status: string; slot_index: number | null; slot_date?: string; kind: "auto" | "manual" };

export function tokyoDate(date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tokyo", year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

export function tokyoDateFromIso(value: string) { return tokyoDate(new Date(value)); }

const TOKYO_DAY_MS = 86_400_000;
export const BIJYO_RESERVED_REGISTRATION_WINDOW_MS = 7 * TOKYO_DAY_MS;

export function isBijyoReservedRegistrationRecent(createdAt: string | null | undefined, now = new Date()) {
  if (!createdAt) return false;
  const createdAtMs = Date.parse(createdAt);
  const nowMs = now.getTime();
  return Number.isFinite(createdAtMs)
    && createdAtMs >= nowMs - BIJYO_RESERVED_REGISTRATION_WINDOW_MS
    && createdAtMs <= nowMs;
}

export function isBijyoManualCandidate(
  work: { stage: string; release_date?: string | null },
  eligibility: { officialSample: boolean; hasExistingJob: boolean },
) {
  return ["NEW", "RESERVED"].includes(work.stage)
    && Boolean(work.release_date)
    && Number.isFinite(Date.parse(work.release_date ?? ""))
    && eligibility.officialSample
    && !eligibility.hasExistingJob;
}

export function isBijyoManualWorkEligible<TWork extends { stage: string; release_date: string | null }>(
  work: TWork | null,
  officialSample: boolean,
): work is TWork {
  return Boolean(work && isBijyoManualCandidate(work, { officialSample, hasExistingJob: false }));
}

export function isReusableBijyoManualJobStatus(status: string): boolean {
  return status === "pending" || status === "trim_failed";
}

export function resolveExistingBijyoManualJob<TConflict extends object>(
  record: { id: unknown; status?: unknown },
  conflict: (state: string) => TConflict,
) {
  const jobId = Number(record.id);
  const status = String(record.status ?? "");
  return isReusableBijyoManualJobStatus(status)
    ? { ok: true as const, jobId, existing: true as const }
    : { ...conflict(status), jobId };
}

export function resolveBijyoManualJobInsertRace<TConflict extends object>(
  data: { id: unknown; status?: unknown } | null,
  error: boolean,
  conflict: (state: string) => TConflict,
) {
  if (error || !data) {
    return {
      ok: false as const,
      error: "同時更新を確認できませんでした。もう一度画面を更新してください。",
      code: "retry_required" as const,
    };
  }
  return resolveExistingBijyoManualJob(data, conflict);
}

export type ReleaseDateRange = { todayDate: string; startDate: string; endDate: string };

export type BijyoFutureEligibility = { eligible: boolean; reason: string | null };

function shiftTokyoDate(date: string, days: number) {
  return tokyoDate(new Date(new Date(`${date}T00:00:00+09:00`).getTime() + days * TOKYO_DAY_MS));
}

export function recentReleaseDateRange(now = new Date()): ReleaseDateRange {
  const todayDate = tokyoDate(now);
  return { todayDate, startDate: todayDate, endDate: shiftTokyoDate(todayDate, 7) };
}

export function evaluateBijyoFutureOperation(stage: string, releaseDate: string | null | undefined, dateRange: ReleaseDateRange): BijyoFutureEligibility {
  if (!releaseDate) return { eligible: false, reason: "発売日がありません。" };
  const date = releaseDate.slice(0, 10);
  if (date < dateRange.startDate) return { eligible: false, reason: "発売日が過去です。" };
  if (date > dateRange.endDate) return { eligible: false, reason: "発売日が今日から7日後を超えています。" };
  if (date === dateRange.todayDate && !["RESERVED", "NEW"].includes(stage)) return { eligible: false, reason: "本日の発売作品はNEWまたはRESERVEDだけが対象です。" };
  if (date !== dateRange.todayDate && stage !== "RESERVED") return { eligible: false, reason: "明日以降の発売作品はRESERVEDだけが対象です。" };
  return { eligible: true, reason: null };
}

export function isBijyoFutureOperationEligible(stage: string, releaseDate: string, dateRange: ReleaseDateRange) {
  return evaluateBijyoFutureOperation(stage, releaseDate, dateRange).eligible;
}

export function isBijyoReservedQueueEligible(stage: string, releaseDate: string | null | undefined, todayDate: string) {
  return stage === "RESERVED" && Boolean(releaseDate) && releaseDate!.slice(0, 10) > todayDate;
}

export function isBijyoFutureWorkSkipEligible<TWork extends { stage: string; release_date: string | null }>(
  work: TWork | null,
  dateRange: ReleaseDateRange,
  officialSample: boolean,
): work is TWork {
  if (!work || !officialSample) return false;
  return evaluateBijyoFutureOperation(work.stage, work.release_date, dateRange).eligible
    || isBijyoReservedQueueEligible(work.stage, work.release_date, dateRange.todayDate);
}

export function resolveExistingBijyoFutureSkip<TConflict>(
  status: string,
  conflict: (state: string) => TConflict,
) {
  return status === "skipped" ? { ok: true as const, existing: true as const } : conflict(status);
}

export function resolveBijyoFutureSkipInsertRace<TConflict>(
  data: { status?: unknown } | null,
  conflict: (state: string) => TConflict,
) {
  if (data?.status === "skipped") return { ok: true as const, existing: true as const };
  if (data) return conflict(String(data.status));
  return {
    ok: false as const,
    error: "同時更新を確認できませんでした。もう一度画面を更新してください。",
    code: "retry_required" as const,
  };
}

export type RecentReleaseWork = {
  id: number;
  title: string;
  stage: string;
  created_at: string;
  release_date: string;
  image_url: string | null;
  sample_movie_url: string;
  product_id: string | null;
  manualEligible?: boolean;
};

export type BijyoSalePopularWork = {
  id: number;
  title: string;
  stage: string;
  created_at: string;
  release_date: string | null;
  image_url: string | null;
  sample_movie_url: string;
  product_id: string | null;
  sale_price: number;
  discount_rate: number;
  sale_end_at: string;
  realtime_rank: number | null;
  review_count: number | null;
  manualEligible?: boolean;
};

export type BijyoManualCandidateSource = "release-upcoming" | "sale-popular";

export type RecentReleaseJob = { work_id: number; kind: string; slot_date: string; status: string };

function parseBijyoSaleEnd(value: string | null | undefined) {
  if (!value) return null;
  const normalized = /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? `${value}T00:00:00Z`
    : /(?:z|[+-]\d{2}:?\d{2})$/i.test(value)
      ? value
      : `${value}Z`;
  const date = new Date(normalized);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function isBijyoActiveSaleCandidate(
  work: { sale_price?: number | null; discount_rate?: number | null; sale_end_at?: string | null },
  officialSample: boolean,
  now = new Date(),
) {
  const saleEnd = parseBijyoSaleEnd(work.sale_end_at)?.getTime() ?? Number.NaN;
  return officialSample
    && Number(work.sale_price) > 0
    && Number(work.discount_rate) > 0
    && Number.isFinite(saleEnd)
    && saleEnd > now.getTime();
}

export function filterBijyoSalePopularWorks(works: BijyoSalePopularWork[], jobs: RecentReleaseJob[], now = new Date()) {
  const assignedWorkIds = new Set(jobs.map((job) => job.work_id));
  const seen = new Set<number>();
  return works.filter((work) => {
    if (!isBijyoActiveSaleCandidate(work, Boolean(work.sample_movie_url), now)) return false;
    if (assignedWorkIds.has(work.id) || seen.has(work.id)) return false;
    seen.add(work.id);
    return true;
  });
}

export function formatBijyoSaleEndLabel(value: string | null | undefined) {
  const date = parseBijyoSaleEnd(value);
  if (!date) return null;
  const parts = new Intl.DateTimeFormat("ja-JP", {
    timeZone: "Asia/Tokyo",
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)?.value ?? "";
  return `${part("month")}月${part("day")}日${part("hour")}:${part("minute")}`;
}

export function filterRecentReleaseWorks(works: RecentReleaseWork[], jobs: RecentReleaseJob[], dateRange: ReleaseDateRange) {
  const assignedWorkIds = new Set(jobs.map((job) => job.work_id));
  const seen = new Set<number>();
  return works
    .filter((work) => {
      const releaseDate = work.release_date.slice(0, 10);
      if (!evaluateBijyoFutureOperation(work.stage, releaseDate, dateRange).eligible || !work.sample_movie_url) return false;
      if (assignedWorkIds.has(work.id) || seen.has(work.id)) return false;
      seen.add(work.id);
      return true;
    })
    .sort((a, b) => a.release_date.slice(0, 10).localeCompare(b.release_date.slice(0, 10)) || b.created_at.localeCompare(a.created_at) || a.id - b.id);
}

export function filterBijyoReservedQueueWorks(works: RecentReleaseWork[], jobs: RecentReleaseJob[], todayDate: string, now = new Date()) {
  const assignedWorkIds = new Set(jobs.map((job) => job.work_id));
  const seen = new Set<number>();
  return works
    .filter((work) => {
      if (!isBijyoReservedQueueEligible(work.stage, work.release_date, todayDate)
        || !isBijyoReservedRegistrationRecent(work.created_at, now)
        || !work.sample_movie_url) return false;
      if (assignedWorkIds.has(work.id) || seen.has(work.id)) return false;
      seen.add(work.id);
      return true;
    })
    .sort((a, b) => b.release_date.slice(0, 10).localeCompare(a.release_date.slice(0, 10)) || b.created_at.localeCompare(a.created_at) || a.id - b.id);
}

export function pageBijyoReservedQueueWorks(works: RecentReleaseWork[], jobs: RecentReleaseJob[], todayDate: string, page: number, pageSize: number, now = new Date()) {
  const eligible = filterBijyoReservedQueueWorks(works, jobs, todayDate, now);
  const offset = Math.max(0, page - 1) * pageSize;
  const pageWorks = eligible.slice(offset, offset + pageSize);
  return { works: pageWorks, hasMore: offset + pageSize < eligible.length, total: eligible.length };
}

export function isoAtTokyo(date: string, time: string) { return new Date(`${date}T${time}:00+09:00`).toISOString(); }

export function releaseLabel(value: string) {
  const match = /^\d{4}-(\d{2})-(\d{2})/.exec(value);
  return match ? `${Number(match[1])}月${Number(match[2])}日` : value;
}

export function buildBijyoMainText(work: { title: string; release_date: string }) {
  return `【${releaseLabel(work.release_date)}発売】\n${work.title}`;
}

export function buildBijyoSaleMainText(work: { title: string; sale_end_at: string }) {
  const saleEndLabel = formatBijyoSaleEndLabel(work.sale_end_at);
  if (!saleEndLabel) throw new Error("セール終了日時を確認できません。");
  return `${work.title}\n🉐この作品今ならセール中 ${saleEndLabel}まで🉐`;
}

// Official schedule: https://video.dmm.co.jp/feature/half/
const VERIFIED_YEAR_END_WAVES = [
  { number: 1, start: "2026-12-11T10:00:00+09:00", end: "2026-12-14T09:59:00+09:00" },
  { number: 2, start: "2026-12-14T10:10:00+09:00", end: "2026-12-16T09:59:00+09:00" },
];
const GENERIC_SALE_TEXT = "この作品今ならセール中";
const MAX_CAMPAIGN_AGE_MS = 12 * 60 * 60 * 1000;
type BijyoSaleWork = { product_id?: string | null; sale_end_at?: string | null };
type BijyoDmmCampaign = { title?: string; date_begin?: string; date_end?: string };
type BijyoDmmItem = { content_id: string; campaign?: BijyoDmmCampaign | BijyoDmmCampaign[] };
export type BijyoStoredSaleCampaign = {
  product_id: string; title: string | null; starts_at: string | null; ends_at: string | null; observed_at: string;
};

function parseCampaignTime(value?: string) {
  const match = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})$/.exec(value ?? "");
  return match ? Date.parse(match[1] + "T" + match[2] + "+09:00") : Number.NaN;
}

function sameSaleMinute(actualEnd: number, expectedEnd: number) {
  return Math.floor(actualEnd / 60_000) === Math.floor(expectedEnd / 60_000);
}

export function canCheckBijyoOfficialSale(text: string, work: BijyoSaleWork, now = new Date()) {
  const end = parseBijyoSaleEnd(work.sale_end_at)?.getTime() ?? Number.NaN;
  const label = formatBijyoSaleEndLabel(work.sale_end_at);
  return Boolean(work.product_id && label && Number.isFinite(end)
    && text.endsWith("\n🉐" + GENERIC_SALE_TEXT + " " + label + "まで🉐")
    && now.getTime() < Math.floor(end / 60_000) * 60_000 + 60_000);
}

export function observeBijyoOfficialSale(
  work: BijyoSaleWork, official: BijyoDmmItem | null, now = new Date(),
): BijyoStoredSaleCampaign | null {
  if (!work.product_id || official?.content_id !== work.product_id) return null;
  const end = parseBijyoSaleEnd(work.sale_end_at)?.getTime() ?? Number.NaN;
  const campaigns = Array.isArray(official.campaign) ? official.campaign : [official.campaign];
  const valid = new Map<string, { title: string; starts_at: string; ends_at: string }>();
  for (const campaign of campaigns) {
    const title = typeof campaign?.title === "string" ? campaign.title.trim() : "";
    const startMs = parseCampaignTime(campaign?.date_begin);
    const endMs = parseCampaignTime(campaign?.date_end);
    if (!title || title.length > 120 || /[\r\n\u0000-\u001f]/u.test(title)
      || !Number.isFinite(startMs) || !Number.isFinite(endMs) || startMs >= endMs
      || now.getTime() < startMs || now.getTime() > endMs || !sameSaleMinute(endMs, end)) continue;
    const row = { title, starts_at: new Date(startMs).toISOString(), ends_at: new Date(endMs).toISOString() };
    valid.set(JSON.stringify(row), row);
  }
  const match = valid.size === 1 ? [...valid.values()][0] : null;
  return { product_id: work.product_id, title: match?.title ?? null, starts_at: match?.starts_at ?? null,
    ends_at: match?.ends_at ?? null, observed_at: now.toISOString() };
}

export function isFreshBijyoSaleObservation(row: BijyoStoredSaleCampaign | undefined, work: BijyoSaleWork, now = new Date()) {
  if (!row || row.product_id !== work.product_id) return false;
  const age = now.getTime() - Date.parse(row.observed_at);
  return age >= 0 && age < MAX_CAMPAIGN_AGE_MS;
}

export function withBijyoStoredSaleName(
  text: string, work: BijyoSaleWork, row: BijyoStoredSaleCampaign | null | undefined, now = new Date(),
) {
  if (!canCheckBijyoOfficialSale(text, work, now) || !row?.title || !row.starts_at || !row.ends_at
    || !isFreshBijyoSaleObservation(row, work, now)) return text;
  const start = Date.parse(row.starts_at);
  const end = Date.parse(row.ends_at);
  const saleEnd = parseBijyoSaleEnd(work.sale_end_at)?.getTime() ?? Number.NaN;
  if (!(start <= now.getTime() && now.getTime() <= end && sameSaleMinute(end, saleEnd))) return text;
  const wave = row.title.normalize("NFKC") === "50%OFFキャンペーン"
    ? VERIFIED_YEAR_END_WAVES.find((w) => start === Date.parse(w.start) && sameSaleMinute(end, Date.parse(w.end)))
    : undefined;
  const label = wave ? "FANZA 年末年始の動画50%OFFキャンペーン 第" + wave.number + "弾" : row.title;
  const i = text.lastIndexOf("\n");
  return text.slice(0, i) + text.slice(i).replace(GENERIC_SALE_TEXT, () => label);
}

export function withBijyoOfficialSaleName(text: string, work: BijyoSaleWork, official: BijyoDmmItem | null, now = new Date()) {
  return withBijyoStoredSaleName(text, work, observeBijyoOfficialSale(work, official, now), now);
}

export function buildBijyoReplyText(workId: number) {
  const key = encodeURIComponent(bijyoPostTrackingKey(workId));
  return `👇作品の続き、セール価格推移はこちら\nhttps://amateur-lab.vercel.app/works/${workId}?from=x&x_post=${key}`;
}
