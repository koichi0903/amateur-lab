import assert from "node:assert/strict";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { ChristmasSaleShelf } from "./ChristmasSaleShelf";
import type { MyfansChristmasSaleWork, MyfansYearEndSaleWork } from "@/lib/myfansPublic";

const classes = { section: "section", heading: "heading", eyebrow: "eyebrow", grid: "grid", card: "card", empty: "empty", period: "period", prices: "prices" };
const work: MyfansChristmasSaleWork = {
  post_id: "9ad03021-c4d1-4091-9b93-23949e6c6577",
  title: "クリスマス作品",
  creator_name: "ﾐﾙ",
  price: 100,
  snapshot_date: "2026-12-19",
  affiliate_url: "https://example.test/affiliate",
};

test("shows a title-only card with creator, 100 yen, and its affiliate link", () => {
  const html = renderToStaticMarkup(<ChristmasSaleShelf visible campaign="christmas" works={[work]} classes={classes} />);
  assert.match(html, /クリスマス限定・1本100円/);
  assert.match(html, /第1弾は2026-12-22 17:59まで／棚の掲載は2026-12-25まで/);
  assert.match(html, /クリスマス作品/);
  assert.match(html, /ﾐﾙ/);
  assert.match(html, /¥100/);
  assert.match(html, /href="https:\/\/example\.test\/affiliate"/);
  assert.doesNotMatch(html, /<img|<video|<picture/);
});

test("keeps the empty state stable and hides the entire shelf after its gate", () => {
  const emptyHtml = renderToStaticMarkup(<ChristmasSaleShelf visible campaign="christmas" works={[]} classes={classes} />);
  assert.match(emptyHtml, /現在、表示できる作品はありません/);
  const hiddenHtml = renderToStaticMarkup(<ChristmasSaleShelf visible={false} campaign={null} works={[work]} classes={classes} />);
  assert.equal(hiddenHtml, "");
});

test("uses the year-end heading and renders three recorded price points", () => {
  const yearEndWork: MyfansYearEndSaleWork = {
    post_id: "verified-drop",
    title: "年末セール作品",
    creator_name: "クリエイター",
    regular_price: 4980,
    sale_price: 100,
    record_low: 100,
    is_record_low: true,
    snapshot_date: "2026-12-20T15:00:00.000Z",
    affiliate_url: "https://example.test/year-end",
  };
  const html = renderToStaticMarkup(<ChristmasSaleShelf visible campaign="yearEnd" works={[yearEndWork]} classes={classes} />);
  assert.match(html, /<h2 id="christmas-sale-title">年末セール<\/h2>/);
  assert.doesNotMatch(html, /1本100円/);
  assert.match(html, /通常価格/);
  assert.match(html, /¥4,980/);
  assert.match(html, /セール価格 ¥100/);
  assert.match(html, /記録最安値 ・ 今回の価格/);
  assert.match(html, /href="https:\/\/example\.test\/year-end"/);
});
