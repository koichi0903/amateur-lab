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
  return (
    <section className="bg-slate-50 py-16">
      <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8">
        <PriceInsightTabSections regularCandidates={regularCandidates} regularRows={regularRows} amateurCards={amateurCards} />
        {activeCampaign && <div className="mt-16"><SaleValueCampaignBanner campaign={activeCampaign} /></div>}
      </div>
    </section>
  );
}
