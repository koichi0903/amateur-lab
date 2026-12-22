import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import sharp from "sharp";

const baseUrl = process.env.AUDIT_BASE_URL ?? "http://127.0.0.1:3122";
const outputDir = "C:\\Users\\DELL\\hp-loop3-2026-12-22\\qa-captures";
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
  for (const [name, route] of routes) {
    for (const width of [1440, 390]) {
      const page = await browser.newPage({ viewport: { width, height: 1100 }, deviceScaleFactor: 1 });
      const blockedLocalMethods = [];
      // This guard is deliberately installed before the first navigation on every page.
      await page.route("**/*", async (requestRoute) => {
        const request = requestRoute.request();
        if (request.method() !== "GET") {
          const item = { page: name, width, method: request.method(), resourceType: request.resourceType(), url: request.url() };
          blockedLocalMethods.push(item);
          blocked.push(item);
          await requestRoute.abort("blockedbyclient");
          return;
        }
        await requestRoute.continue();
      });
      const imageStatuses = new Map();
      const failedImageRequests = [];
      page.on("response", (imageResponse) => {
        if (imageResponse.request().resourceType() === "image") imageStatuses.set(imageResponse.url(), imageResponse.status());
      });
      page.on("requestfailed", (request) => {
        if (request.resourceType() === "image") failedImageRequests.push({ url: request.url(), reason: request.failure()?.errorText ?? "request failed" });
      });
      const response = await page.goto(`${baseUrl}${route}`, { waitUntil: "domcontentloaded", timeout: 180_000 });
      await page.locator("body").waitFor();
      await page.waitForTimeout(500);
      await page.evaluate(async () => {
        const step = Math.max(300, Math.floor(window.innerHeight * 0.75));
        for (let y = 0; y < document.documentElement.scrollHeight; y += step) {
          window.scrollTo(0, y);
          for (const image of document.images) image.loading = "eager";
          await new Promise((resolve) => setTimeout(resolve, 100));
        }
        window.scrollTo(0, 0);
        await new Promise((resolve) => setTimeout(resolve, 100));
        await Promise.all([...document.images].map(async (image) => {
          if (!image.complete) await Promise.race([
            new Promise((resolve) => image.addEventListener("load", resolve, { once: true })),
            new Promise((resolve) => image.addEventListener("error", resolve, { once: true })),
            new Promise((resolve) => setTimeout(resolve, 4_000)),
          ]);
          if (image.complete && image.naturalWidth === 0 && image.src) {
            const source = image.currentSrc || image.src;
            image.removeAttribute("srcset");
            image.src = source;
            await Promise.race([
              new Promise((resolve) => image.addEventListener("load", resolve, { once: true })),
              new Promise((resolve) => image.addEventListener("error", resolve, { once: true })),
              new Promise((resolve) => setTimeout(resolve, 4_000)),
            ]);
          }
          if (image.complete && image.naturalWidth > 0 && image.decode) await image.decode().catch(() => undefined);
        }));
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
      });
      const imageRetries = await page.evaluate(async () => {
        return Promise.all([...document.images].filter((image) => !(image.complete && image.naturalWidth > 0)).map(async (image) => {
          const source = image.currentSrc || image.src;
          if (!source) return null;
          const probe = new Image();
          const result = await new Promise((resolve) => {
            probe.onload = () => resolve({ naturalWidth: probe.naturalWidth, outcome: "loaded" });
            probe.onerror = () => resolve({ naturalWidth: 0, outcome: "error" });
            probe.src = source;
            setTimeout(() => resolve({ naturalWidth: probe.naturalWidth, outcome: "timeout" }), 8_000);
          });
          if (result.naturalWidth > 0) {
            image.removeAttribute("srcset");
            image.src = source;
            await image.decode().catch(() => undefined);
          }
          return { source, ...result };
        }).filter(Boolean));
      });
      const text = await page.locator("body").innerText();
      const unknownCount = (text.match(/未確認/g) ?? []).length;
      const visibleImages = await page.locator("img").evaluateAll((images) => images.filter((image) => {
        const style = getComputedStyle(image);
        return style.display !== "none" && style.visibility !== "hidden" && image.getClientRects().length > 0;
      }).map((image) => ({ src: image.currentSrc || image.src, alt: image.alt, loaded: image.complete && image.naturalWidth > 0, naturalWidth: image.naturalWidth })));
      const suffix = width === 1440 ? "pc" : "mobile";
      const filename = `${name}-${suffix}.png`;
      if (name === "top" || name === "work-471273") {
        await page.screenshot({ path: fileURLToPath(new URL(`${name}-first-screen-${suffix}.png`, `file:///${outputDir.replaceAll("\\", "/")}/`)), fullPage: false });
      }
      const screenshotPath = fileURLToPath(new URL(filename, `file:///${outputDir.replaceAll("\\", "/")}/`));
      const pageHeight = await page.evaluate(() => document.documentElement.scrollHeight);
      if (name === "feed") {
        await page.screenshot({ path: screenshotPath, fullPage: false });
      } else {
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
          const target = Math.max(0, Math.min(y, pageHeight - 1100));
          await page.evaluate((offset) => window.scrollTo(0, offset), target);
          await page.waitForFunction((offset) => Math.abs(window.scrollY - offset) < 2, target, { timeout: 5000 });
          await page.waitForTimeout(80);
          await page.evaluate(() => {
            for (const element of document.querySelectorAll('[data-capture-overlay="true"]')) element.style.visibility = "hidden";
          });
          const viewport = await page.screenshot({ fullPage: false });
          const height = Math.min(segmentHeight, pageHeight - y);
          segments.push({ input: await sharp(viewport).extract({ left: 0, top: y - target, width, height }).png().toBuffer(), top: y, left: 0 });
        }
        await sharp({ create: { width, height: pageHeight, channels: 4, background: "white" } }).composite(segments).png().toFile(screenshotPath);
        await page.evaluate(() => {
          for (const element of document.querySelectorAll('[data-capture-overlay="true"]')) {
            element.style.visibility = "";
            element.removeAttribute("data-capture-overlay");
          }
          window.scrollTo(0, 0);
        });
      }
      let actressMakerChipCheck = null;
      if (name === "actress") {
        const section = page.locator('section[aria-labelledby="actress-maker-hubs"]');
        const chips = section.locator("li");
        const initialCount = await chips.count();
        const expand = section.getByRole("button", { name: /メーカーをすべて見る/ });
        const hasExpand = await expand.count() > 0;
        let expandedCount = initialCount;
        let collapsedAgain = !hasExpand;
        if (hasExpand) {
          await expand.click();
          expandedCount = await chips.count();
          const collapse = section.getByRole("button", { name: "メーカーを閉じる" });
          if (await collapse.count()) {
            await collapse.click();
            collapsedAgain = (await chips.count()) === initialCount;
          }
        }
        actressMakerChipCheck = { initialCount, hasExpand, expandedCount, collapsedAgain };
      }
      const saleFriendlyCopyVisible = name === "sale-value"
        ? await page.getByText("お得な作品から見られます", { exact: true }).count() > 0
        : null;
      const failedVisibleImages = visibleImages.filter((image) => !image.loaded || (imageStatuses.get(image.src) ?? 200) >= 400);
      results.push({ page: name, route, width, status: response?.status() ?? null, unknownCount, visibleImageCount: visibleImages.length, failedVisibleImages, imageRetries, failedImageRequests, blockedNonGet: blockedLocalMethods, actressMakerChipCheck, saleFriendlyCopyVisible, screenshot: filename });
      console.log(`${name} ${width}px: HTTP ${response?.status() ?? "n/a"}, visible images ${visibleImages.length}, non-GET blocked ${blockedLocalMethods.length}`);
      await page.close();
    }
  }

  for (const [sourceName, targetName] of [["before-top-pc.png", "before-top-first-screen-pc.png"], ["before-top-mobile.png", "before-top-first-screen-mobile.png"]]) {
    const source = fileURLToPath(new URL(sourceName, `file:///${outputDir.replaceAll("\\", "/")}/`));
    const metadata = await sharp(source).metadata();
    await sharp(source).extract({ left: 0, top: 0, width: Math.min(metadata.width ?? 1, sourceName.includes("mobile") ? 390 : 1440), height: Math.min(metadata.height ?? 1100, 1100) }).png()
      .toFile(fileURLToPath(new URL(targetName, `file:///${outputDir.replaceAll("\\", "/")}/`)));
  }
  const byMethod = Object.fromEntries([...new Set(blocked.map((item) => item.method))].sort().map((method) => [method, blocked.filter((item) => item.method === method).length]));
  await writeFile(fileURLToPath(new URL("capture-results.json", `file:///${outputDir.replaceAll("\\", "/")}/`)), `${JSON.stringify({ blockedNonGetCount: blocked.length, blockedNonGetByMethod: byMethod, results }, null, 2)}\n`, "utf8");
  console.log(JSON.stringify({ blockedNonGetCount: blocked.length, blockedNonGetByMethod: byMethod }, null, 2));
  if (results.some((result) => result.status !== 200 || result.unknownCount !== 0 || result.failedVisibleImages.length !== 0 || result.saleFriendlyCopyVisible === false || result.actressMakerChipCheck && (result.actressMakerChipCheck.hasExpand ? (result.actressMakerChipCheck.initialCount !== 8 || result.actressMakerChipCheck.expandedCount <= 8 || !result.actressMakerChipCheck.collapsedAgain) : result.actressMakerChipCheck.initialCount > 8))) process.exitCode = 1;
} finally {
  await browser.close();
}
