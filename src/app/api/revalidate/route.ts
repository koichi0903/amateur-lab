import { timingSafeEqual } from "node:crypto";
import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const MAX_ITEMS = 5000;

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
  const input = payload as { workIds?: unknown; actressNames?: unknown };
  const workIds = input.workIds ?? [];
  const actressNames = input.actressNames ?? [];
  if (!Array.isArray(workIds) || !Array.isArray(actressNames) ||
      workIds.length + actressNames.length > MAX_ITEMS ||
      !workIds.every(isWorkId) || !actressNames.every(isActressName)) {
    return NextResponse.json(
      { success: false, message: "Expected valid workIds and actressNames arrays (maximum 5000 items)" },
      { status: 400 },
    );
  }

  const uniqueWorkIds = [...new Set(workIds.map(String))];
  const uniqueActressNames = [...new Set(actressNames.map((name) => name.trim()))];
  for (const workId of uniqueWorkIds) revalidatePath(`/works/${encodeURIComponent(workId)}`);
  if (uniqueActressNames.length > 0) {
    revalidatePath("/actress/[name]/page/[page]", "page");
  }
  for (const name of uniqueActressNames) {
    const path = `/actress/${encodeURIComponent(name)}`;
    revalidatePath(path);
  }

  return NextResponse.json({
    success: true,
    workCount: uniqueWorkIds.length,
    actressCount: uniqueActressNames.length,
  });
}
