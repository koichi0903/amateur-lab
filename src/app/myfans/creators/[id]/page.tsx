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
  latestCreatorWorkSections,
  myfansVideoPoster,
  myfansHandle,
  myfansAffiliateProfileUrl,
  myfansRecentWorkUrl,
  planData,
  planPriceHistory,
  workLikeHistory,
  type MyfansPublicCreator,
  type MyfansPublicAsset,
  type MyfansWorkAffiliateLink,
  type MyfansWorkSnapshot,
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

function WorkGroup({ title, works, creator, links }: {
  title: string;
  works: MyfansWorkSnapshot[];
  creator: MyfansPublicCreator;
  links: MyfansWorkAffiliateLink[];
}) {
  return <>
    <h3>{title}</h3>
    {works.length > 0 ? <ul className={styles.workList}>{works.map((work) => <li key={work.external_work_key}>
      <div><time dateTime={work.snapshot_date}>{dateLabel(work.snapshot_date)}</time>{work.likes_count !== null && <span>{"\u3044\u3044\u306d "}{work.likes_count.toLocaleString("ja-JP")}</span>}</div>
      <a href={myfansRecentWorkUrl(creator, work, links)} target="_blank" rel="nofollow noopener noreferrer">{work.title}</a>
    </li>)}</ul> : <p className={styles.chartEmpty}>{"\u63b2\u8f09\u3067\u304d\u308b\u4f5c\u54c1\u8a18\u9332\u304c\u3042\u308a\u307e\u305b\u3093\u3002"}</p>}
  </>;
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

function CreatorHeader({ creator, snapshot }: {
  creator: MyfansPublicCreator;
  snapshot: Awaited<ReturnType<typeof getMyfansPublicData>>["creatorSnapshots"][number] | undefined;
}) {
  const plan = planData(snapshot);
  const hasPlanCount = plan.includedWorks !== null;
  const composition = snapshot?.plan_composition && typeof snapshot.plan_composition === "object" && !Array.isArray(snapshot.plan_composition)
    ? snapshot.plan_composition as Record<string, unknown>
    : {};
  const singleCount = typeof composition.single_item_count === "number" && Number.isFinite(composition.single_item_count)
    ? composition.single_item_count
    : null;
  const hasSingleCount = singleCount !== null;
  return <header className={styles.profileHero}>
    <p className={styles.pr}>#PR</p>
    <p className={styles.eyebrow}>MYFANS CREATOR PROFILE</p>
    <h1>{creator.display_name}</h1>
    <p>プラン選びの前に、料金と投稿の記録を確認できます。</p>
    {(hasPlanCount || hasSingleCount) && <dl className={styles.stats}>
      {hasPlanCount && <div><dt>プランで見られる本数</dt><dd>{plan.includedWorks!.toLocaleString("ja-JP")}本</dd></div>}
      {hasSingleCount && <div><dt>単品販売の件数</dt><dd>{singleCount!.toLocaleString("ja-JP")}件</dd></div>}
    </dl>}
  </header>;
}

export default async function MyfansCreatorPage({ params }: PageProps) {
  const { id } = await params;
  const { data, creator } = await findCreator(id);
  if (!creator) notFound();

  const snapshot = latestCreatorSnapshot(data, creator.id);
  const plan = planData(snapshot);
  const capture = latestCaptureRun(data, creator.id);
  const { newest: newestWorks, popular: popularWorks } = latestCreatorWorkSections(data, creator.id);
  const likeHistory = workLikeHistory(data, creator.id);
  const priceHistory = planPriceHistory(data, creator.id);
  const assets = latestAssets(data, creator.id);
  const profileUrl = myfansHandle(creator).toLowerCase() === "runa_06" ? null : myfansAffiliateProfileUrl(creator);

  if (myfansHandle(creator).toLowerCase() === "alain") {
    const composition = snapshot?.plan_composition && typeof snapshot.plan_composition === "object" && !Array.isArray(snapshot.plan_composition)
      ? snapshot.plan_composition as Record<string, unknown>
      : {};
    const isFreshSnapshot = snapshot?.snapshot_date != null && snapshot.snapshot_date >= "2026-12-14";
    const dynamicNumber = (key: string) => {
      const value = composition[key];
      return isFreshSnapshot && typeof value === "number" && Number.isFinite(value) ? value : null;
    };
    const priceFromPlan = typeof composition.monthly_price === "number"
      ? composition.monthly_price
      : typeof composition.price === "number"
        ? composition.price
        : Number(String(composition.plan_price_band ?? "").replace(/[^\d]/g, "")) || null;
    const monthlyPrice = isFreshSnapshot && priceFromPlan ? priceFromPlan : null;
    const includedCount = plan.includedWorks ?? dynamicNumber("included_work_count");
    const singleCount = dynamicNumber("single_item_count");
    const singlePriceMin = isFreshSnapshot && snapshot?.single_price_min ? snapshot.single_price_min : 3980;
    const singlePriceMax = isFreshSnapshot && snapshot?.single_price_max ? snapshot.single_price_max : 4980;
    const confirmationDate = snapshot?.snapshot_date && isFreshSnapshot ? snapshot.snapshot_date : null;
    const monthlyPriceLabel = monthlyPrice?.toLocaleString("ja-JP") ?? null;
    const feeIncludedMonthlyPrice = monthlyPrice === null ? null : Math.round(monthlyPrice * 1.1).toLocaleString("ja-JP");
    const includedCountLabel = includedCount?.toLocaleString("ja-JP") ?? null;
    const singleCountLabel = singleCount?.toLocaleString("ja-JP") ?? null;
    const featuredVideo = assets.find((asset) => asset.media_type === "video" && asset.asset_key.endsWith("/07-asa-fella.mp4"))
      ?? assets.find((asset) => asset.media_type === "video");
    // Assign only a work-specific asset here; the creator hero video is not a work fallback.
    const workStories: Array<{ title: string; copy: string; video?: MyfansPublicAsset }> = [
      { title: "#07 ひな 〜朝〜", copy: "起こしに来た彼女が、そのまま離れない朝。", video: assets.find((asset) => asset.asset_key.endsWith("/asa-neback-1-1.mp4")) },
      { title: "#07 ひな 〜朝〜（照れる顔）", copy: "僕のTシャツで起きてきて、照れて顔を隠す。", video: assets.find((asset) => asset.asset_key.endsWith("/asa-chakui.mp4")) },
    ];
    const priceYearly = monthlyPrice === null ? null : Math.round(monthlyPrice * 12 * 0.6 * 1.1);

    return <main className={`${styles.page} ${styles.alanPage}`}>
      <header className={styles.siteHeader}>
        <Link href="/" className={styles.brand}>発掘<span>LAB</span></Link>
        <nav aria-label="メインナビゲーション"><Link href="/">FANZA最安値</Link><Link href="/new">新着</Link><Link href="/myfans" aria-current="page">myfans</Link></nav>
      </header>
      <div className={styles.alanWrap}>
        <section className={styles.alanHero} aria-labelledby="alan-title">
          {featuredVideo && <video className={styles.alanHeroVideo} controls playsInline preload="metadata" src={featuredVideo.public_url} aria-label={featuredVideo.alt_text} />}
          <div className={styles.alanHeroBody}>
            <p className={styles.alanEyebrow}>アラン｜いつもの家</p>
            <h1 id="alan-title">家に来る女の子との時間を、夜と朝の2本セットで追うチャンネル。</h1>
            <p className={styles.alanConcept}>仕事終わりの会話から、僕のTシャツで起きてくる朝まで、その子の変化が見られる。</p>
            <div className={styles.alanPriceLine}>
              <strong>{monthlyPriceLabel ? `月額 ¥${monthlyPriceLabel}` : "公式ページで確認"}</strong>
              <span>月あたり ¥2,988〜</span>
            </div>
            {includedCountLabel && <p className={styles.alanPriceNote}>12ヶ月まとめ払いの月あたり価格（40%OFF）。動画{includedCountLabel}本を加入直後から見られます。</p>}
            {profileUrl && <a href={profileUrl} className={styles.alanCta} target="_blank" rel="nofollow sponsored noopener noreferrer">myfansで見る <span aria-hidden="true">↗</span></a>}
            <p className={styles.alanPr}>#PR ・ 外部サイトへ移動します</p>
          </div>
        </section>

        <section className={styles.alanUrgency} aria-label="値上げのお知らせ">
          <h2>2027年1月、月額が ¥6,980 に上がります</h2>
          <p>{monthlyPriceLabel ? `今入れば、値上げ後も加入時の ¥${monthlyPriceLabel} のまま更新されます（価格が変わっても既存の加入者は加入時の価格、というのがmyfansの決まり）。差は月 ¥2,000、1年で ¥24,000。解約して入り直すと新価格になるので、続けるつもりなら今の価格で入るほうが得です。` : "最新の月額料金と値上げ条件は公式ページで確認してください。"}</p>
        </section>

        <section className={styles.alanSection}>
          <h2>いくらで、何が見られるか</h2>
          <div className={styles.alanTableScroll}>
            <table className={styles.alanTable}><tbody>
              <tr><th scope="row">プラン</th><td>「いつもの家」1つだけ。過去の作品もすべてこのプランで見られます</td></tr>
              {includedCountLabel && <tr><th scope="row">プランで見られる本数</th><td>動画 <b>{includedCountLabel}本</b>（加入直後から全部）</td></tr>}
              <tr><th scope="row">1本あたり</th><td><span className={styles.alanBig}>約 ¥7</span>（¥4,980 ÷ 動画681本）</td></tr>
              {singleCountLabel && <tr><th scope="row">単品販売の件数</th><td>{singleCountLabel}件（1本 ¥{singlePriceMin.toLocaleString("ja-JP")}〜¥{singlePriceMax.toLocaleString("ja-JP")}）</td></tr>}
              {includedCountLabel && monthlyPriceLabel && <tr><th scope="row">単品と比べると</th><td>プランなら<span className={styles.alanBig}>単品1本分ほどの月額で、プラン対象の動画{includedCountLabel}本ぜんぶ</span>見られる</td></tr>}
              <tr><th scope="row">まとめ払い</th><td>3ヶ月 ¥3,984/月（20%OFF）・6ヶ月 ¥3,486/月（30%OFF）・12ヶ月 <b>¥2,988/月（40%OFF）</b></td></tr>
              {monthlyPriceLabel && feeIncludedMonthlyPrice && priceYearly !== null && <tr><th scope="row">実際の支払い</th><td>表示価格に購入手数料10%が加わります（月額プランなら ¥{monthlyPriceLabel} → 実質 ¥{feeIncludedMonthlyPrice}/月、12ヶ月まとめ払いの支払総額は ¥{priceYearly.toLocaleString("ja-JP")}）</td></tr>}
              <tr><th scope="row">新作</th><td>毎週、夜編＋朝編の2本セットで更新</td></tr>
              <tr><th scope="row">続ける人の割合</th><td>会員継続率 87%（2026年11月・運営公表）</td></tr>
            </tbody></table>
          </div>
        </section>

        <section className={styles.alanSection}>
          <h2>入る前に、ここだけ確認</h2>
          <div className={styles.alanQaList}>
            <article><h3>2か月目はいくら？</h3><p>{monthlyPriceLabel && feeIncludedMonthlyPrice ? `月額プランは毎月 ¥${monthlyPriceLabel}（＋手数料10%で実質 ¥${feeIncludedMonthlyPrice}）です。初月だけ安くて2か月目に跳ね上がる設定ではありません。上がるのは2027年1月の価格改定からで、今入った人は ¥${monthlyPriceLabel} のままです。` : "最新の月額料金と手数料は公式ページで確認してください。"}</p></article>
            {includedCountLabel && <article><h3>加入直後、どこまで見られる？</h3><p>過去の動画{includedCountLabel}本、最初から全部見られます（本人のプラン説明にも「過去の作品もこちらのプランですべて見れます」と明記）。続けないと開かない、という仕組みはこのプランにはありません。</p></article>}
            <article><h3>解約したらどうなる？</h3><p>月額プランは解約した時点で見られなくなります。日割りの返金もありません。やめると決めたら、次回更新日の前日に解約するのがいちばん損をしません（入り直すと、その日から新たに1か月分がかかります）。まとめ払いのプランは、解約しても期間が終わるまで見られます。</p></article>
            <article><h3>加入画面で気をつけることは？</h3><p>「myfansプレミアム会員の無料体験」に最初からチェックが入っています。付けたままだと2週間後に年額 ¥19,800 が自動で課金されます。不要なら購入ボタンを押す前にチェックを外してください。</p></article>
          </div>
          {profileUrl && <><a href={profileUrl} className={styles.alanCta} target="_blank" rel="nofollow sponsored noopener noreferrer">myfansで見る <span aria-hidden="true">↗</span></a><p className={styles.alanPr}>#PR ・ 外部サイトへ移動します</p></>}
        </section>

        <section className={styles.alanSection}>
          <h2>いま見られる回から</h2>
          <div className={styles.alanWorks}>
            {workStories.map((work) => <article className={styles.alanWork} key={work.title}>
              {work.video && <video controls playsInline preload="metadata" src={work.video.public_url} poster={myfansVideoPoster(work.video, data.assets)} aria-label={`${work.title}の素材`} />}
              <h3>{work.title}</h3><p>{work.copy}</p>
              {profileUrl && <a href={profileUrl} target="_blank" rel="nofollow sponsored noopener noreferrer">このチャンネルで見る ↗</a>}
            </article>)}
          </div>
        </section>

        <section className={styles.alanSection}>
          <h2>{"\u6700\u65b0\u306e\u6295\u7a3f"}</h2>
          <p>{"\u6700\u65b0\u6295\u7a3f5\u4ef6\u3068\u4eba\u6c1725\u4ef6\u3092\u8868\u793a\u3057\u307e\u3059\u3002"}</p>
          <WorkGroup title={"\u65b0\u7740\uff085\u4ef6\uff09"} works={newestWorks} creator={creator} links={data.workAffiliateLinks} />
          <WorkGroup title={"\u4eba\u6c17\uff0825\u4ef6\uff09"} works={popularWorks} creator={creator} links={data.workAffiliateLinks} />
        </section>

        <footer className={styles.alanFooter}>
          <p>価格・本数の確認日：{dateLabel(confirmationDate)}（myfans公式プロフィール・加入画面）</p>
          <p>出典：myfans公式プロフィール・加入画面（2026/12/14確認）、アラン提供の値上げ案内・継続率資料（2026年11月）。</p>
          <p>#PR ／ 発掘LAB</p>
        </footer>
      </div>
    </main>;
  }

  return <main className={styles.page}>
    <header className={styles.siteHeader}>
      <Link href="/" className={styles.brand}>発掘<span>LAB</span></Link>
      <nav aria-label="メインナビゲーション"><Link href="/">FANZA最安値</Link><Link href="/new">新着</Link><Link href="/myfans" aria-current="page">myfans</Link></nav>
    </header>
    <div className={styles.wrap}>
      <div className={styles.breadcrumb}><Link href="/myfans">myfans</Link><span aria-hidden="true">/</span><span>{creator.display_name}</span></div>
      <CreatorHeader creator={creator} snapshot={snapshot} />
      {assets.length > 0 && <section className={styles.profileMedia} aria-label={`${creator.display_name}の画像と動画`}>
        {assets.map((asset) => <div className={styles.media} key={asset.id}>{asset.media_type === "video"
          ? <video controls playsInline preload="metadata" src={asset.public_url} poster={myfansVideoPoster(asset, data.assets)} aria-label={asset.alt_text} />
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
            <WorkGroup title={"\u65b0\u7740\uff085\u4ef6\uff09"} works={newestWorks} creator={creator} links={data.workAffiliateLinks} />
            <WorkGroup title={"\u4eba\u6c17\uff0825\u4ef6\uff09"} works={popularWorks} creator={creator} links={data.workAffiliateLinks} />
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
