import { config as loadEnv } from "dotenv";
import { createClient } from "@supabase/supabase-js";
import { chromium } from "playwright-core";
import { resolve } from "node:path";
import { extractLumpPaymentTerms } from "./myfansPlanComposition.mjs";

loadEnv({ path: resolve(process.cwd(), ".env.local"), quiet: true });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
if (!supabaseUrl || !serviceRoleKey) {
  throw new Error("NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY が未設定です。");
}

const db = createClient(supabaseUrl, serviceRoleKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const configuredSnapshotDate = process.env.MYFANS_SNAPSHOT_DATE?.trim();
if (configuredSnapshotDate && !/^\d{4}-\d{2}-\d{2}$/.test(configuredSnapshotDate)) {
  throw new Error("MYFANS_SNAPSHOT_DATE must use YYYY-MM-DD format.");
}
const snapshotDate = configuredSnapshotDate || new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Tokyo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
}).format(new Date());
const observedAt = new Date().toISOString();
const configuredScrollRounds = Number(process.env.MYFANS_MAX_SCROLL_ROUNDS);
const MAX_SCROLL_ROUNDS = Number.isInteger(configuredScrollRounds) && configuredScrollRounds > 0 && configuredScrollRounds <= 100
  ? configuredScrollRounds
  : 100;
const STABLE_ROUNDS_TO_STOP = 4;

function handleFromCreatorUrl(value) {
  try {
    const url = new URL(value);
    const parts = url.pathname.split("/").filter(Boolean);
    return parts.at(-1) ?? "";
  } catch {
    return "";
  }
}

function parseExactCount(text) {
  const normalized = String(text ?? "").replaceAll(",", "").trim();
  if (!/^\d+$/.test(normalized)) return null;
  const value = Number(normalized);
  return Number.isSafeInteger(value) ? value : null;
}

function parseDisplayedCount(value) {
  const display = String(value ?? "").replace(/,/g, "").trim();
  const match = display.match(/^(\d+(?:\.\d+)?)\s*([KkMm])?$/);
  if (!match) return null;
  const multiplier = /k/i.test(match[2] ?? "") ? 1_000 : /m/i.test(match[2] ?? "") ? 1_000_000 : 1;
  const count = Number(match[1]) * multiplier;
  return Number.isSafeInteger(Math.round(count)) ? Math.round(count) : null;
}

function metricNearLabel(text, labelPatterns) {
  const lines = String(text ?? "").split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const valuePattern = /^[\d,.]+\s*[KkMm]?$/;
  for (const label of labelPatterns) {
    const labelRe = new RegExp(label, "i");
    for (let index = 0; index < lines.length; index += 1) {
      if (!labelRe.test(lines[index])) continue;
      const candidates = [lines[index].match(/[\d,.]+\s*[KkMm]?/)?.[0], lines[index - 1], lines[index + 1]];
      for (const candidate of candidates) {
        const display = String(candidate ?? "").trim();
        if (valuePattern.test(display)) return { value: parseDisplayedCount(display), display };
      }
    }
  }
  return null;
}

async function extractProfileMetrics(page, profileText) {
  const followers = metricNearLabel(profileText, ["フォロワー", "followers?"]);
  const likes = metricNearLabel(profileText, ["いいね", "likes?"]);
  const posts = metricNearLabel(profileText, ["投稿", "posts?"]);
  const videoPosts = metricNearLabel(profileText, ["動画"]);
  const imagePosts = metricNearLabel(profileText, ["画像", "写真"]);
  const textPosts = metricNearLabel(profileText, ["テキスト", "文章"]);
  let singleSales = metricNearLabel(profileText, ["単品販売"]);
  const lines = String(profileText ?? "").split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  let breakdown = { video: videoPosts?.value ?? null, image: imagePosts?.value ?? null, text: textPosts?.value ?? null };
  const saleTabIndex = lines.findIndex((line) => line === "単品販売");
  if (!singleSales && saleTabIndex >= 0) {
    const countIndex = lines.findIndex((line, index) => index > saleTabIndex && index <= saleTabIndex + 12 && /^\d[\d,]*$/.test(line) && lines[index + 1] === "件");
    if (countIndex >= 0) singleSales = { value: parseDisplayedCount(lines[countIndex]), display: lines[countIndex] };
  }
  if (saleTabIndex >= 0) {
    const saleCountIndex = lines.findIndex((line, index) => index > saleTabIndex && index <= saleTabIndex + 5 && /^\d[\d,]*$/.test(line) && lines[index + 1] === "件");
    if (saleCountIndex >= 0) {
      const counts = lines.slice(saleCountIndex + 2, saleCountIndex + 5).map((line) => /^\d[\d,]*$/.test(line) ? Number(line.replaceAll(",", "")) : null);
      if (counts.length === 3 && counts.every((count) => count !== null)) breakdown = { video: counts[0], image: counts[1], text: counts[2] };
    }
  }
  const cards = await page.locator("button,article,[role='button']").evaluateAll((nodes) => nodes.map((node, index) => ({
    key: node.getAttribute("data-testid") || node.id || String(index),
    text: (node.innerText ?? "").replace(/\s+/g, " ").trim(),
  })).filter((entry) => entry.text && entry.text.length < 1_500 && /プラン/.test(entry.text) && /[¥￥]/.test(entry.text)));
  const planCards = [...new Map(cards.map((entry) => [entry.text, entry])).values()];
  const planComposition = planCards.map(({ text }) => {
    const price = text.match(/[¥￥]\s*[\d,]+(?:\s*~)?(?:\s*\/\s*(?:月|ヶ月))?/);
    const included = text.match(/(?:収録|投稿|作品)\s*([\d,]+)\s*件|([\d,]+)\s*件/);
    return {
      name: text.split(/[¥￥\n]/)[0].trim().slice(0, 120),
      displayed_price: price?.[0] ?? null,
      included_count: included ? Number((included[1] ?? included[2]).replaceAll(",", "")) : null,
      ...extractLumpPaymentTerms(text),
      display_text: text.slice(0, 500),
    };
  });
  const notes = {};
  for (const [key, metric, label] of [
    ["followers", followers, "フォロワー数"], ["likes", likes, "いいね総数"],
    ["post_count", posts, "総投稿数"], ["video_posts", breakdown.video === null ? videoPosts : { value: breakdown.video }, "動画投稿数"],
    ["image_posts", breakdown.image === null ? imagePosts : { value: breakdown.image }, "画像投稿数"],
    ["text_posts", breakdown.text === null ? textPosts : { value: breakdown.text }, "テキスト投稿数"],
    ["single_sale_count", singleSales, "単品販売件数"],
  ]) {
    if (!metric) notes[key] = `${label}の表示を確認できない`;
    else if (metric.value === null) notes[key] = `表示値を数値化できない: ${metric.display}`;
  }
  if (!planComposition.length) notes.plans = "公開プロフィールからプランカードを特定できない";
  return {
    follower_count: followers?.value ?? null,
    post_count: posts?.value ?? null,
    plan_composition: {
      plans: planComposition,
      likes_count: likes?.value ?? null,
      likes_display: likes?.display ?? null,
      follower_display: followers?.display ?? null,
      post_breakdown: breakdown,
      post_breakdown_display: {
        video: breakdown.video === null ? videoPosts?.display ?? null : String(breakdown.video),
        image: breakdown.image === null ? imagePosts?.display ?? null : String(breakdown.image),
        text: breakdown.text === null ? textPosts?.display ?? null : String(breakdown.text),
      },
      single_sale_count: singleSales?.value ?? null,
      capture_notes: notes,
    },
    capture_status: Object.keys(notes).length ? "partial" : "success",
    _profile_metrics: { followers, likes, posts, breakdown, singleSales, planComposition, notes },
  };
}
function readExplicitMetric(records, keywords) {
  for (const record of records) {
    const label = `${record.ariaLabel ?? ""} ${record.title ?? ""} ${record.testId ?? ""} ${record.iconClass ?? ""} ${record.iconName ?? ""}`;
    if (!keywords.some((keyword) => keyword.test(label))) continue;
    const countText = record.text.match(/(?:^|\s)([\d,.]+\s*[KkＭｍ]?)(?:\s|$)/)?.[1];
    if (!countText) continue;
    const exact = parseExactCount(countText.replace(/\s/g, ""));
    if (exact !== null) return { value: exact, display: countText };
    return { value: null, display: countText };
  }
  return null;
}

function readableError(error) {
  if (error instanceof Error && error.message) return error.message;
  if (error && typeof error === "object") {
    const parts = [error.message, error.details, error.hint, error.code]
      .filter((value) => typeof value === "string" && value.trim());
    if (parts.length) return parts.join(" | ");
    try { return JSON.stringify(error); } catch { /* fall through */ }
  }
  return String(error ?? "Unknown error");
}

function extractPricesInContext(text, contextPattern, radius = 160) {
  const source = String(text ?? "");
  return [...source.matchAll(/(?:¥|￥)\s*([\d,]+)/g)]
    .filter((match) => !contextPattern.test(source.slice(Math.max(0, match.index - radius), match.index + match[0].length + radius)))
    .map((match) => Number(match[1].replaceAll(",", "")));
}

function extractPlanPrices(text) {
  return extractPricesInContext(text, /プラン|加入|月額|\/\s*月|毎月|monthly|subscribe/i);
}

function extractDetailSingleSalePrices(text) {
  const source = String(text ?? "");
  const planContext = /プラン|加入|月額|\/\s*月|毎月|monthly|subscribe/i;
  const purchaseContext = /単品|購入|買い切り|作品価格|販売価格|purchase|buy\s*now/i;
  return [...source.matchAll(/(?:¥|￥)\s*([\d,]+)/g)]
    .filter((match) => {
      const context = source.slice(Math.max(0, match.index - 180), match.index + match[0].length + 180);
      return !planContext.test(context) && purchaseContext.test(context);
    })
    .map((match) => Number(match[1].replaceAll(",", "")));
}

function extractCardSingleSalePrices(text) {
  return extractPricesInContext(text, /プラン|加入|月額|\/\s*月|毎月|monthly|subscribe/i, 80);
}

function extractPriceAfterLabel(text, label, beforeNextLabel = null) {
  const start = text.indexOf(label);
  if (start < 0) return null;
  const end = beforeNextLabel ? text.indexOf(beforeNextLabel, start + label.length) : -1;
  const segment = text.slice(start, end < 0 ? start + 500 : end);
  const match = segment.match(/(?:¥|￥)\s*([\d,]+)/);
  return match ? Number(match[1].replaceAll(",", "")) : null;
}

function parseDetailPrices(detailText) {
  const normalized = String(detailText ?? "").replace(/\s+/g, " ").trim();
  const singlePrice = extractPriceAfterLabel(normalized, "単品販売", "プラン加入で");
  const planMemberPrice = extractPriceAfterLabel(normalized, "プラン加入で");
  if (singlePrice !== null) return { kind: "video", singlePrice, planMemberPrice, reason: null };

  const photoLabel = "ボカシなしの写真はこちらから";
  const photoPrice = extractPriceAfterLabel(normalized, photoLabel);
  if (photoPrice !== null) return { kind: "photo", singlePrice: photoPrice, planMemberPrice: null, reason: null };

  const hasPlanOnlyContext = /この投稿を含むプラン|プラン限定|加入者限定/.test(normalized);
  if (hasPlanOnlyContext && !normalized.includes("単品販売")) {
    return { kind: "plan_only", singlePrice: null, planMemberPrice: null, reason: "single_sale_tab_absent" };
  }
  return { kind: "unknown", singlePrice: null, planMemberPrice: null, reason: "display_missing" };
}

function extractFields(item, detailText = "", planPrices = []) {
  const notes = {};
  const cardText = item.displayText ?? "";
  const text = `${cardText} ${detailText}`.replace(/\s+/g, " ").trim();
  const cardPrices = extractCardSingleSalePrices(cardText);
  const detailPrices = extractDetailSingleSalePrices(detailText);
  const explicitFree = /無料|free\s*(?:post|content)?/i.test(text);
  const explicitPlanOnly = /プラン(?:限定|加入者のみ)|加入者限定|plan\s*(?:only|exclusive)/i.test(text);
  const explicitlyUnavailable = /販売終了|販売停止|購入できません/.test(text);
  const productStatus = explicitFree ? "free" : explicitPlanOnly ? "plan_only" : explicitlyUnavailable ? "not_for_sale" : "single_sale";
  const labeledRegular = `${cardText}\n${detailText}`.match(/(?:通常価格|定価|割引前|セール前)\s*(?:[:：]?\s*)(?:¥|￥)\s*([\d,]+)/);
  const regularPrice = labeledRegular ? Number(labeledRegular[1].replaceAll(",", "")) : null;
  const candidates = cardPrices.length ? cardPrices : detailPrices;
  const nonRegularPrices = candidates.filter((value) => value !== regularPrice);
  const planPriceOnly = nonRegularPrices.length > 0 && nonRegularPrices.every((value) => planPrices.includes(value));
  const price = planPriceOnly ? null : nonRegularPrices[0] ?? null;
  let priceReason = null;
  if (item.priceCaptureReason) priceReason = item.priceCaptureReason;
  else if (explicitlyUnavailable) priceReason = "single_sale_unavailable";
  else if (productStatus !== "single_sale") priceReason = productStatus;
  else if (planPriceOnly) priceReason = "plan_price_only";
  else if (price === null) priceReason = item.detailFetchFailed ? "fetch_failed" : "display_missing";
  if (productStatus === "single_sale" && price === null && item.priceCaptureReason !== "daily_price_scope_excluded") notes.price = "単品販売一覧にあるが作品価格を取得できない";

  const saleText = text;
  let isOnSale = null;
  if (/セール中|sale\s*開催中|sale\s*price/i.test(saleText)) isOnSale = true;
  else if (/セール対象外|セールではありません|通常価格/i.test(saleText)) isOnSale = false;
  else if (productStatus === "single_sale") notes.is_on_sale = "公開表示にセール状態を明示する文言が見当たらない";
  const discountMatch = text.match(/(?:[（(]\s*)?([0-9]{1,2})\s*%\s*(?:OFF|割引)?/i);
  const discountPercent = discountMatch
    ? Number(discountMatch[1])
    : regularPrice !== null && price !== null && regularPrice > 0 && price < regularPrice
      ? Math.round((1 - price / regularPrice) * 100)
      : null;
  const endMatch = text.match(/(?:終了|まで|end(?:s)?|until)\s*[:：]?\s*(20\d{2})[年\-/.]\s*(\d{1,2})[月\-/.]\s*(\d{1,2})日?/i);
  const saleEndDate = endMatch ? `${endMatch[1]}-${endMatch[2].padStart(2, "0")}-${endMatch[3].padStart(2, "0")}` : null;
  if (productStatus !== "single_sale") delete notes.is_on_sale;

  const views = readExplicitMetric(item.metricNodes ?? [], [/閲覧|再生|views?/i]);
  const likes = readExplicitMetric(item.metricNodes ?? [], [/いいね|likes?|heart/i]);
  const saves = readExplicitMetric(item.metricNodes ?? [], [/保存|ブックマーク|saves?/i]);
  if (!views) notes.view_count = "公開カードに閲覧数のラベルと値の組が確認できない";
  else if (views.value === null) notes.view_count = `丸め表示のため整数化しない: ${views.display}`;
  if (!likes) notes.likes_count = "公開カードにいいね数のラベルと値の組が確認できない";
  else if (likes.value === null) notes.likes_count = `丸め表示のため整数化しない: ${likes.display}`;
  if (!saves) notes.saves_count = "公開ページに保存数が表示されていない";
  else if (saves.value === null) notes.saves_count = `丸め表示のため整数化しない: ${saves.display}`;

  return {
    price,
    regular_price: regularPrice,
    discount_percent: discountPercent,
    sale_end_date: saleEndDate,
    product_status: productStatus,
    price_capture_reason: priceReason,
    is_on_sale: isOnSale,
    view_count: views?.value ?? null,
    likes_count: likes?.value ?? null,
    saves_count: saves?.value ?? null,
    field_notes: notes,
    capture_status: Object.keys(notes).length === 0 ? "success" : "partial",
  };
}

async function passAgeGate(page, { primaryTimeout = 10_000, secondaryTimeout = 8_000 } = {}) {
  // Age/category gates can appear on every navigation, including individual
  // work pages. Check repeatedly instead of assuming the browser session has
  // already dismissed them.
  const yesButton = page.getByRole("button", { name: "はい", exact: true });
  await yesButton.waitFor({ state: "visible", timeout: primaryTimeout }).catch(() => {});
  if (await yesButton.isVisible().catch(() => false)) {
    await yesButton.click({ timeout: 10_000 });
    await yesButton.waitFor({ state: "hidden", timeout: 10_000 }).catch(() => {});
  }

  const ageChoiceDialog = page.locator(".MuiDialog-root");
  await ageChoiceDialog.waitFor({ state: "hidden", timeout: 4_000 }).catch(() => {});
  const ageGateOverlay = page.locator("div.fixed.inset-0.z-50.bg-white").filter({
    hasText: /18歳未満|18歳以上|あなたが見たい投稿|一般アダルト/,
  });
  await ageGateOverlay.waitFor({ state: "hidden", timeout: 4_000 }).catch(() => {});

  const adultCategory = page.getByText("一般アダルト", { exact: true }).first();
  await adultCategory.waitFor({ state: "visible", timeout: secondaryTimeout }).catch(() => {});
  if (await adultCategory.isVisible().catch(() => false)) {
    await adultCategory.click({ timeout: 10_000 });
    const applyButton = page.getByRole("button", { name: "反映する", exact: true });
    await applyButton.waitFor({ state: "visible", timeout: 5_000 });
    await applyButton.click({ timeout: 10_000 });
    await adultCategory.waitFor({ state: "hidden", timeout: 10_000 }).catch(() => {});
    await ageChoiceDialog.waitFor({ state: "hidden", timeout: 4_000 }).catch(() => {});
    await ageGateOverlay.waitFor({ state: "hidden", timeout: 4_000 }).catch(() => {});
  }

  // A late-rendered age overlay can appear after domcontentloaded.
  await yesButton.waitFor({ state: "visible", timeout: 700 }).catch(() => {});
  if (await yesButton.isVisible().catch(() => false)) {
    await yesButton.click({ timeout: 10_000 });
    await yesButton.waitFor({ state: "hidden", timeout: 10_000 }).catch(() => {});
  }
  await ageChoiceDialog.waitFor({ state: "hidden", timeout: 4_000 }).catch(() => {});
  await ageGateOverlay.waitFor({ state: "hidden", timeout: 4_000 }).catch(() => {});
}

async function clickSingleSaleTab(page) {
  // The gate is per page/session and may render after navigation.
  await passAgeGate(page, { primaryTimeout: 1_500, secondaryTimeout: 1_000 });
  const tab = page.getByText("単品販売", { exact: true }).first();
  await tab.waitFor({ state: "visible", timeout: 15_000 });
  try {
    await tab.click({ timeout: 5_000 });
  } catch (error) {
    // Recheck gates and retry once. This avoids turning an overlay interception
    // into a creator-wide failure while retaining a visible failure reason.
    await passAgeGate(page, { primaryTimeout: 1_000, secondaryTimeout: 1_000 });
    await tab.click({ timeout: 5_000 }).catch(async () => {
      await tab.evaluate((node) => node.click());
    });
  }
  await page.waitForTimeout(400);
}

async function updateSingleSaleCount(page, profileMetrics) {
  const text = await page.locator("body").innerText().catch(() => "");
  const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const tabIndex = lines.findIndex((line) => line === "単品販売");
  const countIndex = tabIndex < 0 ? -1 : lines.findIndex((line, index) =>
    index > tabIndex && index <= tabIndex + 12 && /^\d[\d,]*$/.test(line) && lines[index + 1] === "件");
  const count = countIndex < 0 ? null : Number(lines[countIndex].replaceAll(",", ""));
  profileMetrics.plan_composition.single_sale_count = count;
  if (count === null) profileMetrics.plan_composition.capture_notes.single_sale_count = "単品販売タブ選択後も件数を確認できない";
  else delete profileMetrics.plan_composition.capture_notes.single_sale_count;
  profileMetrics.capture_status = Object.keys(profileMetrics.plan_composition.capture_notes).length ? "partial" : "success";
  profileMetrics._profile_metrics.singleSales = count === null ? null : { value: count, display: String(count) };
}
async function collectCreator(browser, creator) {
  const handle = handleFromCreatorUrl(creator.myfans_url);
  if (!handle) throw new Error("myfans_url から公開ハンドルを取り出せません。");
  const sourceUrl = `https://myfans.jp/${encodeURIComponent(handle)}`;
  const page = await browser.newPage();
  try {
    await page.goto(sourceUrl, { waitUntil: "domcontentloaded", timeout: 60_000 });
    await passAgeGate(page);
    await page.waitForLoadState("domcontentloaded", { timeout: 15_000 }).catch(() => {});
    const profileText = await page.locator("body").innerText().catch(() => "");
    const planPrices = extractPlanPrices(profileText);
    const profileMetrics = await extractProfileMetrics(page, profileText);
    const gachaRows = await collectGacha(browser, page, creator, sourceUrl);
    const singleSaleTab = page.getByText("単品販売", { exact: true }).first();
    await singleSaleTab.waitFor({ state: "visible", timeout: 15_000 }).catch(() => {});
    if (!(await singleSaleTab.isVisible().catch(() => false))) {
      const bodyText = await page.locator("body").innerText().catch(() => "");
      throw new Error(`公開プロフィールに「単品販売」タブが表示されません。画面末尾: ${bodyText.slice(-500)}`);
    }
    await clickSingleSaleTab(page);
    await page.waitForTimeout(1_000);
    await updateSingleSaleCount(page, profileMetrics);
    if (process.env.MYFANS_PROFILE_ONLY === "1") {
      return { sourceUrl, rows: [], gachaRows, profileMetrics, planPrices, priceTargetCount: 0, priceCaptureAttempts: 0, priceCapturedWorks: 0, priceReasonCounts: {} };
    }

    let previousCount = -1;
    let stableRounds = 0;
    for (let round = 0; round < MAX_SCROLL_ROUNDS; round += 1) {
      const count = await page.locator('a[href*="/posts/"]').count();
      stableRounds = count === previousCount ? stableRounds + 1 : 0;
      if (stableRounds >= STABLE_ROUNDS_TO_STOP) break;
      previousCount = count;
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await page.waitForTimeout(600);
    }

    const items = await page.locator('a[href*="/posts/"]').evaluateAll((anchors) => {
      const seen = new Set();
      const result = [];
      for (const anchor of anchors) {
        const href = anchor.getAttribute("href");
        if (!href || seen.has(href)) continue;
        seen.add(href);
        let container = anchor.closest("article");
        if (!container) {
          let candidate = anchor.parentElement;
          for (let depth = 0; candidate && depth < 5; depth += 1, candidate = candidate.parentElement) {
            const candidateText = candidate.innerText ?? "";
            if (candidateText.length > 3_000) break;
            if (/(?:¥|￥)\s*[\d,]+|無料/.test(candidateText)) { container = candidate; break; }
          }
        }
        container ??= anchor;
        const displayText = (container.innerText ?? anchor.innerText ?? "")
          .replace(/\s+/g, " ").trim();
        const metricNodes = [...container.querySelectorAll("button,[aria-label],[title],[data-testid],svg")]
          .map((node) => {
            const isSvg = node.tagName.toLowerCase() === "svg";
            const valueNode = isSvg ? node.closest("button") ?? node.parentElement : node;
            const text = (valueNode?.innerText ?? valueNode?.textContent ?? "")
              .replace(/\s+/g, " ").trim();
            return {
              ariaLabel: node.getAttribute("aria-label") || valueNode?.getAttribute("aria-label"),
              title: node.getAttribute("title") || valueNode?.getAttribute("title"),
              testId: node.getAttribute("data-testid") || valueNode?.getAttribute("data-testid"),
              iconClass: node.getAttribute("class"),
              iconName: node.getAttribute("data-icon") || node.getAttribute("name"),
              text,
            };
          })
          .filter((node) => node.ariaLabel || node.title || node.testId || node.iconClass || node.iconName);
        const title = anchor.querySelector("img[alt]")?.getAttribute("alt")
          || anchor.getAttribute("aria-label")
          || anchor.getAttribute("title")
          || displayText.slice(0, 500);
        result.push({ href, title: title.slice(0, 500), displayText: displayText.slice(0, 1200), metricNodes });
      }
      return result;
    });

    const rows = [];
    const itemByKey = new Map();
    for (const item of items) {
      const workUrl = new URL(item.href, "https://myfans.jp").toString();
      const externalWorkKey = workUrl.match(/\/posts\/([^/?#]+)/)?.[1];
      if (!externalWorkKey) continue;
      const row = {
        snapshot_date: snapshotDate,
        creator_id: creator.id,
        external_work_key: externalWorkKey,
        title: item.title,
        work_url: workUrl,
        source_url: sourceUrl,
        observed_at: observedAt,
        ...extractFields({ ...item, priceCaptureReason: "daily_price_scope_excluded" }),
      };
      rows.push(row);
      itemByKey.set(externalWorkKey, item);
    }

    const newestKeys = new Set(rows.slice(0, 5).map((row) => row.external_work_key));
    const popularRows = rows
      .filter((row) => !newestKeys.has(row.external_work_key))
      .sort((a, b) => (b.likes_count ?? -1) - (a.likes_count ?? -1) || a.title.localeCompare(b.title, "ja"))
      .slice(0, 25);
    const priceTargetKeys = new Set([
      ...rows.slice(0, 5).map((row) => row.external_work_key),
      ...popularRows.map((row) => row.external_work_key),
    ]);
    const configuredPriceTargetLimit = Number(process.env.MYFANS_PRICE_TARGET_LIMIT);
    if (Number.isInteger(configuredPriceTargetLimit) && configuredPriceTargetLimit > 0 && configuredPriceTargetLimit < priceTargetKeys.size) {
      const limitedTargets = [...priceTargetKeys].slice(0, configuredPriceTargetLimit);
      priceTargetKeys.clear();
      limitedTargets.forEach((key) => priceTargetKeys.add(key));
    }    const priceTargetCount = priceTargetKeys.size;
    let priceCaptureAttempts = 0;
    let priceCapturedWorks = 0;
    const priceReasonCounts = {};
    for (const row of rows) {
      if (!priceTargetKeys.has(row.external_work_key)) continue;
      const item = itemByKey.get(row.external_work_key);
      if (!item || /無料/.test(item.displayText ?? "")) {
        row.product_status = "free";
        row.price_capture_reason = "free";
        continue;
      }
      priceCaptureAttempts += 1;
      let detailPage = null;
      try {
        detailPage = await browser.newPage();
        await detailPage.goto(row.work_url, { waitUntil: "domcontentloaded", timeout: 30_000 });
        await passAgeGate(detailPage, { primaryTimeout: 6_000, secondaryTimeout: 4_000 });
        await detailPage.waitForLoadState("domcontentloaded", { timeout: 8_000 }).catch(() => {});
        const singleSaleTab = detailPage.getByText("単品販売", { exact: true }).first();
        await singleSaleTab.waitFor({ state: "visible", timeout: 12_000 }).catch(() => {});
        const hasSingleSaleTab = await singleSaleTab.isVisible().catch(() => false);
        if (hasSingleSaleTab) {
          await clickSingleSaleTab(detailPage);
        }
        const detailText = (await detailPage.locator("body").innerText().catch(() => "")).slice(0, 12_000);
        const parsed = parseDetailPrices(detailText);
        row.price = parsed.singlePrice;
        row.price_capture_reason = parsed.reason;
        row.product_status = parsed.kind === "plan_only" ? "plan_only" : parsed.kind === "unknown" ? "unknown" : "single_sale";
        row.field_notes = { ...(row.field_notes ?? {}) };
        delete row.field_notes.price;
        if (parsed.singlePrice === null) {
          row.price_capture_reason = parsed.reason ?? "display_missing";
          if (parsed.kind === "plan_only") row.price_capture_reason = "single_sale_tab_absent";
          row.field_notes.price = row.price_capture_reason === "single_sale_tab_absent"
            ? "作品ページに単品販売タブがなく、価格なしとして記録"
            : "単品販売タブまたは写真価格欄から価格を特定できない";
        }
        if (parsed.planMemberPrice !== null) row.field_notes.plan_member_price = parsed.planMemberPrice;
        else delete row.field_notes.plan_member_price;
        if (parsed.singlePrice !== null) priceCapturedWorks += 1;
      } catch (error) {
        const failure = readableError(error);
        row.price = null;
        row.price_capture_reason = "fetch_failed";
        row.field_notes = { ...(row.field_notes ?? {}), price: failure };
        row.capture_status = "partial";
      } finally {
        await detailPage?.close().catch(() => {});
      }
      const reason = row.price_capture_reason ?? "captured";
      priceReasonCounts[reason] = (priceReasonCounts[reason] ?? 0) + 1;
    }

    return { sourceUrl, rows, gachaRows, planPrices, profileMetrics, priceTargetCount, priceCaptureAttempts, priceCapturedWorks, priceReasonCounts };
  } finally {
    await page.close().catch(() => {});
  }
}

async function collectGacha(browser, profilePage, creator, sourceUrl) {
  const profileLinks = await profilePage.locator("a").evaluateAll((nodes) => nodes.map((node) => ({
    href: node.getAttribute("href"), text: (node.innerText ?? node.getAttribute("aria-label") ?? "").trim(),
  })).filter((link) => link.href && /ガチャ|gacha|lottery/i.test(`${link.href} ${link.text}`)));
  const handle = handleFromCreatorUrl(sourceUrl);
  const links = [...new Map(profileLinks.map((link) => [link.href, link])).values()];
  if (!links.length) links.push({ href: `/${encodeURIComponent(handle)}/gachas`, text: "public gacha index" });

  const rows = [];
  for (const link of links) {
    const gachaUrl = new URL(link.href, sourceUrl).toString();
    const page = await browser.newPage();
    try {
      await page.goto(gachaUrl, { waitUntil: "domcontentloaded", timeout: 30_000 });
      await passAgeGate(page);
      const body = await page.locator("body").innerText().catch(() => "");
      const isGachaIndex = /\/gachas\/?$/.test(new URL(gachaUrl).pathname);
      const anchors = await page.locator("a").evaluateAll((nodes) => nodes.map((node) => {
        let card = node;
        for (let depth = 0; depth < 5 && card.parentElement; depth += 1) {
          const cardText = (card.innerText ?? "").replace(/\s+/g, " ").trim();
          if (cardText.length > 10 && cardText.length < 2_000 && /(?:1回|1連|全\s*\d+\s*作品|ガチャ)/.test(cardText)) break;
          card = card.parentElement;
        }
        return { href: node.getAttribute("href"), text: (card.innerText ?? node.innerText ?? "").replace(/\s+/g, " ").trim() };
      }));
      const candidates = [...new Map(anchors
        .filter((card) => card.href && /\/gachas\/[^/]+/.test(card.href))
        .map((card) => [card.href, card])).values()];
      if (!candidates.length && !isGachaIndex) candidates.push({ href: gachaUrl, text: body });
      for (const [index, card] of candidates.entries()) {
        const priceMatch = card.text.match(/(?:￥|¥)\s*([\d,]+)\s*(?:\/\s*1回|1回)|(?:1回|1連)\s*(?:￥|¥)\s*([\d,]+)/);
        const price = priceMatch ? Number((priceMatch[1] ?? priceMatch[2]).replaceAll(",", "")) : null;
        const workCount = card.text.match(/全\s*([\d,]+)\s*作品(?:（うち限定\s*[\d,]+\s*作品）)?|対象\s*([\d,]+)\s*作品/);
        const included = workCount ? Number((workCount[1] ?? workCount[2]).replaceAll(",", "")) : null;
        const dates = [...card.text.matchAll(/(20\d{2})[年\-/.]\s*(\d{1,2})[月\-/.]\s*(\d{1,2})日?/g)];
        const key = new URL(card.href, gachaUrl).pathname.split("/").filter(Boolean).at(-1) || `gacha-${index + 1}`;
        const fieldNotes = {};
        if (price === null) fieldNotes.price = "公開ページにガチャ1回あたり価格の表示を確認できない";
        if (included === null) fieldNotes.included_work_count = "収録作品数の表示を確認できない";
        if (dates.length < 2) fieldNotes.period = "公開期限の表示がないか、開始・終了日の両方を特定できない";
        rows.push({
          snapshot_date: snapshotDate, creator_id: creator.id, gacha_id: key, presence: "present",
          price, included_work_count: included,
          starts_on: dates[0] ? `${dates[0][1]}-${dates[0][2].padStart(2, "0")}-${dates[0][3].padStart(2, "0")}` : null,
          ends_on: dates[1] ? `${dates[1][1]}-${dates[1][2].padStart(2, "0")}-${dates[1][3].padStart(2, "0")}` : null,
          field_notes: fieldNotes, source_url: gachaUrl, observed_at: observedAt,
        });
      }
      if (isGachaIndex && !candidates.length) rows.push({
        snapshot_date: snapshotDate, creator_id: creator.id, gacha_id: "__profile__",
        presence: /ガチャ|gacha/i.test(body) ? "unknown" : "absent",
        source_url: gachaUrl, observed_at: observedAt,
        field_notes: { presence: /ガチャ|gacha/i.test(body) ? "公開ガチャ一覧は表示されたが個別ガチャを特定できない" : "公開ガチャ一覧に商品が表示されていない" },
      });
    } catch (error) {
      rows.push({
        snapshot_date: snapshotDate, creator_id: creator.id, gacha_id: new URL(gachaUrl).pathname,
        presence: "unknown", source_url: gachaUrl, observed_at: observedAt,
        field_notes: { error: readableError(error) },
      });
    } finally {
      await page.close().catch(() => {});
    }
  }
  return rows;
}
const { data: creators, error: creatorsError } = await db
  .from("myfans_creators")
  .select("id,display_name,myfans_url,roster_role")
  .eq("roster_role", "primary16")
  .order("id");
if (creatorsError) throw creatorsError;
if (!creators || creators.length !== 18) {
  throw new Error(`Primary roster must contain 18 creators; found ${creators?.length ?? 0}`);
}
const { data: additionalCreator, error: additionalCreatorError } = await db
  .from("myfans_creators")
  .select("id,display_name,myfans_url,roster_role")
  .eq("id", 434)
  .single();
if (additionalCreatorError) throw new Error(`Additional creator 434 could not be loaded: ${readableError(additionalCreatorError)}`);
if (handleFromCreatorUrl(additionalCreator.myfans_url).toLowerCase() !== "mitoakane") {
  throw new Error(`Creator 434 handle mismatch; expected mitoakane, got ${handleFromCreatorUrl(additionalCreator.myfans_url)}`);
}
const dailyCreators = [...new Map([...creators, additionalCreator].map((creator) => [creator.id, creator])).values()];
if (dailyCreators.length !== 19) throw new Error(`Daily target must contain 19 creators; found ${dailyCreators.length}`);
const requestedCreatorIds = process.env.MYFANS_CREATOR_IDS?.split(",").map((value) => Number(value.trim())).filter(Number.isInteger);
if (process.env.MYFANS_CREATOR_IDS && (!requestedCreatorIds.length || requestedCreatorIds.some((id) => !dailyCreators.some((creator) => creator.id === id)))) {
  throw new Error("MYFANS_CREATOR_IDS must be a comma-separated list of IDs in the 19-creator daily target.");
}
const selectedCreators = requestedCreatorIds
  ? dailyCreators.filter((creator) => requestedCreatorIds.includes(creator.id))
  : dailyCreators;
const requestedHandles = process.env.MYFANS_CREATOR_HANDLES?.split(",").map((value) => value.trim().toLowerCase()).filter(Boolean);
const dryRun = process.env.MYFANS_DRY_RUN === "1";
if (requestedHandles?.length) {
  const requested = new Set(requestedHandles);
  const handleSelected = selectedCreators.filter((creator) => requested.has(handleFromCreatorUrl(creator.myfans_url).toLowerCase()));
  if (handleSelected.length !== requested.size) throw new Error("MYFANS_CREATOR_HANDLES contains a handle outside the 19-creator daily roster.");
  selectedCreators.splice(0, selectedCreators.length, ...handleSelected);
}
if (dryRun) console.log("[myfans-public] DRY RUN: database writes are disabled; roster reads remain enabled.");

const browser = await chromium.launch({ headless: true });
let succeededCreators = 0;
let failedCreators = 0;
let recordedWorks = 0;
let targetedWorkPrices = 0;
let attemptedWorkPrices = 0;
let acquiredWorkPrices = 0;
try {
  for (const creator of selectedCreators) {
    const startedAt = new Date().toISOString();
    let lastError = "";
    let finalResult = null;
    let attempts = 0;
    for (attempts = 1; attempts <= 2; attempts += 1) {
      try {
        finalResult = await collectCreator(browser, creator);
        if (!dryRun && finalResult.rows.length > 0) {
          const { error } = await db
            .from("myfans_public_work_daily_snapshots")
            .upsert(finalResult.rows, { onConflict: "snapshot_date,external_work_key" });
          if (error) throw error;
        }
        lastError = "";
        break;
      } catch (error) {
        lastError = readableError(error);
        console.error(`[myfans-public] creator ${creator.id} attempt ${attempts} failed: ${lastError}`);
      }
    }

    const discoveredWorks = finalResult?.rows.length ?? 0;
    if (finalResult) {
      targetedWorkPrices += finalResult.priceTargetCount;
      attemptedWorkPrices += finalResult.priceCaptureAttempts;
      acquiredWorkPrices += finalResult.priceCapturedWorks;
    }
    let gachaErrorMessage = null;
    if (finalResult && !lastError) {
      const creatorSnapshot = {
        snapshot_date: snapshotDate,
        creator_id: creator.id,
        follower_count: finalResult.profileMetrics.follower_count,
        post_count: finalResult.profileMetrics.post_count,
        plan_composition: finalResult.profileMetrics.plan_composition,
        single_price_min: null,
        single_price_max: null,
        capture_status: finalResult.profileMetrics.capture_status,
        source_url: finalResult.sourceUrl,
      };
      if (dryRun) {
        console.log(`[myfans-public] profile ${creator.id} ${handleFromCreatorUrl(creator.myfans_url)}: ${JSON.stringify(finalResult.profileMetrics._profile_metrics)}`);
      } else {
        const { error: creatorSnapshotError } = await db.from("myfans_creator_daily_snapshots")
          .upsert(creatorSnapshot, { onConflict: "snapshot_date,creator_id", ignoreDuplicates: true });
        if (creatorSnapshotError) console.error(`[myfans-public] creator snapshot ${creator.id} failed: ${readableError(creatorSnapshotError)}`);
      }

      const uniqueRows = [...new Map(finalResult.gachaRows.map((row) => [
        `${row.snapshot_date}|${row.creator_id}|${row.gacha_id}`, row,
      ])).values()];
      if (uniqueRows.length !== finalResult.gachaRows.length) {
        console.warn(`[myfans-public] creator ${creator.id}: removed ${finalResult.gachaRows.length - uniqueRows.length} duplicate gacha conflict keys before upsert.`);
      }
      const { error: batchError } = dryRun
        ? { error: null }
        : await db.from("myfans_public_gacha_daily_snapshots")
          .upsert(uniqueRows, { onConflict: "snapshot_date,creator_id,gacha_id" });
      if (batchError) {
        const savedKeys = new Set();
        const rowErrors = [];
        for (const row of uniqueRows) {
          const { error } = await db.from("myfans_public_gacha_daily_snapshots")
            .upsert(row, { onConflict: "snapshot_date,creator_id,gacha_id" });
          if (error) rowErrors.push(`${row.gacha_id}: ${readableError(error)}`);
          else savedKeys.add(row.gacha_id);
        }
        if (rowErrors.length) {
          gachaErrorMessage = `Batch upsert failed (${readableError(batchError)}); row errors: ${rowErrors.join("; ")}`;
          const fallback = {
            snapshot_date: snapshotDate, creator_id: creator.id, gacha_id: "__profile__",
            presence: "unknown", source_url: finalResult.sourceUrl, observed_at: observedAt,
            field_notes: { error: gachaErrorMessage },
          };
          const { error: fallbackError } = await db.from("myfans_public_gacha_daily_snapshots")
            .upsert(fallback, { onConflict: "snapshot_date,creator_id,gacha_id" });
          if (fallbackError) console.error(`[myfans-public] gacha fallback ${creator.id} failed: ${readableError(fallbackError)}`);
        } else {
          console.warn(`[myfans-public] gacha batch recovered row-by-row for creator ${creator.id}; ${uniqueRows.length} rows saved.`);
        }
      }
    }
    const partialWorks = finalResult?.rows.filter((row) => row.capture_status === "partial").length ?? 0;
    const runStatus = lastError
      ? "failed"
      : discoveredWorks === 0 || partialWorks > 0
        ? "partial"
        : "success";
    const runRecord = {
      snapshot_date: snapshotDate,
      creator_id: creator.id,
      status: runStatus,
      attempts: Math.min(attempts, 2),
      discovered_works: discoveredWorks,
      recorded_works: discoveredWorks,
      error_message: lastError || (discoveredWorks === 0 ? "単品販売一覧から作品カードを取得できませんでした。" : null),
      source_url: finalResult?.sourceUrl ?? `https://myfans.jp/${encodeURIComponent(handleFromCreatorUrl(creator.myfans_url))}`,
      observed_at: startedAt,
    };
    const { error: runError } = dryRun
      ? { error: null }
      : await db.from("myfans_public_work_daily_capture_runs")
        .upsert(runRecord, { onConflict: "snapshot_date,creator_id" });
    if (runError) {
      failedCreators += 1;
      console.error(`[myfans-public] run record ${creator.id} failed: ${runError.message}`);
    } else if (runStatus === "failed") {
      failedCreators += 1;
    } else {
      succeededCreators += 1;
    }
    recordedWorks += discoveredWorks;
    console.log(`[myfans-public] ${creator.id} ${creator.display_name}: ${discoveredWorks} works, status=${runStatus}, attempts=${runRecord.attempts}`);
    if (finalResult) {
      console.log(`[myfans-public] ${creator.id} price capture: target=${finalResult.priceTargetCount}, pageAttempts=${finalResult.priceCaptureAttempts}, acquired=${finalResult.priceCapturedWorks}, reasons=${JSON.stringify(finalResult.priceReasonCounts)}`);
      console.log(`[myfans-public] ${creator.id} gacha rows: ${JSON.stringify(finalResult.gachaRows)}`);
    }
    if (gachaErrorMessage) console.error(`[myfans-public] gacha capture ${creator.id} had errors: ${gachaErrorMessage}`);
  }
} finally {
  await browser.close();
}

console.log(JSON.stringify({ snapshotDate, primary16Count: creators.length, dailyTargetCount: dailyCreators.length, selectedCreatorCount: selectedCreators.length, succeededCreators, failedCreators, recordedWorks, targetedWorkPrices, attemptedWorkPrices, acquiredWorkPrices, workPriceCaptureRate: targetedWorkPrices ? acquiredWorkPrices / targetedWorkPrices : null }));
if (failedCreators > 0) process.exitCode = 1;
