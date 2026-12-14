import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { NON_VR_GENRE_OR_FILTER } from "@/lib/vr";

export const dynamic = "force-dynamic";

function baseCount() {
  return supabaseAdmin.from("works").select("product_id", { count: "exact", head: true });
}

type CountQuery = ReturnType<typeof baseCount>;

async function count(query: CountQuery): Promise<number> {
  const { count: value, error } = await query;
  if (error) throw error;
  return value ?? 0;
}

export async function GET() {
  const retryBefore = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const eligibleMissing = () => baseCount()
    .is("sample_movie_url", null)
    .neq("sample_movie_status", "no_video")
    .not("url", "is", null)
    .neq("url", "")
    .neq("stage", "DISCONTINUED")
    .or(NON_VR_GENRE_OR_FILTER)
    .not("title", "ilike", "%VR%")
    .or("series.is.null,series.not.ilike.%VR%");

  try {
    const [totalWorks, urlPresent, noVideo, retryEligible, recentEligible, excludedDiscontinued, excludedMissingProductUrl, excludedTitleVr, excludedSeriesVr, excludedGenreVr] = await Promise.all([
      count(baseCount()),
      count(baseCount().not("sample_movie_url", "is", null).neq("sample_movie_url", "")),
      count(baseCount().is("sample_movie_url", null).eq("sample_movie_status", "no_video")),
      count(eligibleMissing().gte("sample_movie_attempt_count", 1).lte("sample_movie_attempt_count", 2).lt("sample_movie_checked_at", retryBefore)),
      count(eligibleMissing().gte("sample_movie_checked_at", retryBefore)),
      count(baseCount().is("sample_movie_url", null).neq("sample_movie_status", "no_video").eq("stage", "DISCONTINUED")),
      count(baseCount().is("sample_movie_url", null).neq("sample_movie_status", "no_video").or("url.is.null,url.eq.")),
      count(baseCount().is("sample_movie_url", null).neq("sample_movie_status", "no_video").not("title", "is", null).ilike("title", "%VR%")),
      count(baseCount().is("sample_movie_url", null).neq("sample_movie_status", "no_video").not("series", "is", null).ilike("series", "%VR%")),
      count(baseCount().is("sample_movie_url", null).neq("sample_movie_status", "no_video").not("genre", "is", null).ilike("genre", "%VR%")),
    ]);

    return NextResponse.json({
      asOf: new Date().toISOString(),
      totalWorks,
      urlPresent,
      retryEligible,
      checkedWithinSevenDays: recentEligible,
      noVideo,
      excluded: {
        discontinued: excludedDiscontinued,
        missingProductUrl: excludedMissingProductUrl,
        titleVr: excludedTitleVr,
        seriesVr: excludedSeriesVr,
        genreVr: excludedGenreVr,
        countsMayOverlap: true,
      },
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Failed to load sample movie summary", error);
    return NextResponse.json({ error: "サンプル動画の内訳を取得できませんでした。" }, { status: 500 });
  }
}
