import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import sharp from 'sharp';

const baseUrl = process.env.AUDIT_BASE_URL ?? 'http://127.0.0.1:3122';
const out = new URL('./hp-loop2-20261222/', import.meta.url);
const outputPath = (name) => fileURLToPath(new URL(name, out));
await mkdir(out, { recursive: true });

// Crop the original pre-fix full-page captures without changing them.
for (const [name, left, top, width, height] of [
  ['work-471273-pc-before.png', 788, 968, 596, 780],
  ['work-471273-mobile-before.png', 0, 1105, 390, 850],
]) {
  const source = fileURLToPath(new URL(`before/${name}`, out));
  const metadata = await sharp(source).metadata();
  const safeTop = Math.max(0, Math.min(top, (metadata.height ?? top + height) - height));
  await sharp(source).extract({ left, top: safeTop, width, height }).png()
    .toFile(outputPath(name.replace('-before.png', '-tv-before.png')));
}
// Use the full-page captures for the after crops so the external banner image
// is present after the primary capture's image-readiness pass.
for (const [name, left, top, width, height] of [
  ['work-471273-pc.png', 788, 968, 596, 780],
  ['work-471273-mobile.png', 0, 1105, 390, 850],
]) {
  const source = fileURLToPath(new URL(name, out));
  const metadata = await sharp(source).metadata();
  const safeTop = Math.max(0, Math.min(top, (metadata.height ?? top + height) - height));
  await sharp(source).extract({ left, top: safeTop, width, height }).png()
    .toFile(outputPath(name.replace('.png', '-tv-after.png')));
}

const browser = await chromium.launch({
  args: ['--no-sandbox'],
  executablePath: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  headless: true,
});
const blocked = [];
const evidence = [];
try {
  for (const [name, route, width] of [
    ['work-tv-pc', '/works/471273', 1440],
    ['work-tv-mobile', '/works/471273', 390],
    ['sale-root-check', '/sale', 1440],
    ['sale', '/sale/value/year-end-2026', 1440],
    ['top', '/', 1440],
  ]) {
    const page = await browser.newPage({ viewport: { width, height: 1100 }, deviceScaleFactor: 1 });
    await page.route('**/*', async (routeRequest) => {
      const request = routeRequest.request();
      if (request.method() !== 'GET') {
        blocked.push({ page: name, method: request.method(), url: request.url(), resourceType: request.resourceType() });
        await routeRequest.abort('blockedbyclient');
      } else await routeRequest.continue();
    });
    const response = await page.goto(`${baseUrl}${route}`, { waitUntil: 'domcontentloaded', timeout: 180_000 });
    if (name.startsWith('work-tv')) {
      const block = page.locator('#fanza-tv-trial');
      await block.waitFor({ state: 'visible' });
    } else if (name.startsWith('sale')) {
      const cards = page.locator('article');
      const cardCount = await cards.count();
      let captured = 0;
      const prefix = name === 'sale-root-check' ? 'sale-root' : 'sale-value';
      for (let i = 0; i < cardCount && captured < 3; i++) {
        const card = cards.nth(i);
        const chart = card.locator('svg[role="img"]').first();
        if (!(await chart.count())) continue;
        await chart.scrollIntoViewIfNeeded();
        await chart.screenshot({ path: outputPath(`${prefix}-card-${captured + 1}-chart.png`) });
        await card.screenshot({ path: outputPath(`${prefix}-card-${captured + 1}-expanded.png`) });
        captured++;
      }
      evidence.push({ page: name, status: response?.status() ?? null, chartCardsCaptured: captured });
    } else {
      const captures = [];
      for (const [phrasePattern, suffix] of [[/\u904e\u53bb\u6700\u5b89\u5024/, 'lowest-tie'], [/\u4fa1\u683c\u6025\u843d/, 'price-drop']]) {
        const heading = page.locator('h2').filter({ hasText: phrasePattern }).first();
        if (!(await heading.count())) {
          captures.push({ target: suffix, found: false });
          continue;
        }
        const section = heading.locator('xpath=ancestor::section[1]');
        const chart = section.locator('svg[role="img"]').first();
        if (!(await chart.count())) {
          captures.push({ target: suffix, found: true, chart: false });
          continue;
        }
        const card = chart.locator('xpath=ancestor::a[1]');
        await chart.scrollIntoViewIfNeeded();
        await chart.screenshot({ path: outputPath(`top-${suffix}-chart.png`) });
        await card.screenshot({ path: outputPath(`top-${suffix}-card.png`) });
        captures.push({ target: suffix, found: true, chart: true });
      }
      evidence.push({ page: name, status: response?.status() ?? null, targetCharts: captures });
    }
    console.log(`${name}: HTTP ${response?.status() ?? 'n/a'}, SVG=${await page.locator('svg[role="img"]').count()}`);
    await page.close();
  }
  await writeFile(outputPath('detail-capture-results.json'), `${JSON.stringify({ evidence, blockedNonGet: blocked }, null, 2)}\n`);
  console.log(`non-GET blocked=${blocked.length}`);
} finally {
  await browser.close();
}
