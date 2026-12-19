import type { MyfansChristmasSaleWork } from "@/lib/myfansPublic";

type ChristmasSaleShelfProps = {
  works: MyfansChristmasSaleWork[];
  visible: boolean;
  classes: {
    section: string;
    heading: string;
    eyebrow: string;
    grid: string;
    card: string;
    empty: string;
  };
};

export function ChristmasSaleShelf({ works, visible, classes }: ChristmasSaleShelfProps) {
  if (!visible) return null;

  return <section className={classes.section} aria-labelledby="christmas-sale-title">
    <div className={classes.heading}><div><p className={classes.eyebrow}>LIMITED SALE</p><h2 id="christmas-sale-title">クリスマス限定・1本100円</h2></div></div>
    {works.length > 0
      ? <div className={classes.grid}>{works.map((work) => <article className={classes.card} key={work.post_id}>
        <h3>{work.title}</h3>
        <p>{work.creator_name}</p>
        <strong>¥100</strong>
        <a href={work.affiliate_url} target="_blank" rel="nofollow sponsored noopener noreferrer">作品ページを見る ↗</a>
      </article>)}</div>
      : <p className={classes.empty}>現在、表示できる作品はありません。</p>}
  </section>;
}
