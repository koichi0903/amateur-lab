import fs from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright-core";

const args = process.argv.slice(2);
const value = (key, fallback) => args.find((arg) => arg.startsWith(`${key}=`))?.slice(key.length + 1) ?? fallback;
const routePath = value("--route", "/");
const outputPath = value("--output", "artifacts/delivery-audit");
const width = Number(value("--width", "1440"));
const height = Number(value("--height", "1100"));
const baseUrl = value("--base", "http://127.0.0.1:3100");
const shouldThrow = args.includes("--throw");
const auditShelves = args.includes("--audit-shelves");
const browserPath = process.env.AUDIT_BROWSER ?? "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";

await fs.mkdir(outputPath, { recursive: true });
const browser = await chromium.launch({ executablePath: browserPath, headless: true, args: ["--disable-gpu", "--no-sandbox"] });
const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
let blockedNonGet = 0;
const pageErrors = [];
page.on("pageerror", (error) => pageErrors.push(error.message));
await page.route("**/*", async (route) => {
  const method = route.request().method().toUpperCase();
  if (method !== "GET") {
    blockedNonGet += 1;
    await route.abort("blockedbyclient");
    return;
  }
  if (auditShelves && route.request().resourceType() === "image") {
    await route.abort("blockedbyclient");
    return;
  }
  await route.continue();
});

try {
  const response = await page.goto(new URL(routePath, baseUrl).toString(), { waitUntil: "domcontentloaded", timeout: 90000 });
  if (!response?.ok()) throw new Error(`Navigation failed with HTTP ${response?.status() ?? "no response"}`);
  if (shouldThrow) {
    await page.waitForTimeout(1500);
    await page.getByRole("button", { name: "ローカル検証用の例外を発生" }).click();
    try {
      await page.getByRole("heading", { name: "ページを表示できませんでした" }).waitFor({ timeout: 10000 });
    } catch {
      console.error(JSON.stringify({ body: (await page.locator("body").innerText()).slice(0, 1200), pageErrors }));
      throw new Error("The local exception did not render the expected error boundary.");
    }
  } else {
    await page.locator("main").waitFor();
    await page.waitForTimeout(1200);
  }
  const bodyText = await page.locator("body").innerText();
  if (bodyText.includes("Application error: a client-side exception has occurred")) throw new Error("Next default English client error text was rendered");
  const shelfAudit = auditShelves ? await page.evaluate(() => {
    const bySection = new Map();
    for (const anchor of document.querySelectorAll('main a[href^="/works/"], main a[href^="/amateur/"]')) {
      const itemPath = new URL(anchor.href).pathname;
      const section = anchor.closest("section");
      if (!section) continue;
      const heading = section.querySelector("h2, h3")?.textContent?.trim() || "(section without heading)";
      const items = bySection.get(heading) ?? new Set();
      items.add(itemPath);
      bySection.set(heading, items);
    }
    const occurrences = new Map();
    for (const [heading, items] of bySection) for (const item of items) {
      const shelves = occurrences.get(item) ?? [];
      shelves.push(heading);
      occurrences.set(item, shelves);
    }
    const duplicates = [...occurrences.entries()].filter(([, shelves]) => shelves.length > 1)
      .map(([item, shelves]) => ({ item, shelves }));
    return { shelfCount: bySection.size, duplicateWorkCount: duplicates.length, duplicates, shelfCounts: Object.fromEntries([...bySection].map(([heading, items]) => [heading, items.size])) };
  })() : undefined;
  const screenshot = path.join(outputPath, `${routePath.replace(/[^a-z0-9]+/gi, "_").replace(/^_+|_+$/g, "") || "home"}-${width}x${height}.png`);
  const captureSession = await page.context().newCDPSession(page);
  const { data } = await captureSession.send("Page.captureScreenshot", { format: "png", fromSurface: true, captureBeyondViewport: false });
  await fs.writeFile(screenshot, Buffer.from(data, "base64"));
  await captureSession.detach();
  console.log(JSON.stringify({ route: routePath, status: response.status(), screenshot, viewport: `${width}x${height}`, blockedNonGet, pageErrors, ...(shelfAudit ? { shelfAudit } : {}) }));
} finally {
  await browser.close();
}
