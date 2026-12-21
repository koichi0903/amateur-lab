import type { MyfansPublicData } from "@/lib/myfansPublic";

const previewRoster = [
  { id: 27, display_name: "アラン", handle: "alain", genre: "", price: 4980 },
  { id: 198, display_name: "hentaicouplejp", handle: "hentaicouplejp", genre: "", price: 5980 },
  { id: 194, display_name: "msr_466", handle: "msr_466", genre: "", price: 5000 },
  { id: 434, display_name: "みとあかね", handle: "mitoakane", genre: "", price: 6980 },
  { id: 429, display_name: "やのあいり", handle: "airi_yanooo", genre: "", price: 6980 },
] as const;

export function myfansLocalPreviewData(): MyfansPublicData {
  const creators = previewRoster.map(({ id, display_name, handle, genre }) => ({
    id,
    display_name,
    myfans_url: `https://myfans.jp/${handle}`,
    affiliate_profile_url: `https://example.test/${handle}`,
    genre,
    is_active: true,
    roster_role: "primary16",
  }));
  const creatorSnapshots = previewRoster.map(({ id, price }) => ({
    snapshot_date: "2026-12-21",
    creator_id: id,
    follower_count: null,
    post_count: null,
    plan_composition: { plans: [{ name: "記録済みプラン", displayed_price: `¥${price.toLocaleString("ja-JP")} / 月`, included_count: 20 }] },
    single_price_min: null,
    single_price_max: null,
    capture_status: "success" as const,
  }));
  const captureRuns = previewRoster.map(({ id }) => ({
    snapshot_date: "2026-12-21",
    creator_id: id,
    status: "success" as const,
    discovered_works: 1,
    recorded_works: 1,
    observed_at: "2026-12-21T00:00:00.000Z",
  }));
  return {
    creators,
    creatorSnapshots,
    captureRuns,
    workSnapshots: [],
    workAffiliateLinks: [],
    gachaSnapshots: [],
    assets: [{
      id: "local-yano-preview",
      asset_key: "airi_yanooo/yano-karaoke-hero.mp4",
      public_url: "/local-preview/yano-hero",
      media_type: "video",
      mime_type: "video/mp4",
      alt_text: "やのあいりのカラオケ動画",
      created_at: "2026-12-21T00:00:00.000Z",
    }],
  };
}
