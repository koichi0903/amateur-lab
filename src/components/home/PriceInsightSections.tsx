import PriceInsightTabSections from "@/components/home/PriceInsightTabSections";
import type { HomePriceInsightWork } from "@/lib/getHomePriceInsights";
import type { FanzaAmateurHomeCard } from "@/lib/dmm/fanzaAmateurCatalog";
import type { SaleValueCampaign } from "@/lib/saleValueCampaigns";
import SaleValueCampaignBanner from "@/components/sale/SaleValueCampaignBanner";

export default function PriceInsightSections({
  regularCandidates, regularRows, amateurCards, activeCampaign = null,
}: {
  regularCandidates: HomePriceInsightWork[];
  regularRows: { lowestUpdates: HomePriceInsightWork[]; priceDrops: HomePriceInsightWork[]; buyTiming: HomePriceInsightWork[] };
  amateurCards: FanzaAmateurHomeCard[];
  activeCampaign?: SaleValueCampaign | null;
}) {
  if (regularCandidates.length === 0 && amateurCards.length === 0 && !activeCampaign) return null;
  return (
    <section className="bg-slate-50 py-16">
      <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8">
        {(regularCandidates.length > 0 || amateurCards.length > 0) && <PriceInsightTabSections regularCandidates={regularCandidates} regularRows={regularRows} amateurCards={amateurCards} />}
        {activeCampaign && <div className="mt-16"><SaleValueCampaignBanner campaign={activeCampaign} /></div>}
      </div>
    </section>
  );
}
