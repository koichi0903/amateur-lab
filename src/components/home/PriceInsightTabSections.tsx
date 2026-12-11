"use client";

import Link from "next/link";
import HomeSectionHeader from "@/components/home/HomeSectionHeader";
import WorkImage from "@/components/home/WorkImage";
import MiniPriceHistoryChart from "@/components/home/MiniPriceHistoryChart";
import { workDetailHref } from "@/lib/affiliateTracking";
import type { FanzaAmateurHomeCard } from "@/lib/dmm/fanzaAmateurCatalog";
import type { HomePriceInsightWork, HomePricePoint } from "@/lib/getHomePriceInsights";
import TrackedWorkLink from "@/app/components/TrackedWorkLink";
import { useHomeCatalogFilter } from "@/components/home/HomeCatalogFilter";

type SignalWork = {
  key: string;
  channel: "fanza" | "amateur";
  id?: number;
  contentId?: string;
  title: string;
  imageUrl: string | null;
  href: string;
  currentPrice: number;
  normalPrice: number;
  low90Price: number;
  previousPrice: number | null;
  dropAmount: number;
  dropRate: number;
  buyScore: number;
  badge: string;
  priceHistory: HomePricePoint[];
  priceWindowStartAt: string;
  priceWindowEndAt: string;
};

function parsePrice(value: string | number | null | undefined) {
  if (typeof value === "number" && Number.isFinite(value) && value > 0) return value;
  const digits = String(value ?? "").match(/[0-9]+/)?.[0];
  return digits ? Number(digits) : 0;
}

function scoreBuyTiming(currentPrice: number, previousPrice: number | null, low90Price: number, dropRate: number, discountRate: number) {
  let score = 50;
  if (previousPrice && previousPrice > currentPrice) score += Math.min(24, Math.round(dropRate * 0.6));
  if (low90Price > 0) {
    const nearLow = currentPrice <= low90Price ? 18 : Math.max(0, 14 - Math.round(((currentPrice - low90Price) / low90Price) * 100));
    score += nearLow;
  }
  score += Math.min(14, Math.round(discountRate / 5));
  if (currentPrice <= low90Price) score += 12;
  return Math.max(0, Math.min(100, score));
}

function mapRegular(work: HomePriceInsightWork): SignalWork {
  return {
    key: `fanza:${work.id}`,
    channel: "fanza",
    id: work.id,
    title: work.title,
    imageUrl: work.image_url,
    href: workDetailHref(work.id, "home"),
    currentPrice: work.currentPrice,
    normalPrice: work.list_price ?? work.price,
    low90Price: work.low90Price,
    previousPrice: work.previousPrice,
    dropAmount: work.dropAmount,
    dropRate: work.dropRate,
    buyScore: work.buyScore,
    badge: work.badge,
    priceHistory: work.priceHistory,
    priceWindowStartAt: work.priceWindowStartAt,
    priceWindowEndAt: work.priceWindowEndAt,
  };
}

function mapAmateur(card: FanzaAmateurHomeCard): SignalWork | null {
  const item = card.item;
  const currentPrice = item.currentPrice;
  const observed = card.priceHistory
    .filter((point) => !point.isCurrent && point.price > 0)
    .slice()
    .sort((a, b) => a.changedAt.localeCompare(b.changedAt));
  if (currentPrice == null || currentPrice <= 0 || observed.length === 0) return null;
  const previousPrice = [...observed].reverse().find((point) => point.price !== currentPrice)?.price ?? observed.at(-1)?.price ?? null;
  const historicalLow = Math.min(...observed.map((point) => point.price));
  const low90Price = Math.min(currentPrice, historicalLow);
  const dropAmount = previousPrice != null && previousPrice > currentPrice ? previousPrice - currentPrice : 0;
  const dropRate = dropAmount > 0 && previousPrice ? Math.round((dropAmount / previousPrice) * 100) : 0;
  const normalPrice = parsePrice(item.prices?.list_price) || currentPrice;
  const discountRate = normalPrice > currentPrice ? Math.round((1 - currentPrice / normalPrice) * 100) : 0;
  const buyScore = scoreBuyTiming(currentPrice, previousPrice, low90Price, dropRate, discountRate);
  const badge = currentPrice <= historicalLow ? (currentPrice < historicalLow ? "記録最安値更新" : "記録最安値タイ") : dropRate >= 25 ? "急落" : "価格推移";
  const imageUrl = item.imageURL?.large || item.imageURL?.small || item.imageURL?.list || item.imageUrl || null;
  const priceHistory: HomePricePoint[] = card.priceHistory.map((point) => ({
    price: point.price,
    changedAt: point.changedAt,
    priceKind: point.priceKind,
    ...(point.isCurrent ? { isCurrent: true } : {}),
  }));
  return {
    key: `amateur:${item.content_id}`,
    channel: "amateur",
    contentId: item.content_id,
    title: item.title,
    imageUrl,
    href: `/amateur/${encodeURIComponent(item.content_id)}`,
    currentPrice,
    normalPrice,
    low90Price,
    previousPrice,
    dropAmount,
    dropRate,
    buyScore,
    badge,
    priceHistory,
    priceWindowStartAt: card.priceWindowStartAt,
    priceWindowEndAt: card.priceWindowEndAt,
  };
}

function uniqueWorks(regular: HomePriceInsightWork[], amateur: FanzaAmateurHomeCard[]) {
  const seen = new Set<string>();
  const result: SignalWork[] = [];
  for (const work of regular.map(mapRegular)) {
    if (!seen.has(work.key)) {
      seen.add(work.key);
      result.push(work);
    }
  }
  for (const card of amateur) {
    const work = mapAmateur(card);
    if (work && !seen.has(work.key)) {
      seen.add(work.key);
      result.push(work);
    }
  }
  return result;
}

function compareStable(a: SignalWork, b: SignalWork) {
  if (a.channel === b.channel) {
    if (a.channel === "fanza" && b.channel === "fanza") return (a.id ?? 0) - (b.id ?? 0);
    return (a.contentId ?? "").localeCompare(b.contentId ?? "");
  }
  return a.channel === "fanza" ? -1 : 1;
}

function ensureAmateurMinimum(
  selected: SignalWork[],
  rankedEligible: SignalWork[],
  reserved: Set<string>,
  limit: number,
  compare: (a: SignalWork, b: SignalWork) => number,
  visibleLimit = limit,
) {
  const visibleCount = Math.min(visibleLimit, limit);
  const visibleAmateurIndex = selected
    .slice(0, visibleCount)
    .findIndex((work) => work.channel === "amateur");
  if (visibleAmateurIndex >= 0) return selected;

  const selectedAmateurIndex = selected.findIndex((work) => work.channel === "amateur");
  if (selectedAmateurIndex >= visibleCount) {
    const next = [...selected];
    const targetIndex = visibleCount - 1;
    [next[targetIndex], next[selectedAmateurIndex]] = [next[selectedAmateurIndex], next[targetIndex]];
    return next;
  }

  // Prefer an unreserved amateur. If every eligible amateur was already
  // placed in a higher-priority section, reuse the best eligible one so the
  // visible minimum is still met; this intentional duplicate is the fallback.
  const amateur =
    rankedEligible.find((work) => work.channel === "amateur" && !reserved.has(work.key)) ??
    rankedEligible.find((work) => work.channel === "amateur");
  if (!amateur) return selected;

  if (selected.length < visibleCount) return [...selected, amateur].sort(compare);

  // Keep the global ranking order for the first three cards; place the best
  // eligible amateur inside the visible range, retaining the displaced item
  // in the fifth slot when available.
  return [
    ...selected.slice(0, visibleCount - 1),
    amateur,
    ...selected.slice(visibleCount - 1, limit - 1),
  ];
}

function selectRows(candidates: SignalWork[]) {
  const compareBuyTiming = (a: SignalWork, b: SignalWork) => b.buyScore - a.buyScore || compareStable(a, b);
  const rankedBuyTiming = [...candidates].sort(compareBuyTiming);
  const buyTiming = ensureAmateurMinimum(rankedBuyTiming.slice(0, 3), rankedBuyTiming, new Set(), 3, compareBuyTiming);
  const reserved = new Set(buyTiming.map((work) => work.key));

  const comparePriceDrops = (a: SignalWork, b: SignalWork) => b.dropRate - a.dropRate || b.dropAmount - a.dropAmount || compareStable(a, b);
  const rankedPriceDrops = candidates.filter((work) => work.dropAmount > 0).sort(comparePriceDrops);
  const priceDrops = ensureAmateurMinimum(
    rankedPriceDrops.filter((work) => !reserved.has(work.key)).slice(0, 5),
    rankedPriceDrops,
    reserved,
    5,
    comparePriceDrops,
    4,
  );
  for (const work of priceDrops) reserved.add(work.key);

  const compareLowestUpdates = (a: SignalWork, b: SignalWork) => b.buyScore - a.buyScore || compareStable(a, b);
  const rankedLowestUpdates = candidates.filter((work) => work.currentPrice <= work.low90Price).sort(compareLowestUpdates);
  const lowestUpdates = ensureAmateurMinimum(
    rankedLowestUpdates.filter((work) => !reserved.has(work.key)).slice(0, 5),
    rankedLowestUpdates,
    reserved,
    5,
    compareLowestUpdates,
    4,
  );
  return { lowestUpdates, priceDrops, buyTiming };
}

function formatPrice(value: number | null | undefined) {
  return value && value > 0 ? `¥${value.toLocaleString("ja-JP")}` : "価格確認中";
}

function PriceFields({ work, color = "pink" }: { work: SignalWork; color?: "pink" | "green" | "blue" }) {
  const colorClass = color === "green" ? "text-emerald-700" : color === "blue" ? "text-blue-700" : "text-pink-700";
  return (
    <div className="min-w-0">
      <h3 className="line-clamp-2 min-h-10 text-[13px] font-black leading-5 text-slate-950 md:min-h-12 md:text-[15px] md:leading-6">{work.title}</h3>
      <p className="mt-1 text-[11px] font-bold text-slate-600 md:mt-2 md:text-[13px]">現在価格</p>
      <p className={`mt-0.5 text-lg font-black tabular-nums md:mt-1 md:text-xl ${colorClass}`}>{formatPrice(work.currentPrice)}</p>
      <p className="mt-0.5 text-[12px] font-bold text-slate-600 md:mt-1 md:text-[14px]">通常価格 <span className="line-through">{formatPrice(work.normalPrice)}</span></p>
      <p className="mt-1 text-[11px] font-bold text-emerald-800 md:mt-2 md:text-[13px]">記録最安（90日） {formatPrice(work.low90Price)}</p>
      <p className="mt-1 inline-flex rounded-md bg-pink-50 px-1.5 py-0.5 text-[11px] font-black text-pink-800 md:mt-2 md:px-2 md:py-1 md:text-[13px]">{work.normalPrice > work.currentPrice ? Math.round((1 - work.currentPrice / work.normalPrice) * 100) : 0}% OFF</p>
    </div>
  );
}

type MoreLink = { href: string; label: string };

function MoreCard({ links, spanFullRow = false }: { links: MoreLink[]; spanFullRow?: boolean }) {
  return (
    <div className={`flex h-full min-h-[220px] flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-pink-200 bg-white p-4 text-center text-pink-700 shadow-sm ${spanFullRow ? "col-span-2" : ""} md:hidden`}>
      {links.map((link) => (
        <Link key={link.href} href={link.href} className="flex min-h-11 w-full items-center justify-center gap-1 rounded-lg bg-pink-50 px-2 text-base font-black transition hover:bg-pink-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pink-500">
          {link.label}<span aria-hidden="true" className="text-xl leading-none">→</span>
        </Link>
      ))}
    </div>
  );
}

function SignalCard({ work, color, itemListName, index, rank, showSourceLabel = false }: { work: SignalWork; color: "blue" | "green" | "pink"; itemListName: string; index: number; rank?: number; showSourceLabel?: boolean }) {
  const featured = itemListName === "buy_timing";
  const cardClass = featured
    ? "group min-w-0 overflow-hidden rounded-xl border-2 border-amber-200 bg-white shadow-md transition hover:-translate-y-0.5 hover:border-pink-300 hover:shadow-lg md:rounded-2xl"
    : "group min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm transition hover:border-pink-300 hover:shadow-md";
  const body = (
    <>
      <div className="grid grid-cols-1 items-start gap-2 p-2 md:gap-3 md:p-3">
        <div className="relative self-start overflow-hidden rounded-lg bg-slate-100 md:rounded-xl">
          <div className="relative aspect-[4/3] w-full">
            <WorkImage src={work.imageUrl} alt={work.title} className="object-cover transition duration-300 group-hover:scale-105" sizes="(max-width: 640px) 45vw, (max-width: 1280px) 30vw, 240px" />
            {rank != null && <span className="absolute left-2 top-2 flex h-7 w-7 items-center justify-center rounded-md bg-white/95 text-base font-black text-slate-950 shadow-sm md:h-9 md:w-9 md:rounded-lg md:text-xl">{rank}</span>}
            {showSourceLabel && <span className="absolute right-2 top-2 hidden rounded-md bg-slate-950/90 px-1.5 py-1 text-[10px] font-black text-white shadow-sm md:block md:px-2 md:text-[12px]">{work.channel === "amateur" ? "FANZA素人" : "FANZA作品"}</span>}
          </div>
        </div>
        {showSourceLabel && <p className="px-1 text-[11px] font-black text-slate-600 md:hidden">{work.channel === "amateur" ? "FANZA素人" : "FANZA作品"}</p>}
        <PriceFields work={work} color={color} />
      </div>
      <div className="px-2 pb-2 md:px-3 md:pb-3">
        <p className="mb-1 text-[11px] font-bold text-slate-600 md:mb-2 md:text-[13px]">{work.badge}</p>
        <div className="rounded-lg border border-slate-100 bg-slate-50 px-2 py-1">
          <MiniPriceHistoryChart points={work.priceHistory} windowStartAt={work.priceWindowStartAt} windowEndAt={work.priceWindowEndAt} lowPrice={work.low90Price} currentPrice={work.currentPrice} variant={featured ? "main" : "compact"} />
        </div>
      </div>
    </>
  );
  if (work.channel === "fanza" && work.id != null) {
    return (
      <TrackedWorkLink href={work.href} workId={work.id} title={work.title} itemListName={itemListName} index={index} className={cardClass}>
        {body}
      </TrackedWorkLink>
    );
  }
  return <Link href={work.href} className={cardClass}>{body}</Link>;
}

function InsightRow({ eyebrow, title, links, works, kind, showSourceLabel }: { eyebrow: string; title: string; links: MoreLink[]; works: SignalWork[]; kind: "lowest" | "drops" | "buy"; showSourceLabel: boolean }) {
  if (!works.length) return null;
  const color = kind === "lowest" ? "green" : "blue";
  const visibleWorks = works.slice(0, kind === "buy" ? 3 : 5);
  return (
    <section>
      <HomeSectionHeader eyebrow={eyebrow} title={title} actions={links} hideMoreOnMobile nowrapSuffix={kind === "buy" ? "ランキング" : undefined} />
      {kind === "buy" ? (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-1 md:gap-5 lg:grid-cols-3">
          {visibleWorks.map((work, index) => <SignalCard key={work.key} work={work} color="pink" itemListName="buy_timing" index={index + 1} rank={index + 1} showSourceLabel={showSourceLabel} />)}
          {links.length > 0 && <MoreCard links={links} spanFullRow={visibleWorks.length % 2 === 0} />}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-2 md:gap-4 xl:grid-cols-5">
          {visibleWorks.map((work, index) => <div key={work.key} className={index === 4 ? "md:max-xl:hidden" : "min-w-0"}><SignalCard work={work} color={color} itemListName={kind === "lowest" ? "record_low" : "price_drop"} index={index + 1} showSourceLabel={showSourceLabel} /></div>)}
          {links.length > 0 && <MoreCard links={links} spanFullRow={visibleWorks.length % 2 === 0} />}
        </div>
      )}
    </section>
  );
}

export default function PriceInsightTabSections({ regularCandidates, regularRows, amateurCards }: { regularCandidates: HomePriceInsightWork[]; regularRows: { lowestUpdates: HomePriceInsightWork[]; priceDrops: HomePriceInsightWork[]; buyTiming: HomePriceInsightWork[] }; amateurCards: FanzaAmateurHomeCard[] }) {
  const { filter } = useHomeCatalogFilter();
  const candidates = uniqueWorks(filter === "amateur" ? [] : regularCandidates, filter === "fanza" ? [] : amateurCards);
  const rows = filter === "fanza"
    ? {
        lowestUpdates: regularRows.lowestUpdates.map(mapRegular),
        priceDrops: regularRows.priceDrops.map(mapRegular),
        buyTiming: regularRows.buyTiming.map(mapRegular),
      }
    : selectRows(candidates);
  const moreLinks = (regularHref: string, amateurHref?: string): MoreLink[] => {
    if (filter === "all") {
      return amateurHref
        ? [{ href: regularHref, label: "FANZA作品で見る" }, { href: amateurHref, label: "素人作品で見る" }]
        : [{ href: regularHref, label: "FANZA作品で見る" }];
    }
    return filter === "fanza" ? [{ href: regularHref, label: "もっと見る" }] : [];
  };
  return (
    <div className="space-y-16">
      <InsightRow eyebrow="LOWEST UPDATE" title="過去最安値タイ・更新" links={moreLinks("/deals/lowest-price")} works={rows.lowestUpdates} kind="lowest" showSourceLabel={filter === "all"} />
      <InsightRow eyebrow="PRICE DROP" title="価格急落" links={moreLinks("/sale", "/amateur/sale")} works={rows.priceDrops} kind="drops" showSourceLabel={filter === "all"} />
      <InsightRow eyebrow="BUY TIMING" title="今日の買い時ランキング" links={moreLinks("/price-insights")} works={rows.buyTiming} kind="buy" showSourceLabel={filter === "all"} />
    </div>
  );
}
