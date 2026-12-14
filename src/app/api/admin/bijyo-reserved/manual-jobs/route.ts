import { NextRequest, NextResponse } from "next/server";
import { getBijyoManualJobsPage } from "@/lib/bijyoManualJobs";
import { isAdminRequest } from "@/lib/admin/requestAuth";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const traceId = crypto.randomUUID().slice(0, 8);
  const rawPage = request.nextUrl.searchParams.get("page") ?? "1";
  const page = Number(rawPage);
  if (!Number.isSafeInteger(page) || page < 1 || page > 100_000) return NextResponse.json({ error: "pageが不正です。" }, { status: 400 });

  if (!(await isAdminRequest(request))) return NextResponse.json({ error: "管理画面の認証が必要です。" }, { status: 401 });

  const result = await getBijyoManualJobsPage(page, traceId);
  const status = result.error ? 500 : 200;
  const body = JSON.stringify(result);
  return new NextResponse(body, { status, headers: { "Cache-Control": "no-store", "Content-Type": "application/json; charset=utf-8" } });
}
