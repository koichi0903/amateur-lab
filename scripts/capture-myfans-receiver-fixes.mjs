import fs from "node:fs/promises";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { chromium } from "playwright-core";

const outputDir = process.argv[2] ?? "qa-captures-bundle1";
const baseUrl = process.argv[3] ?? "http://127.0.0.1:3222";
const topOnly = process.argv.includes("--top-only");
const creatorIdsFilter = process.argv.find((arg) => arg.startsWith("--creator-ids="))?.slice("--creator-ids=".length).split(",").filter(Boolean) ?? [];
const prefix = process.argv.includes("--before") ? "before-" : "after-";
const browserPath = process.env.MYFANS_QA_BROWSER ?? "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
await fs.access(path.resolve(".env.local"));
const readonlyRunner = "C:\\Users\\DELL\\AppData\\Local\\HakkutsuLAB\\supabase-readonly-runner\\readonly-query.js";
const rosterOutput = execFileSync(process.execPath, [readonlyRunner], {
  input: "SELECT id, myfans_url, is_active FROM myfans_creators WHERE is_active = true AND (roster_role = 'primary16' OR id IN (67, 429, 434)) ORDER BY id",
  encoding: "utf8",
  maxBuffer: 4 * 1024 * 1024,
});
const liveCreators = JSON.parse(rosterOutput).rows
  .filter((creator) => !new URL(creator.myfans_url).pathname.toLowerCase().includes("maskdehame"))
  .sort((a, b) => a.id - b.id);
const pages = [
  { slug: "myfans", route: "/myfans", hero: "[aria-labelledby='myfans-title'] img:not(.v4VideoBackdrop), [aria-labelledby='myfans-title'] video" },
  ...liveCreators.map((creator) => {
    const handle = new URL(creator.myfans_url).pathname.split("/").filter(Boolean).at(-1);
    return { slug: `creator-${creator.id}-${handle}`, route: `/myfans/creators/${encodeURIComponent(handle)}`, hero: "main video" };
  }),
];
const selectedPages = topOnly ? pages.slice(0, 1) : creatorIdsFilter.length
  ? pages.filter((page, index) => index === 0 || creatorIdsFilter.some((creatorId) => page.slug.startsWith(`creator-${creatorId}-`)))
  : pages;

await fs.mkdir(outputDir, { recursive: true });
const captureLogPath = path.join(outputDir, `${prefix}capture-results.jsonl`);
await fs.writeFile(captureLogPath, "", "utf8");
const browser = await chromium.launch({ executablePath: browserPath, headless: true, args: ["--disable-gpu", "--no-sandbox"] });
try {
  for (const [index, pageSpec] of selectedPages.entries()) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
    let blockedNonGetRequestCount = 0;
    const blockedNonGetMethods = {};
    await page.route("**/*", async (route) => {
      const method = route.request().method().toUpperCase();
      if (method !== "GET") {
        blockedNonGetRequestCount += 1;
        blockedNonGetMethods[method] = (blockedNonGetMethods[method] ?? 0) + 1;
        await route.abort("blockedbyclient");
        return;
      }
      await route.continue();
    });
    const url = new URL(pageSpec.route, baseUrl).toString();
    const response = await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 });
    if (!response?.ok()) throw new Error(`${pageSpec.slug}: page HTTP ${response?.status() ?? "no response"}`);
    await page.locator("main").waitFor();
    await page.waitForTimeout(1200);
    await page.evaluate(async () => {
      const maxScroll = document.documentElement.scrollHeight;
      for (let y = 0; y < maxScroll; y += 700) {
        window.scrollTo(0, y);
        await new Promise((resolve) => setTimeout(resolve, 40));
      }
      window.scrollTo(0, 0);
    });
    const imageResults = await page.evaluate(async () => {
      const images = [...document.images];
      for (const image of images) image.loading = "eager";
      return Promise.all(images.map((image) => new Promise((resolve) => {
        const result = () => resolve({ src: image.currentSrc || image.src, ok: image.naturalWidth > 0 });
        if (image.complete) return result();
        const timeout = setTimeout(result, 10000);
        image.addEventListener("load", () => { clearTimeout(timeout); result(); }, { once: true });
        image.addEventListener("error", () => { clearTimeout(timeout); result(); }, { once: true });
      })));
    });
    const shelfLayouts = await page.locator("main section").evaluateAll((sections) => sections.flatMap((section) => {
      const heading = section.querySelector("h2")?.textContent?.trim() ?? "";
      if (!heading) return [];
      const list = section.querySelector("ol, [class*=v4WorkGrid], [class*=christmasSaleGrid], [class*=signalGrid]");
      const head = section.querySelector("h2")?.parentElement?.parentElement;
      const listElement = section.querySelector("ol");
      return [{ heading, status: listElement ? "list" : "cards", titleLed: Boolean(listElement?.matches("[class*=v4TitleList], [class*=v4TopTitleList]")), countLabel: head?.querySelector("span")?.textContent?.trim() ?? "", rows: list?.querySelectorAll("li, article").length ?? 0, emptyState: Boolean(section.querySelector("[class*=christmasSaleEmpty]")) }];
    }));
    const visualCards = await page.evaluate(() => {
      const singleHeading = location.pathname === "/myfans" ? "単品作品から探す" : "単品作品の価格";
      const singleSection = [...document.querySelectorAll("main section")].find((section) => section.querySelector("h2")?.textContent?.trim() === singleHeading);
      const singleCards = singleSection ? [...singleSection.querySelectorAll("article, ol > li")] : [];
      const singleImageCounts = new Map();
      for (const card of singleCards) {
        const image = card.querySelector("img");
        if (!image) continue;
        const src = image.currentSrc || image.src;
        singleImageCounts.set(src, (singleImageCounts.get(src) ?? 0) + 1);
      }
      return { ...Object.fromEntries([
      ["creatorList", "[class*=v4CreatorGrid] > article"],
      ["singleWorks", "[class*=v4TopShelfSlots] > article, [aria-labelledby=single-works-title] .v4TopTitleList > li"],
      ["christmasSale", "[class*=christmasSaleGrid] > article"],
      ["creatorSingleWorks", null],
    ].map(([name, selector]) => {
      const cards = selector ? [...document.querySelectorAll(selector)] : singleCards;
      const imageCount = cards.filter((card) => card.querySelector("img")).length;
      return [name, { cardCount: cards.length, imageCount, textOnlyCount: cards.length - imageCount }];
      })), singleImageCounts: Object.fromEntries(singleImageCounts), repeatedSingleImage: [...singleImageCounts.values()].some((count) => count >= 3) };
    });
    const seriesDetailsAudit = await page.locator('details[class*="v4SeriesMore"]').evaluateAll((details) => details.map((item) => ({
      openByDefault: item.open,
      summary: item.querySelector("summary")?.textContent?.trim() ?? "",
      collapsedLinks: item.querySelectorAll(":scope > div a").length,
      allAnchorsHaveHref: [...item.querySelectorAll("a")].every((anchor) => Boolean(anchor.getAttribute("href"))),
    })));
    const singleSeriesAudit = await page.evaluate(() => {
      const section = location.pathname === "/myfans"
        ? document.querySelector("#single-works-title")?.closest("section")
        : [...document.querySelectorAll("main section")].find((item) => item.querySelector("h2")?.textContent?.trim() === "単品作品の価格");
      const anchors = [...(section?.querySelectorAll("a[href]") ?? [])].filter((anchor) => /^作品 |^作品ページを見る/.test(anchor.textContent?.trim() ?? ""));
      const details = [...(section?.querySelectorAll('details[class*="v4SeriesMore"]') ?? [])];
      return { cardCount: section?.querySelectorAll('[class*="v4WorkGrid"] > [class*="v4WorkCard"], [class*="v4TopShelfSlots"] > article, [class*="v4TopTitleList"] > li').length ?? 0, linkCount: anchors.length, collapsedLinkCount: details.reduce((sum, item) => sum + item.querySelectorAll(":scope > div a[href]").length, 0), detailsCount: details.length };
    });
    const workCardHeights = await page.locator('[class*="v4WorkGrid"] > [class*="v4WorkCard"]').evaluateAll((cards) => cards.map((card) => Math.round(card.getBoundingClientRect().height)));
    const matrix = page.locator("#plan-work-matrix-title").locator("xpath=ancestor::section[1]");
    const matrixAudit = await matrix.count() ? await matrix.evaluate((section) => {
      const rows = [...section.querySelectorAll("tbody tr")];
      const text = section.innerText;
      return {
        workRows: rows.length,
        recordCountLabel: section.querySelector(".v4SectionHead span")?.textContent?.trim() ?? "",
        observationDayLabels: [...section.querySelectorAll("p")].map((item) => item.innerText.trim()).filter((label) => label.includes("\u89b3\u6e2c\u65e5\u3054\u3068\u306e\u884c\u6570")),
        unobservedCells: [...section.querySelectorAll("td")].filter((cell) => cell.innerText.includes("未観測")).length,
        channelOnlyRows: rows.filter((row) => [...row.querySelectorAll('[class*="v4MihoudaiBadge"]')].some((badge) => badge.textContent?.includes("見放題chのみ"))).length,
        channelAndPlanRows: rows.filter((row) => [...row.querySelectorAll('[class*="v4MihoudaiBadge"]')].some((badge) => badge.textContent?.includes("他プランにも収録"))).length,
        forbiddenTerms: ["含まれない", "対象外"].filter((term) => text.includes(term)),
      };
    }) : null;
    const isMai = pageSpec.route.includes("hentaicouplejp");
    const isYano = pageSpec.route.includes("airi_yanooo");
    const isMito = pageSpec.route.includes("mitoakane");
    const priceAudit = isYano
      ? await page.locator("#plan-tiers-title").locator("xpath=ancestor::section[1]").innerText().then((text) => ({ hasZeroPrice: /[¥￥]\s*0(?:\/月|\b)/.test(text), hasUnrecorded: /未記録|記録なし/.test(text) }))
      : null;
    await page.waitForTimeout(700);
    await page.screenshot({ path: path.join(outputDir, `${prefix}${pageSpec.slug}-desktop-1440.png`), fullPage: true, animations: "disabled" });
    if ((isMai || isYano) && matrixAudit) {
      await matrix.scrollIntoViewIfNeeded();
      await page.screenshot({ path: path.join(outputDir, `${prefix}${pageSpec.slug}-plan-matrix-desktop-1440.png`), clip: await matrix.boundingBox(), animations: "disabled" });
    }
    if (pageSpec.slug === "myfans") {
      for (const [selector, name] of [["#creator-list", "creator-cards"], ["[aria-labelledby=cross-sale-title]", "cross-creator-sales"], ["#price-change-title", "price-records"], ["[aria-labelledby=christmas-sale-title]", "christmas-sale"]]) {
        const target = page.locator(selector).first();
        if (await target.count()) {
          await target.scrollIntoViewIfNeeded();
          await page.screenshot({ path: path.join(outputDir, `${prefix}${name}-desktop-1440.png`), clip: await target.boundingBox(), animations: "disabled" });
        }
      }
    }
    if (isYano) {
      const planTiers = page.locator("#plan-tiers-title").locator("xpath=ancestor::section[1]");
      if (await planTiers.count()) {
        await planTiers.scrollIntoViewIfNeeded();
        await page.screenshot({ path: path.join(outputDir, `${prefix}yano-airi-plan-tiers-desktop-1440.png`), clip: await planTiers.boundingBox(), animations: "disabled" });
      }
    }
    if (isYano || isMito) {
      const singleItems = page.locator("section").filter({ has: page.getByRole("heading", { name: "単品作品の価格" }) }).first();
      if (await singleItems.count()) {
        await singleItems.scrollIntoViewIfNeeded();
        await page.screenshot({ path: path.join(outputDir, `${prefix}${pageSpec.slug}-single-items-desktop-1440.png`), clip: await singleItems.boundingBox(), animations: "disabled" });
      }
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(450);
    await page.screenshot({ path: path.join(outputDir, `${prefix}${pageSpec.slug}-mobile-390.png`), fullPage: true, animations: "disabled" });
    if (pageSpec.slug === "myfans") {
      const priceRecordsHeading = page.locator("#price-change-title").locator("xpath=../..");
      if (await priceRecordsHeading.count()) {
        await priceRecordsHeading.scrollIntoViewIfNeeded();
        await page.screenshot({ path: path.join(outputDir, "myfans-price-records-mobile-390-heading.png"), clip: await priceRecordsHeading.boundingBox(), animations: "disabled" });
      }
    }

    if (!topOnly) await page.setViewportSize({ width: 1440, height: 1000 });
    const hero = page.locator(pageSpec.hero).first();
    let frameResult = { status: "no-hero-video" };
    if (!topOnly && await hero.count()) {
      const isVideoHero = await hero.evaluate((element) => element instanceof HTMLVideoElement);
      frameResult = isVideoHero ? await hero.evaluate(async (video) => {
        video.muted = true;
        video.playsInline = true;
        try { await video.play(); } catch {}
        await new Promise((resolve) => {
          if (video.readyState >= 2 && video.videoWidth > 0) return resolve();
          const timeout = setTimeout(resolve, 20000);
          video.addEventListener("loadeddata", () => { clearTimeout(timeout); resolve(); }, { once: true });
          video.addEventListener("error", () => { clearTimeout(timeout); resolve(); }, { once: true });
        });
        video.pause();
        try {
          video.currentTime = 0;
          await new Promise((resolve) => {
            const timeout = setTimeout(resolve, 5000);
            video.addEventListener("seeked", () => { clearTimeout(timeout); resolve(); }, { once: true });
          });
        } catch {}
        return { status: video.videoWidth > 0 ? "decoded" : "poster-or-unavailable", width: video.videoWidth, height: video.videoHeight, currentTime: video.currentTime, poster: video.poster };
      }) : await hero.evaluate((image) => ({
        status: image instanceof HTMLImageElement && image.complete && image.naturalWidth > 0 ? "decoded-static-image" : "static-image-unavailable",
        width: image instanceof HTMLImageElement ? image.naturalWidth : 0,
        height: image instanceof HTMLImageElement ? image.naturalHeight : 0,
        src: image instanceof HTMLImageElement ? image.currentSrc : "",
      }));
      await hero.scrollIntoViewIfNeeded();
      await page.screenshot({ path: path.join(outputDir, `${prefix}${pageSpec.slug}-desktop-hero0.png`), clip: await hero.boundingBox(), animations: "disabled" });
    }
    const captureResult = { page: pageSpec.slug, status: response.status(), viewportSizes: [1440, 390], dataSource: "normal runtime with direct read-only DB reads",
      databaseCreatorCount: liveCreators.length,
      shelfLayouts, visualCards, seriesDetailsAudit, singleSeriesAudit, workCardHeights,
      matrixAudit,
      singleWorksMode: pageSpec.slug === "myfans" ? (visualCards.singleWorks.textOnlyCount === visualCards.singleWorks.cardCount ? "title-list" : "visual-cards") : (visualCards.creatorSingleWorks.textOnlyCount === visualCards.creatorSingleWorks.cardCount ? "title-led-text-cards" : "visual-cards"),
      priceAudit, imageCount: imageResults.length, imageFailures: imageResults.filter((image) => !image.ok).map((image) => image.src),
      blockedNonGetRequestCount, blockedNonGetMethods, frameResult };
    console.log(JSON.stringify(captureResult));
    await fs.appendFile(captureLogPath, `${JSON.stringify(captureResult)}\n`, "utf8");
    await page.close();
  }
} finally {
  await browser.close();
}
