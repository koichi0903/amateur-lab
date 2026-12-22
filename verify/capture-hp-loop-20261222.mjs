import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import sharp from "sharp";

const baseUrl = process.env.AUDIT_BASE_URL ?? "http://127.0.0.1:3122";
const outputDir = new URL("./hp-loop2-20261222/", import.meta.url);
const routes = [
  ["top", "/"],
  ["sale-year-end-2026", "/sale/value/year-end-2026"],
  ["amateur", "/amateur"],
  ["actress-tenma-yui", "/actress/%E5%A4%A9%E9%A6%AC%E3%82%86%E3%81%84"],
  ["work-471273", "/works/471273"],
  ["feed", "/feed"],
];
const only = process.env.CAPTURE_ONLY;
const selectedRoutes = only ? routes.filter(([name]) => only.split(",").includes(name)) : routes;
const onlyMobile = process.env.CAPTURE_MOBILE_ONLY === "1";

await mkdir(outputDir, { recursive: true });
const browser = await chromium.launch({
  args: ["--no-sandbox"],
  executablePath: "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  headless: true,
});

try {
  const results = [];
  for (const [name, route] of selectedRoutes) {
    for (const width of onlyMobile ? [390] : [1440, 390]) {
      const page = await browser.newPage({ viewport: { width, height: 1100 }, deviceScaleFactor: 1 });
      const failedRequests = [];
      const imageResponses = new Map();
      const blockedLocalMethods = [];
      // Install before the first navigation: no non-GET request reaches any origin.
      await page.route("**/*", async (route) => {
        const request = route.request();
        if (request.method() !== "GET") {
          blockedLocalMethods.push({ method: request.method(), url: request.url(), resourceType: request.resourceType() });
          await route.abort("blockedbyclient");
          return;
        }
        await route.continue();
      });
      page.on("requestfailed", (request) => {
        if (request.resourceType() === "image") failedRequests.push({ url: request.url(), reason: request.failure()?.errorText ?? "request failed" });
      });
      page.on("response", (imageResponse) => {
        if (imageResponse.request().resourceType() === "image") imageResponses.set(imageResponse.url(), imageResponse.status());
      });
      const response = await page.goto(`${baseUrl}${route}`, { waitUntil: "domcontentloaded", timeout: 180_000 });
      await page.locator("body").waitFor();
      await page.waitForTimeout(500);

      await page.evaluate(async () => {
        const step = Math.max(300, Math.floor(window.innerHeight * 0.75));
        for (let y = 0; y < document.documentElement.scrollHeight; y += step) {
          window.scrollTo(0, y);
          await new Promise((resolve) => setTimeout(resolve, 180));
          const visible = [...document.images].filter((image) => {
            const rect = image.getBoundingClientRect();
            return rect.bottom > 0 && rect.top < window.innerHeight;
          });
          await Promise.all(visible.map(async (image) => {
            if (image.complete && image.naturalWidth > 0) return;
            await Promise.race([
              new Promise((resolve) => image.addEventListener("load", resolve, { once: true })),
              new Promise((resolve) => image.addEventListener("error", resolve, { once: true })),
              new Promise((resolve) => setTimeout(resolve, 15_000)),
            ]);
          }));
        }
        const root = document.documentElement;
        const priorScrollBehavior = root.style.scrollBehavior;
        root.style.scrollBehavior = "auto";
        window.scrollTo(0, 0);
        await new Promise((resolve) => {
          const startedAt = performance.now();
          const check = () => window.scrollY === 0 || performance.now() - startedAt > 5_000
            ? resolve()
            : requestAnimationFrame(check);
          check();
        });
        root.style.scrollBehavior = priorScrollBehavior;
        await new Promise((resolve) => setTimeout(resolve, 200));
        const images = [...document.images];
        await Promise.all(images.map(async (image) => {
          if (!image.complete) await Promise.race([
            new Promise((resolve) => image.addEventListener("load", resolve, { once: true })),
            new Promise((resolve) => image.addEventListener("error", resolve, { once: true })),
            new Promise((resolve) => setTimeout(resolve, 15_000)),
          ]);
          if (image.complete && image.naturalWidth === 0 && image.src) {
            const source = image.currentSrc || image.src;
            image.removeAttribute("srcset");
            image.removeAttribute("src");
            image.src = source;
            await Promise.race([
              new Promise((resolve) => image.addEventListener("load", resolve, { once: true })),
              new Promise((resolve) => image.addEventListener("error", resolve, { once: true })),
              new Promise((resolve) => setTimeout(resolve, 15_000)),
            ]);
          }
          if (image.complete && image.naturalWidth > 0 && image.decode) await image.decode().catch(() => undefined);
        }));
      });
      await page.waitForFunction(() => window.scrollY === 0, { timeout: 5_000 });

      const imageRetries = await page.evaluate(async () => {
        const results = [];
        for (const image of [...document.images]) {
          if (image.complete && image.naturalWidth > 0) continue;
          const source = image.currentSrc || image.src;
          if (!source) continue;
          const probe = new Image();
          const result = await new Promise((resolve) => {
            probe.onload = () => resolve({ naturalWidth: probe.naturalWidth, outcome: "loaded" });
            probe.onerror = () => resolve({ naturalWidth: 0, outcome: "error" });
            probe.src = source;
            setTimeout(() => resolve({ naturalWidth: probe.naturalWidth, outcome: "timeout" }), 20_000);
          });
          if (result.naturalWidth > 0) {
            image.removeAttribute("srcset");
            image.src = source;
            await image.decode().catch(() => undefined);
          }
          results.push({ source, ...result });
        }
        return results;
      });

      const loadedImageReport = await page.evaluate(() => [...document.images].map((image) => ({
        url: image.currentSrc || image.src,
        alt: image.alt,
        complete: image.complete,
        naturalWidth: image.naturalWidth,
        naturalHeight: image.naturalHeight,
        visible: (() => {
          const style = getComputedStyle(image);
          return style.display !== "none" && style.visibility !== "hidden" && image.getClientRects().length > 0;
        })(),
      })));
      const imageReport = loadedImageReport.map((image) => ({ ...image, responseStatus: imageResponses.get(image.url) ?? null }));
      const placeholderReport = await page.locator("div").evaluateAll((divs) => divs.filter((div) => div.children.length === 0 && /^(NO IMAGE|画像なし)$/.test((div.textContent ?? "").trim())).map((div) => {
        const style = getComputedStyle(div);
        return { visible: style.display !== "none" && style.visibility !== "hidden" && div.getClientRects().length > 0 };
      }));
      const visibleImageReport = imageReport.filter((image) => image.visible);
      const hiddenImageReport = imageReport.filter((image) => !image.visible);
      const noImagePlaceholderCount = placeholderReport.filter((placeholder) => placeholder.visible).length;
      const hiddenPlaceholderCount = placeholderReport.length - noImagePlaceholderCount;
      const failedImages = visibleImageReport.filter((image) => image.naturalWidth === 0 || (image.responseStatus != null && image.responseStatus >= 400));
      const unsettledImages = visibleImageReport.filter((image) => !image.complete);
      const bodyText = await page.locator("body").innerText();
      const unknownCount = (bodyText.match(/未確認/g) ?? []).length;
      const hiddenFailureCopyCount = (bodyText.match(/(?:価格履歴|作品欄の一部|作品棚の一部|一部の素人作品データ)を読み込めませんでした/g) ?? []).length;
      const filename = `${name}-${width === 1440 ? "pc" : "mobile"}.png`;
      const screenshotPath = fileURLToPath(new URL(filename, outputDir));
      const pageHeight = await page.evaluate(() => document.documentElement.scrollHeight);
      if (pageHeight > 14_000) {
        const segmentHeight = 900;
        const segments = [];
        await page.evaluate(() => { document.documentElement.style.scrollBehavior = "auto"; });
        await page.evaluate(() => {
          for (const element of document.querySelectorAll("body *")) {
            const position = getComputedStyle(element).position;
            if (position === "fixed" || position === "sticky") element.setAttribute("data-capture-overlay", "true");
          }
        });
        for (let y = 0; y < pageHeight; y += segmentHeight) {
          const target = Math.min(y, pageHeight - 1100);
          await page.evaluate((offset) => window.scrollTo(0, offset), target);
          await page.waitForFunction((offset) => Math.abs(window.scrollY - offset) < 2, target, { timeout: 5000 });
          await page.waitForTimeout(100);
          await page.evaluate((hide) => {
            for (const element of document.querySelectorAll('[data-capture-overlay="true"]')) {
              element.style.visibility = hide ? "hidden" : "";
            }
          }, y > 0);
          const viewport = await page.screenshot({ fullPage: false });
          const height = Math.min(segmentHeight, pageHeight - y);
          const segment = await sharp(viewport).extract({ left: 0, top: y - target, width, height }).png().toBuffer();
          segments.push({ input: segment, top: y, left: 0 });
        }
        await sharp({ create: { width, height: pageHeight, channels: 4, background: "white" } })
          .composite(segments)
          .png()
          .toFile(screenshotPath);
        await page.evaluate(() => {
          for (const element of document.querySelectorAll('[data-capture-overlay="true"]')) {
            element.style.visibility = "";
            element.removeAttribute("data-capture-overlay");
          }
        });
        await page.evaluate(() => window.scrollTo(0, 0));
      } else {
        await page.screenshot({ path: screenshotPath, fullPage: true });
      }
      results.push({
        page: name,
        route,
        width,
        status: response?.status() ?? null,
        unknownCount,
        hiddenFailureCopyCount,
        imgElementCount: imageReport.length,
        visibleImageElementCount: visibleImageReport.length,
        hiddenImageElementCount: hiddenImageReport.length,
        noImagePlaceholderCount,
        hiddenPlaceholderCount,
        imageTotal: visibleImageReport.length + noImagePlaceholderCount,
        imageFailureCount: failedImages.length + noImagePlaceholderCount,
        unsettledImageCount: unsettledImages.length,
        failedImages,
        failedImageRequests: failedRequests,
        imageRetries,
        blockedLocalMethods,
        screenshot: filename,
      });
      console.log(`${name} ${width}px: HTTP ${response?.status() ?? "n/a"}, images ${imageReport.length}, failed ${failedImages.length}, non-GET blocked ${blockedLocalMethods.length}`);
      await page.close();
    }
  }
  await writeFile(new URL("capture-results.json", outputDir), `${JSON.stringify(results, null, 2)}\n`, "utf8");
  console.log(JSON.stringify(results, null, 2));
  if (results.some((result) => result.status !== 200 || result.unknownCount !== 0 || result.hiddenFailureCopyCount !== 0 || result.imageFailureCount !== 0 || result.unsettledImageCount !== 0)) process.exitCode = 1;
} finally {
  await browser.close();
}
