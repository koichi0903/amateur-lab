import type { Metadata } from "next";
import Link from "next/link";
import styles from "./myfans.module.css";
import { myfansLocalPreviewData } from "@/lib/myfansLocalPreview";
import { ChristmasSaleShelf } from "./ChristmasSaleShelf";
import { myfansPlanPriceRecord } from "@/lib/myfansPlanPrice";
import {
  getMyfansPublicData,
  latestCaptureRun,
  latestCreatorSnapshot,
  getMyfansChristmasSaleWorks,
  getMyfansYearEndSaleWorks,
  selectMyfansSingleWorkShelf,
  myfansHandle,
  myfansRecentWorkUrl,
  myfansVideoPoster,
  isMyfansChristmasSaleShelfVisible,
  activeMyfansSaleCampaign,
  myfansDisplayWorkTitle,
  visibleMyfansChristmasSaleWorks,
  pricedCreatorWorks,
  priceAndSaleSignals,
  type MyfansPublicAsset,
  type MyfansPublicCreator,
  type MyfansYearEndSaleWork,
} from "@/lib/myfansPublic";

export const revalidate = 300;
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "myfansのクリエイターとプランを比較 | 発掘LAB",
  description: "myfansの作品プレビュー、プラン記録、加入前の確認事項を掲載しています。",
  alternates: { canonical: "/myfans" },
};

function dateLabel(value: string | null | undefined) {
  if (!value) return "記録なし";
  return new Intl.DateTimeFormat("ja-JP", { timeZone: "Asia/Tokyo", year: "numeric", month: "numeric", day: "numeric" })
    .format(new Date(`${value.slice(0, 10)}T00:00:00+09:00`));
}

function workAnchor(key: string) {
  return `work-${encodeURIComponent(key).replaceAll("%", "-")}`;
}

function creatorPoster(creatorId: number) {
  const posters: Record<number, string> = {
    27: "/myfans-posters/alain-07-asa-fella.jpg",
    194: "/myfans-posters/msr_466-representative.jpg",
    198: "https://xxecjhacumeimkcasutj.supabase.co/storage/v1/object/public/myfans-public-media/hentaicouplejp/cd49cb22e0e2e8d22f92c8f4aac58b9888bc14b3b6d28d4ae4766422029480a9/maichan-hero-poster.jpg",
    429: "/myfans-posters/airi_yanooo-representative.jpg",
    434: "/myfans-posters/mitoakane-representative.jpg",
  };
  return posters[creatorId];
}

function heroVideo(assets: MyfansPublicAsset[]) {
  const videos = assets.filter((asset) => asset.media_type === "video");
  const horizontalFaceFirst = videos.find((asset) => asset.asset_key.endsWith("/mito-pv-01.mp4"));
  if (horizontalFaceFirst) return horizontalFaceFirst;
  return videos.find((asset) => asset.asset_key.endsWith("/07-asa-fella.mp4")) ?? videos[0];
}

function CreatorTile({ creator, data, pickup = false }: {
  creator: MyfansPublicCreator;
  data: Awaited<ReturnType<typeof getMyfansPublicData>>;
  pickup?: boolean;
}) {
  const snapshot = latestCreatorSnapshot(data, creator.id);
  const run = latestCaptureRun(data, creator.id);
  const planPrice = myfansPlanPriceRecord(snapshot);
  const href = `/myfans/creators/${encodeURIComponent(myfansHandle(creator))}`;
  return <article className={`${styles.v4CreatorTile} ${pickup ? styles.v4PickupTile : ""}`}>
    {pickup && <span className={styles.v4PickupBadge}>PICK UP</span>}
    <div className={styles.v4TileBody}>
      <p className={styles.v4TileAppeal}>{creator.genre.trim() ? `記録されたジャンル：${creator.genre}` : "作品一覧とプランの記録を確認できます。"}</p>
      <h3><Link href={href}>{creator.display_name}</Link></h3>
      {planPrice && <p className={styles.v4TilePrice}>{planPrice.label}<small>記録日：{dateLabel(planPrice.snapshotDate)}</small></p>}
      <p className={styles.v4TileMeta}>作品記録：{dateLabel(run?.snapshot_date)}</p>
      <Link className={styles.v4TileLink} href={href}>ページを見る →</Link>
    </div>
  </article>;
}

const LOCAL_YEAR_END_PREVIEW_WORKS: MyfansYearEndSaleWork[] = [
  {
    post_id: "027f6f1e-f647-47d4-a801-c31a33901507",
    title: "【完全顔出し】タトゥーばちばちのスゴいおっぱいのお姉さんにまた会ってきました、、 相変わらずのスゴい",
    creator_name: "えむ。",
    regular_price: 4980,
    sale_price: 100,
    record_low: 100,
    is_record_low: true,
    snapshot_date: "2026-12-20T15:00:00.000Z",
    affiliate_url: "https://mfco.link/r/B8tT6qDKW37ZhpDhnU8mRsxr",
  },
  {
    post_id: "9ad03021-c4d1-4091-9b93-23949e6c6577",
    title: "えっちなバニーサンタででかちんお兄さんいじめようと思ったら、意識無くなるまでやり返されちゃった、、🎅",
    creator_name: "ミル",
    regular_price: 5000,
    sale_price: 100,
    record_low: 100,
    is_record_low: true,
    snapshot_date: "2026-12-20T15:00:00.000Z",
    affiliate_url: "https://mfco.link/r/6ibSbSigC4o2z3YSP8TXsPEY",
  },
];

export default async function MyfansPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const query = await searchParams;
  const localPreview = (process.env.NODE_ENV === "development" || process.env.MYFANS_LOCAL_QA_PREVIEW === "1") && query.__localPreview === "1";
  const previewYearEnd = process.env.NODE_ENV === "development" && query.__localYearEndPreview === "christmas-verified";
  const [data, christmasSaleWorks] = localPreview || previewYearEnd
    ? [myfansLocalPreviewData(), []]
    : await Promise.all([getMyfansPublicData(), getMyfansChristmasSaleWorks()]);
  const now = localPreview || previewYearEnd ? new Date("2026-12-29T12:00:00+09:00") : new Date();
  const visibleChristmasSaleWorksList = visibleMyfansChristmasSaleWorks(christmasSaleWorks, now);
  const saleCampaign = activeMyfansSaleCampaign(now);
  const showChristmasSaleShelf = isMyfansChristmasSaleShelfVisible(now);
  const yearEndSaleWorks = saleCampaign === "yearEnd"
    ? (localPreview || previewYearEnd ? LOCAL_YEAR_END_PREVIEW_WORKS : await getMyfansYearEndSaleWorks(now))
    : [];
  const pickups = ["alain", "hentaicouplejp", "msr_466"]
    .map((handle) => data.creators.find((creator) => myfansHandle(creator).toLowerCase() === handle))
    .filter((creator): creator is MyfansPublicCreator => Boolean(creator));
  const video = heroVideo(data.assets);
  const singleWorks = selectMyfansSingleWorkShelf(pricedCreatorWorks(data), 24, 3);
  const creatorPlanPrices = data.creators
    .map((creator) => myfansPlanPriceRecord(latestCreatorSnapshot(data, creator.id)))
    .map((price) => {
      const match = price?.label.match(/[¥￥]\s*([\d,]+)/);
      return match ? Number(match[1].replaceAll(",", "")) : null;
    })
    .filter((amount): amount is number => amount !== null);
  const priceBands = [
    { title: "〜¥3,000", test: (value: number) => value <= 3000 },
    { title: "¥3,001〜¥6,000", test: (value: number) => value > 3000 && value <= 6000 },
    { title: "¥6,001〜", test: (value: number) => value > 6000 },
  ].map((band) => ({ ...band, count: creatorPlanPrices.filter((price) => band.test(price)).length }));
  const signals = priceAndSaleSignals(data);
  const signalCreators = new Map(data.creators.map((creator) => [creator.id, creator]));
  const totalCreators = data.creators.length;

  return <main className={`${styles.page} ${styles.v4TopPage}`}>
    <header className={styles.siteHeader}>
      <Link href="/" className={styles.brand}>発掘<span>LAB</span></Link>
      <nav aria-label="メインナビゲーション"><Link href="/">FANZA最安値</Link><Link href="/new">新着</Link><Link href="/myfans" aria-current="page">myfans</Link></nav>
    </header>
    <div className={styles.v4TopWrap}>
      <p className={styles.pr}>#PR</p>
      <section className={styles.v4TopHero} aria-labelledby="myfans-title">
        <div className={styles.v4TopHeroMedia}>
          {video ? <>
            {myfansVideoPoster(video, data.assets) && <img className={styles.v4VideoBackdrop} src={myfansVideoPoster(video, data.assets)} alt="" aria-hidden="true" />}
            <video autoPlay muted loop playsInline preload="auto" src={video.public_url} poster={myfansVideoPoster(video, data.assets)} aria-label={video.alt_text} />
          </>
            : <div className={styles.v4MediaFallback}><span>プレビュー動画はありません</span></div>}
          {video && <span className={styles.v4MediaLabel}>プレビュー ・ ミュート自動再生</span>}
        </div>
        <div className={styles.v4TopHeroBody}>
          <p className={styles.eyebrow}>MYFANS CREATOR GUIDE</p>
          <h1 id="myfans-title">myfansのクリエイターを、作品とプランの記録から探す。</h1>
          <p>掲載する金額はプラン・作品の記録価格です。カード決済は表示額に購入手数料10%が加わります。アランの月額¥4,980は手数料込み¥5,478です。</p>
          <div className={styles.v4TopChecks}>
            <article><strong>実際の支払い額</strong><span>アランの12ヶ月は月¥2,988、手数料込み総額¥39,442。</span></article>
            <article><strong>プランの閲覧範囲</strong><span>アラン「いつもの家」は記録上681件。個別ページに本数を表示。</span></article>
            <article><strong>追加契約</strong><span>プレミアム無料体験を付けたままだと2週間後に年額¥19,800が自動課金。</span></article>
          </div>
        </div>
      </section>

      <section className={styles.v4TopSection} aria-labelledby="pickup-title">
        <div className={styles.v4SectionHead}><div><p className={styles.eyebrow}>PICK UP</p><h2 id="pickup-title">まず見ておきたいクリエイター</h2></div><span>{totalCreators}名を掲載</span></div>
        <div className={styles.v4PickupGrid}>{pickups.map((creator) => <CreatorTile key={creator.id} creator={creator} data={data} pickup />)}</div>
      </section>

      <ChristmasSaleShelf
        visible={showChristmasSaleShelf}
        campaign={saleCampaign}
        works={saleCampaign === "yearEnd" ? yearEndSaleWorks : visibleChristmasSaleWorksList}
        classes={{
          section: styles.v4TopSection,
          heading: styles.v4SectionHead,
          eyebrow: styles.eyebrow,
          grid: styles.christmasSaleGrid,
          card: styles.christmasSaleCard,
          empty: styles.christmasSaleEmpty,
          period: styles.salePeriod,
          prices: styles.yearEndPrices,
        }}
      />

      {singleWorks.length > 0 && <section className={styles.v4TopSection} aria-labelledby="single-works-title">
        <div className={styles.v4SectionHead}><div><p className={styles.eyebrow}>SINGLE WORKS</p><h2 id="single-works-title">単品作品から探す</h2><p className={styles.v4TopNote}>最新記録を優先し、クリエイターごとに最大3件を表示しています。</p></div><span>{singleWorks.length}件</span></div>
        <div className={styles.v4TopShelfSlots}>{singleWorks.slice(0, 24).map((work) => {
          const creator = data.creators.find((item) => item.id === work.creator_id);
          if (!creator) return null;
          return <article key={`${work.creator_id}:${work.external_work_key}`}>
            {creatorPoster(creator.id) && <img className={styles.v4WorkPoster} src={creatorPoster(creator.id)} alt={`${creator.display_name}の提供プレビュー画像`} loading="lazy" />}
            <span>{creator.display_name}</span><strong>{myfansDisplayWorkTitle(work.title)}</strong><small>¥{work.price!.toLocaleString("ja-JP")} ・ {dateLabel(work.snapshot_date)}</small>
            <a href={myfansRecentWorkUrl(creator, work, data.workAffiliateLinks)} target="_blank" rel="nofollow sponsored noopener noreferrer">作品ページを見る ↗</a>
          </article>;
        })}</div>
      </section>}

      {creatorPlanPrices.length > 0 && <section className={styles.v4TopSection} aria-labelledby="price-band-title">
        <div className={styles.v4SectionHead}><div><p className={styles.eyebrow}>PLAN PRICE RANGE</p><h2 id="price-band-title">プラン価格の記録を帯で見る</h2></div><span>プラン価格記録</span></div>
        <div className={styles.v4PriceChips}>
          {priceBands.map((band) => <a key={band.title} href="#creator-list">{band.title}<strong>{band.count}名</strong></a>)}
        </div>
        <p className={styles.v4TopNote}>価格帯とクリエイターカードは、同じプラン価格記録を使っています。</p>
      </section>}

      <section className={styles.v4TopSection} id="creator-list" aria-labelledby="creator-list-title">
        <div className={styles.v4SectionHead}><div><p className={styles.eyebrow}>CREATOR LIST</p><h2 id="creator-list-title">クリエイター一覧</h2></div><span>{totalCreators}名</span></div>
        <div className={styles.v4CreatorGrid}>{data.creators.map((creator) => <CreatorTile key={creator.id} creator={creator} data={data} />)}</div>
      </section>

      {signals.length > 0 && <section className={styles.v4TopSection} aria-labelledby="price-change-title">
        <div className={styles.v4SectionHead}><div><p className={styles.eyebrow}>PRICE RECORDS</p><h2 id="price-change-title">記録で確認できたセール・値下がり</h2></div><span>記録ベース</span></div>
        <div className={styles.signalGrid}>{signals.map((signal) => {
          const creator = signalCreators.get(signal.creator_id);
          if (!creator) return null;
          return <article className={styles.signalCard} key={`${signal.external_work_key}-${signal.signal}`}>
            {creatorPoster(creator.id) && <img className={styles.v4WorkPoster} src={creatorPoster(creator.id)} alt={`${creator.display_name}の提供プレビュー画像`} loading="lazy" />}
            <span className={signal.signal === "sale" ? styles.saleTag : styles.dropTag}>{signal.signal === "sale" ? "セール記録" : "値下がり"}</span>
            <h3><Link href={`/myfans/creators/${encodeURIComponent(myfansHandle(creator))}#${workAnchor(signal.external_work_key)}`}>{signal.title}</Link></h3>
            <p>{creator.display_name} ・ {dateLabel(signal.snapshot_date)}</p>
            {signal.previousPrice !== undefined && signal.price !== null
              ? <small className={styles.signalPriceChange}>¥{signal.previousPrice.toLocaleString("ja-JP")} → ¥{signal.price.toLocaleString("ja-JP")}（−¥{(signal.previousPrice - signal.price).toLocaleString("ja-JP")}）</small>
              : signal.price !== null && <strong>¥{signal.price.toLocaleString("ja-JP")}</strong>}
            <a href={myfansRecentWorkUrl(creator, signal, data.workAffiliateLinks)} target="_blank" rel="nofollow sponsored noopener noreferrer">作品ページへ ↗</a>
          </article>;
        })}</div>
      </section>}

      <footer className={styles.v4Footer}><p>掲載価格と件数は各記録日現在の情報です。カード決済には購入手数料10%が加算されます。</p><p>#PR ／ FANZAおよびmyfansのアフィリエイトプログラムに参加しています。 発掘LAB</p></footer>
    </div>
  </main>;
}
