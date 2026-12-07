import { getSitemapResponse } from "@/lib/seoSitemap";

export const revalidate = 21600;

type SitemapRouteContext = {
  params: Promise<{ name: string }>;
};

export async function GET(_request: Request, context: SitemapRouteContext) {
  const { name } = await context.params;
  return (await getSitemapResponse(name)) ?? new Response("Not Found", { status: 404 });
}
