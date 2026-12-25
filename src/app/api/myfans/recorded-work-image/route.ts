import { NextResponse } from "next/server";

export const revalidate = 86_400;

function readMetaContent(tag: string) {
  return tag.match(/\bcontent\s*=\s*(["'])(.*?)\1/i)?.[2]
    ?? tag.match(/\bcontent\s*=\s*([^\s>]+)/i)?.[1]
    ?? null;
}

export async function GET(request: Request) {
  const requested = new URL(request.url).searchParams.get("url");
  if (!requested) return new NextResponse(null, { status: 400 });
  let workUrl: URL;
  try {
    workUrl = new URL(requested);
  } catch {
    return new NextResponse(null, { status: 400 });
  }
  if (workUrl.protocol !== "https:" || !["myfans.jp", "www.myfans.jp"].includes(workUrl.hostname.toLowerCase())
    || !/^\/posts\/[0-9a-f-]+\/?$/i.test(workUrl.pathname)) return new NextResponse(null, { status: 400 });

  try {
    const response = await fetch(workUrl, { redirect: "follow", signal: AbortSignal.timeout(12_000), next: { revalidate: 86_400 } });
    if (!response.ok) return new NextResponse(null, { status: 404 });
    const finalUrl = new URL(response.url);
    if (finalUrl.protocol !== "https:" || !["myfans.jp", "www.myfans.jp"].includes(finalUrl.hostname.toLowerCase())) {
      return new NextResponse(null, { status: 404 });
    }
    const html = await response.text();
    const tag = html.match(/<meta\b(?=[^>]*(?:property|name)\s*=\s*["']og:image["'])[^>]*>/i)?.[0];
    const rawImage = tag ? readMetaContent(tag) : null;
    if (!rawImage) return new NextResponse(null, { status: 404 });
    const imageUrl = new URL(rawImage.replaceAll("&amp;", "&"), finalUrl);
    if (imageUrl.protocol !== "https:") return new NextResponse(null, { status: 404 });
    return NextResponse.redirect(imageUrl, { status: 307, headers: { "Cache-Control": "public, max-age=86400, s-maxage=86400" } });
  } catch {
    return new NextResponse(null, { status: 502 });
  }
}
