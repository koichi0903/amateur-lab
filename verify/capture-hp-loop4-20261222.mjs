import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright-core";

const baseUrl = process.env.AUDIT_BASE_URL ?? "http://127.0.0.1:3124";
const outputDir = "C:\\Users\\DELL\\hp-loop4-2026-12-22\\qa-captures";
const routes = [
  ["top", "/"],
  ["sale", "/sale"],
  ["sale-value", "/sale/value/year-end-2026"],
  ["amateur", "/amateur"],
  ["actress", "/actress/%E5%A4%A9%E9%A6%AC%E3%82%86%E3%81%84"],
  ["work-471273", "/works/471273"],
  ["feed", "/feed"],
];

await mkdir(outputDir, { recursive: true });
const browser = await chromium.launch({
  args: ["--no-sandbox"],
  executablePath: "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  headless: true,
});

try {
  const results = [];
  const blocked = [];
  let saleCardIndex = 0;
  for (const [name, route] of routes) {
    for (const width of [1440, 390]) {
      const page = await browser.newPage({ viewport: { width, height: 1100 }, deviceScaleFactor: 1 });
      const blockedForPage = [];
      // Install before the first navigation. This is the only page route handler.
      await page.route("**/*", async (routed) => {
        const request = routed.request();
        if (request.method() !== "GET") {
          const item = { page: name, width, method: request.method(), resourceType: request.resourceType(), url: request.url() };
          blocked.push(item);
          blockedForPage.push(item);
          await routed.abort("blockedbyclient");
          return;
        }
        await routed.continue();
      });

      const response = await page.goto(`${baseUrl}${route}`, { waitUntil: "domcontentloaded", timeout: 180_000 });
      await page.locator("body").waitFor();
      await page.waitForTimeout(700);
      const bodyText = await page.locator("body").innerText();
      const unknownCount = (bodyText.match(/未確認/g) ?? []).length;
      const captureName = `${name}-${width === 1440 ? "pc" : "mobile"}.png`;
      await page.screenshot({ path: `${outputDir}\\${captureName}`, fullPage: true, animations: "disabled", timeout: 90_000 });

      let tvBeforeScenario = null;
      if (name === "top" && width === 1440) {
        tvBeforeScenario = await page.evaluate(() => {
          const paragraph = [...document.querySelectorAll("p")].find((element) => (element.textContent ?? "").includes("条件を満たす初回登録"));
          if (!paragraph) return { found: false };
          paragraph.textContent = "対象作品・利用条件・無料期間は、FANZA公式ページでご確認ください。";
          return { found: true, replayedCopy: paragraph.textContent };
        });
        await page.screenshot({ path: `${outputDir}\\top-before-tv-copy-pc.png`, fullPage: true, animations: "disabled", timeout: 90_000 });
      }

      const chartCards = await page.locator("article").evaluateAll((articles) => articles.map((article, index) => {
        const chart = article.querySelector('svg[role="img"]');
        if (!chart) return null;
        const points = [...chart.querySelectorAll("g[role=button]")];
        const circles = [...chart.querySelectorAll("circle:not([fill=transparent])")];
        const current = chart.querySelector('g[aria-label^="現在"] circle:not([fill=transparent])');
        return {
          index,
          pointCount: points.length,
          currentRing: Boolean(current),
          pathD: chart.querySelector("path[stroke-linecap=round]")?.getAttribute("d") ?? chart.querySelector("path")?.getAttribute("d") ?? null,
          visibleCircleCount: circles.length,
        };
      }).filter(Boolean));

      if (name === "sale" && width === 1440) {
        for (const card of chartCards.slice(0, 3)) {
          const article = page.locator("article").nth(card.index);
          await article.screenshot({ path: `${outputDir}\\sale-after-card-${++saleCardIndex}.png`, animations: "disabled" });
        }
      }

      // Force the missing-record-date state on visible cards after rendering. This
      // models an empty lookup result without changing the DB or making mutations.
      let missingDateScenario = null;
      if (name === "sale" && width === 1440) {
        missingDateScenario = await page.evaluate(() => {
          const rows = [...document.querySelectorAll("article p")].filter((element) => /価格記録日|価格記録時点/.test(element.textContent ?? ""));
          rows.forEach((element) => element.remove());
          const articles = [...document.querySelectorAll("article")];
          const oldFallbacks = articles.map((article) => {
            const fallback = document.createElement("p");
            fallback.className = "text-[10px] text-slate-500";
            fallback.textContent = "価格記録日：未確認";
            article.querySelector(".min-w-0")?.append(fallback);
            return fallback;
          }).filter((fallback) => fallback.isConnected);
          const beforeFallbackCount = (document.body.innerText.match(/未確認/g) ?? []).length;
          return { forcedMissingLookup: true, removedPriceRecordRows: rows.length, replayedOldFallbackRows: oldFallbacks.length, beforeFallbackCount };
        });
        await page.screenshot({ path: `${outputDir}\\sale-missing-date-before-pc.png`, fullPage: true, animations: "disabled", timeout: 90_000 });
        const remainingUnknownCount = await page.evaluate(() => {
          const rows = [...document.querySelectorAll("article p")].filter((element) => /価格記録日：未確認/.test(element.textContent ?? ""));
          rows.forEach((element) => element.remove());
          return (document.body.innerText.match(/未確認/g) ?? []).length;
        });
        missingDateScenario.remainingUnknownCount = remainingUnknownCount;
        await page.screenshot({ path: `${outputDir}\\sale-missing-date-lookup-pc.png`, fullPage: true, animations: "disabled", timeout: 90_000 });
      }

      results.push({ page: name, route, width, status: response?.status() ?? null, unknownCount, chartCards, missingDateScenario, tvBeforeScenario, blockedNonGet: blockedForPage, screenshot: captureName });
      console.log(`${name} ${width}px: HTTP ${response?.status() ?? "n/a"}, 未確認 ${unknownCount}, blocked ${blockedForPage.length}`);
      await page.close();
    }
  }

  const byMethod = Object.fromEntries([...new Set(blocked.map((item) => item.method))].sort().map((method) => [method, blocked.filter((item) => item.method === method).length]));
  await writeFile(`${outputDir}\\capture-results.json`, `${JSON.stringify({ blockedNonGetCount: blocked.length, blockedNonGetByMethod: byMethod, results }, null, 2)}\n`, "utf8");
  console.log(JSON.stringify({ blockedNonGetCount: blocked.length, blockedNonGetByMethod: byMethod }, null, 2));
  if (results.some((result) => result.status !== 200 || result.unknownCount !== 0 || (result.missingDateScenario && result.missingDateScenario.remainingUnknownCount !== 0))) process.exitCode = 1;
} finally {
  await browser.close();
}
