import { chromium } from "playwright-core";

const width = Number(process.argv.find((arg) => arg.startsWith("--width="))?.slice(8) ?? 1440);
const height = Number(process.argv.find((arg) => arg.startsWith("--height="))?.slice(9) ?? 1100);
const browserPath = process.env.AUDIT_BROWSER ?? "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const browser = await chromium.launch({ executablePath: browserPath, headless: true, args: ["--disable-gpu", "--no-sandbox"] });
const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
let blockedNonGet = 0;
await page.route("**/*", async (route) => {
  if (route.request().method().toUpperCase() !== "GET") {
    blockedNonGet += 1;
    await route.abort("blockedbyclient");
    return;
  }
  await route.continue();
});

try {
  const response = await page.goto("http://127.0.0.1:3101/", { waitUntil: "domcontentloaded", timeout: 90_000 });
  if (!response?.ok()) throw new Error(`Navigation failed with HTTP ${response?.status() ?? "no response"}`);
  await page.locator("main").waitFor();
  await page.waitForTimeout(1_200);
  const anchors = await page.locator('main a[href^="/works/"], main a[href^="/amateur/"]').evaluateAll((elements) => elements.map((anchor) => {
    const section = anchor.closest("section");
    return {
      path: new URL(anchor.href).pathname,
      heading: section?.querySelector("h2, h3")?.textContent?.trim() || "(section without heading)",
    };
  }));
  const bySection = new Map();
  for (const { path, heading } of anchors) {
    if (!/^\/works\/\d+$/.test(path) && !/^\/amateur\/[A-Za-z0-9_-]+$/.test(path)) continue;
    if (/^\/amateur\/(?:search|sale|guides|actress|maker|genre|personal-pick)$/.test(path)) continue;
    const items = bySection.get(heading) ?? new Set();
    items.add(path);
    bySection.set(heading, items);
  }
  const occurrences = new Map();
  for (const [heading, items] of bySection) for (const item of items) {
    const shelves = occurrences.get(item) ?? [];
    shelves.push(heading);
    occurrences.set(item, shelves);
  }
  const duplicates = [...occurrences].filter(([, shelves]) => shelves.length > 1).map(([path, shelves]) => ({ path, shelves }));
  console.log(JSON.stringify({ width, height, status: response.status(), shelfCount: bySection.size, duplicateWorkCount: duplicates.length, duplicates, shelfCounts: Object.fromEntries([...bySection].map(([heading, items]) => [heading, items.size])), blockedNonGet }));
  if (duplicates.length) process.exitCode = 1;
} finally {
  await browser.close();
}
