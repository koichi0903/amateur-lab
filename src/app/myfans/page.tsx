import type { Metadata } from "next";
import Link from "next/link";
import styles from "./myfans.module.css";
import { myfansLocalPreviewData } from "@/lib/myfansLocalPreview";
import { isPaidMyfansPrice, shouldUseMyfansTitleList } from "@/lib/myfansShelfPresentation";
import { ChristmasSaleShelf } from "./ChristmasSaleShelf";
import { myfansPlanPriceRecord } from "@/lib/myfansPlanPrice";
import {
  getMyfansPublicData,
  latestCaptureRun,
  latestCreatorSnapshot,
  getMyfansYearEndSaleWorks,
  type MyfansChristmasSaleWork,
  selectMyfansSingleWorkShelf,
  groupMyfansSeriesWorks,
  myfansHandle,
  myfansRecentWorkUrl,
  isMyfansChristmasSaleShelfVisible,
  activeMyfansSaleCampaign,
  myfansDisplayWorkTitle,
  highlightMyfansPlanPriceHistory,
  visibleMyfansChristmasSaleWorks,
  pricedCreatorWorks,
  planPriceHistory,
  priceAndSaleSignals,
  crossCreatorSaleWorks,
  recordAgeLabel,
  type MyfansPublicCreator,
  type MyfansWorkAffiliateLink,
  type MyfansWorkSnapshot,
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

function SeriesWorkLinks({ series, creator, links }: {
  series: MyfansWorkSnapshot[];
  creator: MyfansPublicCreator;
  links: MyfansWorkAffiliateLink[];
}) {
  const link = (work: MyfansWorkSnapshot, index: number) => <a key={work.external_work_key} href={myfansRecentWorkUrl(creator, work, links)} target="_blank" rel="nofollow sponsored noopener noreferrer">{series.length > 1 ? `作品 ${index + 1}を見る ↗` : "作品ページを見る ↗"}</a>;
  return <>
    {series.slice(0, 3).map((work, index) => link(work, index))}
    {series.length > 3 && <details className={styles.v4SeriesMore}>
      <summary>他の{series.length - 3}件を見る</summary>
      <div>{series.slice(3).map((work, index) => link(work, index + 3))}</div>
    </details>}
  </>;
}

function creatorPoster(creatorId: number, data: Awaited<ReturnType<typeof getMyfansPublicData>>) {
  const posters: Record<number, string> = {
    194: "/myfans-posters/msr_466-representative.jpg",
    429: "/myfans-posters/airi_yanooo-karaoke-hero-frame.jpg",
    434: "/myfans-posters/mitoakane-representative.jpg",
  };
  if (posters[creatorId]) return posters[creatorId];
  const creator = data.creators.find((item) => item.id === creatorId);
  if (!creator) return undefined;
  const handle = myfansHandle(creator).toLowerCase();
  return data.assets.find((asset) => asset.media_type === "image"
    && asset.asset_key.toLowerCase().startsWith(`${handle}/`))?.public_url;
}

const TOP_HERO_IMAGE = "/myfans-posters/airi_yanooo-karaoke-hero-frame.jpg";

function CreatorTile({ creator, data, pickup = false }: {
  creator: MyfansPublicCreator;
  data: Awaited<ReturnType<typeof getMyfansPublicData>>;
  pickup?: boolean;
}) {
  const snapshot = latestCreatorSnapshot(data, creator.id);
  const run = latestCaptureRun(data, creator.id);
  const planPrice = myfansPlanPriceRecord(snapshot);
  const poster = creatorPoster(creator.id, data);
  const href = `/myfans/creators/${encodeURIComponent(myfansHandle(creator))}`;
  return <article className={`${styles.v4CreatorTile} ${pickup ? styles.v4PickupTile : ""} ${poster ? "" : styles.v4TextOnlyCard}`}>
    {pickup && <span className={styles.v4PickupBadge}>PICK UP</span>}
    {poster && <img className={styles.v4PickupImage} src={poster} alt={`${creator.display_name}の記録済み作品画像`} loading="lazy" />}
    <div className={styles.v4TileBody}>
      {!poster && <span className={styles.v4NoImageLabel}>画像は未掲載</span>}
      <p className={styles.v4TileAppeal}>単品価格の記録：{pricedCreatorWorks(data, creator.id).length}件</p>
      <h3><Link href={href}>{creator.display_name}</Link></h3>
      {planPrice && <p className={styles.v4TilePrice}>{planPrice.label}<small>記録日：{dateLabel(planPrice.snapshotDate)}</small></p>}
      <p className={styles.v4TileMeta}>最終記録日：{dateLabel(run?.snapshot_date)}{run && recordAgeLabel(run.snapshot_date) ? `・${recordAgeLabel(run.snapshot_date)}` : ""}</p>
      <Link className={styles.v4TileLink} href={href}>ページを見る →</Link>
    </div>
  </article>;
}

function localChristmasSaleWorks(data: Awaited<ReturnType<typeof getMyfansPublicData>>): MyfansChristmasSaleWork[] {
  const creators = new Map(data.creators.filter((creator) => creator.is_active).map((creator) => [creator.id, creator]));
  const links = new Map(data.workAffiliateLinks
    .filter((link) => link.post_id.trim() && link.affiliate_url.trim())
    .map((link) => [`${link.creator_id}:${link.post_id}`, link]));
  const latestByWork = new Map<string, (typeof data.workSnapshots)[number]>();
  for (const work of [...data.workSnapshots].sort((a, b) => b.snapshot_date.localeCompare(a.snapshot_date) || b.id - a.id)) {
    const key = `${work.creator_id}:${work.external_work_key}`;
    if (!latestByWork.has(key)) latestByWork.set(key, work);
  }
  return [...latestByWork.entries()].flatMap(([key, work]) => {
    const link = links.get(key);
    const creator = creators.get(work.creator_id);
    if (!link || !creator || work.price !== 100) return [];
    return [{ post_id: work.external_work_key, title: work.title, creator_name: creator.display_name, price: 100 as const, snapshot_date: work.snapshot_date, affiliate_url: link.affiliate_url }];
  }).sort((a, b) => b.snapshot_date.localeCompare(a.snapshot_date));
}

export default async function MyfansPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const query = await searchParams;
  const localPreview = (process.env.NODE_ENV === "development" || process.env.MYFANS_LOCAL_QA_PREVIEW === "1") && query.__localPreview === "1";
  const data = localPreview ? myfansLocalPreviewData() : await getMyfansPublicData();
  const christmasSaleWorks = localChristmasSaleWorks(data);
  const now = new Date();
  const visibleChristmasSaleWorksList = visibleMyfansChristmasSaleWorks(christmasSaleWorks, now);
  const saleCampaign = activeMyfansSaleCampaign(now);
  const showChristmasSaleShelf = isMyfansChristmasSaleShelfVisible(now);
  const yearEndSaleWorks = saleCampaign === "yearEnd"
    ? await getMyfansYearEndSaleWorks(now)
    : [];
  const pickups = ["alain", "hentaicouplejp", "msr_466"]
    .map((handle) => data.creators.find((creator) => myfansHandle(creator).toLowerCase() === handle))
    .filter((creator): creator is MyfansPublicCreator => Boolean(creator));
  const priceHistories = data.creators.map((creator) => ({ creator, plans: planPriceHistory(data, creator.id) })).filter(({ plans }) => plans.length > 0);
  const allPlanHistoryRows = priceHistories.flatMap(({ creator, plans }) => plans.map((plan) => ({
    creatorId: creator.id,
    creatorName: creator.display_name,
    handle: myfansHandle(creator),
    ...plan,
  })));
  const highlightedPlanHistories = highlightMyfansPlanPriceHistory(allPlanHistoryRows, 5);
  const highlightedKeys = new Set(highlightedPlanHistories.map((entry) => `${entry.creatorId}:${entry.name}`));
  const remainingPlanHistories = allPlanHistoryRows.filter((entry) => !highlightedKeys.has(`${entry.creatorId}:${entry.name}`));
  const creatorPlanPrices = data.creators
    .map((creator) => myfansPlanPriceRecord(latestCreatorSnapshot(data, creator.id)))
    .map((price) => {
      const match = price?.label.match(/[¥￥]\s*([\d,]+)/);
      return match ? Number(match[1].replaceAll(",", "")) : null;
    })
    .filter((amount): amount is number => amount !== null && isPaidMyfansPrice(amount));
  const priceBands = [
    { title: "〜¥3,000", test: (value: number) => value <= 3000 },
    { title: "¥3,001〜¥6,000", test: (value: number) => value > 3000 && value <= 6000 },
    { title: "¥6,001〜", test: (value: number) => value > 6000 },
  ].map((band) => ({ ...band, count: creatorPlanPrices.filter((price) => band.test(price)).length }));
  const campaignKeys = new Set([
    ...visibleChristmasSaleWorksList.map((work) => work.post_id),
    ...yearEndSaleWorks.map((work) => work.post_id),
  ]);
  const crossSales = crossCreatorSaleWorks(data)
    .filter((work) => !campaignKeys.has(work.external_work_key))
    .slice(0, 12);
  const crossSaleKeys = new Set(crossSales.map((work) => `${work.creator_id}:${work.external_work_key.trim().toLowerCase()}`));
  const signals = priceAndSaleSignals(data, { excludedWorkKeys: new Set([...crossSaleKeys, ...campaignKeys]), priceDropsOnly: true });
  const signalKeys = new Set(signals.map((work) => `${work.creator_id}:${work.external_work_key.trim().toLowerCase()}`));
  const reservedKeys = new Set([...crossSaleKeys, ...signalKeys]);
  const singleWorks = selectMyfansSingleWorkShelf(pricedCreatorWorks(data).filter((work) =>
    !reservedKeys.has(`${work.creator_id}:${work.external_work_key.trim().toLowerCase()}`) && !campaignKeys.has(work.external_work_key)), 24, 3);
  const signalCreators = new Map(data.creators.map((creator) => [creator.id, creator]));
  const signalsTitleList = shouldUseMyfansTitleList(signals.map((signal) => creatorPoster(signal.creator_id, data)));
  const totalCreators = data.creators.length;
  const singleWorkShelf = singleWorks.slice(0, 24);
  const singleWorkGroups = groupMyfansSeriesWorks(singleWorkShelf);
  const repeatedSingleImages = shouldUseMyfansTitleList(singleWorkGroups.map(({ representative }) => {
    const creator = data.creators.find((item) => item.id === representative.creator_id);
    return creator ? creatorPoster(creator.id, data) : undefined;
  })) || singleWorkGroups.some(({ representative }) => Boolean(creatorPoster(representative.creator_id, data)));

  return <main className={`${styles.page} ${styles.v4TopPage}`}>
    <header className={styles.siteHeader}>
      <Link href="/" className={styles.brand}>発掘<span>LAB</span></Link>
      <nav aria-label="メインナビゲーション"><Link href="/">FANZA最安値</Link><Link href="/new">新着</Link><Link href="/myfans" aria-current="page">myfans</Link></nav>
    </header>
    <div className={styles.v4TopWrap}>
      <p className={styles.pr}>#PR</p>
      <section className={styles.v4TopHero} aria-labelledby="myfans-title">
        <div className={styles.v4TopHeroMedia}>
          <img className={styles.v4TopHeroImage} src={TOP_HERO_IMAGE} alt="やのあいりさんの記録済みプレビュー画像" />
        </div>
        <div className={styles.v4TopHeroBody}>
          <p className={styles.eyebrow}>MYFANS CREATOR GUIDE</p>
          <h1 id="myfans-title">myfansのクリエイターを、作品とプランの記録から探す。</h1>
          <p>掲載する価格と作品情報は各クリエイターについて確認できた記録です。加入や購入の条件は各クリエイターの公式ページでご確認ください。</p>
        </div>
      </section>

      {crossSales.length > 0 && <section className={styles.v4TopSection} aria-labelledby="cross-sale-title">
        <div className={styles.v4SectionHead}><div><p className={styles.eyebrow}>CROSS CREATOR SALES</p><h2 id="cross-sale-title">割引中の単品を安い順に</h2><p className={styles.v4TopNote}>セール表示と過去の価格記録で確認できた作品です。</p></div><span>{crossSales.length}件</span></div>
        {crossSales.length > 0 ? <ol className={styles.v4TopTitleList}>{crossSales.map((work, index) => {
          const creator = data.creators.find((entry) => entry.id === work.creator_id);
          if (!creator) return null;
          return <li key={`${work.creator_id}:${work.external_work_key}`}>
            <span className={styles.v4TitleRank}>{String(index + 1).padStart(2, "0")}</span>
            <div className={styles.v4TitleMain}><span>{creator.display_name} ・ 記録日 {dateLabel(work.snapshot_date)}</span><strong>{myfansDisplayWorkTitle(work.title)}</strong>
              <small>{work.previousPrice !== undefined
                ? `¥${work.previousPrice.toLocaleString("ja-JP")} → ¥${work.price!.toLocaleString("ja-JP")}（${Math.round((1 - work.price! / work.previousPrice) * 100)}%OFF）`
                : `セール記録・¥${work.price!.toLocaleString("ja-JP")}`}</small></div>
            <a href={myfansRecentWorkUrl(creator, work, data.workAffiliateLinks)} target="_blank" rel="nofollow sponsored noopener noreferrer">作品ページへ ↗</a>
          </li>;
        })}</ol> : <p className={styles.christmasSaleEmpty}>記録内に、セール価格と比較できる過去価格の組み合わせがないため、現在表示できる作品はありません。</p>}
      </section>}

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
        <div className={styles.v4SectionHead}><div><p className={styles.eyebrow}>SINGLE WORKS</p><h2 id="single-works-title">単品作品から探す</h2><p className={styles.v4TopNote}>最新記録を優先し、クリエイターごとに最大3タイトルを表示しています。</p></div><span>{singleWorks.length}件を{singleWorkGroups.length}タイトルで表示</span></div>
        {repeatedSingleImages ? <ol className={styles.v4TopTitleList}>{singleWorkGroups.map(({ representative: work, works: groupWorks }, index) => {
          const creator = data.creators.find((item) => item.id === work.creator_id);
          if (!creator) return null;
          return <li key={`${work.creator_id}:${work.external_work_key}`}>
            <span className={styles.v4TitleRank}>{String(index + 1).padStart(2, "0")}</span>
            <div className={styles.v4TitleMain}><span>{creator.display_name} ・ 単品</span><strong>{myfansDisplayWorkTitle(work.title)}</strong><small>¥{work.price!.toLocaleString("ja-JP")} ・ 記録日 {dateLabel(work.snapshot_date)}</small></div>
            <div className={styles.v4TitleLinks}><SeriesWorkLinks series={groupWorks} creator={creator} links={data.workAffiliateLinks} /></div>
          </li>;
        })}</ol> : <div className={styles.v4TopShelfSlots}>{singleWorkGroups.map(({ representative: work, works: groupWorks }) => {
          const creator = data.creators.find((item) => item.id === work.creator_id);
          if (!creator) return null;
          const poster = creatorPoster(creator.id, data);
          return <article className={poster ? "" : styles.v4TopTextOnlyCard} key={`${work.creator_id}:${work.external_work_key}`}>
            {poster && <img className={styles.v4WorkPoster} src={poster} alt={`${creator.display_name}の記録済み作品画像`} loading="lazy" />}
            <span>{creator.display_name}</span><strong>{myfansDisplayWorkTitle(work.title)}</strong><small>¥{work.price!.toLocaleString("ja-JP")} ・ {dateLabel(work.snapshot_date)}</small>
            <SeriesWorkLinks series={groupWorks} creator={creator} links={data.workAffiliateLinks} />
          </article>;
        })}</div>}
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

      {priceHistories.length > 0 && <section className={styles.v4TopSection} aria-labelledby="plan-history-title">
        <div className={styles.v4SectionHead}><div><p className={styles.eyebrow}>PLAN PRICE HISTORY</p><h2 id="plan-history-title">プラン価格の記録推移</h2></div><span>{priceHistories.length}名・{priceHistories.reduce((sum, entry) => sum + entry.plans.length, 0)}プラン</span></div>
        {highlightedPlanHistories.length > 0 ? <ol className={styles.v4HighlightedPlanHistory}>{highlightedPlanHistories.map((entry) => <li key={`${entry.creatorId}:${entry.name}`}>
          <span className={styles.v4PlanHistoryCreator}><Link href={`/myfans/creators/${encodeURIComponent(entry.handle)}#plan-price-history`}>{entry.creatorName}</Link><small>{entry.name}</small></span>
          <strong>{`\u00a5${entry.first.price.toLocaleString("ja-JP")} \u2192 \u00a5${entry.latest.price.toLocaleString("ja-JP")}/\u6708`}</strong>
          <small>{entry.recentChange !== 0 ? `\u76f4\u8fd1\u306e\u89b3\u6e2c\u9593\u3067${entry.recentChange > 0 ? "+" : "\u2212"}\u00a5${Math.abs(entry.recentChange).toLocaleString("ja-JP")}` : entry.change !== 0 ? `\u521d\u56de\u304b\u3089${entry.change > 0 ? "+" : "\u2212"}\u00a5${Math.abs(entry.change).toLocaleString("ja-JP")}` : "\u8a18\u9332\u671f\u9593\u4e2d\u306e\u5909\u5316\u306a\u3057"}・{dateLabel(entry.latest.date)}まで・{entry.observations.length}回</small>
        </li>)}</ol> : <p className={styles.v4TopNote}>記録された {allPlanHistoryRows.length} プランでは、初回と最新の観測価格に差がなく、直近の観測間にも価格変化は記録されていません。</p>}
        {remainingPlanHistories.length > 0 && <details className={styles.v4OtherPlanHistory}>
          <summary>{highlightedPlanHistories.length > 0 ? "その他 " : ""}{remainingPlanHistories.length}プランの記録を表示</summary>
          <ul>{remainingPlanHistories.map((entry) => {
            const first = entry.observations[0];
            const latest = entry.observations.at(-1)!;
            return <li key={`${entry.creatorId}:${entry.name}`}><Link href={`/myfans/creators/${encodeURIComponent(entry.handle)}#plan-price-history`}>{entry.creatorName}・{entry.name}</Link><span>{`\u00a5${first.price.toLocaleString("ja-JP")} \u2192 \u00a5${latest.price.toLocaleString("ja-JP")}/\u6708\u30fb${entry.observations.length}\u56de`}</span></li>;
          })}</ul>
        </details>}
      </section>}

      {signals.length > 0 && <section className={styles.v4TopSection} aria-labelledby="price-change-title">
        <div className={`${styles.v4SectionHead} ${styles.v4PriceRecordsHead}`}><div><p className={styles.eyebrow}>PRICE RECORDS</p><h2 id="price-change-title">記録で確認できたセール・値下がり</h2></div><span>記録ベース</span></div>
        {signalsTitleList ? <ol className={styles.v4TopTitleList}>{signals.map((signal, index) => {
          const creator = signalCreators.get(signal.creator_id);
          if (!creator) return null;
          return <li key={`${signal.external_work_key}-${signal.signal}`}>
            <span className={styles.v4TitleRank}>{String(index + 1).padStart(2, "0")}</span>
            <div className={styles.v4TitleMain}>
              <span>{creator.display_name} ・ {signal.signal === "sale" ? "セール記録" : "値下がり"}</span>
              <strong>{myfansDisplayWorkTitle(signal.title)}</strong>
              {signal.previousPrice !== undefined && signal.price !== null
                ? <small>¥{signal.previousPrice.toLocaleString("ja-JP")} → ¥{signal.price.toLocaleString("ja-JP")}（−¥{(signal.previousPrice - signal.price).toLocaleString("ja-JP")}） ・ 記録日 {dateLabel(signal.snapshot_date)}{signal.sameTitleCount > 1 ? ` ・ 同タイトル ${signal.sameTitleCount}件` : ""}</small>
                : signal.price !== null && <small>¥{signal.price.toLocaleString("ja-JP")} ・ 記録日 {dateLabel(signal.snapshot_date)}{signal.sameTitleCount > 1 ? ` ・ 同タイトル ${signal.sameTitleCount}件` : ""}</small>}
            </div>
            <a href={myfansRecentWorkUrl(creator, signal, data.workAffiliateLinks)} target="_blank" rel="nofollow sponsored noopener noreferrer">作品ページへ ↗</a>
          </li>;
        })}</ol> : <div className={styles.signalGrid}>{signals.map((signal) => {
          const creator = signalCreators.get(signal.creator_id);
          if (!creator) return null;
          return <article className={styles.signalCard} key={`${signal.external_work_key}-${signal.signal}`}>
            {creatorPoster(creator.id, data) && <img className={styles.v4WorkPoster} src={creatorPoster(creator.id, data)} alt={`${creator.display_name}の記録済み作品画像`} loading="lazy" />}
            <span className={signal.signal === "sale" ? styles.saleTag : styles.dropTag}>{signal.signal === "sale" ? "セール記録" : "値下がり"}</span>
            <h3><Link href={`/myfans/creators/${encodeURIComponent(myfansHandle(creator))}#${workAnchor(signal.external_work_key)}`}>{myfansDisplayWorkTitle(signal.title)}</Link></h3>
            <p>{creator.display_name} ・ {dateLabel(signal.snapshot_date)}</p>
            {signal.previousPrice !== undefined && signal.price !== null
              ? <small className={styles.signalPriceChange}>¥{signal.previousPrice.toLocaleString("ja-JP")} → ¥{signal.price.toLocaleString("ja-JP")}（−¥{(signal.previousPrice - signal.price).toLocaleString("ja-JP")}）{signal.sameTitleCount > 1 ? ` ・ 同タイトル ${signal.sameTitleCount}件` : ""}</small>
              : signal.price !== null && <strong>¥{signal.price.toLocaleString("ja-JP")}{signal.sameTitleCount > 1 ? ` ・ 同タイトル ${signal.sameTitleCount}件` : ""}</strong>}
            <a href={myfansRecentWorkUrl(creator, signal, data.workAffiliateLinks)} target="_blank" rel="nofollow sponsored noopener noreferrer">作品ページへ ↗</a>
          </article>;
        })}</div>}
      </section>}

      <footer className={styles.v4Footer}><p>掲載価格と件数は各記録日現在の情報です。カード決済には購入手数料10%が加算されます。</p><p>#PR ／ FANZAおよびmyfansのアフィリエイトプログラムに参加しています。 発掘LAB</p></footer>
    </div>
  </main>;
}
