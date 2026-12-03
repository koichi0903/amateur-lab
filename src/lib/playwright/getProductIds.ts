import { createBrowser } from "@/lib/playwright/browserManager";
import { openFanzaContentListPage } from "@/lib/playwright/fanzaAgeGate";
import { loadFanzaListPageWithRetry } from "@/lib/playwright/fanzaListRetry";
import type { Locator, Page } from "playwright-core";
import {
  parseFanzaPrices,
  parseFanzaProductId,
  parseFanzaTotalPages,
  type ProductSummary,
} from "./getProductIdsParsing";

export type { ProductSummary } from "./getProductIdsParsing";

type ProductCardIssue = { page: number; card: number; reason: string };

async function readProductFromCard(
  card: Locator,
): Promise<{ product: ProductSummary | null; issue?: string }> {
  const link = card.locator('a[href*="/content/?id="]').first();
  let href: string | null = null;

  // 一覧にはリンクが遅れて描画されるカードがある。存在しないlocatorの
  // getAttributeは既定で30秒待つため、短い確認を2回だけ行う。
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    if ((await link.count()) > 0) {
      try {
        href = await link.getAttribute("href", { timeout: 3_000 });
      } catch (error) {
        if (attempt === 2) {
          return {
            product: null,
            issue: `リンク読取失敗: ${error instanceof Error ? error.message : String(error)}`,
          };
        }
      }
      if (href) break;
    }

    if (attempt < 2) await new Promise((resolve) => setTimeout(resolve, 300));
  }

  if (!href) return { product: null, issue: "作品リンクが2回の確認後も見つからない" };

  const productId = parseFanzaProductId(href);
  if (!productId) return { product: null, issue: "作品IDをリンクから解析できない" };

  const priceLocator = card.locator('[data-e2eid="content-price"]');
  const priceText =
    (await priceLocator.count()) > 0
      ? (await priceLocator.first().textContent()) ?? ""
      : "";
  const prices = parseFanzaPrices(priceText);

  return { product: { productId, url: href, ...prices } };
}

async function collectProductCards(
  page: Page,
  currentPage: number,
  products: Map<string, ProductSummary>,
) {
  const cards = page.locator('[data-e2eid="content-card"]');
  const count = await cards.count();
  console.log(`page ${currentPage}: cards=${count}`);

  const issues: ProductCardIssue[] = [];
  for (let index = 0; index < count; index++) {
    try {
      const result = await readProductFromCard(cards.nth(index));
      if (result.product) products.set(result.product.productId, result.product);
      else if (result.issue) {
        issues.push({ page: currentPage, card: index + 1, reason: result.issue });
      }
    } catch (error) {
      issues.push({
        page: currentPage,
        card: index + 1,
        reason: error instanceof Error ? error.message : String(error),
      });
    }
  }
  return { cardCount: count, issues };
}

export async function getProductIds(
  baseUrl: string,
  maxPages?: number,
  options: {
    pageRetry?: {
      attempts?: number;
      timeoutMs?: number;
      backoffMs?: readonly number[];
    };
  } = {},
) {
  const browser = await createBrowser({ headless: false });

  let page = await browser.newPage();

  const pageRetry = options.pageRetry;
  const loadPage = async (url: string, pageNumber: number) => {
    if (!pageRetry) {
      await openFanzaContentListPage(page, url);
      return;
    }

    await loadFanzaListPageWithRetry({
      attempts: pageRetry.attempts ?? 3,
      backoffMs: pageRetry.backoffMs ?? [2_000, 6_000],
      pageNumber,
      url,
      load: () =>
        openFanzaContentListPage(page, url, {
          attempts: 1,
          timeoutMs: pageRetry.timeoutMs ?? 30_000,
        }).then(() => undefined),
      recover: async (attempt) => {
        console.warn(
          `[fanza-list] page state recovery page=${pageNumber} after attempt=${attempt}: creating a new page`,
        );
        await page.close().catch(() => undefined);
        page = await browser.newPage();
      },
    });
  };

  try {
    await loadPage(baseUrl, 1);

    // 総ページ数取得
    const pageText =
      (await page
        .locator("text=/全\\d+ページ中/")
        .first()
        .textContent()) ?? "";

    const totalPages = parseFanzaTotalPages(pageText);

    const products = new Map<
  string,
  ProductSummary
>();

    const pageLimit =
  maxPages == null
    ? totalPages
    : Math.min(totalPages, maxPages);

    const failedPages: number[] = [];
    const cardIssues: ProductCardIssue[] = [];
    let totalCards = 0;

    for (
  let currentPage = 1;
  currentPage <= pageLimit;
  currentPage++
)
    {
      if (currentPage > 1) {
        await loadPage(`${baseUrl}&page=${currentPage}`, currentPage);
      }

      const collected = await collectProductCards(page, currentPage, products);
      totalCards += collected.cardCount;
      cardIssues.push(...collected.issues);
      if (collected.issues.length > 0) {
        console.warn(
          `[fanza-list] skipped ${collected.issues.length} unresolved card(s) on page=${currentPage}; sample=${collected.issues
            .slice(0, 3)
            .map((issue) => `card ${issue.card}: ${issue.reason}`)
            .join(" | ")}`,
        );
      }
    }

    const allowedSkippedCards = Math.max(3, Math.floor(totalCards * 0.001));
    if (cardIssues.length > allowedSkippedCards) {
      throw new Error(
        `FANZA list extraction was incomplete: ${cardIssues.length}/${totalCards} cards could not be read (limit ${allowedSkippedCards}; pages ${[...new Set(cardIssues.map((issue) => issue.page)).values()].join(",")}).`,
      );
    }

    console.log(
  "取得作品数 =",
  products.size,
  "取得ページ数 =",
  pageLimit,
  "/",
  totalPages
);

    return {
  totalPages,
  requestedPages: pageLimit,
  failedPages,
      cardIssues,
  products: [...products.values()],
};
  } finally {
    await browser.close();
  }
}
