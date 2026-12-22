import { readFile } from "node:fs/promises";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  if (process.env.NODE_ENV !== "development") return new Response(null, { status: 404 });
  const video = await readFile("F:/HakkutsuLAB/myfans-v1-assets/429/yano-karaoke-hero.mp4");
  const range = request.headers.get("range")?.match(/^bytes=(\d+)-(\d*)$/);
  if (range) {
    const start = Number(range[1]);
    const end = Math.min(range[2] ? Number(range[2]) : video.byteLength - 1, video.byteLength - 1);
    if (start > end || start >= video.byteLength) return new Response(null, { status: 416 });
    const chunk = video.subarray(start, end + 1);
    return new Response(chunk, {
      status: 206,
      headers: {
        "Content-Type": "video/mp4",
        "Content-Length": String(chunk.byteLength),
        "Content-Range": `bytes ${start}-${end}/${video.byteLength}`,
        "Accept-Ranges": "bytes",
        "Cache-Control": "no-store",
      },
    });
  }
  return new Response(video, {
    headers: {
      "Content-Type": "video/mp4",
      "Content-Length": String(video.byteLength),
      "Cache-Control": "no-store",
      "Accept-Ranges": "bytes",
    },
  });
}
