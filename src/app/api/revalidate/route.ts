import { timingSafeEqual } from "node:crypto";
import { revalidatePath, revalidateTag } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export const dynamic = "force-dynamic";

const MAX_ITEMS = 5000;
const ALLOWED_PATHS = new Set([
  "/",
  "/new",
  "/ranking",
  "/features",
  "/actress",
  "/actress/[name]",
  "/genre",
  "/maker",
  "/amateur",
  "/amateur/actress",
  "/amateur/search",
  "/amateur/sale",
  "/amateur/personal-pick",
  "/amateur/genre",
  "/amateur/maker",
  "/api/amateur",
  "/amateur/[contentId]",
  "/amateur/genre/[name]",
  "/amateur/maker/[name]",
  "/sale",
  "/sale/value/[slug]",
  "/deals",
  "/feed",
  "/sitemap.xml",
  "/sitemaps/[name]",
  "/myfans",
  "/myfans/creators/[id]",
]);

function isAuthorized(request: NextRequest, expectedToken: string): boolean {
  const authorization = request.headers.get("authorization") ?? "";
  const suppliedToken = authorization.startsWith("Bearer ")
    ? authorization.slice("Bearer ".length)
    : "";
  const supplied = Buffer.from(suppliedToken);
  const expected = Buffer.from(expectedToken);
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}

function isWorkId(value: unknown): value is string | number {
  return (typeof value === "string" || typeof value === "number") &&
    /^[A-Za-z0-9_-]{1,128}$/.test(String(value));
}

function isActressName(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0 &&
    value.trim().length <= 200 && !/[\\/?#\u0000-\u001f]/.test(value.trim());
}

export async function POST(request: NextRequest) {
  const token = process.env.REVALIDATE_SECRET?.trim();
  if (!token) {
    return NextResponse.json(
      { success: false, message: "REVALIDATE_SECRET is not configured" },
      { status: 503 },
    );
  }
  if (!isAuthorized(request, token)) {
    return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 });
  }

  const payload: unknown = await request.json().catch(() => null);
  if (!payload || typeof payload !== "object") {
    return NextResponse.json({ success: false, message: "Invalid JSON body" }, { status: 400 });
  }
  const input = payload as { workIds?: unknown; productIds?: unknown; actressNames?: unknown; paths?: unknown; full?: unknown };
  const workIds = input.workIds ?? [];
  const productIds = input.productIds ?? [];
  const actressNames = input.actressNames ?? [];
  const paths = input.paths ?? [];
  const full = input.full === true;
  if (!Array.isArray(workIds) || !Array.isArray(productIds) ||
      !Array.isArray(actressNames) || !Array.isArray(paths) ||
      workIds.length + productIds.length + actressNames.length + paths.length > MAX_ITEMS ||
      !workIds.every(isWorkId) || !productIds.every(isWorkId) ||
      !actressNames.every(isActressName) ||
      !paths.every((path) => typeof path === "string" && ALLOWED_PATHS.has(path)) ||
      (input.full !== undefined && typeof input.full !== "boolean")) {
    return NextResponse.json(
      { success: false, message: "Expected valid workIds, productIds, actressNames, and allowed paths arrays (maximum 5000 items)" },
      { status: 400 },
    );
  }

  const uniqueProductIds = [...new Set(productIds.map(String))];
  const resolvedWorkIds = new Set(workIds.map(String));
  const uniqueActressNames = [...new Set(actressNames.map((name) => name.trim()))];
  const workTags = new Set<string>();
  for (const workId of resolvedWorkIds) workTags.add(`work-detail:${workId}`);
  for (let index = 0; index < uniqueProductIds.length; index += 200) {
    const batch = uniqueProductIds.slice(index, index + 200);
    const { data, error } = await supabaseAdmin
      .from("works")
      .select("id, product_id, actress")
      .in("product_id", batch);
    if (error) {
      return NextResponse.json({ success: false, message: "Could not resolve updated products" }, { status: 500 });
    }
    for (const row of data ?? []) {
      const workId = String(row.id);
      const productId = String(row.product_id);
      resolvedWorkIds.add(workId);
      workTags.add(`work-detail:${workId}`);
      workTags.add(`work-detail-product:${productId}`);
      if (typeof row.actress === "string") {
        for (const name of row.actress.split(/[,，、]/).map((value) => value.trim())) {
          if (isActressName(name)) uniqueActressNames.push(name);
        }
      }
    }
  }

  const uniqueResolvedWorkIds = [...resolvedWorkIds];
  const uniqueResolvedActressNames = [...new Set(uniqueActressNames)];
  for (const workId of uniqueResolvedWorkIds) {
    revalidatePath(`/works/${encodeURIComponent(workId)}`);
  }
  if (uniqueResolvedActressNames.length > 0) {
    revalidatePath("/actress/[name]/page/[page]", "page");
  }
  for (const name of uniqueResolvedActressNames) {
    const path = `/actress/${encodeURIComponent(name)}`;
    revalidatePath(path);
  }
  const requestedPaths = new Set<string>([
    ...(paths as string[]),
    ...(full ? ALLOWED_PATHS : []),
  ]);
  for (const path of requestedPaths) {
    if (path.includes("[")) revalidatePath(path, "page");
    else revalidatePath(path);
  }
  for (const tag of workTags) revalidateTag(tag, { expire: 0 });
  if (requestedPaths.has("/sitemap.xml") || requestedPaths.has("/sitemaps/[name]")) {
    revalidateTag("seo-sitemap-rendered", { expire: 0 });
  }

  if (["/amateur", "/amateur/search", "/amateur/personal-pick", "/amateur/genre", "/amateur/maker"]
    .some((path) => requestedPaths.has(path))) {
    revalidateTag("fanza-amateur-catalog", { expire: 0 });
    revalidateTag("fanza-amateur-taxonomy", { expire: 0 });
    revalidateTag("fanza-amateur-home", { expire: 0 });
  } else if (requestedPaths.has("/amateur/sale")) {
    revalidateTag("fanza-amateur-catalog", { expire: 0 });
  }

  return NextResponse.json({
    success: true,
    workCount: uniqueResolvedWorkIds.length,
    actressCount: uniqueResolvedActressNames.length,
    pathCount: requestedPaths.size,
    tagCount: workTags.size,
  });
}
