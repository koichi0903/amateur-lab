import type { Metadata } from "next";
import Header from "@/components/layout/Header";
import SwipeFeed from "./SwipeFeed";
import { getLatestSalePriceBatchFinishedAt, getSaleSampleFeedPage } from "@/lib/saleSampleFeed";
import { pageMetadata } from "@/lib/seo";
import styles from "./feed.module.css";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata: Metadata = pageMetadata({
  title: "最安値フィード｜セール中のサンプル動画 | 発掘LAB",
  description: "セール中のサンプル動画を、発掘LABの記録上の最安値と割引率で並べてチェックできます。",
  canonical: "/feed",
});

function captureDateLabel(value: string | null) {
  if (!value) return "価格取得日：確認できません";
  const parts = new Intl.DateTimeFormat("ja-JP", {
    timeZone: "Asia/Tokyo",
    year: "numeric",
    month: "numeric",
    day: "numeric",
  }).formatToParts(new Date(value));
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)?.value ?? "";
  return `価格取得日：${part("year")}年${part("month")}月${part("day")}日`;
}

export default async function SaleSampleFeedPage() {
  const [page, batchFinishedAt] = await Promise.all([
    getSaleSampleFeedPage(0),
    getLatestSalePriceBatchFinishedAt(),
  ]);

  return (
    <>
      <Header />
      <main className={styles.page}>
        <section className={styles.intro}>
          <h1>最安値フィード</h1>
          <p>セール中のサンプルを見ながら、記録上の価格もチェック。</p>
          <div className={styles.meta}>
            <span>{captureDateLabel(batchFinishedAt)}</span>
            <span>{page.total.toLocaleString("ja-JP")}作品</span>
            <span>最安値タイ・更新を先に表示</span>
          </div>
        </section>
        <SwipeFeed initialPage={page} />
      </main>
    </>
  );
}
