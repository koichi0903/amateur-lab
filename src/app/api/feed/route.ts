import { NextResponse } from "next/server";
import { getSaleSampleFeedPage } from "@/lib/saleSampleFeed";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(request: Request) {
  const url = new URL(request.url);
  const rawOffset = Number(url.searchParams.get("offset") ?? "0");
  const offset = Number.isInteger(rawOffset) && rawOffset >= 0
    ? Math.min(rawOffset, 100_000)
    : 0;

  try {
    const page = await getSaleSampleFeedPage(offset);
    return NextResponse.json(page, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    console.error("[api/feed] failed to load page", error);
    return NextResponse.json(
      { error: "フィードを読み込めませんでした" },
      { status: 503, headers: { "Cache-Control": "private, no-store" } },
    );
  }
}
