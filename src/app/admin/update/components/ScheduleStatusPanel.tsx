"use client";

import { useEffect, useState } from "react";

type Run = {
  run_id: string;
  status: "running" | "completed" | "failed" | "skipped" | "stale";
  started_at: string | null;
  finished_at: string | null;
  error_message: string | null;
  log_file: string | null;
  heartbeat_at?: string | null;
  progress_message?: string | null;
  progress_updated_at?: string | null;
};

type Schedule = {
  group: string;
  latest: Run | null;
  lastSuccess: Run | null;
  lastFailure: Run | null;
  recoveredStages: string[];
};

type PriceFreshness = {
  latestPriceJobCompletedAt: string | null;
  priceDataDateJst: string | null;
};

const LABELS: Record<string, string> = {
  "daily-0030": "毎日 00:30",
  "daily-1030": "毎日 10:30",
  "tue-fri-1800": "火・金 18:00",
  "sunday-1800": "日曜 18:00",
};

const STATUS_LABELS: Record<Run["status"], string> = {
  running: "実行中",
  completed: "成功",
  failed: "失敗",
  skipped: "重複回避",
  stale: "停止済み（異常終了）",
};

const STATUS_COLORS: Record<Run["status"], string> = {
  running: "text-amber-300",
  completed: "text-emerald-400",
  failed: "text-red-400",
  skipped: "text-zinc-400",
  stale: "text-orange-300",
};

const JOB_LABELS: Record<string, string> = {
  reserve: "予約作品",
  new_update: "新作",
  semi_new: "準新作",
  old: "旧作",
  sale: "セール",
  ended_sale: "終了セール",
  ranking: "ランキング",
  score: "スコア",
  amateur_api_catalog: "素人作品カタログ",
  missing_prices: "価格補完",
};

function formatDate(value: string | null | undefined) {
  if (!value) return "記録なし";
  return new Intl.DateTimeFormat("ja-JP", {
    timeZone: "Asia/Tokyo",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(value));
}

function formatElapsed(value: string | null | undefined) {
  if (!value) return "不明";
  const startedAt = Date.parse(value);
  if (!Number.isFinite(startedAt)) return "不明";
  const totalMinutes = Math.max(0, Math.floor((Date.now() - startedAt) / 60_000));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return hours > 0 ? `${hours}時間${minutes}分` : `${minutes}分`;
}

export default function ScheduleStatusPanel() {
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [priceFreshness, setPriceFreshness] = useState<PriceFreshness | null>(null);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const response = await fetch("/api/admin/schedule-runs", { cache: "no-store" });
        if (!response.ok) return;
        const payload = (await response.json()) as {
          schedules?: Schedule[];
          priceFreshness?: PriceFreshness;
          unavailable?: boolean;
        };
        if (!cancelled) {
          setSchedules(payload.schedules ?? []);
          setPriceFreshness(payload.priceFreshness ?? null);
          setUnavailable(Boolean(payload.unavailable));
        }
      } catch (error) {
        console.error("Failed to load schedule status", error);
      }
    }

    void load();
    const intervalId = window.setInterval(load, 60_000);
    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
    };
  }, []);

  return (
    <section className="mb-8 rounded-2xl border border-zinc-800 bg-zinc-900/70 p-5 text-zinc-100">
      <div className="mb-4 flex items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold tracking-[0.18em] text-cyan-400">SCHEDULE MONITOR</p>
          <h2 className="mt-1 text-xl font-black">自動更新の稼働状況</h2>
        </div>
        <p className="text-xs text-zinc-500">1分ごとに更新</p>
      </div>

      {unavailable ? (
        <p className="rounded-xl bg-amber-500/10 px-4 py-3 text-sm text-amber-300">
          監視テーブルのSQL適用後、次回の自動実行から履歴が表示されます。
        </p>
      ) : (
        <>
        <div className="mb-4 rounded-xl border border-zinc-800 bg-zinc-950 px-4 py-3 text-sm">
          <p className="font-bold text-zinc-200">全体の価格データ</p>
          <p className="mt-1 text-zinc-400">
            最終価格工程の完了: {formatDate(priceFreshness?.latestPriceJobCompletedAt)}
            <span className="mx-2 text-zinc-600">·</span>
            価格取得日: {priceFreshness?.priceDataDateJst ?? "記録なし"}（JST）
          </p>
        </div>
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          {schedules.map((schedule) => {
            const status = schedule.latest?.status;
              const statusColor = status ? STATUS_COLORS[status] : "text-zinc-400";

            return (
              <article key={schedule.group} className="rounded-xl border border-zinc-800 bg-zinc-950 p-4">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="font-bold">{LABELS[schedule.group] ?? schedule.group}</h3>
                  <span className={`text-xs font-bold ${statusColor}`}>
                    {status ? STATUS_LABELS[status] : "未実行"}
                  </span>
                </div>
                <dl className="mt-3 space-y-2 text-xs">
                  <div className="flex justify-between gap-3">
                    <dt className="text-zinc-500">最終成功</dt>
                    <dd className="text-zinc-200">{formatDate(schedule.lastSuccess?.finished_at)}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-zinc-500">最終実行</dt>
                    <dd className="text-zinc-200">{formatDate(schedule.latest?.started_at)}</dd>
                  </div>
                </dl>
                {schedule.latest?.status === "running" ? (
                  <div className="mt-3 rounded-lg border border-cyan-900/70 bg-cyan-950/30 p-2 text-xs">
                    <p className="text-cyan-300">
                      現在の工程: {schedule.latest.progress_message ?? "工程情報を取得中"}
                    </p>
                    <p className="mt-1 text-zinc-400">
                      経過 {formatElapsed(schedule.latest.started_at)} · 最終応答 {formatDate(schedule.latest.heartbeat_at)}
                    </p>
                  </div>
                ) : null}
                {schedule.latest?.status === "stale" && schedule.latest.progress_message ? (
                  <p className="mt-3 rounded-lg bg-amber-500/10 p-2 text-xs text-amber-300">
                    最後に確認した工程: {schedule.latest.progress_message}（最終応答 {formatDate(schedule.latest.heartbeat_at)}）
                  </p>
                ) : null}
                {schedule.latest?.error_message ? (
                  <p className={`mt-3 line-clamp-3 rounded-lg p-2 text-xs ${
                    schedule.latest.status === "failed"
                      ? "bg-red-500/10 text-red-300"
                      : "bg-amber-500/10 text-amber-300"
                  }`}>
                    {schedule.latest.error_message}
                  </p>
                ) : null}
                {schedule.recoveredStages?.length ? (
                  <p className="mt-3 rounded-lg bg-emerald-500/10 p-2 text-xs text-emerald-300">
                    失敗後に完了した工程（工程状態の記録）: {schedule.recoveredStages.map((stage) => JOB_LABELS[stage] ?? stage).join("・")}
                  </p>
                ) : schedule.lastFailure && schedule.lastSuccess &&
                  Date.parse(schedule.lastSuccess.finished_at ?? "") > Date.parse(schedule.lastFailure.finished_at ?? "") ? (
                  <p className="mt-3 rounded-lg bg-emerald-500/10 p-2 text-xs text-emerald-300">
                    失敗後の後続成功を確認（工程別の回復記録なし）
                  </p>
                ) : null}
              </article>
            );
          })}
        </div>
        </>
      )}
    </section>
  );
}
