import {
  getSitemapResponse,
} from "@/lib/seoSitemap";

export const revalidate = 86400;
// Sitemap entries depend on the runtime catalog. Do not query Supabase while
// producing the application build; serve the same sitemap from the server.

export async function GET() {
  return (await getSitemapResponse("index")) ?? new Response("Not Found", { status: 404 });
}

