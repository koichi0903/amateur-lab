import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import styles from "./myfans.module.css";
import {
  getMyfansPublicData,
  latestAssets,
  latestCaptureRun,
  latestCreatorSnapshot,
  latestCreatorWorks,
  myfansVideoPoster,
  myfansHandle,
  myfansAffiliateProfileUrl,
  myfansWorkUrl,
  planData,
  priceAndSaleSignals,
  type MyfansPublicCreator,
  type MyfansWorkSnapshot,
} from "@/lib/myfansPublic";

export const revalidate = 300;
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "myfansのプランと新着を比較 | 発掘LAB",
  description: "myfansのプラン価格と投稿状況を、記録日を添えて比較できます。",
  alternates: { canonical: "/myfans" },
};

function yen(value: number | null | undefined) {
  return value === null || value === undefined ? "公式ページで確認" : `¥${value.toLocaleString("ja-JP")}`;
}

function dateLabel(value: string | null | undefined) {
  if (!value) return "記録なし";
  return new Intl.DateTimeFormat("ja-JP", { timeZone: "Asia/Tokyo", year: "numeric", month: "numeric", day: "numeric" }).format(new Date(`${value.slice(0, 10)}T00:00:00+09:00`));
}

function ProfileLink({ creator, children, className = "" }: { creator: MyfansPublicCreator; children: React.ReactNode; className?: string }) {
  const href = myfansAffiliateProfileUrl(creator);
  return href ? <a className={className} href={href} target="_blank" rel="nofollow noopener noreferrer">{children}</a> : null;
}

function CreatorCard({ creator, data, pickup = false }: { creator: MyfansPublicCreator; data: Awaited<ReturnType<typeof getMyfansPublicData>>; pickup?: boolean }) {
  const snapshot = latestCreatorSnapshot(data, creator.id);
  const plan = planData(snapshot);
  const run = latestCaptureRun(data, creator.id);
  const works = latestCreatorWorks(data, creator.id);
  const assets = latestAssets(data, creator.id);
  return (
    <article className={`${styles.creatorCard} ${pickup ? styles.pickupCard : ""}`}>
      {assets[0] && <div className={styles.media}>
        {assets[0].media_type === "video"
          ? <video controls playsInline preload="metadata" src={assets[0].public_url} poster={myfansVideoPoster(assets[0], data.assets)} aria-label={assets[0].alt_text} />
          : <Image unoptimized src={assets[0].public_url} alt={assets[0].alt_text} width={1280} height={720} loading="lazy" />}
      </div>}
      <div className={styles.cardBody}>
        {pickup && <p className={styles.eyebrow}>PICK UP</p>}
        <h3><Link href={`/myfans/creators/${encodeURIComponent(myfansHandle(creator))}`}>{creator.display_name}</Link></h3>
        <dl className={styles.facts}>
          <div><dt>プラン価格</dt><dd>{plan.label}</dd></div>
          <div><dt>フォロワー</dt><dd>{snapshot?.follower_count?.toLocaleString("ja-JP") ?? "公式ページで確認"}{snapshot?.follower_count != null && <small>（{dateLabel(snapshot.snapshot_date)}）</small>}</dd></div>
          <div><dt>投稿</dt><dd>{snapshot?.post_count?.toLocaleString("ja-JP") ?? "公式ページで確認"}{snapshot?.post_count != null && <small>（{dateLabel(snapshot.snapshot_date)}）</small>}</dd></div>
        </dl>
        {works[0] && <p className={styles.latestNote}>最近の投稿：{works[0].title}</p>}
        <p className={styles.audience}>{snapshot?.follower_count && snapshot.follower_count >= 100000
          ? "投稿数やプランの内容を見比べてから選びたい方に。"
          : "まずは投稿内容とプランの範囲を確かめてから選びたい方に。"}</p>
        <p className={styles.cardMeta}>データ記録日：{dateLabel(run?.snapshot_date ?? snapshot?.snapshot_date)}</p>
        <div className={styles.cardActions}>
          <Link className={styles.secondaryButton} href={`/myfans/creators/${encodeURIComponent(myfansHandle(creator))}`}>プランとデータを見る</Link>
          <ProfileLink creator={creator} className={styles.textLink}>myfansで見る ↗</ProfileLink>
        </div>
      </div>
    </article>
  );
}

export default async function MyfansPage() {
  const data = await getMyfansPublicData();
  const recordedWorkCount = new Set(data.workSnapshots.map((work) => work.external_work_key).filter(Boolean)).size;
  const latestSnapshotDate = data.workSnapshots[0]?.snapshot_date ?? data.creatorSnapshots[0]?.snapshot_date ?? null;
  const pickups = ["alain", "hentaicouplejp", "msr_466"]
    .map((handle) => data.creators.find((creator) => myfansHandle(creator).toLowerCase() === handle))
    .filter((creator): creator is MyfansPublicCreator => Boolean(creator));
  const signals = priceAndSaleSignals(data);
  const latestByCreator = new Map(data.creators.map((creator) => [creator.id, latestCreatorWorks(data, creator.id)[0]]));
  const latestWorks: Array<{ creator: MyfansPublicCreator; work: MyfansWorkSnapshot }> = data.creators
    .flatMap((creator) => {
      const work = latestByCreator.get(creator.id);
      return work ? [{ creator, work }] : [];
    })
    .sort((a, b) => b.work.snapshot_date.localeCompare(a.work.snapshot_date))
    .slice(0, 8);
  const genreLinks = [...new Set(data.creators.map((creator) => creator.genre.trim()).filter(Boolean))].slice(0, 10);

  return (
    <main className={styles.page}>
      <header className={styles.siteHeader}>
        <Link href="/" className={styles.brand}>発掘<span>LAB</span></Link>
        <nav aria-label="メインナビゲーション"><Link href="/">FANZA最安値</Link><Link href="/new">新着</Link><Link href="/myfans" aria-current="page">myfans</Link></nav>
      </header>
      <div className={styles.wrap}>
        <p className={styles.pr}>#PR</p>
        <section className={styles.section} aria-labelledby="pickup-title">
          <div className={styles.sectionHead}><div><p className={styles.eyebrow}>PICK UP</p><h1 id="pickup-title">まず見ておきたいクリエイター</h1></div><p>プラン価格と公開プロフィールの記録を掲載しています。</p></div>
          <div className={styles.pickupGrid}>
            {pickups.map((creator) => <CreatorCard key={creator.id} creator={creator} data={data} pickup />)}
          </div>
        </section>

        <div className={styles.hero}>
          <p className={styles.eyebrow}>MYFANS CREATOR GUIDE</p>
          <h2>入る前に、プランと投稿を見比べる。</h2>
          <p className={styles.lead}>記録したプラン価格や投稿状況を見ながら、気になるクリエイターを探せます。加入条件と最新の価格は、myfansの公式ページで確認してください。</p>
          <div className={styles.stats}>
            <div><strong>{data.creators.length}</strong><span>掲載クリエイター</span></div>
            <div><strong>{recordedWorkCount.toLocaleString("ja-JP")}</strong><span>記録中の作品</span></div>
            <div><strong>{dateLabel(latestSnapshotDate)}</strong><span>最終記録日</span></div>
          </div>
        </div>

        <section className={styles.section} aria-labelledby="signals-title">
          <div className={styles.sectionHead}><div><p className={styles.eyebrow}>LATEST PRICE SIGNALS</p><h2 id="signals-title">記録で確認できたセール・値下がり</h2></div><p>記録値がそろった変化だけを表示します。</p></div>
          {signals.length ? <div className={styles.signalGrid}>
            {signals.map((signal) => {
              const creator = data.creators.find((item) => item.id === signal.creator_id);
              if (!creator) return null;
              return <article className={styles.signalCard} key={`${signal.external_work_key}-${signal.signal}`}>
                <span className={signal.signal === "sale" ? styles.saleTag : styles.dropTag}>{signal.signal === "sale" ? "セール記録" : "値下がり"}</span>
                <h3>{signal.title}</h3>
                <p>{creator.display_name} ・ {dateLabel(signal.snapshot_date)}</p>
                <strong>{yen(signal.price)}</strong>
                {signal.previousPrice !== undefined && <small>前回 {yen(signal.previousPrice)} から</small>}
                <a href={myfansWorkUrl(creator, signal.work_url)} target="_blank" rel="nofollow noopener noreferrer">作品ページで条件を確認 ↗</a>
              </article>;
            })}
          </div> : <div className={styles.emptyState}><strong>現在、価格変化を裏付ける記録はありません。</strong><span>価格またはセール状態が記録できた作品から掲載します。</span></div>}
        </section>

        <section className={styles.section} aria-labelledby="new-title">
          <div className={styles.sectionHead}><div><p className={styles.eyebrow}>RECENT POSTS</p><h2 id="new-title">最近の投稿</h2></div><p>作品一覧の記録日が新しいものから掲載しています。</p></div>
          {latestWorks.length ? <div className={styles.newList}>
            {latestWorks.map(({ creator, work }) => <article key={work.external_work_key} className={styles.newItem}>
              <div><span>{creator.display_name}</span><time dateTime={work.snapshot_date}>{dateLabel(work.snapshot_date)}</time></div>
              <a href={myfansWorkUrl(creator, work.work_url)} target="_blank" rel="nofollow noopener noreferrer">{work.title}</a>
              {work.likes_count !== null && <small>いいね {work.likes_count.toLocaleString("ja-JP")}</small>}
            </article>)}
          </div> : <div className={styles.emptyState}><strong>新着記録を準備しています。</strong><span>記録が確認できた作品から掲載します。</span></div>}
        </section>

        <section className={styles.section} aria-labelledby="creators-title">
          <div className={styles.sectionHead}><div><p className={styles.eyebrow}>CREATOR LIST</p><h2 id="creators-title">クリエイター一覧</h2></div><p>フォロワー数・投稿数には実測日を添えています。</p></div>
          {genreLinks.length > 0 && <div className={styles.tags} aria-label="ジャンル一覧">{genreLinks.map((genre) => <span key={genre}>{genre}</span>)}</div>}
          <div className={styles.creatorGrid}>
            {data.creators.map((creator) => <CreatorCard key={creator.id} creator={creator} data={data} />)}
          </div>
        </section>

        <aside className={styles.note}>
          <h2>加入前に確認したいこと</h2>
          <p>2か月目の料金、加入直後に見られる投稿、解約後の視聴期間はプランごとに異なる場合があります。最新の条件は加入前に公式ページでご確認ください。</p>
          <p className={styles.disclaimer}>掲載情報は記録時点のものです。価格や公開状況は変更されるため、購入・加入前に公式ページをご確認ください。</p>
        </aside>
      </div>
    </main>
  );
}
