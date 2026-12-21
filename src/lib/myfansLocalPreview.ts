import type { MyfansPublicData, MyfansPublicAsset, MyfansWorkSnapshot } from "@/lib/myfansPublic";

const publicMedia = "https://xxecjhacumeimkcasutj.supabase.co/storage/v1/object/public/myfans-public-media";

const previewRoster = [
  { id: 27, display_name: "アラン", handle: "alain", genre: "動画・写真", price: 4980, video: "alain/1700270df14500cd75f2c6a9abe1feeb271fd5410b59fe8d2ed649ddd1faa63a/07-asa-fella.mp4", poster: "/myfans-posters/alain-07-asa-fella.jpg" },
  { id: 198, display_name: "まいちゃん", handle: "hentaicouplejp", genre: "動画・限定作品", price: 5980, video: "hentaicouplejp/4652e8c20e2e8d22f92c8f4aac58b9888bc14b3b6d28d4ae4766422029480a9/x-2085688754220777564.mp4", poster: `${publicMedia}/hentaicouplejp/cd49cb22e0e2e8d22f92c8f4aac58b9888bc14b3b6d28d4ae4766422029480a9/maichan-hero-poster.jpg` },
  { id: 194, display_name: "いぶ", handle: "msr_466", genre: "縦型動画", price: 5000, video: "msr_466/30d340de0947a6b85d280d7babc2ecb81ef59739b4996c171fd2f7208c667337/x-2128435549103100025-site.mp4", poster: "/myfans-posters/msr_466-representative.jpg" },
  { id: 429, display_name: "やのあいり", handle: "airi_yanooo", genre: "カラオケ・日常", price: 6980, video: "airi_yanooo/f2f982ef88149e0ee8c0e047a1e226cea719e1f2b0082ec5c8146944218f292c/yano-karaoke-hero.mp4", poster: "/myfans-posters/airi_yanooo-representative.jpg" },
  { id: 434, display_name: "みとあかね", handle: "mitoakane", genre: "動画・ライブ", price: 6980, video: "mitoakane/088891b11b4e6e7234acd138981d2e9808a7ffb9f9fefc1059c9f54296eddf0f/mito-pv-01.mp4", poster: "/myfans-posters/mitoakane-representative.jpg" },
] as const;

function makeWork(creatorId: number, key: string, title: string, date: string, price: number, id: number): MyfansWorkSnapshot {
  return {
    id, snapshot_date: date, creator_id: creatorId, external_work_key: key, title,
    work_url: `https://myfans.jp/posts/${key}`, price, is_on_sale: price < 5000,
    view_count: null, likes_count: id, saves_count: null, field_notes: null, capture_status: "success",
  };
}

export function myfansLocalPreviewData(): MyfansPublicData {
  const creators = previewRoster.map(({ id, display_name, handle, genre }) => ({
    id,
    display_name,
    myfans_url: `https://myfans.jp/${handle}`,
    affiliate_profile_url: `https://myfans.jp/${handle}`,
    genre,
    is_active: true,
    roster_role: "primary16",
  }));
  const creatorSnapshots = previewRoster.map(({ id, price }) => ({
    snapshot_date: "2026-12-21",
    creator_id: id,
    follower_count: null,
    post_count: null,
    plan_composition: { plans: [{ name: "記録済みプラン", displayed_price: `¥${price.toLocaleString("ja-JP")} /月`, included_count: 20 }] },
    single_price_min: null,
    single_price_max: null,
    capture_status: "success" as const,
  }));
  const captureRuns = previewRoster.map(({ id }) => ({
    snapshot_date: "2026-12-21",
    creator_id: id,
    status: "success" as const,
    discovered_works: 4,
    recorded_works: 4,
    observed_at: "2026-12-21T00:00:00.000Z",
  }));
  const workSnapshots: MyfansWorkSnapshot[] = [];
  for (const [index, creator] of previewRoster.entries()) {
    const repeatedTitle = creator.id === 429 ? "カラオケ配信・歌唱シーンまとめ" : creator.id === 434 ? "新作動画・撮影シリーズ" : "日常の動画・限定公開";
    for (let item = 0; item < 4; item += 1) {
      const repeated = creator.id === 429 ? item < 3 : creator.id === 434 ? item < 3 : false;
      const key = `preview-${creator.id}-${item + 1}`;
      workSnapshots.push(makeWork(creator.id, key, repeated ? repeatedTitle : `${creator.display_name}の最新プレビュー ${item + 1}`, "2026-12-21", 1200 + item * 300, 500 + index * 10 + item));
    }
  }
  workSnapshots.push(
    makeWork(27, "b2-fixture", "値下がり表示のローカル検証フィクスチャ", "2026-12-19", 5000, 900),
    makeWork(27, "b2-fixture", "値下がり表示のローカル検証フィクスチャ", "2026-12-20", 4200, 901),
    makeWork(27, "b2-fixture", "値下がり表示のローカル検証フィクスチャ", "2026-12-21", 4200, 902),
  );
  const assets: MyfansPublicAsset[] = previewRoster.flatMap((creator) => [
    {
      id: `preview-video-${creator.id}`,
      asset_key: `${creator.handle}/${creator.video.split("/").at(-1)}`,
      public_url: `${publicMedia}/${creator.video}`,
      media_type: "video" as const,
      mime_type: "video/mp4",
      alt_text: `${creator.display_name} 提供プレビュー動画`,
      created_at: "2026-12-21T00:00:00.000Z",
    },
    {
      id: `preview-poster-${creator.id}`,
      asset_key: `${creator.handle}/${creator.poster.split("/").at(-1)}`,
      public_url: creator.poster,
      media_type: "image" as const,
      mime_type: "image/jpeg",
      alt_text: `${creator.display_name} 提供ポスター画像`,
      created_at: "2026-12-21T00:00:00.000Z",
    },
  ]);
  return {
    creators, creatorSnapshots, captureRuns, workSnapshots,
    workAffiliateLinks: [], gachaSnapshots: [], assets,
  };
}
