import { config as loadEnv } from "dotenv";
import { createClient } from "@supabase/supabase-js";
import { chromium } from "playwright-core";
import { resolve } from "node:path";

loadEnv({ path: resolve(process.cwd(), ".env.local"), quiet: true });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
if (!supabaseUrl || !serviceRoleKey) {
  throw new Error("NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY が未設定です。");
}

const db = createClient(supabaseUrl, serviceRoleKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const snapshotDate = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Tokyo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
}).format(new Date());
const observedAt = new Date().toISOString();
const MAX_SCROLL_ROUNDS = 100;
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

function extractFields(item) {
  const notes = {};
  const text = item.displayText ?? "";
  const priceMatch = text.match(/(?:¥|￥)\s*([\d,]+)/);
  const price = priceMatch ? Number(priceMatch[1].replaceAll(",", "")) : null;
  if (price === null) notes.price = "作品カード／詳細に作品単位の円価格が明示されていない";

  const saleText = `${text} ${item.accessibleText ?? ""}`;
  let isOnSale = null;
  if (/セール中|sale\s*開催中|sale\s*price/i.test(saleText)) isOnSale = true;
  else if (/セール対象外|セールではありません|通常価格/i.test(saleText)) isOnSale = false;
  else notes.is_on_sale = "公開表示にセール状態を明示する文言が見当たらない";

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
    is_on_sale: isOnSale,
    view_count: views?.value ?? null,
    likes_count: likes?.value ?? null,
    saves_count: saves?.value ?? null,
    field_notes: notes,
    capture_status: Object.keys(notes).length === 0 ? "success" : "partial",
  };
}

async function passAgeGate(page) {
  const yesButton = page.getByRole("button", { name: "はい", exact: true });
  await yesButton.waitFor({ state: "visible", timeout: 10_000 }).catch(() => {});
  if (await yesButton.isVisible().catch(() => false)) {
    await yesButton.click({ timeout: 10_000 });
  }

  // MyFans may show a second content-category dialog after age confirmation.
  const adultCategory = page.getByText("一般アダルト", { exact: true }).first();
  await adultCategory.waitFor({ state: "visible", timeout: 8_000 }).catch(() => {});
  if (await adultCategory.isVisible().catch(() => false)) {
    await adultCategory.click({ timeout: 10_000 });
    const applyButton = page.getByRole("button", { name: "反映する", exact: true });
    await applyButton.waitFor({ state: "visible", timeout: 5_000 });
    await applyButton.click({ timeout: 10_000 });
  }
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

    const singleSaleTab = page.getByText("単品販売", { exact: true }).first();
    await singleSaleTab.waitFor({ state: "visible", timeout: 15_000 }).catch(() => {});
    if (!(await singleSaleTab.isVisible().catch(() => false))) {
      const bodyText = await page.locator("body").innerText().catch(() => "");
      throw new Error(`公開プロフィールに「単品販売」タブが表示されません。画面末尾: ${bodyText.slice(-500)}`);
    }
    await singleSaleTab.click({ timeout: 10_000 });
    await page.waitForTimeout(1_000);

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
        const container = anchor.closest("article") ?? anchor;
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

    const rows = items.map((item) => {
      const workUrl = new URL(item.href, "https://myfans.jp").toString();
      const externalWorkKey = workUrl.match(/\/posts\/([^/?#]+)/)?.[1];
      if (!externalWorkKey) return null;
      return {
        snapshot_date: snapshotDate,
        creator_id: creator.id,
        external_work_key: externalWorkKey,
        title: item.title,
        work_url: workUrl,
        source_url: sourceUrl,
        observed_at: observedAt,
        ...extractFields(item),
      };
    }).filter(Boolean);

    return { sourceUrl, rows };
  } finally {
    await page.close().catch(() => {});
  }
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

const browser = await chromium.launch({ headless: true });
let succeededCreators = 0;
let failedCreators = 0;
let recordedWorks = 0;
try {
  for (const creator of creators) {
    const startedAt = new Date().toISOString();
    let lastError = "";
    let finalResult = null;
    let attempts = 0;
    for (attempts = 1; attempts <= 2; attempts += 1) {
      try {
        finalResult = await collectCreator(browser, creator);
        if (finalResult.rows.length > 0) {
          const { error } = await db
            .from("myfans_public_work_daily_snapshots")
            .upsert(finalResult.rows, { onConflict: "snapshot_date,external_work_key" });
          if (error) throw error;
        }
        lastError = "";
        break;
      } catch (error) {
        lastError = error instanceof Error ? error.message : String(error);
        console.error(`[myfans-public] creator ${creator.id} attempt ${attempts} failed: ${lastError}`);
      }
    }

    const discoveredWorks = finalResult?.rows.length ?? 0;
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
    const { error: runError } = await db
      .from("myfans_public_work_daily_capture_runs")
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
  }
} finally {
  await browser.close();
}

console.log(JSON.stringify({ snapshotDate, rosterCount: creators.length, succeededCreators, failedCreators, recordedWorks }));
if (failedCreators > 0) process.exitCode = 1;
