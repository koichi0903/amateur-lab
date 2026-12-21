export type MyfansPlanTier = {
  months: number;
  monthlyAmount: number;
  discountPercent: number;
};

export type MyfansObservedPlanTier = {
  months: number;
  monthlyPrice: number;
  paymentMonthly: number | null;
  paymentTotal: number | null;
  discount?: string;
};

export type MyfansObservedPlan = {
  name: string;
  baseMonthly: number;
  includedCount?: number;
  tiers: readonly MyfansObservedPlanTier[];
};

export type MyfansKnownPlanTiers = {
  creatorId: number;
  planName?: string;
  monthlyBaseAmount?: number;
  cardFeePercent?: number;
  tiers?: readonly MyfansPlanTier[];
  increaseFrom?: string;
  increaseTo?: number;
  increaseMonth?: string;
  observedPlans?: readonly MyfansObservedPlan[];
  recordedAt?: string;
};

// Alain's existing display is retained. The four added creators use the
// amounts transcribed from their official join screens on 2026-12-21.
export const MYFANS_KNOWN_PLAN_TIERS: readonly MyfansKnownPlanTiers[] = [
  {
    creatorId: 27,
    planName: "いつもの家",
    monthlyBaseAmount: 4980,
    cardFeePercent: 10,
    recordedAt: "2026-12-14",
    observedPlans: [{
      name: "いつもの家",
      baseMonthly: 4980,
      tiers: [
        { months: 1, monthlyPrice: 4980, paymentMonthly: 5478, paymentTotal: null },
        { months: 3, monthlyPrice: 3984, paymentMonthly: null, paymentTotal: null, discount: "20%OFF" },
        { months: 6, monthlyPrice: 3486, paymentMonthly: null, paymentTotal: null, discount: "30%OFF" },
        { months: 12, monthlyPrice: 2988, paymentMonthly: null, paymentTotal: 39442, discount: "40%OFF" },
      ],
    }],
    tiers: [
      { months: 1, monthlyAmount: 4980, discountPercent: 0 },
      { months: 3, monthlyAmount: 3984, discountPercent: 20 },
      { months: 6, monthlyAmount: 3486, discountPercent: 30 },
      { months: 12, monthlyAmount: 2988, discountPercent: 40 },
    ],
    increaseFrom: "2027-01",
    increaseTo: 6980,
    increaseMonth: "2027年1月",
  },
  {
    creatorId: 194,
    recordedAt: "2026-12-21",
    observedPlans: [{
      name: "ソロ動画見放題プラン",
      baseMonthly: 5000,
      includedCount: 99,
      tiers: [
        { months: 1, monthlyPrice: 5000, paymentMonthly: 5500, paymentTotal: null },
        { months: 3, monthlyPrice: 4500, paymentMonthly: 4950, paymentTotal: 14850, discount: "10%OFF" },
        { months: 6, monthlyPrice: 4250, paymentMonthly: 4675, paymentTotal: 28050, discount: "15%OFF" },
        { months: 12, monthlyPrice: 4000, paymentMonthly: 4400, paymentTotal: 52800, discount: "20%OFF" },
      ],
    }],
  },
  {
    creatorId: 198,
    recordedAt: "2026-12-21",
    observedPlans: [
      {
        name: "【スペシャル】最新作＆限定動画視聴プラン",
        baseMonthly: 5980,
        includedCount: 83,
        tiers: [
          { months: 1, monthlyPrice: 5980, paymentMonthly: 6578, paymentTotal: null },
          { months: 3, monthlyPrice: 4784, paymentMonthly: 5262, paymentTotal: 15787, discount: "20%OFF" },
          { months: 6, monthlyPrice: 4186, paymentMonthly: 4605, paymentTotal: 27628, discount: "30%OFF" },
          { months: 12, monthlyPrice: 3588, paymentMonthly: 3947, paymentTotal: 47362, discount: "40%OFF" },
        ],
      },
      {
        name: "無料プラン",
        baseMonthly: 0,
        includedCount: 20,
        tiers: [{ months: 1, monthlyPrice: 0, paymentMonthly: 0, paymentTotal: null }],
      },
      {
        name: "【VIP】バックナンバープラン [復刻プラン]",
        baseMonthly: 9800,
        includedCount: 191,
        tiers: [
          { months: 1, monthlyPrice: 9800, paymentMonthly: 10780, paymentTotal: null },
          { months: 3, monthlyPrice: 8820, paymentMonthly: 9702, paymentTotal: 29106, discount: "10%OFF" },
          { months: 6, monthlyPrice: 7840, paymentMonthly: 8624, paymentTotal: 51744, discount: "20%OFF" },
          { months: 12, monthlyPrice: 6860, paymentMonthly: 7546, paymentTotal: 90552, discount: "30%OFF" },
        ],
      },
    ],
  },
  {
    creatorId: 429,
    recordedAt: "2026-12-21",
    observedPlans: [
      {
        name: "【未来永劫0円】VIP征服者プラン",
        baseMonthly: 9800,
        includedCount: 6,
        tiers: [
          { months: 1, monthlyPrice: 9800, paymentMonthly: 10780, paymentTotal: null },
          { months: 12, monthlyPrice: 980, paymentMonthly: 1078, paymentTotal: 12936, discount: "90%OFF" },
        ],
      },
      {
        name: "全部見放題SEXダンスプラン",
        baseMonthly: 6980,
        includedCount: 13,
        tiers: [
          { months: 1, monthlyPrice: 6980, paymentMonthly: 7678, paymentTotal: null },
          { months: 12, monthlyPrice: 698, paymentMonthly: 768, paymentTotal: 9214, discount: "90%OFF" },
        ],
      },
      {
        name: "全裸ダンスプラン",
        baseMonthly: 0,
        includedCount: 13,
        tiers: [{ months: 1, monthlyPrice: 0, paymentMonthly: 0, paymentTotal: null }],
      },
    ],
  },
  {
    creatorId: 434,
    recordedAt: "2026-12-21",
    observedPlans: [
      {
        name: "【神得】ハメ撮り見放題プラン",
        baseMonthly: 6980,
        includedCount: 6,
        tiers: [
          { months: 1, monthlyPrice: 6980, paymentMonthly: 7678, paymentTotal: null },
          { months: 12, monthlyPrice: 698, paymentMonthly: 768, paymentTotal: 9214, discount: "90%OFF" },
        ],
      },
      {
        name: "パーティメンバープラン",
        baseMonthly: 0,
        includedCount: 1,
        tiers: [{ months: 1, monthlyPrice: 0, paymentMonthly: 0, paymentTotal: null }],
      },
    ],
  },
];

export function knownPlanTiersForCreator(creatorId: number) {
  return MYFANS_KNOWN_PLAN_TIERS.find((plan) => plan.creatorId === creatorId) ?? null;
}
