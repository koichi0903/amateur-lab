import { execFileSync } from "node:child_process";

const env = process.env.VERCEL_ENV;
const ref = process.env.VERCEL_GIT_COMMIT_REF;

if (!env) {
  console.log("Not running on Vercel; allowing build.");
  process.exit(1);
}

if (env !== "production") {
  if (env === "preview" && ["codex/site-embed-id026", "codex/site-id026-attribution", "codex/amateur-actress-sitemap-timeout-20261027", "codex/amateur-affiliate-id-991-preview", "codex/admin-amateur-scan-button", "codex/fanza-amateur-works-20261015", "codex/amateur-daily-api-schedule-20261015", "codex/fanza-catalog-reconcile-20261019", "codex/purchase-alternative-card-20261024", "codex/fanza-tv-single-guide-20261103", "codex/fanza-tv-banner-fix-20261103", "codex/gsc-cleanup-20261024", "codex/amateur-actress-seo-20261027", "codex/gsc-actress-635-indexability-20261028", "codex/fanza-amateur-actress-alias-release-20261028", "codex/amateur-x-candidates-last-7-days", "codex/amateur-direct-fanza-links", "codex/guides-amateur-canonical-20261029", "codex/ended-sale-transient-retry-20261030", "codex/bluesky-media-prep-20261101", "codex/observability-related-works-20261101", "codex/cta-price-focus-hotfix", "codex/sample-movie-no-video-3", "codex/admin-push-test-20261129", "codex/home-hero-mobile-polish-20261210", "codex/amateur-limited-sale-6565"].includes(ref ?? "")) {
    console.log(`Allowing the requested isolated preview for ${ref}.`);
    process.exit(1);
  }
  console.log(`Skipping ${env} deployment for ${ref ?? "unknown branch"}.`);
  process.exit(0);
}

if (ref && ref !== "main") {
  console.log(`Skipping production build for non-main branch: ${ref}.`);
  process.exit(0);
}

let changedFiles;
try {
  let diffBase = "HEAD^";
  const previousSha = process.env.VERCEL_GIT_PREVIOUS_SHA;
  if (previousSha) {
    try {
      execFileSync("git", ["cat-file", "-e", `${previousSha}^{commit}`], {
        stdio: "ignore",
      });
      diffBase = previousSha;
    } catch {
      // Fall back to the previous single-commit comparison when unavailable.
    }
  }

  changedFiles = execFileSync("git", ["diff", "--name-only", diffBase, "HEAD"], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  })
    .split(/\r?\n/)
    .map((file) => file.trim())
    .filter(Boolean);
} catch {
  console.log("Could not inspect changed files; allowing build.");
  process.exit(1);
}

const relevantPatterns = [
  /^src\//,
  /^public\//,
  /^package(-lock)?\.json$/,
  /^next\.config\.ts$/,
  /^postcss\.config\.mjs$/,
  /^tsconfig\.json$/,
  /^vercel\.json$/,
  /^scripts\/vercel-ignore-build\.mjs$/,
  /^scripts\/start-local-dev\.ps1$/,
];

const hasRelevantChange = changedFiles.some((file) =>
  relevantPatterns.some((pattern) => pattern.test(file)),
);

if (hasRelevantChange) {
  console.log("Application change detected; allowing build.");
  process.exit(1);
}

console.log("Only non-runtime files changed; skipping build.");
process.exit(0);

