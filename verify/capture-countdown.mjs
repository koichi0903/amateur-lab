import { chromium as playwrightChromium } from "playwright-core";

const browser = await playwrightChromium.launch({
  args: ["--no-sandbox"],
  executablePath: "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  headless: true,
});

try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1100 }, deviceScaleFactor: 1 });
  await page.goto("http://127.0.0.1:3122/works/471273", { waitUntil: "domcontentloaded", timeout: 30_000 });
  await page.getByText("終了まで", { exact: true }).waitFor({ state: "visible", timeout: 15_000 });
  const bodyText = await page.locator("body").innerText();
  if (!/終了まで\s*\n\s*\d+日\d+時間/.test(bodyText)) {
    throw new Error(`Countdown label did not match the expected day/hour format. Text: ${bodyText.slice(0, 3000)}`);
  }
  await page.screenshot({ path: "verify/work-471273-countdown.png", fullPage: true });
  console.log(`Verified countdown: ${bodyText.match(/終了まで\s*\n\s*\d+日\d+時間/)?.[0]?.replace(/\n/g, " ")}`);
  console.log("Screenshot saved: verify/work-471273-countdown.png");
} finally {
  await browser.close();
}
