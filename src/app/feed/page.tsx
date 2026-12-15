import type { Metadata } from "next";
import Link from "next/link";
import SwipeFeed from "./SwipeFeed";
import { getLatestSalePriceBatchFinishedAt, getSaleSampleFeedPage } from "@/lib/saleSampleFeed";
import { withHakkutsuSiteAffiliateId } from "@/lib/dmm/siteAffiliateUrl";
import { pageMetadata } from "@/lib/seo";
import styles from "./feed.module.css";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata: Metadata = pageMetadata({
  title: "FANZA最安値フィード｜セール中のサンプル動画 | 発掘LAB",
  description: "セール中のサンプル動画を、発掘LABの記録上の最安値と割引率で並べてチェックできます。",
  canonical: "/feed",
});

export const viewport = {
  themeColor: "#08090c",
};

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
  const pageForRendering = {
    ...page,
    items: page.items.map((work) => ({
      ...work,
      affiliate_url: withHakkutsuSiteAffiliateId(work.affiliate_url),
    })),
  };

  return (
    <main className={styles.page}>
      <div className={styles.intro}>
        <Link className={styles.homeLink} href="/" aria-label="発掘LABのトップへ戻る">‹ 発掘LAB</Link>
        <div className={styles.introCopy}>
          <h1>FANZA最安値フィード</h1>
          <p>{captureDateLabel(batchFinishedAt)} ・ {page.total.toLocaleString("ja-JP")}作品 ・ 最安値タイ・更新を先に表示</p>
        </div>
      </div>
      <SwipeFeed initialPage={pageForRendering} />
    </main>
  );
}
