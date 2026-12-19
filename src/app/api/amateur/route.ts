import { NextResponse } from "next/server";
import { getFanzaAmateurGenreNames } from "@/lib/dmm/fanzaAmateurCatalog";

export const revalidate = false;

export async function GET() {
  try {
    const genres = await getFanzaAmateurGenreNames();
    return NextResponse.json({ genres });
  } catch (error) {
    console.error("[fanza-amateur] genre options load failed", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "素人作品のジャンルを読み込めませんでした" }, { status: 500, headers: { "Cache-Control": "no-store" } });
  }
}
