import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import styles from "../../myfans.module.css";
import { myfansPlanPriceRecord } from "@/lib/myfansPlanPrice";
import {
  getMyfansPublicData,
  latestAssets,
  latestCaptureRun,
  latestCreatorSnapshot,
  latestCreatorWorkSections,
  groupMyfansSeriesWorks,
  latestGachaSnapshot,
  myfansAffiliateProfileUrl,
  myfansHandle,
  myfansRecentWorkUrl,
  myfansVideoPoster,
  pricedCreatorWorks,
  creatorSingleSaleCount,
  confirmedWorkPriceDrops,
  myfansDisplayWorkTitle,
  type MyfansPublicAsset,
  type MyfansPublicCreator,
  type MyfansWorkAffiliateLink,
  type MyfansWorkSnapshot,
} from "@/lib/myfansPublic";
import { knownPlanTiersForCreator } from "@/lib/myfansKnownPlanTiers";
import { myfansLocalPreviewData } from "@/lib/myfansLocalPreview";
import { isPaidMyfansPrice, shouldUseMyfansTitleList } from "@/lib/myfansShelfPresentation";

export const revalidate = false;

type PageProps = { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

function dateLabel(value: string | null | undefined) {
  if (!value) return "記録なし";
  return new Intl.DateTimeFormat("ja-JP", { timeZone: "Asia/Tokyo", year: "numeric", month: "numeric", day: "numeric" })
    .format(new Date(`${value.slice(0, 10)}T00:00:00+09:00`));
}

function workAnchor(key: string) {
  return `work-${encodeURIComponent(key).replaceAll("%", "-")}`;
}

function planIncludedCount(snapshot: ReturnType<typeof latestCreatorSnapshot>) {
  const value = snapshot?.plan_composition;
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const plan = value as Record<string, unknown>;
  const planCardCount = Array.isArray(plan.plans)
    ? plan.plans.map((card) => card && typeof card === "object" ? (card as Record<string, unknown>).included_count : null).find((candidate) => typeof candidate === "number")
    : null;
  const count = [planCardCount, plan.included_work_count, plan.works_count]
    .find((candidate): candidate is number => typeof candidate === "number" && Number.isSafeInteger(candidate) && candidate >= 0);
  return count ?? null;
}

function observedLumpPaymentPlans(snapshot: ReturnType<typeof latestCreatorSnapshot>) {
  const value = snapshot?.plan_composition;
  if (!value || typeof value !== "object" || Array.isArray(value)) return [];
  const plan = value as Record<string, unknown>;
  if (!Array.isArray(plan.plans)) return [];
  return plan.plans.flatMap((candidate) => {
    if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) return [];
    const item = candidate as Record<string, unknown>;
    const months = item.lump_payment_period_months;
    const total = item.lump_payment_total_amount;
    if (typeof months !== "number" || !Number.isSafeInteger(months) || months <= 0
      || typeof total !== "number" || !Number.isSafeInteger(total) || total < 0) return [];
    return [{ name: typeof item.name === "string" && item.name.trim() ? item.name : "プラン", months, total }];
  });
}

function getHeroAsset(assets: MyfansPublicAsset[], handle: string) {
  const videos = assets.filter((asset) => asset.media_type === "video");
  if (handle.toLowerCase() === "airi_yanooo") {
    return videos.find((asset) => asset.asset_key.endsWith("/yano-karaoke-hero.mp4")) ?? videos[0];
  }
  if (handle.toLowerCase() === "alain") {
    return videos.find((asset) => asset.asset_key.endsWith("/07-asa-fella.mp4")) ?? videos[0];
  }
  return videos[0];
}

function SiteHeader() {
  return <header className={styles.siteHeader}>
    <Link href="/" className={styles.brand}>発掘<span>LAB</span></Link>
    <nav aria-label="メインナビゲーション"><Link href="/">FANZA最安値</Link><Link href="/new">新着</Link><Link href="/myfans" aria-current="page">myfans</Link></nav>
  </header>;
}

function CreatorHero({ creator, handle, asset, allAssets, planPrice }: {
  creator: MyfansPublicCreator;
  handle: string;
  asset?: MyfansPublicAsset;
  allAssets: MyfansPublicAsset[];
  planPrice: ReturnType<typeof myfansPlanPriceRecord>;
}) {
  const poster = asset ? myfansVideoPoster(asset, allAssets) : undefined;
  return <section className={styles.v4Hero} aria-labelledby="creator-title">
    <div className={styles.v4HeroMedia}>
      {asset ? <>
        {poster && <img className={styles.v4VideoBackdrop} src={poster} alt="" aria-hidden="true" />}
        <video autoPlay muted loop playsInline preload="auto" src={asset.public_url} poster={poster} aria-label={asset.alt_text} />
      </>
        : <div className={styles.v4MediaFallback}><span>動画プレビューはありません</span></div>}
      {asset && <span className={styles.v4MediaLabel}>代表動画 ・ ミュート自動再生</span>}
    </div>
    <div className={styles.v4HeroBody}>
      <p className={styles.eyebrow}>MYFANS CREATOR</p>
      <h1 id="creator-title">{creator.display_name}</h1>
      <p className={styles.v4Handle}>myfans：{handle}</p>
      <p className={styles.v4Lead}>作品のプレビューと、確認できたプラン情報をまとめています。</p>
      <div className={styles.v4PriceCallout}>
        <span>記録されたプラン価格</span>
      <strong>{planPrice?.label ?? "価格記録なし"}</strong>
      <small>{planPrice?.note ? `${planPrice.note} ・ ` : ""}記録日：{dateLabel(planPrice?.snapshotDate)}</small>
      </div>
    </div>
  </section>;
}

function workPosterForCreator(creatorId: number) {
  const posters: Record<number, string> = {
    27: "/myfans-posters/alain-07-asa-fella.jpg",
    194: "/myfans-posters/msr_466-representative.jpg",
    198: "https://xxecjhacumeimkcasutj.supabase.co/storage/v1/object/public/myfans-public-media/hentaicouplejp/cd49cb22e0e2e8d22f92c8f4aac58b9888bc14b3b6d28d4ae4766422029480a9/maichan-hero-poster.jpg",
    429: "/myfans-posters/airi_yanooo-karaoke-hero-frame.jpg",
    434: "/myfans-posters/mitoakane-representative.jpg",
  };
  return posters[creatorId];
}

function usableObservedPlanTiers<T extends { monthlyPrice: number }>(tiers: readonly T[]) {
  return tiers.filter((tier) => isPaidMyfansPrice(tier.monthlyPrice));
}

function SeriesWorkLinks({ series, creator, links, linkClassName }: {
  series: MyfansWorkSnapshot[];
  creator: MyfansPublicCreator;
  links: MyfansWorkAffiliateLink[];
  linkClassName?: string;
}) {
  const link = (work: MyfansWorkSnapshot, index: number) => <a className={linkClassName} key={work.external_work_key} href={myfansRecentWorkUrl(creator, work, links)} target="_blank" rel="nofollow sponsored noopener noreferrer">{series.length > 1 ? `作品 ${index + 1}を見る ↗` : "作品ページを見る ↗"}</a>;
  return <>
    {series.slice(0, 3).map((work, index) => link(work, index))}
    {series.length > 3 && <details className={styles.v4SeriesMore}>
      <summary>他の{series.length - 3}件を見る</summary>
      <div>{series.slice(3).map((work, index) => link(work, index + 3))}</div>
    </details>}
  </>;
}

function WorkGrid({ title, works, creator, links, badge }: {
  title: string;
  works: MyfansWorkSnapshot[];
  creator: MyfansPublicCreator;
  links: MyfansWorkAffiliateLink[];
  badge: string;
}) {
  if (works.length === 0) return null;
  const groupedWorks = groupMyfansSeriesWorks(works);
  const poster = workPosterForCreator(creator.id);
  const titleList = shouldUseMyfansTitleList(groupedWorks.map(() => poster));
  return <section className={styles.v4Section}>
    <div className={styles.v4SectionHead}><div><p className={styles.eyebrow}>WORKS</p><h2>{title}</h2></div><span>{works.length}件を{groupedWorks.length}組で表示</span></div>
    {groupedWorks.length ? titleList ? <ol className={styles.v4TitleList}>{groupedWorks.map(({ representative, works: series }, index) => <li key={representative.external_work_key} id={workAnchor(representative.external_work_key)}>
      <span className={styles.v4TitleRank}>{String(index + 1).padStart(2, "0")}</span><div className={styles.v4TitleMain}><span className={styles.v4WorkBadge}>{badge}</span><h3>{myfansDisplayWorkTitle(representative.title)}</h3>
      {series.length > 1 && <p className={styles.v4SeriesCount}>同タイトル {series.length}件</p>}
      <small>価格 ¥{representative.price?.toLocaleString("ja-JP") ?? "記録なし"} ・ 記録日 {dateLabel(representative.snapshot_date)}</small>
      </div><div className={styles.v4TitleLinks}><SeriesWorkLinks series={series} creator={creator} links={links} /></div>
    </li>)}</ol> : <div className={styles.v4WorkGrid}>{groupedWorks.map(({ representative, works: series }) => <article className={`${styles.v4WorkCard} ${poster ? "" : styles.v4TextOnlyCard}`} key={representative.external_work_key} id={workAnchor(representative.external_work_key)}>
      {poster && <div className={styles.v4WorkThumb}><img src={poster} alt={`${creator.display_name}の提供プレビュー画像`} loading="lazy" /></div>}
      <div className={styles.v4WorkBody}><span className={styles.v4WorkBadge}>{badge}</span><h3>{myfansDisplayWorkTitle(representative.title)}</h3>
        {series.length > 1 && <p className={styles.v4SeriesCount}>同タイトル {series.length}件</p>}
        <div className={styles.v4WorkSeriesLinks}><SeriesWorkLinks series={series} creator={creator} links={links} linkClassName={styles.v4SeriesLink} /></div>
      </div></article>)}</div>
      : <p className={styles.chartEmpty}>掲載できる作品記録は現在ありません。</p>}
  </section>;
}

function OfficialCta({ profileUrl }: { profileUrl: string | null }) {
  if (!profileUrl) return <div className={styles.v4CtaBand}><p>公式プロフィールへの案内はありません。</p></div>;
  return <div className={styles.v4CtaBand}>
    <a href={profileUrl} target="_blank" rel="nofollow sponsored noopener noreferrer">myfansでプランを見る ↗</a>
    <p>PR ・ プランページへ</p>
  </div>;
}

async function findCreator(id: string, localPreview = false) {
  const handle = decodeURIComponent(id);
  const data = localPreview
    ? myfansLocalPreviewData()
    : await getMyfansPublicData({ creatorHandle: handle });
  const creator = data.creators.find((item) => myfansHandle(item).toLowerCase() === handle.toLowerCase());
  return { data, creator };
}

export async function generateMetadata({ params, searchParams }: PageProps): Promise<Metadata> {
  const { id } = await params;
  const query = await searchParams;
  const localPreview = (process.env.NODE_ENV === "development" || process.env.MYFANS_LOCAL_QA_PREVIEW === "1") && query.__localPreview === "1";
  const { creator } = await findCreator(id, localPreview);
  if (!creator) return { title: "クリエイター | 発掘LAB" };
  return {
    title: `${creator.display_name}のプランと作品 | 発掘LAB`,
    description: `${creator.display_name}の作品、記録されたプラン情報と確認事項を掲載しています。`,
    alternates: { canonical: `/myfans/creators/${encodeURIComponent(myfansHandle(creator))}` },
  };
}

export default async function MyfansCreatorPage({ params, searchParams }: PageProps) {
  const { id } = await params;
  const query = await searchParams;
  const localPreview = (process.env.NODE_ENV === "development" || process.env.MYFANS_LOCAL_QA_PREVIEW === "1") && query.__localPreview === "1";
  const { data, creator } = await findCreator(id, localPreview);
  if (!creator) notFound();

  const handle = myfansHandle(creator);
  const snapshot = latestCreatorSnapshot(data, creator.id);
  const planPrice = myfansPlanPriceRecord(snapshot);
  const includedCount = planIncludedCount(snapshot);
  const lumpPaymentPlans = observedLumpPaymentPlans(snapshot);
  const singleSaleCount = creatorSingleSaleCount(snapshot);
  const capture = latestCaptureRun(data, creator.id);
  const { newest, popular } = latestCreatorWorkSections(data, creator.id);
  const assets = latestAssets(data, creator.id);
  const heroAsset = getHeroAsset(assets, handle);
  const profileUrl = handle.toLowerCase() === "runa_06" ? null : myfansAffiliateProfileUrl(creator);
  const singleWorks = pricedCreatorWorks(data, creator.id);
  const gacha = latestGachaSnapshot(data, creator.id);
  const singlePrices = singleWorks.map((work) => work.price).filter((price): price is number => price !== null && price > 0);
  const singlePriceRange = singlePrices.length ? { min: Math.min(...singlePrices), max: Math.max(...singlePrices) } : null;
  const knownTiers = knownPlanTiersForCreator(creator.id);
  const confirmedDrops = confirmedWorkPriceDrops(data, creator.id);

  return <main className={`${styles.page} ${styles.v4Page}`}>
    <SiteHeader />
    <div className={styles.v4Wrap}>
      <div className={styles.breadcrumb}><Link href="/myfans">myfans</Link><span aria-hidden="true">/</span><span>{creator.display_name}</span></div>
      <CreatorHero creator={creator} handle={handle} asset={heroAsset} allAssets={data.assets} planPrice={planPrice} />

      {(includedCount !== null || singleSaleCount !== null) && <section className={styles.v4Section}>
        <div className={styles.v4SectionHead}><div><p className={styles.eyebrow}>PLAN & COST</p><h2>プランで見られる範囲</h2></div></div>
        <div className={styles.v4FactGrid}>
          {includedCount !== null && includedCount > 0 && <article><span>プランで見られる本数</span><strong>{`${includedCount.toLocaleString("ja-JP")}本`}</strong><small>プラン表示に含まれる本数</small></article>}
          {singleSaleCount !== null && <article><span>単品販売の件数</span><strong>{singleSaleCount.toLocaleString("ja-JP")}件</strong><small>プロフィールの単品販売タブに表示された件数</small></article>}
        </div>
      </section>}

      {lumpPaymentPlans.length > 0 && <section className={styles.v4Section} aria-labelledby="lump-payment-title">
        <div className={styles.v4SectionHead}><div><p className={styles.eyebrow}>ONE TIME PAYMENT</p><h2 id="lump-payment-title">一括払いの記録</h2></div></div>
        <div className={styles.v4FactGrid}>{lumpPaymentPlans.map((item, index) => <article key={`${item.name}:${index}`}>
          <span>{item.name}</span><strong>¥{item.total.toLocaleString("ja-JP")}</strong><small>{item.months}ヶ月分・記録された支払総額</small>
        </article>)}</div>
      </section>}

      {includedCount === 0 && <p className={styles.v4TierNote}>作品×プランの収録記録はまだありません。</p>}
      {includedCount !== 0 && knownTiers?.observedPlans && <section className={styles.v4Section} aria-labelledby="plan-tiers-title">
        <div className={styles.v4SectionHead}><div><p className={styles.eyebrow}>PLAN PRICE TIERS</p><h2 id="plan-tiers-title">期間ごとのプラン価格</h2></div><span>実測日：{knownTiers.recordedAt}</span></div>
        {knownTiers.observedPlans.filter((plan) => isPaidMyfansPrice(plan.baseMonthly)).map((plan) => {
          const tiers = usableObservedPlanTiers(plan.tiers);
          const hasPaymentEvidence = tiers.some((tier) => tier.paymentMonthly !== null || tier.paymentTotal !== null);
          return <article className={styles.v4ObservedPlan} key={plan.name}>
          <h3>{plan.name} {plan.includedCount !== undefined && <small>（{plan.includedCount.toLocaleString("ja-JP")}件を含む）</small>}</h3>
          <div className={`${styles.v4TierTable} ${hasPaymentEvidence ? "" : styles.v4TierMonthlyOnly}`}>
            <div className={styles.v4TierHead}><span>期間</span><span>月あたり価格</span>{hasPaymentEvidence && <span>記録された支払情報</span>}</div>
            {tiers.map((tier) => <div className={styles.v4TierRow} key={tier.months}>
              <span>{tier.months}ヶ月{tier.discount ? `（${tier.discount}）` : ""}</span>
              <strong>¥{tier.monthlyPrice.toLocaleString("ja-JP")}/月</strong>
              {hasPaymentEvidence && <span>{tier.paymentMonthly !== null && <small>支払・実質月額 ¥{tier.paymentMonthly.toLocaleString("ja-JP")}/月</small>}{tier.paymentTotal !== null && <small>期間合計 ¥{tier.paymentTotal.toLocaleString("ja-JP")}（実質 ¥{Math.round(tier.paymentTotal / tier.months).toLocaleString("ja-JP")}/月）</small>}</span>}
            </div>)}
          </div>
        </article>;
        })}
      </section>}

      {includedCount !== 0 && knownTiers && !knownTiers.observedPlans && <section className={styles.v4Section} aria-labelledby="plan-tiers-title">
        <div className={styles.v4SectionHead}><div><p className={styles.eyebrow}>PLAN PRICE TIERS</p><h2 id="plan-tiers-title">{knownTiers.planName}・期間ごとの価格</h2></div><span>記録日：2026年12月14日</span></div>
          <div className={`${styles.v4TierTable} ${styles.v4TierMonthlyOnly}`}>
          <div className={styles.v4TierHead}><span>期間</span><span>月あたり価格</span></div>
          {knownTiers.tiers?.filter((tier) => isPaidMyfansPrice(tier.monthlyAmount)).map((tier) => <div className={styles.v4TierRow} key={tier.months}>
            <span>{tier.months}ヶ月{tier.discountPercent ? `（${tier.discountPercent}%OFF）` : ""}</span>
            <strong>¥{tier.monthlyAmount.toLocaleString("ja-JP")}/月</strong>
          </div>)}
        </div>
        <p className={styles.v4TierEffective}>1ヶ月の支払額：<strong>¥5,478/月</strong>（公式加入画面で確認）</p>
        <p className={styles.v4TierNote}>{knownTiers.increaseMonth}から月額は¥{knownTiers.monthlyBaseAmount!.toLocaleString("ja-JP")}から¥{knownTiers.increaseTo!.toLocaleString("ja-JP")}へ値上げ予定です。既存加入者は加入時の価格で継続できます。</p>
      </section>}

      <section className={styles.v4Section}>
        <div className={styles.v4SectionHead}><div><p className={styles.eyebrow}>WAYS TO JOIN</p><h2>単品とプラン、2つの入り方</h2></div></div>
        <div className={styles.v4Ways}>
          <article><h3>単品で試す</h3><strong>{singlePriceRange ? `¥${singlePriceRange.min.toLocaleString("ja-JP")}〜¥${singlePriceRange.max.toLocaleString("ja-JP")}` : "価格記録なし"}</strong><p>{singlePriceRange ? `記録済み単品${singleWorks.length}件の価格範囲。` : "作品単品の価格記録はありません。"}</p></article>
          <article><h3>プランで見る</h3><strong>{includedCount !== null && includedCount > 0 ? `${includedCount.toLocaleString("ja-JP")}件を含むプラン` : (planPrice?.label ?? "プラン価格記録なし")}</strong><p>{includedCount !== null && includedCount > 0 ? "プラン記録の収録件数です。単品購入は作品ごとに別料金です。" : "記録されたプラン価格を上に掲載しています。"}</p></article>
        </div>
      </section>

      <WorkGrid title="新着作品" works={newest} creator={creator} links={data.workAffiliateLinks} badge="新着" />
      <WorkGrid title="人気作品" works={popular} creator={creator} links={data.workAffiliateLinks} badge="人気" />
      <OfficialCta profileUrl={profileUrl} />

      {singleWorks.length > 0 && <section className={styles.v4Section}>
        {(() => {
          const singleWorkGroups = groupMyfansSeriesWorks(singleWorks);
          const repeatedSingleImages = shouldUseMyfansTitleList(singleWorkGroups.map(({ representative }) => workPosterForCreator(representative.creator_id)));
          return <><div className={styles.v4SectionHead}><div><p className={styles.eyebrow}>SINGLE ITEMS</p><h2>単品作品の価格</h2></div><span>{singleWorks.length}件を{singleWorkGroups.length}タイトルで表示</span></div>
        <div className={styles.v4WorkGrid}>{singleWorkGroups.map(({ representative, works: groupWorks }) => {
          const workPoster = repeatedSingleImages ? undefined : workPosterForCreator(representative.creator_id);
          return <article className={`${styles.v4WorkCard} ${workPoster ? "" : styles.v4TextOnlyCard}`} key={`${representative.creator_id}:${representative.external_work_key}`}>
          {workPoster && <div className={styles.v4WorkThumb}><img src={workPoster} alt={`${creator.display_name}の提供代表画像`} loading="lazy" /></div>}
          <div className={styles.v4WorkBody}><span className={styles.v4WorkBadge}>単品</span><h3>{myfansDisplayWorkTitle(representative.title)}</h3>{groupWorks.length > 1 && <p className={styles.v4SeriesCount}>同タイトル {groupWorks.length}件</p>}<strong>¥{representative.price!.toLocaleString("ja-JP")}</strong><small>価格記録日：{dateLabel(representative.snapshot_date)}</small>
            <div className={styles.v4WorkSeriesLinks}><SeriesWorkLinks series={groupWorks} creator={creator} links={data.workAffiliateLinks} linkClassName={styles.v4SeriesLink} /></div></div>
        </article>;
        })}</div>
        </>;
        })()}
      </section>}
      {confirmedDrops.length > 0 && <section className={styles.v4Section} aria-labelledby="work-price-drops-title">
        <div className={styles.v4SectionHead}><div><p className={styles.eyebrow}>WORK PRICE HISTORY</p><h2 id="work-price-drops-title">作品の値下げ記録</h2></div></div>
        <div className={styles.v4DropList}>{confirmedDrops.map((drop) => <article key={drop.external_work_key}>
          <h3>{myfansDisplayWorkTitle(drop.title)}</h3><strong>¥{drop.oldPrice.toLocaleString("ja-JP")} → ¥{drop.newPrice.toLocaleString("ja-JP")}（−¥{(drop.oldPrice - drop.newPrice).toLocaleString("ja-JP")}）</strong><small>記録日：{dateLabel(drop.recordDate)}</small>
        </article>)}</div>
      </section>}
      {gacha && <section className={styles.v4Section}>
        <div className={styles.v4SectionHead}><div><p className={styles.eyebrow}>GACHA</p><h2>ガチャ</h2></div><span>記録日：{dateLabel(gacha.snapshot_date)}</span></div>
        <div className={styles.v4FactGrid}><article><span>1回あたり</span><strong>¥{gacha.price!.toLocaleString("ja-JP")}</strong></article><article><span>収録作品数</span><strong>{gacha.included_work_count!.toLocaleString("ja-JP")}本</strong></article></div>
      </section>}

      <section className={styles.v4Section}>
        <div className={styles.v4SectionHead}><div><p className={styles.eyebrow}>BEFORE JOINING</p><h2>加入前に確認したいこと</h2></div></div>
        <div className={styles.v4Faq}>
          <article><h3>月々の支払い額</h3><p>{knownTiers?.observedPlans ? "階段欄には表示価格と確認できた支払い額を掲載しています。" : <>カード決済の実質額は表示価格の110%です。{knownTiers?.monthlyBaseAmount ? `1ヶ月¥${knownTiers.monthlyBaseAmount.toLocaleString("ja-JP")}なら¥${Math.round(knownTiers.monthlyBaseAmount * 1.1).toLocaleString("ja-JP")}/月。` : "上部の記録価格に10%を加えた金額です。"}</>}</p></article>
          <article><h3>見られる範囲</h3><p>{includedCount !== null && includedCount > 0 ? `記録上${includedCount.toLocaleString("ja-JP")}件がプラン対象です。` : "プラン対象件数はこのページの記録にありません。"}単品作品は各カードに価格を表示しています。</p></article>
          <article><h3>解約後の閲覧</h3><p>{knownTiers?.increaseMonth ? "既存加入者は加入時価格で継続できます。" : "解約後に作品を閲覧できる期間の記録はありません。"}解約後の閲覧可否は未確認です。</p></article>
        </div>
      </section>
      <p className={styles.v4PremiumCaution}>myfansプレミアム無料体験は、付けたままだと2週間後に年額¥19,800が自動課金されます。</p>
      <OfficialCta profileUrl={profileUrl} />
      <footer className={styles.v4Footer}>
        <p>作品データの記録日：{dateLabel(capture?.snapshot_date)}。作品の公開日は確認できた場合のみ表示します。</p>
        <p>掲載価格と件数は各記録日現在の情報です。カード決済には購入手数料10%が加算されます。</p>
        <p>#PR ／ FANZAおよびmyfansのアフィリエイトプログラムに参加しています。 発掘LAB</p>
      </footer>
      <Link href="/myfans" className={styles.backLink}>← クリエイター一覧へ</Link>
    </div>
  </main>;
}
