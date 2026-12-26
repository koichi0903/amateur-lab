import fs from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright-core";

const baseUrl = process.argv[2] ?? "http://127.0.0.1:3226";
const outputDir = process.argv[3] ?? "qa-captures-mf-audit-fix-20261226";
const browserPath = process.env.MYFANS_QA_BROWSER ?? "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const previewFlag = process.env.MYFANS_CAPTURE_LOCAL_PREVIEW === "0" ? "0" : "1";
const pages = [
  { key: "top", route: "/myfans" },
  { key: "yano", route: "/myfans/creators/airi_yanooo" },
  { key: "mai", route: "/myfans/creators/hentaicouplejp" },
  { key: "alain", route: "/myfans/creators/alain" },
  { key: "tekoki", route: "/myfans/creators/dwa8jt" },
  { key: "mito", route: "/myfans/creators/mitoakane" },
  { key: "mil", route: "/myfans/creators/_072q" },
];

await fs.mkdir(outputDir, { recursive: true });
const browser = await chromium.launch({ executablePath: browserPath, headless: true, args: ["--disable-gpu", "--no-sandbox"] });
const results = [];
try {
  for (const spec of pages) {
    for (const viewport of [{ label: "pc1440", width: 1440, height: 1000 }, { label: "mobile390", width: 390, height: 844 }]) {
      const page = await browser.newPage({ viewport: { width: viewport.width, height: viewport.height }, deviceScaleFactor: 1 });
      const blockedMethods = {};
      await page.route("**/*", async (route) => {
        const method = route.request().method().toUpperCase();
        if (method !== "GET" && method !== "HEAD") {
          blockedMethods[method] = (blockedMethods[method] ?? 0) + 1;
          await route.abort("blockedbyclient");
          return;
        }
        await route.continue();
      });
      const url = `${baseUrl}${spec.route}?__localPreview=${previewFlag}`;
      const response = await page.goto(url, { waitUntil: "domcontentloaded", timeout: 90000 });
      await page.waitForLoadState("networkidle", { timeout: 15000 }).catch(() => undefined);
      await page.evaluate(async () => {
        await document.fonts.ready;
        for (const image of document.images) image.loading = "eager";
        await Promise.all([...document.images].map((image) => image.complete
          ? Promise.resolve()
          : new Promise((resolve) => {
            const timer = setTimeout(resolve, 3000);
            image.addEventListener("load", () => { clearTimeout(timer); resolve(); }, { once: true });
            image.addEventListener("error", () => { clearTimeout(timer); resolve(); }, { once: true });
          })));
      });
      const audit = await page.evaluate(() => {
        const sectionText = (id) => document.querySelector(`[aria-labelledby="${id}"]`)?.innerText ?? "";
        const matrixRows = document.querySelectorAll("#plan-work-matrix-title + * tbody tr").length
          || document.querySelector("#plan-work-matrix-title")?.closest("section")?.querySelectorAll("tbody tr").length || 0;
        const history = document.querySelector("#plan-price-history")?.innerText ?? "";
        return {
          title: document.querySelector("h1")?.textContent?.trim() ?? "",
          matrixRows,
          planHistoryText: history,
          crossSaleText: sectionText("cross-sale-title"),
          singleWorkText: sectionText("single-works-title"),
          priceRecordText: sectionText("price-change-title"),
          zeroFreePriceInHistory: /¥\s*0\s*→\s*¥\s*0\s*\/月/.test(history),
        };
      });
      const screenshot = `${spec.key}-${viewport.label}.png`;
      await page.screenshot({ path: path.join(outputDir, screenshot), fullPage: true, animations: "disabled" });
      results.push({ key: spec.key, route: spec.route, viewport: viewport.label, status: response?.status() ?? null, screenshot, blockedMethods, ...audit });
      await page.close();
    }
  }
} finally {
  await browser.close();
}

await fs.writeFile(path.join(outputDir, "capture-results.json"), `${JSON.stringify(results, null, 2)}\n`, "utf8");
for (const result of results) {
  console.log(`${result.key} ${result.viewport} HTTP ${result.status} ${result.screenshot} blocked=${JSON.stringify(result.blockedMethods)} matrixRows=${result.matrixRows} freeZeroHistory=${result.zeroFreePriceInHistory}`);
}
