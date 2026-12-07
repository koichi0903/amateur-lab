export type SaleValueCampaign = {
  slug: string;
  name: string;
  startsAt: string;
  endsAt: string | null;
  startsAtLabel: string;
  endsAtLabel: string | null;
  /** The timestamp as stored in public.works.sale_end_at (UTC wall-clock). */
  saleEndAtStored: string | null;
  salePrice: number | null;
  productIds?: string[];
  selectionMode?: "campaign-products" | "current-active-sales";
  description: string;
};

/**
 * Campaign configuration is intentionally separate from rendering. To reuse
 * this page for another sale, add a definition with that campaign's stored
 * end timestamp, price, period labels, and public slug.
 */
export const saleValueCampaigns: SaleValueCampaign[] = [
  {
    slug: "year-end-2026",
    name: "FANZA年末セール｜記録最安値順",
    startsAt: "2026-12-20T15:00:00Z",
    endsAt: null,
    startsAtLabel: "2026年12月21日（開始予定）",
    endsAtLabel: null,
    saleEndAtStored: null,
    salePrice: null,
    selectionMode: "current-active-sales",
    description: "年末セールに向けた先行ページです。現在開催中として発掘LABに登録されているセール作品から、価格履歴と現在価格を比較できる作品を掲載しています。年末セール開始時に対象内容へ更新します。",
  },
  {
    slug: "100yen-2026-first-wave",
    name: "厳選！ビデオ100円セール 第1弾",
    startsAt: "2026-11-26T15:00:00Z",
    endsAt: "2026-11-29T14:59:00Z",
    startsAtLabel: "2026年11月27日",
    endsAtLabel: "2026年11月29日 23:59（日本時間）",
    saleEndAtStored: "2026-11-29T14:59:00",
    salePrice: 100,
    description:
      "定価比の割引率だけではなく、発掘LABが記録した作品ごとの最安値と現在価格を比較し、お得度順に並べたセール特集です。",
  },
  {
    slug: "100yen-2026-third-wave",
    name: "厳選！ビデオ100円セール 第3弾",
    startsAt: "2026-12-01T15:00:00Z",
    endsAt: "2026-12-03T14:59:59.999Z",
    startsAtLabel: "2026年12月2日 00:00（日本時間）",
    endsAtLabel: "2026年12月3日 23:59（日本時間）",
    saleEndAtStored: "2026-12-03T14:59:00",
    salePrice: 100,
    productIds: [
      "urvrsp00492", "sqte00628", "ydns00001", "nsfs00401", "nghj00008",
      "blor00264", "mbf00049", "lulu00345", "apak00287", "cogm00073",
      "dvaj00658", "hoiz00096", "sora00491",
    ],
    description:
      "定価比の割引率だけではなく、発掘LABが記録した作品ごとの最安値と現在価格を比較し、お得度順に並べたセール特集です。",
  },
  {
    slug: "100yen-2026-second-wave",
    name: "厳選！ビデオ100円セール 第2弾",
    startsAt: "2026-11-29T15:00:00Z",
    endsAt: "2026-12-01T14:59:59.999Z",
    startsAtLabel: "2026年11月30日 00:00（日本時間）",
    endsAtLabel: "2026年12月1日 23:59（日本時間）",
    saleEndAtStored: "2026-12-01T14:59:00",
    salePrice: 100,
    description:
      "定価比の割引率だけではなく、発掘LABが記録した作品ごとの最安値と現在価格を比較し、お得度順に並べたセール特集です。",
  },
];

export function getSaleValueCampaign(slug: string) {
  return saleValueCampaigns.find((campaign) => campaign.slug === slug) ?? null;
}


/**
 * When campaigns overlap, show the one with the newest start time.
 * Slug order is a deterministic tie-breaker for campaigns starting together.
 */
export function getActiveSaleValueCampaign(now = new Date()) {
  return saleValueCampaigns
    .filter((campaign) => {
      if (campaign.selectionMode === "current-active-sales" || !campaign.endsAt) return false;
      const startsAt = Date.parse(campaign.startsAt);
      const endsAt = Date.parse(campaign.endsAt);
      return Number.isFinite(startsAt) && Number.isFinite(endsAt) && now.getTime() >= startsAt && now.getTime() <= endsAt;
    })
    .sort((left, right) => Date.parse(right.startsAt) - Date.parse(left.startsAt) || left.slug.localeCompare(right.slug))[0] ?? null;
}
