"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./swipe-feed.module.css";

type SwipeWork = {
  id: number;
  title: string;
  actress: string;
  image_url: string;
  sample_movie_url: string;
  price: number;
  sale_price: number | null;
  list_price: number | null;
  discount_rate: number | null;
  lowest_price: number | null;
  is_lowest_price: boolean;
  sale_end_at: string | null;
  affiliate_url: string;
};

function formatYen(value: number | null | undefined) {
  return `¥${Number(value ?? 0).toLocaleString("ja-JP")}`;
}

function officialSampleUrl(affiliateUrl: string) {
  try {
    const wrapped = new URL(affiliateUrl);
    const destination = wrapped.searchParams.get("lurl");
    return destination ? new URL(destination).href : "https://video.dmm.co.jp/";
  } catch {
    return "https://video.dmm.co.jp/";
  }
}

export default function SwipeFeed({ works }: { works: SwipeWork[] }) {
  const feedRef = useRef<HTMLElement | null>(null);
  const videoRefs = useRef<Array<HTMLVideoElement | null>>([]);
  const [fallbackIds, setFallbackIds] = useState<Set<number>>(() => new Set());
  const activeIndexRef = useRef(-1);

  useEffect(() => {
    const feed = feedRef.current;
    if (!feed) return;

    const showFallback = (workId: number) => {
      setFallbackIds((current) => new Set(current).add(workId));
    };
    const hideFallback = (workId: number) => {
      setFallbackIds((current) => {
        if (!current.has(workId)) return current;
        const next = new Set(current);
        next.delete(workId);
        return next;
      });
    };

    const cards = Array.from(feed.querySelectorAll<HTMLElement>("[data-feed-index]"));
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting || entry.intersectionRatio < 0.66) continue;
          const index = Number((entry.target as HTMLElement).dataset.feedIndex);
          if (!Number.isInteger(index)) continue;
          activeIndexRef.current = index;

          videoRefs.current.forEach((video, videoIndex) => {
            if (!video) return;
            if (videoIndex === index) {
              video.preload = "auto";
              if (!fallbackIds.has(works[videoIndex].id)) {
                void video.play().then(() => hideFallback(works[videoIndex].id)).catch(() => {
                  video.pause();
                  showFallback(works[videoIndex].id);
                });
              }
            } else {
              video.pause();
              try {
                video.currentTime = 0;
              } catch {
                // Some browsers reject seeking until media metadata is available.
              }
              video.preload = videoIndex === index + 1 || videoIndex === index + 2 ? "metadata" : "none";
            }
          });
        }
      },
      { root: feed, threshold: [0, 0.66, 1] },
    );

    cards.forEach((card) => observer.observe(card));

    const handleVisibility = () => {
      if (document.hidden) {
        videoRefs.current.forEach((video) => video?.pause());
        return;
      }
      const index = activeIndexRef.current;
      const video = videoRefs.current[index];
      if (video && !fallbackIds.has(works[index]?.id)) {
        void video.play().catch(() => works[index] && showFallback(works[index].id));
      }
    };

    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", handleVisibility);
      videoRefs.current.forEach((video) => video?.pause());
    };
  }, [fallbackIds, works]);

  return (
    <>
      <header className={styles.header}>
        <strong>発掘LAB｜スワイプ動画 技術試作</strong>
        <small>管理者限定・読み取り専用</small>
      </header>
      <main className={styles.feed} ref={feedRef} aria-label="スワイプ式サンプル動画フィード">
        {works.map((work, index) => {
          const failed = fallbackIds.has(work.id);
          const isLowest = work.is_lowest_price || work.sale_price === work.lowest_price;
          return (
            <section className={styles.card} data-feed-index={index} key={work.id}>
              <div className={styles.frame}>
                <div className={styles.media}>
                  <video
                    ref={(element) => {
                      videoRefs.current[index] = element;
                    }}
                    src={work.sample_movie_url}
                    poster={work.image_url}
                    muted
                    playsInline
                    loop
                    preload={index < 2 ? "metadata" : "none"}
                    onError={(event) => {
                      event.currentTarget.pause();
                      setFallbackIds((current) => new Set(current).add(work.id));
                    }}
                    onPlaying={() => {
                      setFallbackIds((current) => {
                        if (!current.has(work.id)) return current;
                        const next = new Set(current);
                        next.delete(work.id);
                        return next;
                      });
                    }}
                    className={styles.video}
                    style={{ display: failed ? "none" : "block" }}
                    aria-label={`${work.title} のサンプル動画`}
                  />
                  {failed && (
                    <div className={styles.fallback}>
                      <img src={work.image_url} alt="公式作品画像" />
                      <a href={officialSampleUrl(work.affiliate_url)} target="_blank" rel="noopener noreferrer">
                        FANZAでサンプルを見る
                      </a>
                      <small>この環境では動画を再生できませんでした。</small>
                    </div>
                  )}
                </div>
                <div className={styles.shade}>
                  <div className={styles.tags}>
                    <span className={`${styles.tag} ${styles.off}`}>{work.discount_rate ?? "—"}% OFF</span>
                    <span className={`${styles.tag} ${styles.low}`}>
                      {isLowest ? "記録上の最安値" : `記録最安 ${formatYen(work.lowest_price)}`}
                    </span>
                    <span className={styles.number}>{index + 1} / {works.length}</span>
                  </div>
                  <h2 className={styles.title}>{work.title}</h2>
                  <p className={styles.actress}>{work.actress || "出演者情報なし"}</p>
                  <p className={styles.price}>
                    {formatYen(work.sale_price ?? work.price)}
                    {work.list_price ? <del>通常 {formatYen(work.list_price)}</del> : null}
                  </p>
                  <a className={styles.detail} href={`https://hakkutsu-lab.com/works/${work.id}`} target="_blank" rel="noopener noreferrer">
                    発掘LABで詳細を見る
                  </a>
                </div>
              </div>
            </section>
          );
        })}
      </main>
    </>
  );
}
