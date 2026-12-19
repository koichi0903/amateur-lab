import { config as loadEnv } from "dotenv";
import { appendFile, mkdir } from "node:fs/promises";
import { resolve } from "node:path";

loadEnv({ path: resolve(process.cwd(), ".env.local"), quiet: true });

const mode = process.argv[2];
const token = process.env.REVALIDATE_SECRET?.trim();
if (!token) throw new Error("REVALIDATE_SECRET is not configured.");

const configuredSiteUrl = process.env.PACKAGE_B_REVALIDATE_URL?.trim() || process.env.NEXT_PUBLIC_SITE_URL?.trim();
const siteUrls = configuredSiteUrl?.replace(/\/+$/, "")
  ? [configuredSiteUrl.replace(/\/+$/, "")]
  : ["https://hakkutsu-lab.com", "https://amateur-lab.vercel.app"];

const payloads = {
  full: { full: true },
  sale: {
    paths: [
      "/", "/sale", "/sale/value/[slug]", "/deals", "/ranking",
      "/new", "/actress", "/amateur", "/amateur/actress", "/amateur/sale",
      "/api/amateur", "/sitemap.xml", "/sitemaps/[name]",
    ],
  },
  myfans: { paths: ["/myfans", "/myfans/creators/[id]"] },
};
const payload = payloads[mode];
if (!payload) throw new Error("Usage: node revalidate-package-b.mjs <full|sale|myfans>");

const logDirectory = resolve(process.env.LOCALAPPDATA || "F:\\HakkutsuLAB\\workspace\\Users\\DELL\\AppData\\Local", "HakkutsuLAB", "scheduled-update-logs");
await mkdir(logDirectory, { recursive: true });
const timestamp = new Date().toISOString().replaceAll(":", "").replaceAll(".", "-");
const logPath = resolve(logDirectory, `${timestamp}-package-b-${mode}-revalidation.log`);
const log = async (message, error = false) => {
  const line = `[${new Date().toISOString()}] ${message}`;
  (error ? console.error : console.log)(line);
  await appendFile(logPath, `${line}\n`, "utf8");
};
await log(`[revalidate:${mode}] started.`);

let lastFailure = "No endpoint responded.";
for (const siteUrl of siteUrls) {
  try {
    const endpoint = new URL("/api/revalidate", siteUrl);
    if (["localhost", "127.0.0.1"].includes(endpoint.hostname) && !process.env.PACKAGE_B_REVALIDATE_URL) {
      throw new Error("Configure the production site URL in .env.local.");
    }
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(30_000),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const result = await response.json();
    await log(`[revalidate:${mode}] success; invalidated ${result.pathCount} paths.`);
    process.exit(0);
  } catch (error) {
    lastFailure = `${siteUrl}: ${error instanceof Error ? error.message : String(error)}`;
  }
}
await log(`[revalidate:${mode}] failed; ${lastFailure}`, true);
process.exit(1);
