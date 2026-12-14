import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs";

const chromiumFiles = [
  "node_modules/@sparticuz/chromium/**/*",
  "node_modules/playwright-core/**/*",
];

const videoProcessingFiles = [
  "node_modules/@ffmpeg-installer/linux-x64/**/*",
  "node_modules/@ffprobe-installer/linux-x64/**/*",
];

const shouldBundleServerlessChromium =
  process.env.ENABLE_VERCEL_PLAYWRIGHT === "true" || !process.env.VERCEL;
const localUpdateTsconfig =
  process.env.NEXT_LOCAL_UPDATE_TYPESCRIPT_CONFIG === "true"
    ? "tsconfig.local-update.json"
    : undefined;

const nextConfig: NextConfig = {
  distDir: process.env.NEXT_DIST_DIR || ".next",
  ...(localUpdateTsconfig
    ? { typescript: { tsconfigPath: localUpdateTsconfig } }
    : {}),
  staticPageGenerationTimeout: 180,
  async redirects() {
    return [
      {
        source: "/admin/myfans/x-growth",
        destination: "/admin/myfans?media=1",
        permanent: true,
      },
      {
        source: "/:path*",
        has: [{ type: "host", value: "amateur-lab.vercel.app" }],
        destination: "https://hakkutsu-lab.com/:path*",
        permanent: true,
      },
    ];
  },
  async rewrites() {
    return [
      {
        source: "/:section(actress|maker|genre)/:name",
        has: [{ type: "query", key: "page", value: "(?<page>\\d+)" }],
        destination: "/:section/:name/page/:page",
      },
    ];
  },
  async headers() {
    return [
      {
        source: "/sitemap.xml",
        headers: [{ key: "Cache-Control", value: "public, s-maxage=21600, stale-while-revalidate=86400" }],
      },
      {
        source: "/sitemaps/:path*",
        headers: [{ key: "Cache-Control", value: "public, s-maxage=21600, stale-while-revalidate=86400" }],
      },
      ...["/actress", "/actress/:name", "/actress/:name/page/:page"].map((source) => ({
        source,
        headers: [{ key: "Cache-Control", value: "public, s-maxage=43200, stale-while-revalidate=86400" }],
      })),
      {
        source: "/:section(genre|maker)",
        headers: [
          {
            key: "Cache-Control",
            value: "public, s-maxage=900, stale-while-revalidate=86400",
          },
        ],
      },
      {
        source: "/:section(genre|maker)/:name",
        headers: [
          {
            key: "Cache-Control",
            value: "public, s-maxage=900, stale-while-revalidate=86400",
          },
        ],
      },
      {
        source: "/:section(genre|maker)/:name/page/:page",
        headers: [
          {
            key: "Cache-Control",
            value: "public, s-maxage=900, stale-while-revalidate=86400",
          },
        ],
      },
    ];
  },
  serverExternalPackages: [
    "@sparticuz/chromium",
    "playwright-core",
    "@ffmpeg-installer/ffmpeg",
    "@ffprobe-installer/ffprobe",
  ],
  outputFileTracingIncludes: {
    ...(shouldBundleServerlessChromium ? { "/*": chromiumFiles } : {}),
    // These endpoints launch Chromium to capture the official sample in the authenticated browser context.
    "/api/admin/social-publishing/jobs": [...chromiumFiles, ...videoProcessingFiles],
    "/api/admin/social-publishing/media-upload": videoProcessingFiles,
    "/api/admin/x-growth/media/download": videoProcessingFiles,
    "/api/admin/bluesky-post": videoProcessingFiles,
    "/api/admin/bluesky-post/video": [...chromiumFiles, ...videoProcessingFiles],
    "/api/admin/bijyo-reserved": videoProcessingFiles,
    "/api/admin/bijyo-reserved/video": videoProcessingFiles,
    "/api/admin/amateur-x-post": videoProcessingFiles,
    "/api/admin/amateur-x-post/video": videoProcessingFiles,
  },
  images: {
    // DMM images are already served by their CDN. Bypass Vercel's image
    // optimizer so crawlers cannot exhaust the Hobby Edge Request quota.
    unoptimized: true,
    remotePatterns: [
      {
        protocol: "https",
        hostname: "pics.dmm.co.jp",
      },
    ],
  },
};

export default withSentryConfig(nextConfig, {
  org: "amateur-lab",
  project: "javascript-nextjs",
  silent: !process.env.CI,
  widenClientFileUpload: true,
  webpack: {
    treeshake: {
      removeDebugLogging: true,
    },
  },
});
