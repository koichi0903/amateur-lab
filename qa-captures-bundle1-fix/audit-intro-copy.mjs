import fs from "node:fs/promises";
import { chromium } from "playwright-core";
const browserPath = process.env.MYFANS_QA_BROWSER ?? "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const browser = await chromium.launch({ executablePath: browserPath, headless: true, args: ["--disable-gpu", "--no-sandbox"] });
const rows = [];
try {
  for (const [handle, expected] of [["NTR_Woman", "確認できたプラン情報と作品の記録をまとめています"], ["jukiya_erotame", "確認できたプラン情報と作品の記録をまとめています"], ["airi_yanooo", "作品のプレビューと、確認できたプラン情報をまとめています"]]) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
    let blockedNonGetRequestCount = 0;
    const blockedNonGetMethods = {};
    await page.route("**/*", async (route) => {
      const method = route.request().method().toUpperCase();
      if (method !== "GET") { blockedNonGetRequestCount++; blockedNonGetMethods[method] = (blockedNonGetMethods[method] ?? 0) + 1; await route.abort("blockedbyclient"); return; }
      await route.continue();
    });
    const response = await page.goto(`http://127.0.0.1:3222/myfans/creators/${encodeURIComponent(handle)}`, { waitUntil: "domcontentloaded", timeout: 60000 });
    const intro = await page.locator("main p").filter({ hasText: /確認できたプラン情報と作品の記録をまとめています|作品のプレビューと、確認できたプラン情報をまとめています/ }).first().innerText();
    const images = await page.evaluate(() => [...document.images].map(i => ({src: i.currentSrc || i.src, ok: i.complete && i.naturalWidth > 0})));
    rows.push({ handle, status: response?.status(), intro, expected, matchesExpected: intro === expected, viewportWidth: 1440, imageFailures: images.filter(x => !x.ok).length, blockedNonGetRequestCount, blockedNonGetMethods });
    await page.close();
  }
} finally { await browser.close(); }
await fs.writeFile("qa-captures-bundle1-fix/intro-copy-audit.json", JSON.stringify(rows, null, 2) + "\n", "utf8");
console.log(JSON.stringify(rows));
if (rows.some(x => x.status !== 200 || !x.matchesExpected || x.imageFailures !== 0)) process.exitCode = 1;