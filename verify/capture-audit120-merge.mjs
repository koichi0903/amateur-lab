import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const baseUrl = process.env.AUDIT_BASE_URL ?? "http://127.0.0.1:3122";
const outputDir = new URL("./audit120-merge/", import.meta.url);
const routes = [
  ["top", "/"],
  ["sale-year-end-2026", "/sale/value/year-end-2026"],
  ["amateur", "/amateur"],
  ["actress-tenma-yui", "/actress/%E5%A4%A9%E9%A6%AC%E3%82%86%E3%81%84"],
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
  for (const [name, route] of routes) {
    for (const width of [1440, 390]) {
      const page = await browser.newPage({ viewport: { width, height: 1100 }, deviceScaleFactor: 1 });
      const response = await page.goto(`${baseUrl}${route}`, { waitUntil: "domcontentloaded", timeout: 180_000 });
      await page.locator("body").waitFor();
      await page.waitForTimeout(1200);
      const bodyText = await page.locator("body").innerText();
      const unknownCount = (bodyText.match(/未確認/g) ?? []).length;
      const filename = `${name}-${width === 1440 ? "pc" : "mobile"}.png`;
      await page.screenshot({ path: fileURLToPath(new URL(filename, outputDir)), fullPage: true });
      results.push({ page: name, route, width, status: response?.status() ?? null, unknownCount, screenshot: filename });
      await page.close();
    }
  }
  const serializedResults = JSON.stringify(results, null, 2);
  await writeFile(new URL("capture-results.json", outputDir), `${serializedResults}\n`, "utf8");
  console.log(serializedResults);
  if (results.some((result) => result.status !== 200 || result.unknownCount !== 0)) process.exitCode = 1;
} finally {
  await browser.close();
}
