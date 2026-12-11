import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { revalidatePath, revalidateTag } from "next/cache";
import { getProductIds } from "@/lib/playwright/getProductIds";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const CAMPAIGN_ID = 6565;
const CAMPAIGN_URL = "https://video.dmm.co.jp/amateur/list/?campaign=6565&sort=suggest";

function isCronAuthorized(request: NextRequest) {
  const secret = process.env.CRON_SECRET?.trim();
  return Boolean(secret && request.headers.get("authorization") === `Bearer ${secret}`);
}

function isLocalScheduleAuthorized(request: NextRequest) {
  const expected = process.env.SCHEDULE_API_TOKEN?.trim();
  const supplied = request.headers.get("x-hakkutsu-schedule-token")?.trim();
  if (!expected || !supplied || !["localhost", "127.0.0.1"].includes(request.nextUrl.hostname)) return false;
  const expectedBytes = Buffer.from(expected);
  const suppliedBytes = Buffer.from(supplied);
  return expectedBytes.length === suppliedBytes.length && timingSafeEqual(expectedBytes, suppliedBytes);
}

async function syncLimitedTimeSale() {
  const result = await getProductIds(CAMPAIGN_URL, undefined, {
    pageRetry: { attempts: 3, timeoutMs: 30_000, backoffMs: [2_000, 6_000] },
  });

  if (result.requestedPages !== result.totalPages) {
    throw new Error(`公式一覧の全ページを取得できませんでした（${result.requestedPages}/${result.totalPages}ページ）。`);
  }
  if (result.products.length === 0 || result.cardIssues.length > 0) {
    throw new Error(`公式一覧の抽出が不完全です（${result.products.length}件、未解決カード${result.cardIssues.length}件）。DBは更新していません。`);
  }

  const observedAt = new Date().toISOString();
  const rows = result.products.map((product) => {
    const salePrice = product.salePrice ?? product.listPrice;
    if (!Number.isSafeInteger(salePrice) || (salePrice ?? 0) <= 0) {
      throw new Error(`公式一覧から価格を読み取れない作品があります: ${product.productId}`);
    }
    return {
      campaign_id: CAMPAIGN_ID,
      content_id: product.productId.toLowerCase(),
      sale_price: salePrice,
      regular_price: product.salePrice == null ? null : product.listPrice,
      source_url: new URL(product.url, CAMPAIGN_URL).toString(),
      last_seen_at: observedAt,
    };
  });

  const { error: upsertError } = await supabaseAdmin
    .from("fanza_amateur_limited_time_sales")
    .upsert(rows, { onConflict: "campaign_id,content_id" });
  if (upsertError) throw new Error(`公式期間限定セールの保存に失敗しました: ${upsertError.message}`);

  const { count, error: matchError } = await supabaseAdmin
    .from("fanza_amateur_works")
    .select("content_id", { count: "exact", head: true })
    .in("content_id", rows.map((row) => row.content_id));
  if (matchError) throw new Error(`素人作品カタログとの照合に失敗しました: ${matchError.message}`);

  revalidatePath("/amateur/sale");
  revalidateTag("fanza-amateur-catalog", { expire: 0 });

  return {
    campaignId: CAMPAIGN_ID,
    officialSource: CAMPAIGN_URL,
    importedCount: rows.length,
    catalogMatchedCount: count ?? 0,
    catalogUnmatchedCount: rows.length - (count ?? 0),
    observedAt,
    sampleProductCodes: rows.slice(0, 10).map((row) => row.content_id),
  };
}

export async function GET(request: NextRequest) {
  if (!isCronAuthorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: { "Cache-Control": "no-store" } });
  }
  try {
    const result = await syncLimitedTimeSale();
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : String(error) }, { status: 500, headers: { "Cache-Control": "no-store" } });
  }
}

export async function POST(request: NextRequest) {
  if (!isLocalScheduleAuthorized(request)) {
    return NextResponse.json({ error: "Scheduled update authorization required" }, { status: 401, headers: { "Cache-Control": "no-store" } });
  }
  try {
    const result = await syncLimitedTimeSale();
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : String(error) }, { status: 500, headers: { "Cache-Control": "no-store" } });
  }
}
