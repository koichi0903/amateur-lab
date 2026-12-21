import PriceInsightTabSections from "@/components/home/PriceInsightTabSections";
import type { HomePriceInsightWork } from "@/lib/getHomePriceInsights";
import type { FanzaAmateurHomeCard } from "@/lib/dmm/fanzaAmateurCatalog";
import type { SaleValueCampaign } from "@/lib/saleValueCampaigns";
import SaleValueCampaignBanner from "@/components/sale/SaleValueCampaignBanner";

export default function PriceInsightSections({
  regularCandidates, regularRows, amateurCards, activeCampaign = null,
  priceHistoryUnavailable = false, amateurSectionsUnavailable = false,
}: {
  regularCandidates: HomePriceInsightWork[];
  regularRows: { lowestUpdates: HomePriceInsightWork[]; priceDrops: HomePriceInsightWork[]; buyTiming: HomePriceInsightWork[] };
  amateurCards: FanzaAmateurHomeCard[];
  activeCampaign?: SaleValueCampaign | null;
  priceHistoryUnavailable?: boolean;
  amateurSectionsUnavailable?: boolean;
}) {
  return (
    <section className="bg-slate-50 py-16">
      <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8">
        {priceHistoryUnavailable && <p role="status" className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-bold text-amber-900">価格履歴を読み込めませんでした。時間をおいて再度ご確認ください。</p>}
        {amateurSectionsUnavailable && <p role="status" className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-bold text-amber-900">素人作品の棚を読み込めませんでした。時間をおいて再度ご確認ください。</p>}
        <PriceInsightTabSections regularCandidates={regularCandidates} regularRows={regularRows} amateurCards={amateurCards} />
        {activeCampaign && <div className="mt-16"><SaleValueCampaignBanner campaign={activeCampaign} /></div>}
      </div>
    </section>
  );
}
