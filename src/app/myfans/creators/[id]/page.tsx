import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import styles from "../../myfans.module.css";
import {
  getMyfansPublicData,
  latestAssets,
  latestCaptureRun,
  latestCreatorSnapshot,
  latestCreatorWorks,
  myfansHandle,
  myfansAffiliateProfileUrl,
  myfansRecentWorkUrl,
  planData,
  planPriceHistory,
  workLikeHistory,
  type MyfansPublicCreator,
} from "@/lib/myfansPublic";

export const revalidate = 300;

type PageProps = { params: Promise<{ id: string }> };

function dateLabel(value: string | null | undefined) {
  if (!value) return "記録なし";
  return new Intl.DateTimeFormat("ja-JP", { timeZone: "Asia/Tokyo", year: "numeric", month: "numeric", day: "numeric" }).format(new Date(`${value.slice(0, 10)}T00:00:00+09:00`));
}

function yen(value: number | null | undefined) {
  return value == null ? "公式ページで確認" : `¥${value.toLocaleString("ja-JP")}`;
}

async function findCreator(id: string) {
  const data = await getMyfansPublicData();
  const creator = data.creators.find((item) => myfansHandle(item).toLowerCase() === decodeURIComponent(id).toLowerCase());
  return { data, creator };
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  const { creator } = await findCreator(id);
  if (!creator) return { title: "クリエイター | 発掘LAB" };
  return {
    title: `${creator.display_name}のプランと投稿データ | 発掘LAB`,
    description: `${creator.display_name}のプラン価格、投稿状況、記録日を確認できます。`,
    alternates: { canonical: `/myfans/creators/${encodeURIComponent(myfansHandle(creator))}` },
  };
}

function TrendChart({ values, label }: { values: Array<{ date: string; likes: number; title?: string }>; label: string }) {
  if (!values.length) return <p className={styles.chartEmpty}>記録できた数値がまだありません。</p>;
  if (values.length === 1) return <div className={styles.singlePoint}>
    <strong>{values[0].likes.toLocaleString("ja-JP")}</strong><span>{label} ・ {dateLabel(values[0].date)}</span>
    <small>比較できる日次記録が増えると推移を表示します。</small>
  </div>;
  const maxValue = Math.max(...values.map((item) => item.likes), 1);
  const points = values.map((item, index) => `${index * 100 / (values.length - 1)},${90 - item.likes * 78 / maxValue}`).join(" ");
  return <div className={styles.chartWrap}>
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label={`${label}の日次推移`}>
      <polyline points={points} fill="none" stroke="currentColor" strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
      {values.map((item, index) => <circle key={`${item.date}-${index}`} cx={index * 100 / (values.length - 1)} cy={90 - item.likes * 78 / maxValue} r="1.8" />)}
    </svg>
    <div className={styles.chartLabels}><span>{dateLabel(values[0].date)}</span><span>{values.at(-1)!.likes.toLocaleString("ja-JP")}</span><span>{dateLabel(values.at(-1)!.date)}</span></div>
  </div>;
}

function CreatorHeader({ creator, snapshot, date }: { creator: MyfansPublicCreator; snapshot: Awaited<ReturnType<typeof getMyfansPublicData>>["creatorSnapshots"][number] | undefined; date: string | null }) {
  return <header className={styles.profileHero}>
    <p className={styles.pr}>#PR</p>
    <p className={styles.eyebrow}>MYFANS CREATOR PROFILE</p>
    <h1>{creator.display_name}</h1>
    <p>プラン選びの前に、料金と投稿の記録を確認できます。</p>
    <dl className={styles.stats}>
      <div><dt>フォロワー</dt><dd>{snapshot?.follower_count?.toLocaleString("ja-JP") ?? "公式ページで確認"}</dd></div>
      <div><dt>公開投稿数</dt><dd>{snapshot?.post_count?.toLocaleString("ja-JP") ?? "公式ページで確認"}</dd></div>
      <div><dt>記録日</dt><dd>{dateLabel(date ?? snapshot?.snapshot_date)}</dd></div>
    </dl>
  </header>;
}

export default async function MyfansCreatorPage({ params }: PageProps) {
  const { id } = await params;
  const { data, creator } = await findCreator(id);
  if (!creator) notFound();

  const snapshot = latestCreatorSnapshot(data, creator.id);
  const plan = planData(snapshot);
  const capture = latestCaptureRun(data, creator.id);
  const works = latestCreatorWorks(data, creator.id);
  const likeHistory = workLikeHistory(data, creator.id);
  const priceHistory = planPriceHistory(data, creator.id);
  const assets = latestAssets(data, creator.id);
  const profileUrl = myfansAffiliateProfileUrl(creator);

  return <main className={styles.page}>
    <header className={styles.siteHeader}>
      <Link href="/" className={styles.brand}>発掘<span>LAB</span></Link>
      <nav aria-label="メインナビゲーション"><Link href="/">FANZA最安値</Link><Link href="/new">新着</Link><Link href="/myfans" aria-current="page">myfans</Link></nav>
    </header>
    <div className={styles.wrap}>
      <div className={styles.breadcrumb}><Link href="/myfans">myfans</Link><span aria-hidden="true">/</span><span>{creator.display_name}</span></div>
      <CreatorHeader creator={creator} snapshot={snapshot} date={capture?.snapshot_date ?? null} />
      {assets.length > 0 && <section className={styles.profileMedia} aria-label={`${creator.display_name}の画像と動画`}>
        {assets.map((asset) => <div className={styles.media} key={asset.id}>{asset.media_type === "video"
          ? <video controls playsInline preload="metadata" src={asset.public_url} aria-label={asset.alt_text} />
          : <Image unoptimized src={asset.public_url} alt={asset.alt_text} width={1280} height={720} loading="lazy" />}</div>)}
      </section>}

      <div className={styles.detailLayout}>
        <div className={styles.detailMain}>
          <section className={styles.detailCard}>
            <p className={styles.eyebrow}>PLAN & COST</p>
            <h2>プラン料金と1本あたりの目安</h2>
            <div className={styles.priceSummary}><span>記録したプラン料金</span><strong>{plan.label}</strong><small>記録日：{dateLabel(snapshot?.snapshot_date)}</small></div>
            <div className={styles.priceSummary}><span>1本あたりの目安</span><strong>{plan.unitPrice == null ? "計算できる情報がありません" : yen(plan.unitPrice)}</strong><small>{plan.unitPrice == null ? "料金と対象作品数の両方が確認できた場合に表示します。" : `${plan.includedWorks}本を基準に計算`}</small></div>
            <p className={styles.disclaimer}>プランで見られる投稿数が確認できない場合、単品購入との費用比較はできません。価格と対象範囲を公式ページでご確認ください。</p>
          </section>

          <section className={styles.detailCard}>
            <p className={styles.eyebrow}>DAILY RECORDS</p>
            <h2>いいね数の記録</h2>
            <p className={styles.sectionCopy}>同じ作品で記録できたいいね数を表示します。</p>
            <TrendChart values={likeHistory} label="いいね" />
          </section>

          <section className={styles.detailCard}>
            <p className={styles.eyebrow}>PRICE HISTORY</p>
            <h2>プラン価格の履歴</h2>
            {priceHistory.length > 0 ? <>
              <TrendChart values={priceHistory.map((item) => ({ date: item.date, likes: item.price }))} label="プラン価格" />
              <ul className={styles.historyList}>{priceHistory.map((item) => <li key={item.date}><time dateTime={item.date}>{dateLabel(item.date)}</time><strong>{yen(item.price)}</strong></li>)}</ul>
              {priceHistory.length === 1 && <p className={styles.disclaimer}>価格の記録は1回です。値上がり・値下がりの傾向はまだ判断できません。</p>}
            </> : <p className={styles.chartEmpty}>比較できるプラン価格の記録がまだありません。</p>}
          </section>

          <section className={styles.detailCard}>
            <p className={styles.eyebrow}>RECENT POSTS</p>
            <h2>最近の投稿</h2>
            <p className={styles.sectionCopy}>作品ページと公開データを記録日つきで掲載しています。</p>
            {works.length > 0 ? <ul className={styles.workList}>{works.map((work) => <li key={work.external_work_key}>
              <div><time dateTime={work.snapshot_date}>{dateLabel(work.snapshot_date)}</time>{work.likes_count !== null && <span>いいね {work.likes_count.toLocaleString("ja-JP")}</span>}</div>
              <a href={myfansRecentWorkUrl(creator, work, data.workAffiliateLinks)} target="_blank" rel="nofollow noopener noreferrer">{work.title}</a>
            </li>)}</ul> : <p className={styles.chartEmpty}>{capture?.status === "failed" ? "最新の作品記録が失敗したため、作品一覧を表示していません。" : "掲載できる最近の作品記録がありません。"}</p>}
          </section>
        </div>

        <aside className={styles.detailAside}>
          <section className={styles.cautionCard}>
            <p className={styles.eyebrow}>BEFORE JOINING</p>
            <h2>加入前に確認したい3つ</h2>
            <dl>
              <div><dt>2か月目の料金</dt><dd>継続時の請求額は、公式プランページでご確認ください。</dd></div>
              <div><dt>加入直後に見られる投稿</dt><dd>過去投稿の開放範囲は、加入前に公式ページでご確認ください。</dd></div>
              <div><dt>解約後の視聴</dt><dd>視聴できる期間は、公式ページでご確認ください。</dd></div>
            </dl>
            <p className={styles.disclaimer}>確認できていない条件は推測していません。</p>
          </section>
          <section className={styles.ctaCard}>
            <p className={styles.eyebrow}>OFFICIAL PROFILE</p>
            <h2>最新の料金と投稿を確認する</h2>
            <p>記録後に内容が変わっている場合があります。加入前に公式ページでご確認ください。</p>
            {profileUrl && <>
              <a href={profileUrl} className={styles.primaryButton} target="_blank" rel="nofollow noopener noreferrer">myfansで見る ↗</a>
              <small>PR・外部サイトへ移動します</small>
            </>}
          </section>
        </aside>
      </div>
      <p className={styles.updatedNote}>このページの作品データ最終記録：{dateLabel(capture?.snapshot_date)}{capture?.recorded_works != null && ` ・ ${capture.recorded_works.toLocaleString("ja-JP")}件`}</p>
      <Link href="/myfans" className={styles.backLink}>← クリエイター一覧へ</Link>
    </div>
  </main>;
}
