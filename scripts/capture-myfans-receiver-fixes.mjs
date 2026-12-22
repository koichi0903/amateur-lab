import fs from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright-core";

const outputDir = process.argv[2] ?? "C:\\Users\\DELL\\receiver-fixes-2026-12-22\\qa-captures";
const baseUrl = process.argv[3] ?? "http://127.0.0.1:3222";
const topOnly = process.argv.includes("--top-only");
const browserPath = process.env.MYFANS_QA_BROWSER ?? "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const pages = [
  { slug: "myfans", route: "/myfans?__localPreview=1", hero: "main video" },
  { slug: "alain", route: "/myfans/creators/alain?__localPreview=1", hero: "main video" },
  { slug: "ibu", route: "/myfans/creators/msr_466?__localPreview=1", hero: "main video" },
  { slug: "maichan", route: "/myfans/creators/hentaicouplejp?__localPreview=1", hero: "main video" },
  { slug: "yano-airi", route: "/myfans/creators/airi_yanooo?__localPreview=1", hero: "main video" },
  { slug: "mito-akane", route: "/myfans/creators/mitoakane?__localPreview=1", hero: "main video" },
];
const selectedPages = topOnly ? pages.slice(0, 1) : pages;

await fs.mkdir(outputDir, { recursive: true });
const browser = await chromium.launch({ executablePath: browserPath, headless: true, args: ["--disable-gpu", "--no-sandbox"] });
try {
  for (const [index, pageSpec] of selectedPages.entries()) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
    const url = new URL(pageSpec.route, baseUrl).toString();
    const response = await page.goto(url, { waitUntil: "networkidle", timeout: 60000 });
    if (!response?.ok()) throw new Error(`${pageSpec.slug}: page HTTP ${response?.status() ?? "no response"}`);
    await page.locator("main").waitFor();
    await page.locator("img").evaluateAll((images) => images.forEach((image) => { image.loading = "eager"; }));
    await page.waitForTimeout(500);
    await page.screenshot({ path: path.join(outputDir, `${String(index + 1).padStart(2, "0")}-${pageSpec.slug}-desktop-1440.png`), fullPage: true, animations: "disabled" });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(450);
    await page.screenshot({ path: path.join(outputDir, `${String(index + 1).padStart(2, "0")}-${pageSpec.slug}-mobile-390.png`), fullPage: true, animations: "disabled" });

    if (!topOnly) await page.setViewportSize({ width: 1440, height: 1000 });
    const hero = page.locator(pageSpec.hero).first();
    let frameResult = { status: "no-hero-video" };
    if (!topOnly && await hero.count()) {
      frameResult = await hero.evaluate(async (video) => {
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
      });
      await hero.scrollIntoViewIfNeeded();
      await page.screenshot({ path: path.join(outputDir, `${String(index + 1).padStart(2, "0")}-${pageSpec.slug}-hero-0000.png`), clip: await hero.boundingBox(), animations: "disabled" });
    }
    console.log(JSON.stringify({ page: pageSpec.slug, status: response.status(), frameResult }));
    await page.close();
  }
} finally {
  await browser.close();
}
