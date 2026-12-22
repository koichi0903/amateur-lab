import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright-core";
import sharp from "sharp";

const baseUrl = process.env.AUDIT_BASE_URL ?? "http://127.0.0.1:3125";
const outputDir = "C:\\Users\\DELL\\hp-final-2026-12-22\\qa-captures";
const defaultPhase = process.env.CAPTURE_PHASE ?? "initial";
const onlyPages = process.env.CAPTURE_ONLY?.split(",").map((value) => value.trim()).filter(Boolean) ?? null;
const onlyWidths = process.env.CAPTURE_WIDTHS?.split(",").map((value) => Number(value.trim())).filter((value) => [390, 1440].includes(value)) ?? [1440, 390];
const browser = await chromium.launch({
  args: ["--no-sandbox"],
  executablePath: "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  headless: true,
});
await mkdir(outputDir, { recursive: true });

const results = [];
const blocked = [];
const routes = [
  ["top", "/"],
  ["sale", "/sale"],
  ["sale-year-end-2026", "/sale/value/year-end-2026"],
  ["amateur", "/amateur"],
  ["actress-many", "/actress/%E5%A4%A9%E9%A6%AC%E3%82%86%E3%81%84"],
  ["work-471273", "/works/471273"],
  ["feed", "/feed"],
];

async function installGuard(page, label, width, failedImages) {
  await page.route("**/*", async (route) => {
    const request = route.request();
    if (request.method() !== "GET") {
      const item = { page: label, width, method: request.method(), resourceType: request.resourceType(), url: request.url() };
      blocked.push(item);
      await route.abort("blockedbyclient");
      return;
    }
    await route.continue();
  });
  page.on("requestfailed", (request) => {
    if (request.resourceType() === "image") failedImages.push({ url: request.url(), reason: request.failure()?.errorText ?? "request failed" });
  });
}

async function discoverRoutes() {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } });
  await installGuard(page, "route-discovery", 1440, []);
  await page.goto(`${baseUrl}/actress?sort=count-asc`, { waitUntil: "domcontentloaded", timeout: 180000 });
  const lightActress = await page.locator('main a[href^="/actress/"]').evaluateAll((links) => links.map((link) => ({ href: link.getAttribute("href"), name: link.innerText.trim() })).find((x) => x.href && x.name));
  await page.goto(`${baseUrl}/sale`, { waitUntil: "domcontentloaded", timeout: 180000 });
  const works = await page.locator('main a[href^="/works/"]').evaluateAll((links) => [...new Map(links.map((link) => [link.getAttribute("href"), { href: link.getAttribute("href"), title: link.innerText.trim() }])).values()].filter((x) => x.href && /^\/works\/\d+/.test(x.href)).slice(0, 3));
  await page.close();
  const additions = [];
  if (lightActress?.href && !routes.some((x) => x[1] === lightActress.href)) additions.push(["actress-few", lightActress.href]);
  for (const work of works.slice(0, 2)) if (!routes.some((x) => x[1] === work.href)) additions.push([`work-sample-${additions.filter((x) => x[0].startsWith("work-sample")).length + 1}`, work.href]);
  return { routes: [...routes, ...additions], discovered: { lightActress, works } };
}

async function capture(label, path, width, phase = defaultPhase) {
  const page = await browser.newPage({ viewport: { width, height: 1100 }, deviceScaleFactor: 1 });
  const failedImageRequests = [];
  const imageResponses = new Map();
  await installGuard(page, `${phase}-${label}`, width, failedImageRequests);
  page.on("response", (response) => {
    if (response.request().resourceType() === "image") imageResponses.set(response.url(), response.status());
  });
  const response = await page.goto(`${baseUrl}${path}`, { waitUntil: "domcontentloaded", timeout: 180000 });
  await page.locator("body").waitFor();
  await page.waitForTimeout(800);
  await page.evaluate(async () => {
    document.documentElement.style.scrollBehavior = "auto";
    document.body.style.scrollBehavior = "auto";
    for (const image of document.images) image.loading = "eager";
    for (let y = 0; y < document.documentElement.scrollHeight; y += Math.max(350, Math.floor(innerHeight * 0.75))) {
      scrollTo(0, y);
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    await Promise.all([...document.images].map((image) => image.complete ? Promise.resolve() : Promise.race([
      new Promise((resolve) => { image.addEventListener("load", resolve, { once: true }); image.addEventListener("error", resolve, { once: true }); }),
      new Promise((resolve) => setTimeout(resolve, 6000)),
    ])));
    scrollTo(0, 0);
    await new Promise((resolve) => setTimeout(resolve, 150));
  });
  const imageRetryResults = await page.evaluate(async () => Promise.all([...document.images]
    .filter((image) => !(image.complete && image.naturalWidth > 0) && (image.currentSrc || image.src))
    .map(async (image) => {
      const source = image.currentSrc || image.src;
      const probe = new Image();
      const outcome = await new Promise((resolve) => {
        const timer = setTimeout(() => resolve({ outcome: "timeout", naturalWidth: probe.naturalWidth }), 10000);
        probe.onload = () => { clearTimeout(timer); resolve({ outcome: "loaded", naturalWidth: probe.naturalWidth }); };
        probe.onerror = () => { clearTimeout(timer); resolve({ outcome: "error", naturalWidth: 0 }); };
        probe.src = source;
      });
      if (outcome.naturalWidth > 0) {
        image.removeAttribute("srcset");
        image.src = source;
        await image.decode().catch(() => undefined);
      }
      return { source, ...outcome };
    })));
  const suffix = width === 1440 ? "pc" : "mobile";
  const stem = `${phase}-${label}-${suffix}`;
  const fullPath = `${outputDir}\\${stem}.png`;
  const firstPath = `${outputDir}\\${stem}-first-screen.png`;
  await page.evaluate(() => { document.documentElement.style.scrollBehavior = "auto"; window.scrollTo(0, 0); });
  await page.waitForFunction(() => window.scrollY === 0, { timeout: 5000 });
  await page.screenshot({ path: firstPath, fullPage: false, animations: "disabled", timeout: 90000 });
  await page.screenshot({ path: fullPath, fullPage: true, animations: "disabled", timeout: 90000 });
  await page.evaluate(() => { document.documentElement.style.scrollBehavior = "auto"; window.scrollTo(0, 0); });
  await page.waitForFunction(() => window.scrollY === 0, { timeout: 5000 });
  let makerChipCheck = null;
  const chipSection = page.locator('section[aria-labelledby="actress-maker-hubs"]');
  if (await chipSection.count()) {
    const chips = chipSection.locator("li");
    const initialCount = await chips.count();
    const expand = chipSection.getByRole("button", { name: /メーカーをすべて見る/ });
    const hasExpand = (await expand.count()) > 0;
    let expandedCount = initialCount;
    let collapsedCount = initialCount;
    if (hasExpand) {
      await expand.click();
      expandedCount = await chips.count();
      const collapse = chipSection.getByRole("button", { name: "メーカーを閉じる" });
      if (await collapse.count()) {
        await collapse.click();
        collapsedCount = await chips.count();
      }
    }
    makerChipCheck = { initialCount, hasExpand, expandedCount, collapsedCount };
  }
  const metrics = await page.evaluate(() => {
    const text = document.body.innerText;
    const images = [...document.images].map((img) => ({ src: img.currentSrc || img.src, alt: img.alt, loaded: img.complete && img.naturalWidth > 0, naturalWidth: img.naturalWidth, visible: !!img.getClientRects().length && getComputedStyle(img).visibility !== "hidden" }));
    const anchors = [...document.querySelectorAll("a[href]")].map((a) => ({ href: a.href, text: (a.innerText || a.getAttribute("aria-label") || "").trim(), sponsored: (a.rel || "").includes("sponsored") }));
    const affiliateLinks = anchors.filter((a) => /al\.(?:dmm|fanza)\.co\.jp/i.test(a.href) || /[?&](?:af_id|affiliate_id|affi_id)=/i.test(a.href) || a.sponsored);
    const articles = [...document.querySelectorAll("article")].map((a, index) => {
      const box = a.getBoundingClientRect();
      const title = a.querySelector("h2,h3") ?? a;
      const titleBox = title.getBoundingClientRect();
      const buttons = [...a.querySelectorAll("a,button")].filter((x) => getComputedStyle(x).display !== "none");
      const price = [...a.querySelectorAll("p,span,strong")].find((x) => /¥|円/.test(x.textContent || ""));
      return { index, title: title.innerText.trim(), x: box.x, y: box.y, width: box.width, height: box.height, titleClipped: title.scrollWidth > title.clientWidth + 2, titleLineCount: Math.round(titleBox.height / (parseFloat(getComputedStyle(title).lineHeight) || 20)), priceY: price?.getBoundingClientRect().y ?? null, buttonY: buttons.at(-1)?.getBoundingClientRect().y ?? null, hrefs: buttons.map((x) => x.href).filter(Boolean) };
    });
    const shelves = [];
    for (const article of articles) {
      const row = shelves.find((s) => Math.abs(s.y - article.y) < 4);
      if (row) row.cards.push(article); else shelves.push({ y: article.y, cards: [article] });
    }
    const firstShelfDeltas = shelves.filter((x) => x.cards.length > 1).slice(0, 12).map((s) => ({ y: s.y, heightDelta: Math.max(...s.cards.map((c) => c.height)) - Math.min(...s.cards.map((c) => c.height)), priceYDelta: (() => { const ys = s.cards.map((c) => c.priceY).filter((y) => y != null); return ys.length > 1 ? Math.max(...ys) - Math.min(...ys) : null; })(), buttonYDelta: (() => { const ys = s.cards.map((c) => c.buttonY).filter((y) => y != null); return ys.length > 1 ? Math.max(...ys) - Math.min(...ys) : null; })() }));
    const chipsSection = document.querySelector('section[aria-labelledby="actress-maker-hubs"]');
    return {
      title: document.title, h1: document.querySelector("h1")?.innerText ?? null, bodyText: text,
      unknownCount: (text.match(/未確認/g) ?? []).length,
      internalCopyMatches: text.split(/\n/).map((line) => line.trim()).filter((line) => /運営側|内部|計算式|算出方法|システム上|データ取得の仕組み|APIから取得|スクレイピング|クロール/.test(line)),
      currencyTokens: [...text.matchAll(/[¥￥]\s*[\d,]+|[\d,]+\s*円/g)].map((match) => match[0]),
      dateTokens: [...text.matchAll(/20\d{2}[年\/-]\d{1,2}[月\/-]\d{1,2}日?/g)].map((match) => match[0]),
      discountTokens: [...text.matchAll(/\d{1,3}\s*%\s*OFF/gi)].map((match) => match[0]),
      countLabels: text.split(/\n/).map((line) => line.trim()).filter((line) => /対象件数|セール中\s*\d|掲載中/.test(line)),
      imageCount: images.length, failedImages: images.filter((x) => !x.loaded || x.naturalWidth === 0), visibleImages: images.filter((x) => x.visible).length,
      firstViewportImages: images.filter((x) => x.visible && x.loaded && (() => { const image = [...document.images].find((item) => (item.currentSrc || item.src) === x.src); if (!image) return false; const rect = image.getBoundingClientRect(); return rect.bottom > 0 && rect.top < innerHeight && rect.right > 0 && rect.left < innerWidth; })()).length,
      horizontalOverflow: document.documentElement.scrollWidth > innerWidth,
      scrollWidth: document.documentElement.scrollWidth, viewportWidth: innerWidth,
      articleCount: articles.length, articles, shelfAlignment: firstShelfDeltas,
      affiliateLinks, chips: chipsSection ? { count: chipsSection.querySelectorAll("li").length, button: chipsSection.querySelector("button")?.innerText ?? null } : null,
      rawText: text,
    };
  });
  const imageRequestFailures = failedImageRequests.length;
  const failedVisibleImages = metrics.failedImages.filter((x) => x.visible);
  const responseStatuses = Object.fromEntries([...imageResponses.entries()]);
  const result = { page: label, path, width, phase, httpStatus: response?.status() ?? null, ...metrics, imageRetryResults, imageResponseStatuses: responseStatuses, makerChipCheck, failedVisibleImages, failedImageRequests: imageRequestFailures, capture: `${stem}.png`, firstScreenCapture: `${stem}-first-screen.png` };
  await page.close();
  return result;
}

try {
  const discovery = await discoverRoutes();
  for (const [label, path] of discovery.routes.filter(([label]) => !onlyPages || onlyPages.includes(label))) {
    for (const width of onlyWidths) {
      const result = await capture(label, path, width);
      results.push(result);
      console.log(`${label} ${width}: HTTP ${result.httpStatus}; images ${result.imageCount}, failed ${result.failedImages.length}; overflow ${result.horizontalOverflow}`);
    }
  }
  const byMethod = Object.fromEntries([...new Set(blocked.map((x) => x.method))].sort().map((method) => [method, blocked.filter((x) => x.method === method).length]));
  const summary = { baseUrl, discovered: discovery.discovered, blockedNonGetCount: blocked.length, blockedNonGetByMethod: byMethod, blockedNonGet: blocked, results: results.map(({ rawText, ...r }) => r) };
  await writeFile(`${outputDir}\\${defaultPhase}-audit-data.json`, `${JSON.stringify(summary, null, 2)}\n`, "utf8");
  console.log(JSON.stringify({ routeCount: discovery.routes.length, captures: results.length, blockedNonGetCount: blocked.length, blockedNonGetByMethod: byMethod, discovery: discovery.discovered }, null, 2));
} finally {
  await browser.close();
}
