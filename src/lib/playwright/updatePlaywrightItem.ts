/**
 * Playwright 年齢認証処理
 *
 * 完成済（2026-07-07）
 *
 * このファイルは発掘LAB v1.0の正式実装です。
 * 年齢認証処理は確認済みのため、原則修正禁止。
 */

import type { Browser } from "playwright-core";
import { getDmmItem } from "@/lib/dmm/getDmmItem";
import { createBrowser } from "@/lib/playwright/browserManager";
import { supabaseAdmin as supabase } from "@/lib/supabaseAdmin";

import { parsePage } from "./parser";
import { saveWork } from "./save";
import { watchSampleMovie } from "./sampleMovie";
import { advanceUnavailableStatus } from "./unavailableStatus";
import { sampleMovieUpdateFor } from "@/lib/admin/sampleMovieCapture";

export type PlaywrightUpdateResult =
  | "updated"
  | "unchanged"
  | "unavailable_deferred"
  | "unavailable"
  | "sample_movie_missing";

export type PlaywrightUpdateOptions = {
  captureSampleMovie?: boolean;
  sampleMovieOnly?: boolean;
  /** Ended-sale checks must advance the unavailable confirmation counter even
   * when DMM still has metadata for the product. Other workflows preserve the
   * legacy defer-only behavior. */
  unavailableMode?: "legacy" | "record";
};

function sampleMovieFailureCode(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  if (/timeout|timed out|TimeoutError/i.test(message)) return "browser_timeout";
  if (/age.?check|age.?gate|年齢認証/i.test(message)) return "age_gate_blocked";
  if (/disconnect|target closed|browser has been closed/i.test(message)) return "browser_disconnected";
  if (/net::|navigation|ERR_/i.test(message)) return "navigation_error";
  if (/supabase|database|fetch failed/i.test(message)) return "persistence_error";
  return "sample_check_error";
}

function japanDateKey(date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Tokyo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const value = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";
  return `${value("year")}${value("month")}${value("day")}`;
}

type RecordUnavailableResult = {
  changed: boolean;
  dmmAvailable: boolean;
  nextStatus: string | null;
};

async function recordUnavailable(
  productId: string,
  mode: "legacy" | "record",
  diagnostics: Record<string, unknown>,
): Promise<RecordUnavailableResult> {
  const dmmItem = await getDmmItem(productId);
  if (dmmItem) {
    // DMM and FANZA can temporarily disagree while a product is being
    // published or its storefront is changing. Treat this as a deferred
    // check instead of failing the whole scheduled batch.
    if (mode === "legacy") {
      console.warn(`[DEFERRED] FANZA価格未取得、次回再確認: ${productId}`);
      return { changed: false, dmmAvailable: true, nextStatus: null };
    }
  }

  const { data: work, error } = await supabase
    .from("works")
    .select("stage,playwright_status")
    .eq("product_id", productId)
    .single();
  if (error) throw error;

  const today = japanDateKey();
  const currentStatus = work.playwright_status ?? "";

  if (currentStatus.startsWith("DISCONTINUED_")) {
    const { error: touchError } = await supabase
      .from("works")
      .update({ updated_at: new Date().toISOString() })
      .eq("product_id", productId);
    if (touchError) throw touchError;
    console.log(`[UNAVAILABLE_RESULT] ${productId}`, {
      ...diagnostics,
      dmmAvailable: Boolean(dmmItem),
      transition: "touch_discontinued",
    });
    return {
      changed: true,
      dmmAvailable: Boolean(dmmItem),
      nextStatus: currentStatus,
    };
  }

  const transition = advanceUnavailableStatus(currentStatus, work.stage, today);
  const { nextCount, nextStatus, discontinued } = transition;

  const { error: updateError } = await supabase
    .from("works")
    .update({
      playwright_status: nextStatus,
      ...(discontinued
        ? {
            stage: "DISCONTINUED",
            is_on_sale: false,
            sale_price: null,
            discount_rate: 0,
            sale_end_at: null,
          }
        : {}),
      updated_at: new Date().toISOString(),
    })
    .eq("product_id", productId);
  if (updateError) throw updateError;

  console.log(
    discontinued
      ? `[DISCONTINUED] ${productId} confirmed on 3 separate days`
      : `[UNAVAILABLE] ${productId} confirmation ${nextCount}/3`,
  );
  console.log(`[UNAVAILABLE_RESULT] ${productId}`, {
    ...diagnostics,
    dmmAvailable: Boolean(dmmItem),
    transition: nextStatus,
  });
  return {
    changed: true,
    dmmAvailable: Boolean(dmmItem),
    nextStatus,
  };
}

export async function updatePlaywrightItem(
  productId: string,
  url?: string | null,
  browser?: Browser,
  listPrice?: number | null,
  options: PlaywrightUpdateOptions = {},
): Promise<PlaywrightUpdateResult>
{
  const sampleMovieOnly = options.sampleMovieOnly === true;
  const unavailableMode = options.unavailableMode ?? "legacy";
  const captureSampleMovie = options.captureSampleMovie === true || sampleMovieOnly;
  let dataChanged = false;
  let workUrl: string | undefined =
  url ?? undefined;

if (!workUrl) {
  const { data: work, error } = await supabase
    .from("works")
    .select("url")
    .eq("product_id", productId)
    .single();

  if (error) {
    console.log("作品情報が見つかりません:", productId);
    return "unavailable";
  }

  workUrl ??= work?.url ?? undefined;

  if (!workUrl) {
    console.log("URLが見つかりません:", productId);
    return "unavailable";
  }
}

  // Serverless Chromium can exit after its last page closes. Treat a passed,
  // disconnected instance like no browser so the next item can recover.
  let ownBrowser = !browser || !browser.isConnected();

  if (!browser?.isConnected()) {
    console.warn(`[browser] recreating disconnected Chromium for ${productId}`);
    browser = await createBrowser();
  }

  let page;

  try {
    page = await browser.newPage();
  } catch (error) {
    // The disconnected event may arrive just after isConnected() was checked.
    // Retry once with a fresh process instead of failing the whole update job.
    if (browser.isConnected()) throw error;

    console.warn(`[browser] newPage failed after disconnect; retrying ${productId}`);
    browser = await createBrowser();
    ownBrowser = true;
    page = await browser.newPage();
  }

  // Routine updates never need video traffic. Initial registration explicitly
  // opts in so the sample URL can be captured once and then kept unchanged.
  if (process.env.VERCEL || !captureSampleMovie || sampleMovieOnly) {
    await page.route("**/*", async (route) => {
      const resourceType = route.request().resourceType();
      const requestUrl = route.request().url();

      if (
        ((process.env.VERCEL || sampleMovieOnly) &&
          (resourceType === "image" ||
            resourceType === "font" ||
            (sampleMovieOnly && resourceType === "stylesheet"))) ||
        (!captureSampleMovie &&
          (resourceType === "media" || /\.mp4(?:$|[?#])/i.test(requestUrl)))
      ) {
        await route.abort();
        return;
      }

      await route.continue();
    });
  }

  const sampleMovieWatcher = captureSampleMovie ? watchSampleMovie(page) : null;

  try {

    if (!workUrl) {
  console.log("URLが見つかりません:", productId);
  return "unavailable";
}
    // Mark the browser context as age-confirmed before the first request.
    // Following the English age-gate link redirects serverless visitors to
    // account login, while the same cookie is used by the normal storefront.
    await page.context().addCookies([
      {
        name: "age_check_done",
        value: "1",
        domain: ".dmm.co.jp",
        path: "/",
        secure: true,
        sameSite: "Lax",
      },
    ]);

    await page.goto(workUrl, {
  waitUntil: "domcontentloaded",
  timeout: 60000,
});



    if (page.url().includes("/age_check/")) {
      await page.context().addCookies([
        {
          name: "age_check_done",
          value: "1",
          domain: ".dmm.co.jp",
          path: "/",
          secure: true,
          sameSite: "Lax",
        },
      ]);
      await page.goto(workUrl, {
        waitUntil: "domcontentloaded",
        timeout: 60_000,
      });

      if (page.url().includes("/age_check/")) {
        throw new Error(`年齢認証ページを回避できませんでした: ${productId}`);
      }

      console.log(`[INFO] ${productId} 年齢認証Cookieで商品ページを再読込`);
    } else {
      console.log(`[INFO] ${productId} 年齢認証Cookieを確認`);
    }

    if (!sampleMovieOnly) {
      // Price parsing still waits for the hydrated controls. Movie-only repair
      // skips this unrelated delay and starts inspecting the player immediately.
      await page
        .locator("label")
        .first()
        .waitFor({ state: "attached", timeout: 15_000 })
        .catch(() => undefined);
    }

    if (captureSampleMovie && sampleMovieWatcher) {
      console.log(`[SAMPLE_MOVIE_ATTEMPT] ${productId}`);
      try {
      const hasOfficialPlayer = await page
        .locator('iframe[src*="/html5_player/"]')
        .first()
        .waitFor({
          state: "attached",
          timeout: sampleMovieOnly ? 8_000 : 5_000,
        })
        .then(() => true)
        .catch(() => false);

      const sampleMovieUrl = await sampleMovieWatcher.waitForUrl(
        sampleMovieOnly
          ? hasOfficialPlayer
            ? 7_000
            : 1_000
          : 15_000,
      );
      const checkedAt = new Date().toISOString();
      let sampleMovieSaved = false;
      if (sampleMovieUrl) {
        const sampleMovieUpdate = sampleMovieUpdateFor({
          status: "found",
          url: sampleMovieUrl,
          checkedAt,
        });
        const { data: savedMovie, error: sampleMovieError } = await supabase
          .from("works")
          .update(sampleMovieUpdate ?? {})
          .eq("product_id", productId)
          .is("sample_movie_url", null)
          .select("product_id")
          .maybeSingle();
        if (sampleMovieError) throw sampleMovieError;
        if (savedMovie) {
          sampleMovieSaved = true;
          dataChanged = true;
        }

        console.log(
          savedMovie
            ? `[SAMPLE_MOVIE_INITIAL_SAVED] ${productId} ${sampleMovieUrl}`
            : `[SAMPLE_MOVIE_INITIAL_PRESERVED] ${productId}`,
        );
        console.log(`[SAMPLE_MOVIE_RESULT] ${productId} status=found`);
      } else {
        const sampleMovieUpdate = sampleMovieUpdateFor({
          status: "confirmed-none",
          checkedAt,
        });
        const { error: checkedAtError } = await supabase
          .from("works")
          .update(sampleMovieUpdate ?? {})
          .eq("product_id", productId)
          .is("sample_movie_url", null);
        if (checkedAtError) throw checkedAtError;

        console.log(`[SAMPLE_MOVIE_INITIAL_MISSING] ${productId}`);
        console.log(`[SAMPLE_MOVIE_RESULT] ${productId} status=confirmed-none`);
      }

        if (sampleMovieOnly) {
          return sampleMovieSaved
            ? "updated"
            : sampleMovieUrl
              ? "unchanged"
              : "sample_movie_missing";
        }
      } catch (error) {
        const failureAt = new Date().toISOString();
        const errorCode = sampleMovieFailureCode(error);
        try {
          const failureUpdate = sampleMovieUpdateFor({
            status: "failed-or-unchecked",
            checkedAt: failureAt,
            errorCode,
          });
          const { error: recordError } = await supabase
            .from("works")
            .update(failureUpdate)
            .eq("product_id", productId)
            .is("sample_movie_url", null);
          if (recordError) throw recordError;
        } catch (recordError) {
          console.error(`[SAMPLE_MOVIE_FAILURE_RECORD_ERROR] ${productId}`, recordError);
        }
        console.error(
          `[SAMPLE_MOVIE_RESULT] ${productId} status=failed-or-unchecked code=${errorCode}`,
          error,
        );
        throw error;
      }
    }

    const data = await parsePage(page);

// 価格取得失敗なら保存しない
if (data.prices.length === 0) {
  const diagnostics = await page
    .evaluate(() => ({
      url: window.location.href,
      title: document.title,
      labelCount: document.querySelectorAll("label").length,
      contentPriceCount: document.querySelectorAll(
        '[data-e2eid="content-price"]'
      ).length,
      bodyText: document.body?.innerText
        ?.replace(/\s+/g, " ")
        .trim()
        .slice(0, 500),
    }))
    .catch((error) => ({
      diagnosticError:
        error instanceof Error ? error.message : String(error),
    }));

  console.log(`[PRICE_DIAGNOSTICS] ${productId}`, {
    ...diagnostics,
    productId,
    dmmAvailable: unavailableMode === "record" ? "checked_below" : "not_checked",
  });
  console.log(
    `[SKIP] ${productId} prices=[] url=${workUrl}`
  );

  // An unavailable/removed FANZA page was still checked successfully. Move its
  // timestamp forward so the oldest-first local batch does not select the same
  // 404 product again on every run.
  const unavailableResult = await recordUnavailable(
    productId,
    unavailableMode,
    {
      productId,
      url: workUrl,
      page: diagnostics,
    },
  );

  console.log(
    `[CHECKED] FANZA利用不可 ${productId} ` +
      `dmm=${unavailableResult.dmmAvailable} ` +
      `transition=${unavailableResult.nextStatus ?? "deferred"}`,
  );
  return "unavailable_deferred";
}

let saved = false;
let lastSaveError: unknown = null;

for (let attempt = 1; attempt <= 3; attempt++) {
  try {
dataChanged = await saveWork(
  productId,
  data,
  listPrice
);

saved = true;
break;
  } catch (error) {
    lastSaveError = error;

    console.error(
      `[ERROR] saveWork失敗 (${attempt}/3) ${productId}`,
      error
    );

    if (attempt < 3) {
      await new Promise((resolve) =>
        setTimeout(resolve, 2000)
      );
    }
    }
}

if (!saved) {
  console.error(
    `[SKIP] saveWorkを3回試行しましたが失敗しました: ${productId}`
  );

  throw lastSaveError instanceof Error
    ? lastSaveError
    : new Error(
        `saveWorkを3回試行しましたが失敗しました: ${productId}`
      );
}

console.log(
  `[OK] ${productId} 更新完了`
);
return dataChanged ? "updated" : "unchanged";
  } finally {
  sampleMovieWatcher?.stop();
  try {
    await page.close();
  } catch (e) {
    console.error("page.close失敗", e);
  }

  if (ownBrowser) {
    await browser.close();
  }
}
}
