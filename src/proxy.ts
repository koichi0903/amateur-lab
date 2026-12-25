import { NextRequest, NextResponse } from "next/server";
import type { NextFetchEvent } from "next/server";
import { ADMIN_SESSION_COOKIE } from "@/lib/admin/requestAuth";
import { classifyUserAgent } from "@/lib/uaBucket";

const PUBLIC_API_PATHS = new Set([
  "/api/affiliate-click",
  "/api/amateur-affiliate-click",
  "/api/amateur-work-page-view",
  "/api/affiliate-impression",
  "/api/compare",
  "/api/contact",
  "/api/favorites",
  "/api/amateur",
  "/api/guide-affiliate-click",
  "/api/push/subscribe",
  "/api/myfans/recorded-work-image",
  "/api/revalidate",
  "/api/work-page-view",
]);
const LOCAL_UPDATE_API_PATHS = new Set([
  "/api/admin/browser-health",
  "/api/admin/fill-sample-movie",
  "/api/admin/jobs",
  "/api/admin/server-health",
  "/api/admin/local-playwright-update",
  "/api/actress-profile-update",
  "/api/dmm-ranking",
  "/api/fanza-page",
  "/api/review-update",
  "/api/score-update",
  "/api/sync/update-stage",
  "/api/update-all",
  "/api/update-ended-sale",
  "/api/update-missing-prices",
  "/api/update-new",
  "/api/update-old",
  "/api/update-reserve",
  "/api/update-sale",
  "/api/update-semi-new",
]);
const LOCAL_SCHEDULE_API_PATHS = new Set([
  "/api/admin/fanza-amateur-api-catalog",
  "/api/cron/fanza-amateur-limited-time-sale",
]);
const LOCAL_ADMIN_API_PATHS = new Set([
  "/api/dmm",
  "/api/register-work",
]);
const ADMIN_SESSION_MAX_AGE = 60 * 60 * 12;
const WORK_SOCIAL_IMAGE_PATH_PATTERN = /^\/works\/[^/]+\/(?:opengraph-image|twitter-image)$/;

function secureCompare(actual: string, expected: string): boolean {
  if (actual.length !== expected.length) return false;

  let difference = 0;
  for (let index = 0; index < actual.length; index += 1) {
    difference |= actual.charCodeAt(index) ^ expected.charCodeAt(index);
  }

  return difference === 0;
}

function unauthorized(message = "Authentication required") {
  return new NextResponse(message, {
    status: 401,
    headers: {
      "Cache-Control": "no-store",
      "WWW-Authenticate": 'Basic realm="Hakkutsu LAB Admin", charset="UTF-8"',
    },
  });
}

function unavailable() {
  return NextResponse.json(
    { error: "Server authentication is not configured" },
    { status: 503, headers: { "Cache-Control": "no-store" } },
  );
}

function hasValidBasicAuth(request: NextRequest): boolean {
  const username = process.env.ADMIN_USERNAME;
  const password = process.env.ADMIN_PASSWORD;
  if (!username || !password) return false;

  const authorization = request.headers.get("authorization");
  if (!authorization?.startsWith("Basic ")) return false;

  try {
    const decoded = atob(authorization.slice("Basic ".length));
    const separator = decoded.indexOf(":");
    if (separator < 0) return false;

    return (
      secureCompare(decoded.slice(0, separator), username) &&
      secureCompare(decoded.slice(separator + 1), password)
    );
  } catch {
    return false;
  }
}

function hasValidCronSecret(request: NextRequest): boolean {
  const cronSecret = process.env.CRON_SECRET;
  const authorization = request.headers.get("authorization");
  if (!cronSecret || !authorization?.startsWith("Bearer ")) return false;

  return secureCompare(authorization.slice("Bearer ".length), cronSecret);
}

function hasSignedRevalidationHeaders(request: NextRequest): boolean {
  const timestamp = request.headers.get("x-hakkutsu-timestamp") ?? "";
  const signature = request.headers.get("x-hakkutsu-signature") ?? "";

  return /^\d{13}$/.test(timestamp) && /^[a-f0-9]{64}$/i.test(signature);
}

async function adminSessionToken(): Promise<string | null> {
  const username = process.env.ADMIN_USERNAME;
  const password = process.env.ADMIN_PASSWORD;
  const cronSecret = process.env.CRON_SECRET;
  if (!username || !password || !cronSecret) return null;

  const payload = new TextEncoder().encode(
    `hakkutsu-admin-session\0${username}\0${password}\0${cronSecret}`,
  );
  const digest = await crypto.subtle.digest("SHA-256", payload);

  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

async function hasValidAdminSession(request: NextRequest): Promise<boolean> {
  const expected = await adminSessionToken();
  const actual = [
    request.cookies.get(ADMIN_SESSION_COOKIE)?.value,
    request.cookies.get("__Host-hakkutsu_admin")?.value,
  ].find((value) => Boolean(value));
  return Boolean(expected && actual && secureCompare(actual, expected));
}

async function authenticatedAdminResponse(request: NextRequest) {
  const token = await adminSessionToken();
  if (!token) return unavailable();

  const response = NextResponse.next();
  response.cookies.set(ADMIN_SESSION_COOKIE, token, {
    httpOnly: true,
    secure: request.nextUrl.protocol === "https:",
    sameSite: "strict",
    path: "/",
    maxAge: ADMIN_SESSION_MAX_AGE,
  });
  return response;
}

function recordSampledUserAgent(request: NextRequest, event?: NextFetchEvent) {
  try {
    if (Math.random() >= 0.1) return;

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!supabaseUrl || !anonKey) return;

    const requestPromise = fetch(
      `${supabaseUrl.replace(/\/$/, "")}/rest/v1/rpc/increment_ua_counter`,
      {
        method: "POST",
        headers: {
          apikey: anonKey,
          Authorization: `Bearer ${anonKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          p_bucket: classifyUserAgent(request.headers.get("user-agent")),
        }),
        cache: "no-store",
        signal: AbortSignal.timeout(1500),
      },
    );

    if (event) {
      event.waitUntil(requestPromise.then(() => undefined).catch(() => undefined));
    } else {
      void requestPromise.catch(() => undefined);
    }
  } catch {
    // Measurement failures must never affect the normal proxy response.
  }
}

export async function proxy(request: NextRequest, event?: NextFetchEvent) {
  const { pathname } = request.nextUrl;
  recordSampledUserAgent(request, event);

  const handledByExistingProxy =
    pathname === "/admin" ||
    pathname.startsWith("/admin/") ||
    pathname.startsWith("/api/") ||
    WORK_SOCIAL_IMAGE_PATH_PATTERN.test(pathname);
  if (!handledByExistingProxy) return NextResponse.next();

  const isLoopbackRequest = ["localhost", "127.0.0.1"].includes(
    request.nextUrl.hostname,
  );
  const isLocalDevelopmentRequest =
    process.env.NODE_ENV === "development" &&
    isLoopbackRequest;

  if (WORK_SOCIAL_IMAGE_PATH_PATTERN.test(pathname)) {
    return NextResponse.redirect(new URL("/ogp-20261028.png", request.url), {
      status: 308,
      headers: {
        "Cache-Control": "public, s-maxage=604800, stale-while-revalidate=2592000",
      },
    });
  }

  // The local admin UI is the control panel for update jobs that cannot run
  // reliably on Vercel (notably Playwright). Keep production admin routes
  // authenticated, while allowing the loopback-only development server.
  if (isLocalDevelopmentRequest && pathname.startsWith("/admin")) {
    return NextResponse.next();
  }

  if (isLocalDevelopmentRequest && pathname.startsWith("/api/admin/")) {
    return NextResponse.next();
  }

  if (
    LOCAL_UPDATE_API_PATHS.has(pathname) &&
    isLoopbackRequest
  ) {
    return NextResponse.next();
  }

  // Scheduled catalog POSTs use a per-run token validated by the route.
  // Limit this bypass to loopback POSTs; admin reads still require admin auth.
  if (
    request.method === "POST" &&
    LOCAL_SCHEDULE_API_PATHS.has(pathname) &&
    isLoopbackRequest
  ) {
    return NextResponse.next();
  }

  if (
    LOCAL_ADMIN_API_PATHS.has(pathname) &&
    isLocalDevelopmentRequest
  ) {
    return NextResponse.next();
  }

  if (PUBLIC_API_PATHS.has(pathname)) {
    return NextResponse.next();
  }

  if (pathname === "/api/cron/fanza-x-metrics") {
    return NextResponse.json(
      { error: "X APIによる閲覧数取得は停止中です。X Growth OSの手入力タスクを使ってください。" },
      { status: 410, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (pathname === "/api/admin/revalidate") {
    // HMAC signatures are verified against the exact request body in the route.
    // The proxy can only recognize the signed request shape without consuming it.
    if (hasSignedRevalidationHeaders(request)) return NextResponse.next();
    if (!process.env.CRON_SECRET) return unavailable();
    return hasValidCronSecret(request)
      ? NextResponse.next()
      : NextResponse.json(
          { error: "Unauthorized" },
          { status: 401, headers: { "Cache-Control": "no-store" } },
        );
  }

  if (!process.env.ADMIN_USERNAME || !process.env.ADMIN_PASSWORD) {
    return unavailable();
  }

  if (hasValidBasicAuth(request)) {
    return authenticatedAdminResponse(request);
  }

  if (await hasValidAdminSession(request)) {
    return NextResponse.next();
  }

  return unauthorized();
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon\\.ico|.*\\.(?:avif|bmp|css|eot|gif|ico|jpeg|jpg|js|map|otf|png|svg|ttf|webmanifest|webp|woff|woff2)$).*)",
  ],
};
