"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Volume2, VolumeX } from "lucide-react";
import SaleCountdown from "@/components/home/SaleCountdown";
import { workDetailHref } from "@/lib/affiliateTracking";
import { withHakkutsuSiteAffiliateId } from "@/lib/dmm/siteAffiliateUrl";
import type { SaleSampleFeedPage, SaleSampleFeedWork } from "@/lib/saleSampleFeed";
import styles from "./feed.module.css";

type FeedPage = SaleSampleFeedPage;

function yen(value: number | null | undefined) {
  return `¥${Number(value ?? 0).toLocaleString("ja-JP")}`;
}

function recordedLowest(work: SaleSampleFeedWork) {
  return work.is_lowest_price === true ||
    (work.lowest_price != null && work.lowest_price > 0 && work.sale_price <= work.lowest_price);
}

function sampleDestination(affiliateUrl: string) {
  try {
    const affiliate = withHakkutsuSiteAffiliateId(affiliateUrl);
    const lurl = new URL(affiliate).searchParams.get("lurl");
    if (!lurl) return null;
    const destination = new URL(lurl);
    const isOfficial = destination.hostname === "dmm.co.jp" ||
      destination.hostname.endsWith(".dmm.co.jp") ||
      destination.hostname === "fanza.co.jp" ||
      destination.hostname.endsWith(".fanza.co.jp");
    return isOfficial ? affiliate : null;
  } catch {
    return null;
  }
}

export default function SwipeFeed({ initialPage }: { initialPage: FeedPage }) {
  const feedRef = useRef<HTMLDivElement | null>(null);
  const loaderRef = useRef<HTMLDivElement | null>(null);
  const videoRefs = useRef<Array<HTMLVideoElement | null>>([]);
  const activeIndex = useRef(-1);
  const loadingRef = useRef(false);
  const [works, setWorks] = useState(initialPage.items);
  const [nextOffset, setNextOffset] = useState(initialPage.nextOffset);
  const [hasMore, setHasMore] = useState(initialPage.hasMore);
  const [loadError, setLoadError] = useState(false);
  const [fallbackIds, setFallbackIds] = useState<Set<number>>(() => new Set());
  const [playingIds, setPlayingIds] = useState<Set<number>>(() => new Set());
  const [audioMuted, setAudioMuted] = useState(true);
  const audioMutedRef = useRef(true);
  const fallbackIdsRef = useRef(fallbackIds);

  useEffect(() => {
    fallbackIdsRef.current = fallbackIds;
  }, [fallbackIds]);

  const loadNext = useCallback(async () => {
    if (loadingRef.current || !hasMore) return;
    loadingRef.current = true;
    setLoadError(false);
    try {
      const response = await fetch(`/api/feed?offset=${nextOffset}`, { cache: "no-store" });
      if (!response.ok) throw new Error("feed request failed");
      const page = await response.json() as FeedPage;
      const renderedItems = page.items.map((work) => ({
        ...work,
        affiliate_url: withHakkutsuSiteAffiliateId(work.affiliate_url),
      }));
      setWorks((current) => {
        const existing = new Set(current.map((work) => work.id));
        return [...current, ...renderedItems.filter((work) => !existing.has(work.id))];
      });
      setNextOffset(page.nextOffset);
      setHasMore(page.hasMore);
    } catch {
      setLoadError(true);
    } finally {
      loadingRef.current = false;
    }
  }, [hasMore, nextOffset]);

  useEffect(() => {
    const feed = feedRef.current;
    if (!feed) return;

    const activate = (index: number) => {
      activeIndex.current = index;
      videoRefs.current.forEach((video, videoIndex) => {
        if (!video) return;
        if (videoIndex === index) {
          video.preload = "auto";
          video.muted = audioMutedRef.current;
          if (!fallbackIdsRef.current.has(works[index].id)) {
            void video.play().catch(() => {
              setFallbackIds((current) => new Set(current).add(works[index].id));
            });
          }
        } else {
          video.pause();
          try {
            video.currentTime = 0;
          } catch {
            // Seeking may be unavailable until metadata is loaded.
          }
          video.preload = videoIndex === index + 1 || videoIndex === index + 2 ? "metadata" : "none";
        }
      });
    };

    const observer = new IntersectionObserver((entries) => {
      const visible = entries
        .filter((entry) => entry.isIntersecting && entry.intersectionRatio >= 0.6)
        .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
      if (visible) {
        const index = Number((visible.target as HTMLElement).dataset.feedIndex);
        if (Number.isInteger(index) && index < works.length) activate(index);
      }
    }, { root: feed, threshold: [0, 0.6, 0.85, 1] });

    feed.querySelectorAll<HTMLElement>("[data-feed-index]").forEach((card) => observer.observe(card));

    const onVisibilityChange = () => {
      if (document.hidden) {
        videoRefs.current.forEach((video) => video?.pause());
        return;
      }
      const index = activeIndex.current;
      const video = videoRefs.current[index];
      if (video && index >= 0 && !fallbackIdsRef.current.has(works[index].id)) {
        video.muted = audioMutedRef.current;
        void video.play().catch(() => {
          setFallbackIds((current) => new Set(current).add(works[index].id));
        });
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", onVisibilityChange);
      videoRefs.current.forEach((video) => video?.pause());
    };
  }, [works]);

  useEffect(() => {
    const root = feedRef.current;
    const loader = loaderRef.current;
    if (!root || !loader || !hasMore) return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) void loadNext();
    }, { root, rootMargin: "700px 0px" });
    observer.observe(loader);
    return () => observer.disconnect();
  }, [hasMore, loadNext]);

  return (
    <section className={styles.feedShell} aria-label="セール作品のFANZA最安値フィード">
      <div className={styles.feed} ref={feedRef}>
        {works.map((work, index) => {
          const failed = fallbackIds.has(work.id);
          const isLowest = recordedLowest(work);
          const discount = Math.round(work.discount_rate ?? 0);
          const sampleUrl = sampleDestination(work.affiliate_url);
          return (
            <article className={styles.card} data-feed-index={index} key={work.id}>
              <div className={styles.videoFrame}>
                {work.image_url && <div className={styles.posterBackdrop} aria-hidden="true" style={{ backgroundImage: `url("${work.image_url.replaceAll('"', '\\"')}")` }} />}
                <video
                  ref={(element) => { videoRefs.current[index] = element; }}
                  src={work.sample_movie_url}
                  poster={work.image_url ?? undefined}
                  muted={audioMuted}
                  playsInline
                  loop
                  preload={index < 2 ? "metadata" : "none"}
                  onError={(event) => {
                    event.currentTarget.pause();
                    setFallbackIds((current) => new Set(current).add(work.id));
                  }}
                  onPlaying={() => {
                    setPlayingIds((current) => new Set(current).add(work.id));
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
                {!failed && !playingIds.has(work.id) && work.image_url && <img className={styles.posterStill} src={work.image_url} alt="" aria-hidden="true" />}
                {failed && (
                  <div className={styles.fallback}>
                    {work.image_url && <img src={work.image_url} alt="公式ジャケット画像" />}
                    {sampleUrl
                      ? <a href={sampleUrl} target="_blank" rel="noopener noreferrer sponsored">FANZAでサンプルを見る</a>
                      : <span>サンプルリンクを確認できません</span>}
                  </div>
                )}
                <button
                  className={styles.audioToggle}
                  type="button"
                  aria-label={audioMuted ? "音声をオンにする" : "音声をオフにする"}
                  aria-pressed={!audioMuted}
                  disabled={failed}
                  onClick={(event) => {
                    event.stopPropagation();
                    const nextMuted = !audioMutedRef.current;
                    audioMutedRef.current = nextMuted;
                    setAudioMuted(nextMuted);
                    const video = videoRefs.current[index];
                    if (!video) return;
                    video.muted = nextMuted;
                    if (!nextMuted) {
                      void video.play().catch(() => {
                        setFallbackIds((current) => new Set(current).add(work.id));
                      });
                    }
                  }}
                >
                  {audioMuted ? <VolumeX size={19} aria-hidden="true" /> : <Volume2 size={19} aria-hidden="true" />}
                  <span>{audioMuted ? "音声OFF" : "音声ON"}</span>
                </button>
              </div>
              <div className={styles.info}>
                <div className={styles.badges}>
                  {discount > 0 && <span className={styles.discount}>{discount}%OFF</span>}
                  {isLowest && <span className={styles.lowBadge}>記録上の最安値</span>}
                  <span className={styles.position}>{index + 1} / {initialPage.total.toLocaleString("ja-JP")}</span>
                </div>
                <h2>{work.title}</h2>
                <p className={styles.actress}>{(() => { const names = (work.actress ?? "").split(" / ").map((name) => name.trim()).filter(Boolean); return names.length > 5 ? `${names.slice(0, 5).join(" / ")} ほか${names.length - 5}名` : names.join(" / ") || "出演者情報なし"; })()}</p>
                <div className={styles.prices}>
                  <strong>{yen(work.sale_price)}</strong>
                  <del>通常 {yen(work.list_price ?? work.price)}</del>
                  {work.sale_end_at && <SaleCountdown saleEndAt={work.sale_end_at} />}
                </div>
                <Link className={styles.detail} href={workDetailHref(work.id, "feed")}>発掘LABで詳細を見る</Link>
              </div>
            </article>
          );
        })}
        {hasMore && <div ref={loaderRef} className={styles.loader} aria-live="polite">次の作品を読み込んでいます…</div>}
        {loadError && <button className={styles.retry} type="button" onClick={() => void loadNext()}>読み込みに失敗しました。タップして再試行</button>}
        {!hasMore && works.length > 0 && <p className={styles.end}>現在の対象作品は以上です。</p>}
        {works.length === 0 && <p className={styles.empty}>現在、条件に合うサンプル付きセール作品はありません。</p>}
      </div>
    </section>
  );
}
