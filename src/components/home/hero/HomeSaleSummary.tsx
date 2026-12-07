import Link from "next/link";
import SaleCountdown from "@/components/home/SaleCountdown";
import { getSaleSampleFeedSummary } from "@/lib/saleSampleFeed";
import { getAmateurSaleSummary } from "@/lib/dmm/getAmateurSaleSummary";
import type { SaleValueCampaign } from "@/lib/saleValueCampaigns";

export default async function HomeSaleSummary({
  campaign,
  catalog = "fanza",
}: {
  campaign: SaleValueCampaign | null;
  catalog?: "fanza" | "amateur";
}) {
  const loadSummary = catalog === "amateur" ? getAmateurSaleSummary : getSaleSampleFeedSummary;
  const summary = await loadSummary().catch((error: unknown) => {
    const message = error instanceof Error ? error.message : "unknown error";
    console.warn(`[home] sale feed summary unavailable: ${message}`);
    return null;
  });

  if (!summary && !campaign) return null;

  return (
    <section aria-label="セール・最安値情報" className="mt-3 rounded-xl border border-rose-200 bg-white px-2.5 py-2.5 shadow-sm sm:hidden">
      {summary && (
        <dl className="grid grid-cols-3 divide-x divide-rose-100 text-center">
          <div className="px-1">
            <dt className="text-[11px] font-bold leading-tight text-slate-600">セール中</dt>
            <dd className="mt-1 text-lg font-black leading-none tabular-nums text-slate-950">
              {summary.total.toLocaleString("ja-JP")}<span className="ml-0.5 text-[10px]">作品</span>
            </dd>
          </div>
          <div className="px-1">
            <dt className="text-[11px] font-bold leading-tight text-slate-600">最大割引</dt>
            <dd className="mt-1 text-lg font-black leading-none tabular-nums text-rose-700">
              {summary.maxDiscountRate == null ? "—" : (
                <>{summary.maxDiscountRate.toLocaleString("ja-JP")}<span className="ml-0.5 text-[10px]">%OFF</span></>
              )}
            </dd>
          </div>
          <div className="px-1">
            <dt className="text-[11px] font-bold leading-tight text-slate-600">最安値タイ・更新</dt>
            <dd className="mt-1 text-lg font-black leading-none tabular-nums text-slate-950">
              {summary.recordedLowCount.toLocaleString("ja-JP")}<span className="ml-0.5 text-[10px]">件</span>
            </dd>
          </div>
        </dl>
      )}
      {campaign?.endsAt && (
        <Link
          href={`/sale/value/${campaign.slug}`}
          className={`flex min-h-10 items-center justify-between gap-2 px-1 text-xs font-black text-rose-900 ${summary ? "mt-2 border-t border-rose-100 pt-1" : ""}`}
        >
          <span>{campaign.name}</span>
          <SaleCountdown saleEndAt={campaign.endsAt} />
        </Link>
      )}
    </section>
  );
}
