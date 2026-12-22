import { mkdir, readFile, writeFile } from "node:fs/promises";
import dotenv from "dotenv";
import { createClient } from "@supabase/supabase-js";

dotenv.config({ path: ".env.local", quiet: true });
const base = "C:\\Users\\DELL\\hp-final-2026-12-22\\qa-captures";
const captureData = JSON.parse(await readFile(`${base}\\verified-audit-data.json`, "utf8"));
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const requireQuery = ({ data, count, error }, label) => {
  if (error) throw new Error(`${label}: ${error.message}`);
  return { data, count };
};
const saleCountResult = requireQuery(await db.from("works").select("id", { count: "exact", head: true }).gt("sale_price", 0).gt("discount_rate", 0), "sale count");
const campaignCountResult = requireQuery(await db.from("works").select("id", { count: "exact", head: true })
  .eq("is_on_sale", true).eq("discount_rate", 50)
  .gt("sale_end_at", "2026-12-21T01:10:00Z").lte("sale_end_at", "2026-12-23T00:59:00Z")
  .not("sale_price", "is", null).gt("sale_price", 0)
  .not("image_url", "is", null).neq("image_url", "")
  .not("affiliate_url", "is", null).neq("affiliate_url", ""), "year-end campaign count");

const page = (name) => captureData.results.find((result) => result.page === name && result.width === 1440);
const routeIds = (result) => result.articles.map((article) => article.hrefs
  .map((href) => href.match(/\/works\/(\d+)/)?.[1]).find(Boolean)).filter(Boolean).map(Number);
const ids = [...new Set([471273, ...routeIds(page("sale")).slice(0, 5), ...routeIds(page("sale-year-end-2026")).slice(0, 5)])];
const sampledWorks = requireQuery(await db.from("works")
  .select("id,product_id,title,price,sale_price,discount_rate,lowest_price,sale_end_at,is_on_sale")
  .in("id", ids), "sample work rows").data ?? [];
const worksById = new Map(sampledWorks.map((work) => [work.id, work]));
const now = Date.now();
const productIds = [...new Set(sampledWorks.map((work) => work.product_id).filter(Boolean))];
const offerRows = requireQuery(await db.from("work_prices")
  .select("product_id,display_name,period,normal_price,sale_price").in("product_id", productIds), "sample current offers").data ?? [];
const historyRows = requireQuery(await db.from("price_history")
  .select("product_id,changed_at,display_name,period,normal_price,sale_price")
  .in("product_id", productIds).gte("changed_at", new Date(now - 90 * 24 * 60 * 60 * 1000).toISOString()), "sample price history").data ?? [];
const normalizedName = (value) => String(value ?? "").replace(/\s+/g, "").trim();
const displayedLowestChecks = [];
const uiSamples = [];
const affiliateDestinationChecks = [];
for (const [pageName, offset, groupSize] of [["sale", 3, 3], ["sale-year-end-2026", 0, 5]]) {
  const result = page(pageName);
  const cardIds = routeIds(result).slice(0, 5);
  const tokens = result.currencyTokens;
  cardIds.forEach((id, index) => {
    const work = worksById.get(id);
    const tokenIndex = offset + index * groupSize;
    const regular = Number(tokens[tokenIndex]?.replace(/[^\d]/g, ""));
    const displayed = Number(tokens[tokenIndex + 1]?.replace(/[^\d]/g, ""));
    const displayedLow = Number(tokens[tokenIndex + 2]?.replace(/[^\d]/g, ""));
    if (!work) return uiSamples.push({ page: pageName, id, status: "DB row unavailable" });
    const article = result.articles[index];
    const affiliateHref = article?.hrefs.find((href) => /^https:\/\/al\.(?:dmm|fanza)\.co\.jp/i.test(href));
    let linkedProductId = null;
    try {
      const landing = new URL(affiliateHref).searchParams.get("lurl");
      if (landing) linkedProductId = new URL(landing).searchParams.get("id");
    } catch { /* Keep a missing or malformed destination explicitly unavailable. */ }
    affiliateDestinationChecks.push({ page: pageName, workId: id, dbProductId: work.product_id,
      linkedProductId, destinationMatches: linkedProductId?.toLowerCase() === work.product_id.toLowerCase(),
      affiliateId: affiliateHref ? new URL(affiliateHref).searchParams.get("af_id") : null });
    const saleIsActive = work.sale_price != null && Number(work.sale_price) > 0 && Number(work.sale_price) < Number(work.price)
      && (!work.sale_end_at || (Date.parse(work.sale_end_at) > now));
    const expectedCurrent = saleIsActive ? Number(work.sale_price) : Number(work.price);
    const matches = offerRows.filter((offer) => offer.product_id === work.product_id
      && Number(offer.normal_price) === Number(work.price)
      && (saleIsActive ? Number(offer.sale_price) === Number(work.sale_price) : true));
    let historyLow = null;
    let matchingSeries = null;
    if (matches.length === 1) {
      matchingSeries = matches[0];
      const seriesHistory = historyRows.filter((row) => row.product_id === work.product_id
        && normalizedName(row.display_name) === normalizedName(matchingSeries.display_name)
        && (row.period ?? null) === (matchingSeries.period ?? null))
        .map((row) => Number(row.sale_price) > 0 ? Number(row.sale_price) : Number(row.normal_price))
        .filter((price) => Number.isFinite(price) && price > 0);
      if (seriesHistory.length) historyLow = Math.min(...seriesHistory, expectedCurrent);
    }
    uiSamples.push({
      page: pageName, id, title: work.title, displayedRegularPrice: regular, dbRegularPrice: Number(work.price),
      displayedCurrentPrice: displayed, dbCurrentPrice: expectedCurrent,
      regularPriceMatches: regular === Number(work.price), currentPriceMatches: displayed === expectedCurrent,
      salePrice: work.sale_price, saleEndAt: work.sale_end_at,
    });
    displayedLowestChecks.push({ page: pageName, id, title: work.title, displayedRecordedLow: displayedLow,
      dbRecordedLowForMatchingOffer: historyLow, matchingOfferCount: matches.length,
      seriesDisplayName: matchingSeries?.display_name ?? null, seriesPeriod: matchingSeries?.period ?? null,
      recordedLowMatches: historyLow != null ? displayedLow === historyLow : null });
  });
}
const yearEndText = page("sale-year-end-2026").bodyText;
const displayedCampaignCount = Number(yearEndText.match(/対象件数\s*([\d,]+)作品/)?.[1]?.replaceAll(",", "") ?? NaN);
const salePagination = page("sale").bodyText.match(/\b1\s*\/\s*([\d,]+)\b/);
const displayedSalePages = Number(salePagination?.[1]?.replaceAll(",", "") ?? NaN);
const expectedSalePages = Math.max(1, Math.ceil((saleCountResult.count ?? 0) / 24));
const visibleAffiliateIds = [...new Set(captureData.results.flatMap((result) => result.affiliateLinks)
  .map((link) => { try { return new URL(link.href).searchParams.get("af_id"); } catch { return null; } }).filter(Boolean))];
const result = {
  checkedAt: new Date().toISOString(),
  databaseReadsOnly: true,
  sale: { databaseCount: saleCountResult.count, displayedPageCount: displayedSalePages, pageSize: 24, expectedPageCount: expectedSalePages, paginationMatches: displayedSalePages === expectedSalePages },
  yearEndCampaign: { databaseCount: campaignCountResult.count, displayedCount: displayedCampaignCount, countMatches: campaignCountResult.count === displayedCampaignCount },
  samplePriceChecks: uiSamples,
  samplePriceMatchCount: uiSamples.filter((item) => item.regularPriceMatches && item.currentPriceMatches).length,
  samplePriceMismatchCount: uiSamples.filter((item) => item.regularPriceMatches === false || item.currentPriceMatches === false).length,
  sampleLowestPriceChecks: displayedLowestChecks,
  lowestPriceMatchCount: displayedLowestChecks.filter((item) => item.recordedLowMatches === true).length,
  lowestPriceMismatchCount: displayedLowestChecks.filter((item) => item.recordedLowMatches === false).length,
  lowestPriceUnavailableCount: displayedLowestChecks.filter((item) => item.recordedLowMatches == null).length,
  affiliateDestinationChecks,
  affiliateDestinationMatchCount: affiliateDestinationChecks.filter((item) => item.destinationMatches).length,
  affiliateDestinationMismatchCount: affiliateDestinationChecks.filter((item) => item.destinationMatches === false).length,
  affiliateIdsFound: visibleAffiliateIds,
  affiliateIdMismatchCount: captureData.results.flatMap((result) => result.affiliateLinks)
    .filter((link) => { try { const id = new URL(link.href).searchParams.get("af_id"); return id != null && !/-026$/.test(id); } catch { return false; } }).length,
  selectedWorks: sampledWorks,
};
await writeFile(`${base}\\data-reconciliation.json`, `${JSON.stringify(result, null, 2)}\n`, "utf8");
console.log(JSON.stringify({
  saleCount: result.sale,
  yearEndCampaign: result.yearEndCampaign,
  samplePriceMatchCount: result.samplePriceMatchCount,
  samplePriceMismatchCount: result.samplePriceMismatchCount,
  lowestPriceMatchCount: result.lowestPriceMatchCount,
  lowestPriceMismatchCount: result.lowestPriceMismatchCount,
  lowestPriceUnavailableCount: result.lowestPriceUnavailableCount,
  affiliateDestinationMatchCount: result.affiliateDestinationMatchCount,
  affiliateDestinationMismatchCount: result.affiliateDestinationMismatchCount,
  affiliateIdsFound: result.affiliateIdsFound,
  affiliateIdMismatchCount: result.affiliateIdMismatchCount,
  ids,
}, null, 2));
