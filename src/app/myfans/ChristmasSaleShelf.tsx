import { myfansDisplayWorkTitle, type MyfansChristmasSaleWork, type MyfansYearEndSaleWork, type activeMyfansSaleCampaign } from "@/lib/myfansPublic";

type ChristmasSaleShelfProps = {
  works: Array<MyfansChristmasSaleWork | MyfansYearEndSaleWork>;
  visible: boolean;
  campaign: ReturnType<typeof activeMyfansSaleCampaign>;
  classes: {
    section: string;
    heading: string;
    eyebrow: string;
    grid: string;
    card: string;
    empty: string;
    period: string;
    prices: string;
  };
};

export function ChristmasSaleShelf({ works, visible, campaign, classes }: ChristmasSaleShelfProps) {
  if (!visible) return null;

  return <section className={classes.section} aria-labelledby="christmas-sale-title">
    <div className={classes.heading}><div><p className={classes.eyebrow}>LIMITED SALE</p><h2 id="christmas-sale-title">{campaign === "yearEnd" ? "年末セール" : "クリスマス限定・1本100円"}</h2>
      <p className={classes.period}>{campaign === "yearEnd" ? "期間：2026-12-28 18:00〜2027-01-03 23:59" : "第1弾は2026-12-22 17:59まで／棚の掲載は2026-12-25まで"}</p>
    </div></div>
    {works.length > 0
      ? <div className={classes.grid}>{works.map((work) => <article className={classes.card} key={work.post_id}>
        <h3>{myfansDisplayWorkTitle(work.title)}</h3>
        <p>{work.creator_name}</p>
        {campaign === "yearEnd" && "regular_price" in work
          ? <div className={classes.prices}>
            <p>通常価格 <s>¥{work.regular_price.toLocaleString("ja-JP")}</s></p>
            <strong>セール価格 ¥{work.sale_price.toLocaleString("ja-JP")}</strong>
            <p>{work.is_record_low ? "記録最安値" : `記録最安値 ¥${work.record_low.toLocaleString("ja-JP")}`} ・ {work.is_record_low ? "今回の価格" : `差額 ¥${(work.sale_price - work.record_low).toLocaleString("ja-JP")}`}</p>
          </div>
          : <strong>¥100</strong>}
        <a href={work.affiliate_url} target="_blank" rel="nofollow sponsored noopener noreferrer">作品ページを見る ↗</a>
      </article>)}</div>
      : <p className={classes.empty}>現在、表示できる作品はありません。</p>}
  </section>;
}
