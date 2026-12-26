import type { FanzaAmateurHomeCard } from "@/lib/dmm/fanzaAmateurCatalog";
import type { HomePriceInsightWork } from "@/lib/getHomePriceInsights";

type Candidate = {
  key: string;
  channel: "fanza" | "amateur";
  id?: number;
  contentId?: string;
  currentPrice: number;
  low90Price: number;
  previousPrice: number | null;
  dropAmount: number;
  dropRate: number;
  buyScore: number;
};

function scoreBuyTiming(currentPrice: number, previousPrice: number | null, low90Price: number, dropRate: number, discountRate: number) {
  let score = 50;
  if (previousPrice && previousPrice > currentPrice) score += Math.min(24, Math.round(dropRate * 0.6));
  if (low90Price > 0) score += currentPrice <= low90Price ? 18 : Math.max(0, 14 - Math.round(((currentPrice - low90Price) / low90Price) * 100));
  score += Math.min(14, Math.round(discountRate / 5));
  if (currentPrice <= low90Price) score += 12;
  return Math.max(0, Math.min(100, score));
}

function parsePrice(value: string | number | null | undefined) {
  if (typeof value === "number" && Number.isFinite(value) && value > 0) return value;
  return Number(String(value ?? "").match(/[0-9]+/)?.[0] ?? 0);
}

function mapAmateur(card: FanzaAmateurHomeCard): Candidate | null {
  const item = card.item;
  const currentPrice = item.currentPrice;
  const observed = card.priceHistory.filter((point) => !point.isCurrent && point.price > 0).slice().sort((a, b) => a.changedAt.localeCompare(b.changedAt));
  if (currentPrice == null || currentPrice <= 0 || observed.length === 0) return null;
  const previousPrice = [...observed].reverse().find((point) => point.price !== currentPrice)?.price ?? observed.at(-1)?.price ?? null;
  const historicalLow = Math.min(...observed.map((point) => point.price));
  const low90Price = Math.min(currentPrice, historicalLow);
  const dropAmount = previousPrice != null && previousPrice > currentPrice ? previousPrice - currentPrice : 0;
  const dropRate = dropAmount > 0 && previousPrice ? Math.round((dropAmount / previousPrice) * 100) : 0;
  const normalPrice = parsePrice(item.prices?.list_price) || currentPrice;
  const discountRate = normalPrice > currentPrice ? Math.round((1 - currentPrice / normalPrice) * 100) : 0;
  return { key: `amateur:${item.content_id}`, channel: "amateur", contentId: item.content_id, currentPrice, low90Price, previousPrice, dropAmount, dropRate, buyScore: scoreBuyTiming(currentPrice, previousPrice, low90Price, dropRate, discountRate) };
}

function compareStable(a: Candidate, b: Candidate) {
  if (a.channel !== b.channel) return a.channel === "fanza" ? -1 : 1;
  return a.channel === "fanza" ? (a.id ?? 0) - (b.id ?? 0) : (a.contentId ?? "").localeCompare(b.contentId ?? "");
}

function ensureAmateur(selected: Candidate[], ranked: Candidate[], reserved: Set<string>, limit: number, compare: (a: Candidate, b: Candidate) => number, visibleLimit = limit) {
  const visibleCount = Math.min(visibleLimit, limit);
  const visibleAmateurIndex = selected.slice(0, visibleCount).findIndex((work) => work.channel === "amateur");
  if (visibleAmateurIndex >= 0) return selected;
  const selectedAmateurIndex = selected.findIndex((work) => work.channel === "amateur");
  if (selectedAmateurIndex >= visibleCount) {
    const next = [...selected];
    [next[visibleCount - 1], next[selectedAmateurIndex]] = [next[selectedAmateurIndex], next[visibleCount - 1]];
    return next;
  }
  const amateur = ranked.find((work) => work.channel === "amateur" && !reserved.has(work.key));
  if (!amateur) return selected;
  if (selected.length < visibleCount) return [...selected, amateur].sort(compare);
  return [...selected.slice(0, visibleCount - 1), amateur, ...selected.slice(visibleCount - 1, limit - 1)];
}

export function getHomeAmateurPriceInsightContentIds(regular: HomePriceInsightWork[], amateurCards: FanzaAmateurHomeCard[]) {
  const candidates: Candidate[] = regular.map((work) => ({ key: `fanza:${work.id}`, channel: "fanza", id: work.id, currentPrice: work.currentPrice, low90Price: work.low90Price, previousPrice: work.previousPrice, dropAmount: work.dropAmount, dropRate: work.dropRate, buyScore: work.buyScore }));
  for (const card of amateurCards) {
    const candidate = mapAmateur(card);
    if (candidate && !candidates.some((work) => work.key === candidate.key)) candidates.push(candidate);
  }
  const compareBuyTiming = (a: Candidate, b: Candidate) => b.buyScore - a.buyScore || compareStable(a, b);
  const rankedBuyTiming = [...candidates].sort(compareBuyTiming);
  const buyTiming = ensureAmateur(rankedBuyTiming.slice(0, 3), rankedBuyTiming, new Set(), 3, compareBuyTiming);
  const reserved = new Set(buyTiming.map((work) => work.key));
  const comparePriceDrops = (a: Candidate, b: Candidate) => b.dropRate - a.dropRate || b.dropAmount - a.dropAmount || compareStable(a, b);
  const rankedPriceDrops = candidates.filter((work) => work.dropAmount > 0).sort(comparePriceDrops);
  const priceDrops = ensureAmateur(rankedPriceDrops.filter((work) => !reserved.has(work.key)).slice(0, 5), rankedPriceDrops, reserved, 5, comparePriceDrops, 4);
  for (const work of priceDrops) reserved.add(work.key);
  const compareLowest = (a: Candidate, b: Candidate) => b.buyScore - a.buyScore || compareStable(a, b);
  const rankedLowest = candidates.filter((work) => work.currentPrice <= work.low90Price).sort(compareLowest);
  const lowest = ensureAmateur(rankedLowest.filter((work) => !reserved.has(work.key)).slice(0, 5), rankedLowest, reserved, 5, compareLowest, 4);
  return [...new Set([...buyTiming, ...priceDrops, ...lowest].flatMap((work) => work.channel === "amateur" && work.contentId ? [work.contentId] : []))];
}
