type UpdateButtonsProps = {
  onRunSchedule?: (schedule: "daily-0030" | "daily-1030" | "tue-fri-1800" | "sunday-1800") => void;
  onUpdateStage?: () => void;

  onUpdateNew?: () => void;

  onUpdateSemiNew?: () => void;

  onUpdateOld?: () => void;

  onUpdateSale?: () => void;

  onUpdateEndedSale?: () => void;

  onUpdateAll?: () => void;

  onUpdateRanking?: () => void;

  onUpdateScore?: () => void;

onUpdateReview?: () => void;

onUpdateMissingPrices?: () => void;

onFillSampleMovies?: () => void;

onUpdateActressProfiles?: () => void;

onUpdateReserve?: () => void;

onRefreshPublicCache?: () => void;

  isUpdating?: boolean;
  isRefreshingCache?: boolean;
  runningJobs?: string[];
  onStop?: (jobName: string) => void;
};

export default function UpdateButtons({
  onRunSchedule,
  onUpdateStage,

  onUpdateNew,

  onUpdateSemiNew,

  onUpdateOld,

  onUpdateSale,

  onUpdateEndedSale,

  onUpdateAll,

  onUpdateRanking,

onUpdateScore,

onUpdateReview,

onUpdateMissingPrices,

onFillSampleMovies,

onUpdateActressProfiles,

onUpdateReserve,

onRefreshPublicCache,

isUpdating = false,
isRefreshingCache = false,
runningJobs = [],
onStop,
}: UpdateButtonsProps)
{

  const buttons = [
  {
    jobName: "stage",
    label: "🏷 Stage同期",
    onClick: onUpdateStage,
    color: "bg-emerald-600 hover:bg-emerald-500",
  },
  {
    jobName: "new_update",
    label: "🆕 新作更新",
    onClick: onUpdateNew,
    color: "bg-cyan-600 hover:bg-cyan-500",
  },
  {
    jobName: "semi_new",
    label: "⭐ 準新作更新",
    onClick: onUpdateSemiNew,
    color: "bg-indigo-600 hover:bg-indigo-500",
  },
  {
    jobName: "old",
    label: "📦 旧作更新",
    onClick: onUpdateOld,
    color: "bg-orange-600 hover:bg-orange-500",
  },
  {
    jobName: "ended_sale",
    label: "🔚 終了セール更新",
    onClick: onUpdateEndedSale,
    color: "bg-rose-600 hover:bg-rose-500",
  },
  {
    jobName: "all",
    label: "🚀 全更新",
    onClick: onUpdateAll,
    color: "bg-purple-600 hover:bg-purple-500",
  },
    {
    jobName: "sale",
    label: "💰 セール更新",
    onClick: onUpdateSale,
    color: "bg-amber-600 hover:bg-amber-500",
  },
  {
    jobName: "ranking",
    label: "🏆 ランキング更新",
    onClick: onUpdateRanking,
    color: "bg-sky-600 hover:bg-sky-500",
  },
  {
  jobName: "score",
  label: "🧮 スコア更新",
  onClick: onUpdateScore,
  color: "bg-teal-600 hover:bg-teal-500",
},
  {
  jobName: "review",
  label: "⭐ レビュー更新",
  onClick: onUpdateReview,
  color: "bg-cyan-700 hover:bg-cyan-600",
},
  {
  jobName: "missing_prices",
  label: "💵 価格補完",
  onClick: onUpdateMissingPrices,
  color: "bg-lime-600 hover:bg-lime-500",
},
  {
    jobName: "sample_movie",
    label: "🎬 サンプル動画補完",
    onClick: onFillSampleMovies,
    color: "bg-violet-600 hover:bg-violet-500",
  },
  {
    jobName: "actress_profiles",
    label: "👩 女優プロフィール補完",
    onClick: onUpdateActressProfiles,
    color: "bg-fuchsia-600 hover:bg-fuchsia-500",
  },
  {
  jobName: "reserve",
  label: "📅 予約作品更新",
  onClick: onUpdateReserve,
  color: "bg-pink-600 hover:bg-pink-500",
},

];

  return (
  <div className="space-y-8">

    <section>
      <h3 className="mb-3 text-sm font-bold uppercase tracking-wider text-zinc-400">
        公開ページ
      </h3>
      <button
        onClick={onRefreshPublicCache}
        disabled={isRefreshingCache}
        className="flex h-16 w-full items-center justify-center rounded-xl bg-blue-600 font-bold text-white transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {isRefreshingCache ? "🔄 キャッシュ更新中..." : "🔄 公開ページのキャッシュ更新"}
      </button>
    </section>

    <section>
      <h3 className="mb-3 text-sm font-bold uppercase tracking-wider text-zinc-400">
        定時更新を手動実行
      </h3>
      <div className="grid gap-4 md:grid-cols-2">
        {([
          ["daily-0030", "🌙 0:30更新", "セール・予約・新作・ランキング・スコア・素人API・期間限定セール"],
          ["daily-1030", "☀️ 10:30更新", "セール・ランキング・スコア・素人API・期間限定セール"],
          ["tue-fri-1800", "📝 火〜金18:00更新", "レビュー・準新作"],
          ["sunday-1800", "🎬 日曜18:00更新", "価格補完"],
        ] as const).map(([schedule, label, description]) => (
          <button
            key={schedule}
            onClick={() => onRunSchedule?.(schedule)}
            disabled={isUpdating}
            className="flex min-h-16 flex-col items-start justify-center rounded-xl border border-zinc-700 bg-zinc-900 px-5 text-left transition hover:border-pink-400 hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <span className="font-bold text-white">{label}</span>
            <span className="mt-1 text-xs text-zinc-400">{description}</span>
          </button>
        ))}
      </div>
    </section>

    {/* データ同期 */}
    <section>
      <h3 className="mb-3 text-sm font-bold uppercase tracking-wider text-zinc-400">
        データ同期
      </h3>

      <div className="grid gap-4 md:grid-cols-2">
        {buttons
          .filter((b) =>
  ["🏷 Stage同期"].includes(b.label)
)
          .map((button) => (
            <button
              key={button.label}
              onClick={
                runningJobs.includes(button.jobName)
                  ? () => onStop?.(button.jobName)
                  : button.onClick
              }
              disabled={isUpdating && !runningJobs.includes(button.jobName)}
              className={`
                h-16 rounded-xl font-bold text-white transition
                disabled:cursor-not-allowed
                disabled:opacity-50
                ${runningJobs.includes(button.jobName) ? "bg-red-600 hover:bg-red-500" : button.color}
              `}
            >
              {runningJobs.includes(button.jobName) ? `⏹ ${button.label}を停止` : button.label}
            </button>
          ))}
      </div>
    </section>

    {/* 更新 */}
    <section>
      <h3 className="mb-3 text-sm font-bold uppercase tracking-wider text-zinc-400">
        作品更新
      </h3>

      <div className="grid gap-4 md:grid-cols-2">
        {buttons
          .filter((b) =>
            [
  "📅 予約作品更新",
  "🆕 新作更新",
  "📦 旧作更新",
  "⭐ 準新作更新",
]
            .includes(b.label)
          )
          .map((button) => (
            <button
              key={button.label}
              onClick={
                runningJobs.includes(button.jobName)
                  ? () => onStop?.(button.jobName)
                  : button.onClick
              }
              disabled={isUpdating && !runningJobs.includes(button.jobName)}
              className={`
                h-16 rounded-xl font-bold text-white transition
                disabled:cursor-not-allowed
                disabled:opacity-50
                ${runningJobs.includes(button.jobName) ? "bg-red-600 hover:bg-red-500" : button.color}
              `}
            >
              {runningJobs.includes(button.jobName) ? `⏹ ${button.label}を停止` : button.label}
            </button>
          ))}
      </div>
    </section>

    {/* FANZA素人 APIカタログ */}
    <section>
      <h3 className="mb-3 text-sm font-bold uppercase tracking-wider text-zinc-400">
        FANZA素人
      </h3>
      <div className="grid gap-4 md:grid-cols-2">
        <a
          href="/admin/amateur-api-catalog?mode=daily&start=1"
          className="flex min-h-16 flex-col items-start justify-center rounded-xl border border-zinc-700 bg-zinc-900 px-5 text-left transition hover:border-emerald-400 hover:bg-zinc-800"
        >
          <span className="font-bold text-white">🎞️ 素人・日次新作補完</span>
          <span className="mt-1 text-xs text-zinc-400">直近期間を補完し、API返却情報をSupabaseに保存</span>
        </a>
        <a
          href="/admin/amateur-api-catalog?mode=weekly&start=1"
          className="flex min-h-16 flex-col items-start justify-center rounded-xl border border-zinc-700 bg-zinc-900 px-5 text-left transition hover:border-emerald-400 hover:bg-zinc-800"
        >
          <span className="font-bold text-white">🎞️ 素人・週次全作品補完</span>
          <span className="mt-1 text-xs text-zinc-400">日付で分割して全体を再照合し、掲載状態も更新</span>
        </a>
        <a
          href="/admin/amateur-api-catalog?mp4=daily&startMp4=1"
          className="flex min-h-16 flex-col items-start justify-center rounded-xl border border-violet-900 bg-zinc-900 px-5 text-left transition hover:border-violet-400 hover:bg-zinc-800"
        >
          <span className="font-bold text-white">🎬 素人・日次MP4リンク補完</span>
          <span className="mt-1 text-xs text-zinc-400">新着作品を確認し、素人専用テーブルに保存</span>
        </a>
        <a
          href="/admin/amateur-api-catalog?mp4=weekly&startMp4=1"
          className="flex min-h-16 flex-col items-start justify-center rounded-xl border border-violet-900 bg-zinc-900 px-5 text-left transition hover:border-violet-400 hover:bg-zinc-800"
        >
          <span className="font-bold text-white">🎬 素人・週次MP4リンク補完</span>
          <span className="mt-1 text-xs text-zinc-400">全作品を確認。取得済み・3回失敗作品は除外</span>
        </a>
      </div>
    </section>

    {/* セール */}
    <section>
      <h3 className="mb-3 text-sm font-bold uppercase tracking-wider text-zinc-400">
        セール
      </h3>

      <div className="grid gap-4 md:grid-cols-2">
        {buttons
          .filter((b) =>
            [
  "💰 セール更新",
  "🔚 終了セール更新",
]
            .includes(b.label)
          )
          .map((button) => (
            <button
              key={button.label}
              onClick={
                runningJobs.includes(button.jobName)
                  ? () => onStop?.(button.jobName)
                  : button.onClick
              }
              disabled={isUpdating && !runningJobs.includes(button.jobName)}
              className={`
                h-16 rounded-xl font-bold text-white transition
                disabled:cursor-not-allowed
                disabled:opacity-50
                ${runningJobs.includes(button.jobName) ? "bg-red-600 hover:bg-red-500" : button.color}
              `}
            >
              {runningJobs.includes(button.jobName) ? `⏹ ${button.label}を停止` : button.label}
            </button>
          ))}
      </div>
    </section>

    {/* 集計 */}
    <section>
      <h3 className="mb-3 text-sm font-bold uppercase tracking-wider text-zinc-400">
        集計
      </h3>

      <div className="grid gap-4 md:grid-cols-2">
        {buttons
          .filter((b) =>
            [
  "🧮 スコア更新",
  "⭐ レビュー更新",
  "💵 価格補完",
  "🎬 サンプル動画補完",
  "👩 女優プロフィール補完",
  "🏆 ランキング更新",
  "🚀 全更新",
]
            .includes(b.label)
          )
          .map((button) => (
            <button
              key={button.label}
              onClick={
                runningJobs.includes(button.jobName)
                  ? () => onStop?.(button.jobName)
                  : button.onClick
              }
              disabled={isUpdating && !runningJobs.includes(button.jobName)}
              className={`
                h-16 rounded-xl font-bold text-white transition
                disabled:cursor-not-allowed
                disabled:opacity-50
                ${runningJobs.includes(button.jobName) ? "bg-red-600 hover:bg-red-500" : button.color}
              `}
            >
              {runningJobs.includes(button.jobName) ? `⏹ ${button.label}を停止` : button.label}
            </button>
          ))}
      </div>
    </section>

  </div>
);
}
