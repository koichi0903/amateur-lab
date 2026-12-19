import { selectAmateurActiveSale, type AmateurSaleCandidate } from "@/lib/dmm/amateurSaleSummary";

export const AMATEUR_X_SHARED_QUEUE_ACCOUNT = "unassigned" as const;
export const AMATEUR_X_POSTED_COOLDOWN_DAYS = 30;

export function withAmateurOfficialSaleName(text: string, candidate: AmateurSaleCandidate, now = Date.now()) {
  const sale = selectAmateurActiveSale(candidate, now);
  if (!sale?.campaignTitle.trim()) return text;

  const normalizedEnd = sale.campaignDateEnd.replace(" ", "T");
  const endDate = new Date(Date.parse(/[zZ]|[+-]\d\d:\d\d$/.test(normalizedEnd) ? normalizedEnd : normalizedEnd + "+09:00"));
  if (!Number.isFinite(endDate.getTime())) return text;
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Tokyo",
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(endDate);
  const value = (type: string) => parts.find((part) => part.type === type)?.value;
  const month = value("month");
  const day = value("day");
  const hour = value("hour");
  const minute = value("minute");
  if (!month || !day || !hour || !minute) return text;

  const line = "🉐" + sale.campaignTitle + " " + Number(month) + "月" + Number(day) + "日" + hour + ":" + minute + "まで🉐";
  const firstLineEnd = text.indexOf("\n");
  return firstLineEnd < 0
    ? text + "\n" + line
    : text.slice(0, firstLineEnd) + "\n" + line + text.slice(firstLineEnd);
}
export function getPopularCandidateSelectionError(input: {
  isInTop500: boolean;
  isRecentlyPosted: boolean;
  isSkipped: boolean;
}) {
  if (!input.isInTop500) return "人気動画TOP500の候補ではありません。";
  if (input.isRecentlyPosted) return "投稿から30日以内の作品は人気動画候補に追加できません。";
  if (input.isSkipped) return "この作品は人気動画候補でスキップ済みです。";
  return null;
}

export function amateurXPostJobTextColumns(texts: { mainText: string; replyText: string }) {
  return { main_text: texts.mainText, reply_text: texts.replyText };
}

export function amateurXPostJobStatusColumns(input: {
  status: "posted" | "skipped";
  xPostUrl?: string;
  postedAt: string;
  mainText?: string;
  replyText?: string;
}) {
  const postUrl = input.xPostUrl?.trim() ?? "";
  const postedAccount = input.status === "posted" && postUrl ? getXPostAccountHandle(postUrl) : null;
  return {
    status: input.status,
    account_handle: postedAccount ?? AMATEUR_X_SHARED_QUEUE_ACCOUNT,
    x_post_url: postUrl || null,
    posted_at: input.status === "posted" ? input.postedAt : null,
    ...(input.status === "posted" ? { main_text: input.mainText, reply_text: input.replyText } : {}),
  };
}

export function projectAmateurXJobStatusUpdate(input: {
  status: "posted" | "skipped";
  xPostUrl?: string;
  postedAt: string;
  mainText?: string;
  replyText?: string;
}):
  | { kind: "invalid"; message: string }
  | { kind: "valid"; update: ReturnType<typeof amateurXPostJobStatusColumns> } {
  if (
    input.status === "posted" &&
    (!input.mainText?.trim() || input.mainText.length > 280 || !input.replyText?.trim() || input.replyText.length > 280)
  ) {
    return { kind: "invalid", message: "本文と自己リプを確認してから投稿済みにしてください。" };
  }

  const xPostUrl = input.xPostUrl?.trim() ?? "";
  if (xPostUrl && !getXPostAccountHandle(xPostUrl)) {
    return { kind: "invalid", message: "X投稿URLの形式が正しくありません。" };
  }

  return {
    kind: "valid",
    update: amateurXPostJobStatusColumns({ ...input, xPostUrl }),
  };
}

export function buildAmateurXReplyText(title: string, price: number | null, trackedUrl: string) {
  const lines = [
    title.trim() || "FANZA素人作品",
    ...(price && Number.isSafeInteger(price) ? [`💰${price.toLocaleString("ja-JP")}円〜`] : []),
    "✅PayPay払いOK",
    "✅初回は500円OFFクーポンあり",
    "",
    "続きはこちら👇（PR）",
    trackedUrl,
  ];
  const text = lines.join("\n");
  if (text.length <= 280) return text;

  const suffix = `\n${lines.slice(1).join("\n")}`;
  const titleLimit = Math.max(0, 280 - suffix.length);
  return `${lines[0].slice(0, titleLimit).trimEnd()}${suffix}`;
}

export function getLegacyAmateurXReplyTrackingKey(replyText: string, contentId: string) {
  const prefix = `https://hakkutsu-lab.com/amateur/${encodeURIComponent(contentId)}?from=x&x_post=`;
  const lines = replyText.replace(/\r\n/g, "\n").split("\n");
  if (lines.length !== 2 || lines[0] !== "👇作品詳細・価格推移はこちら" || !lines[1].startsWith(prefix)) return null;
  const encodedKey = lines[1].slice(prefix.length);
  if (!encodedKey || /\s/.test(encodedKey)) return null;
  try {
    const trackingKey = decodeURIComponent(encodedKey);
    return encodeURIComponent(trackingKey) === encodedKey ? trackingKey : null;
  } catch {
    return null;
  }
}

export type AmateurXCandidateJobState = {
  id: number;
  content_id: string;
  status: "pending" | "posted" | "skipped";
  posted_at?: string | null;
  created_at?: string | null;
};

export function getRecentlyPostedContentIds(
  postedJobs: Array<Pick<AmateurXCandidateJobState, "content_id" | "posted_at" | "created_at">>,
  now = Date.now(),
) {
  const cutoff = now - AMATEUR_X_POSTED_COOLDOWN_DAYS * 24 * 60 * 60 * 1000;
  const recentIds = new Set<string>();
  for (const job of postedJobs) {
    const timestamp = Date.parse(job.posted_at ?? job.created_at ?? "");
    if (Number.isFinite(timestamp) && timestamp > cutoff) recentIds.add(job.content_id);
  }
  return recentIds;
}

export function mergeAmateurXCandidateJobs(
  pendingJobs: AmateurXCandidateJobState[],
  sharedHistory: AmateurXCandidateJobState[],
) {
  const jobs = new Map<string, AmateurXCandidateJobState>();
  for (const job of sharedHistory) jobs.set(job.content_id, job);
  for (const job of pendingJobs) jobs.set(job.content_id, job);
  return jobs;
}

export function withoutSkippedAmateurXCandidates<T extends { content_id: string }>(
  candidates: readonly T[],
  skippedContentIds: ReadonlySet<string>,
) {
  return candidates.filter((candidate) => !skippedContentIds.has(candidate.content_id));
}

export function getXPostAccountHandle(value: string) {
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    return null;
  }

  if (url.protocol !== "https:" || !["x.com", "twitter.com"].includes(url.hostname.toLowerCase())) return null;
  const match = /^\/([A-Za-z0-9_]{1,15})\/status\/\d+\/?$/.exec(url.pathname);
  return match?.[1]?.toLowerCase() ?? null;
}
