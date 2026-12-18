import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import styles from "../../myfans.module.css";
import {
  getMyfansPublicData,
  latestAssets,
  latestCaptureRun,
  latestCreatorSnapshot,
  latestCreatorWorkSections,
  latestGachaSnapshot,
  myfansAffiliateProfileUrl,
  myfansHandle,
  myfansRecentWorkUrl,
  planData,
  planPriceHistory,
  pricedCreatorWorks,
  creatorMonthlyPrice,
  creatorSingleSaleCount,
  type MyfansPublicAsset,
  type MyfansPublicCreator,
  type MyfansWorkAffiliateLink,
  type MyfansWorkSnapshot,
} from "@/lib/myfansPublic";

export const revalidate = 300;

type PageProps = { params: Promise<{ id: string }> };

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
    .find((candidate): candidate is number => typeof candidate === "number" && Number.isSafeInteger(candidate) && candidate > 0);
  return count ?? null;
}

function getHeroAsset(assets: MyfansPublicAsset[], handle: string) {
  const videos = assets.filter((asset) => asset.media_type === "video");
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

function CreatorHero({ creator, handle, asset, priceLabel, snapshotDate }: {
  creator: MyfansPublicCreator;
  handle: string;
  asset?: MyfansPublicAsset;
  priceLabel: string | null;
  snapshotDate: string | null;
}) {
  return <section className={styles.v4Hero} aria-labelledby="creator-title">
    <div className={styles.v4HeroMedia}>
      {asset ? <video autoPlay muted loop playsInline preload="auto" src={asset.public_url} aria-label={asset.alt_text} />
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
        <strong>{priceLabel ?? "公式ページで確認"}</strong>
        <small>記録日：{dateLabel(snapshotDate)} ・ 最新条件は加入前に公式ページでご確認ください。</small>
      </div>
    </div>
  </section>;
}

function WorkCard({ work, creator, links, badge }: {
  work: MyfansWorkSnapshot;
  creator: MyfansPublicCreator;
  links: MyfansWorkAffiliateLink[];
  badge: string;
}) {
  return <article className={styles.v4WorkCard} id={workAnchor(work.external_work_key)}>
    <div className={styles.v4WorkThumb} aria-hidden="true"><span>作品プレビュー素材なし</span></div>
    <div className={styles.v4WorkBody}>
      <span className={styles.v4WorkBadge}>{badge}</span>
      <h3>{work.title}</h3>
      <p>公開日：未確認</p>
      <p>いいね：{work.likes_count === null ? "記録なし" : work.likes_count.toLocaleString("ja-JP")}</p>
      <a href={myfansRecentWorkUrl(creator, work, links)} target="_blank" rel="nofollow sponsored noopener noreferrer">
        公式の作品ページを見る ↗
      </a>
    </div>
  </article>;
}

function WorkGrid({ title, works, creator, links, badge }: {
  title: string;
  works: MyfansWorkSnapshot[];
  creator: MyfansPublicCreator;
  links: MyfansWorkAffiliateLink[];
  badge: string;
}) {
  return <section className={styles.v4Section}>
    <div className={styles.v4SectionHead}><div><p className={styles.eyebrow}>WORKS</p><h2>{title}</h2></div><span>{works.length}件を掲載</span></div>
    {works.length ? <div className={styles.v4WorkGrid}>{works.map((work) => <WorkCard key={work.external_work_key} work={work} creator={creator} links={links} badge={badge} />)}</div>
      : <p className={styles.chartEmpty}>掲載できる作品記録がありません。記録がない場合は公式ページでご確認ください。</p>}
  </section>;
}

function OfficialCta({ profileUrl }: { profileUrl: string | null }) {
  if (!profileUrl) return <div className={styles.v4CtaBand}><p>公式プロフィールへの案内はありません。</p></div>;
  return <div className={styles.v4CtaBand}>
    <a href={profileUrl} target="_blank" rel="nofollow sponsored noopener noreferrer">myfansでプランを見る ↗</a>
    <p>PR ・ 購入画面でプラン内容と合計額をご確認ください。</p>
    <div className={styles.v4Warning}>無料体験や追加オプションのチェック欄がある場合は、内容と課金条件を確認してから購入してください。</div>
  </div>;
}

async function findCreator(id: string) {
  const handle = decodeURIComponent(id);
  const data = await getMyfansPublicData({ creatorHandle: handle });
  const creator = data.creators.find((item) => myfansHandle(item).toLowerCase() === handle.toLowerCase());
  return { data, creator };
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  const { creator } = await findCreator(id);
  if (!creator) return { title: "クリエイター | 発掘LAB" };
  return {
    title: `${creator.display_name}のプランと作品 | 発掘LAB`,
    description: `${creator.display_name}の作品、記録されたプラン情報と確認事項を掲載しています。`,
    alternates: { canonical: `/myfans/creators/${encodeURIComponent(myfansHandle(creator))}` },
  };
}

export default async function MyfansCreatorPage({ params }: PageProps) {
  const { id } = await params;
  const { data, creator } = await findCreator(id);
  if (!creator) notFound();

  const handle = myfansHandle(creator);
  const snapshot = latestCreatorSnapshot(data, creator.id);
  const plan = planData(snapshot);
  const monthlyPrice = creatorMonthlyPrice(snapshot);
  const planPriceLabel = monthlyPrice?.label ?? plan.label;
  const includedCount = planIncludedCount(snapshot);
  const singleSaleCount = creatorSingleSaleCount(snapshot);
  const capture = latestCaptureRun(data, creator.id);
  const { newest, popular } = latestCreatorWorkSections(data, creator.id);
  const assets = latestAssets(data, creator.id);
  const heroAsset = getHeroAsset(assets, handle);
  const profileUrl = handle.toLowerCase() === "runa_06" ? null : myfansAffiliateProfileUrl(creator);
  const priceHistory = planPriceHistory(data, creator.id);
  const singleWorks = pricedCreatorWorks(data, creator.id);
  const gacha = latestGachaSnapshot(data, creator.id);

  return <main className={`${styles.page} ${styles.v4Page}`}>
    <SiteHeader />
    <div className={styles.v4Wrap}>
      <div className={styles.breadcrumb}><Link href="/myfans">myfans</Link><span aria-hidden="true">/</span><span>{creator.display_name}</span></div>
      <CreatorHero creator={creator} handle={handle} asset={heroAsset} priceLabel={planPriceLabel} snapshotDate={snapshot?.snapshot_date ?? null} />

      {(monthlyPrice !== null || includedCount !== null || singleSaleCount !== null || planPriceLabel !== "公式ページで確認") && <section className={styles.v4Section}>
        <div className={styles.v4SectionHead}><div><p className={styles.eyebrow}>PLAN & COST</p><h2>プランで見られる範囲</h2></div></div>
        <div className={styles.v4FactGrid}>
          {planPriceLabel !== "公式ページで確認" && <article><span>プラン価格</span><strong>{planPriceLabel}</strong><small>記録日：{dateLabel(snapshot?.snapshot_date)}</small></article>}
          {includedCount !== null && <article><span>プランで見られる本数</span><strong>{`${includedCount.toLocaleString("ja-JP")}本`}</strong><small>プラン表示に含まれる本数</small></article>}
          {singleSaleCount !== null && <article><span>単品販売の件数</span><strong>{singleSaleCount.toLocaleString("ja-JP")}件</strong><small>プロフィールの単品販売タブに表示された件数</small></article>}
        </div>
        {priceHistory.length > 0 && <div className={styles.v4PriceHistory}>
          <h3>プラン価格の記録</h3>
          <ul className={styles.historyList}>{priceHistory.map((item) => <li key={item.date}><time dateTime={item.date}>{dateLabel(item.date)}</time><strong>¥{item.price.toLocaleString("ja-JP")}</strong></li>)}</ul>
        </div>}
      </section>}

      <section className={styles.v4Section}>
        <div className={styles.v4SectionHead}><div><p className={styles.eyebrow}>WAYS TO JOIN</p><h2>単品とプラン、2つの入り方</h2></div></div>
        <div className={styles.v4Ways}>
          <article><h3>単品で試す</h3><strong>買い切り</strong><p>作品ごとの価格と販売状況は、公式ページでご確認ください。</p></article>
          <article><h3>プランで見る</h3><strong>{planPriceLabel === "公式ページで確認" ? "価格未確認" : planPriceLabel}</strong><p>対象作品と加入直後の閲覧範囲を、加入前にご確認ください。</p></article>
        </div>
      </section>

      <WorkGrid title="新着作品" works={newest} creator={creator} links={data.workAffiliateLinks} badge="新着" />
      <WorkGrid title="人気作品" works={popular} creator={creator} links={data.workAffiliateLinks} badge="人気" />
      <OfficialCta profileUrl={profileUrl} />

      {singleWorks.length > 0 && <section className={styles.v4Section}>
        <div className={styles.v4SectionHead}><div><p className={styles.eyebrow}>SINGLE ITEMS</p><h2>単品作品の価格</h2></div><span>{singleWorks.length}件</span></div>
        <div className={styles.v4WorkGrid}>{singleWorks.map((work) => <article className={styles.v4WorkCard} key={`${work.creator_id}:${work.external_work_key}`}>
          <div className={styles.v4WorkBody}><span className={styles.v4WorkBadge}>単品</span><h3>{work.title}</h3><strong>¥{work.price!.toLocaleString("ja-JP")}</strong><small>価格記録日：{dateLabel(work.snapshot_date)}</small>
            <a href={myfansRecentWorkUrl(creator, work, data.workAffiliateLinks)} target="_blank" rel="nofollow sponsored noopener noreferrer">作品ページを見る ↗</a></div>
        </article>)}</div>
      </section>}
      {gacha && <section className={styles.v4Section}>
        <div className={styles.v4SectionHead}><div><p className={styles.eyebrow}>GACHA</p><h2>ガチャ</h2></div><span>記録日：{dateLabel(gacha.snapshot_date)}</span></div>
        <div className={styles.v4FactGrid}><article><span>1回あたり</span><strong>¥{gacha.price!.toLocaleString("ja-JP")}</strong></article><article><span>収録作品数</span><strong>{gacha.included_work_count!.toLocaleString("ja-JP")}本</strong></article></div>
      </section>}

      <section className={styles.v4Section}>
        <div className={styles.v4SectionHead}><div><p className={styles.eyebrow}>BEFORE JOINING</p><h2>加入前に確認したいこと</h2></div></div>
        <div className={styles.v4Faq}>
          <article><h3>月々の支払い額</h3><p>表示価格に手数料や追加料金が加わる場合があります。購入確認画面で合計を確認してください。</p></article>
          <article><h3>プレミアムなどの追加契約</h3><p>無料体験や追加オプションの有無、料金、課金開始日を購入画面で確認してください。</p></article>
          <article><h3>解約後に見られる期間</h3><p>プランと支払い方法によって条件が異なる場合があります。公式ページの説明を確認してください。</p></article>
        </div>
      </section>
      <OfficialCta profileUrl={profileUrl} />
      <footer className={styles.v4Footer}>
        <p>作品データの記録日：{dateLabel(capture?.snapshot_date)}。作品の公開日は確認できた場合のみ表示します。</p>
        <p>掲載情報は記録時点のものです。最新の価格と条件はmyfans公式ページでご確認ください。</p>
        <p>#PR ／ 発掘LAB</p>
      </footer>
      <Link href="/myfans" className={styles.backLink}>← クリエイター一覧へ</Link>
    </div>
  </main>;
}
