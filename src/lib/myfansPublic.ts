import { supabaseAdmin } from "@/lib/supabaseAdmin";

export type MyfansPublicCreator = {
  id: number;
  display_name: string;
  myfans_url: string;
  affiliate_profile_url: string;
  genre: string;
  is_active: boolean;
  roster_role: string | null;
};

// Public-only exclusions. Records and collection history remain available for a later re-listing.
const MYFANS_PUBLIC_EXCLUDED_HANDLES = new Set(["maskdehame"]);

export type MyfansCreatorSnapshot = {
  snapshot_date: string;
  creator_id: number;
  follower_count: number | null;
  post_count: number | null;
  plan_composition: unknown;
  single_price_min: number | null;
  single_price_max: number | null;
  capture_status: "success" | "partial" | "failed";
};

export type MyfansWorkSnapshot = {
  id: number;
  snapshot_date: string;
  creator_id: number;
  external_work_key: string;
  title: string;
  work_url: string;
  price: number | null;
  is_on_sale: boolean | null;
  view_count: number | null;
  likes_count: number | null;
  saves_count: number | null;
  field_notes: Record<string, unknown> | null;
  capture_status: "success" | "partial" | "failed";
};

export type MyfansWorkPlanInclusion = {
  creator_id: number;
  external_work_key: string;
  plan_name: string;
  plan_monthly_price: number | null;
  is_mihoudai_channel: boolean;
  observed_at: string;
};

export type MyfansCaptureRun = {
  snapshot_date: string;
  creator_id: number;
  status: "success" | "partial" | "failed";
  discovered_works: number;
  recorded_works: number;
  observed_at: string;
};

export type MyfansPublicAsset = {
  id: string;
  asset_key: string;
  public_url: string;
  media_type: "image" | "video";
  mime_type: string;
  alt_text: string;
  created_at: string | null;
};

const MYFANS_VIDEO_POSTER_BY_FILENAME: Readonly<Record<string, string>> = {
  "x-2085688754220777564.mp4": "maichan-hero-poster.jpg",
  "asa-neback-1-1.mp4": "asa-neback-1-1-poster.jpg",
  "asa-chakui.mp4": "asa-chakui-poster.jpg",
};
const MYFANS_LOCAL_VIDEO_POSTER_BY_FILENAME: Readonly<Record<string, string>> = {
  "07-asa-fella.mp4": "/myfans-posters/alain-07-asa-fella.jpg",
  "yano-pv-01.mp4": "/myfans-posters/airi_yanooo-representative.jpg",
  "yano-karaoke-hero.mp4": "/myfans-posters/airi_yanooo-karaoke-hero-frame.jpg",
  "x-2085688754220777564.mp4": "/myfans-posters/hentaicouplejp-hero-frame.jpg",
  "mito-pv-01.mp4": "/myfans-posters/mitoakane-representative.jpg",
  "x-2128435549103100025-site.mp4": "/myfans-posters/msr_466-representative.jpg",
  "x-2128435549103100025-web.mp4": "/myfans-posters/msr_466-representative.jpg",
};

export type MyfansWorkAffiliateLink = {
  post_id: string;
  creator_id: number;
  affiliate_url: string;
};

export type MyfansChristmasSaleWork = {
  post_id: string;
  title: string;
  creator_name: string;
  price: 100;
  snapshot_date: string;
  affiliate_url: string;
};

export type MyfansYearEndSaleWork = {
  post_id: string;
  title: string;
  creator_name: string;
  regular_price: number;
  sale_price: number;
  record_low: number;
  is_record_low: boolean;
  snapshot_date: string;
  affiliate_url: string;
};

export const MYFANS_SALE_WINDOWS = {
  christmas: {
    startsAt: "2026-12-21T00:00:00+09:00",
    firstWavePostId: "027f6f1e-f647-47d4-a801-c31a33901507",
    firstWaveEndsAt: "2026-12-22T17:59:59.999+09:00",
    shelfEndsAt: "2026-12-25T23:59:59.999+09:00",
  },
  yearEnd: {
    startsAt: "2026-12-28T18:00:00+09:00",
    endsAt: "2027-01-03T23:59:00+09:00",
  },
} as const;

function timestamp(value: string) { return new Date(value).getTime(); }

export function activeMyfansSaleCampaign(now: Date = new Date()) {
  const time = now.getTime();
  const christmas = MYFANS_SALE_WINDOWS.christmas;
  const yearEnd = MYFANS_SALE_WINDOWS.yearEnd;
  if (time >= timestamp(christmas.startsAt) && time <= timestamp(christmas.shelfEndsAt)) return "christmas" as const;
  if (time >= timestamp(yearEnd.startsAt) && time <= timestamp(yearEnd.endsAt)) return "yearEnd" as const;
  return null;
}

export function isMyfansChristmasSaleShelfVisible(now: Date = new Date()) {
  return activeMyfansSaleCampaign(now) !== null;
}

export function isMyfansChristmasSaleWorkVisible(postId: string, now: Date = new Date()) {
  const campaign = activeMyfansSaleCampaign(now);
  if (!campaign) return false;
  if (campaign === "yearEnd") return false;
  return Boolean(postId.trim()) && now.getTime() <= new Date(MYFANS_SALE_WINDOWS.christmas.shelfEndsAt).getTime();
}

export function visibleMyfansChristmasSaleWorks(works: MyfansChristmasSaleWork[], now: Date = new Date()) {
  return activeMyfansSaleCampaign(now) === "christmas"
    ? works.filter((work) => isMyfansChristmasSaleWorkVisible(work.post_id, now))
    : [];
}

export type MyfansPublicData = {
  creators: MyfansPublicCreator[];
  creatorSnapshots: MyfansCreatorSnapshot[];
  workSnapshots: MyfansWorkSnapshot[];
  workPlanInclusions: MyfansWorkPlanInclusion[];
  captureRuns: MyfansCaptureRun[];
  workAffiliateLinks: MyfansWorkAffiliateLink[];
  gachaSnapshots: Array<{ snapshot_date: string; creator_id: number; price: number | null; included_work_count: number | null }>;
  assets: MyfansPublicAsset[];
};

const PAGE_SIZE = 1000;
const MYFANS_PUBLIC_MEDIA_BUCKET = "myfans-public-media";
const MYFANS_PUBLIC_EXTRA_CREATOR_IDS = [67, 434, 429];
const MYFANS_PUBLIC_MEDIA_CREATOR_HANDLES = new Map([[27, "alain"], [67, "NTR_Woman"], [198, "hentaicouplejp"], [194, "msr_466"], [434, "mitoakane"], [429, "airi_yanooo"]]);

async function listCreatorAssets(handle: string): Promise<MyfansPublicAsset[]> {
  const assets: MyfansPublicAsset[] = [];
  async function visit(folder: string) {
    const { data, error } = await supabaseAdmin.storage.from(MYFANS_PUBLIC_MEDIA_BUCKET)
      .list(folder, { limit: 1000, sortBy: { column: "name", order: "asc" } });
    if (error) throw new Error(`myfans素材を読み込めません: ${error.message}`);
    for (const item of data ?? []) {
      const path = `${folder}/${item.name}`;
      const metadata = item.metadata && typeof item.metadata === "object" ? item.metadata as Record<string, unknown> : {};
      const mimeType = typeof metadata.mime_type === "string"
        ? metadata.mime_type
        : typeof metadata.mimetype === "string"
          ? metadata.mimetype
          : item.name.toLowerCase().endsWith(".mp4") ? "video/mp4" : "";
      if (!item.id) {
        await visit(path);
        continue;
      }
      // Supabase Storage list() returns standard object metadata only, not the
      // custom creator_id supplied at upload time. This traversal is already
      // scoped to the creator handle prefix.
      if (!mimeType.startsWith("image/") && !mimeType.startsWith("video/")) continue;
      const { data: publicUrlData } = supabaseAdmin.storage.from(MYFANS_PUBLIC_MEDIA_BUCKET).getPublicUrl(path);
      assets.push({
        id: item.id,
        asset_key: path,
        public_url: typeof metadata.public_url === "string" ? metadata.public_url : publicUrlData.publicUrl,
        media_type: mimeType.startsWith("video/") ? "video" : "image",
        mime_type: mimeType,
        alt_text: typeof metadata.alt_text === "string" ? metadata.alt_text : `${handle}の${mimeType.startsWith("video/") ? "動画" : "画像"}`,
        created_at: item.created_at ?? null,
      });
    }
  }
  await visit(handle);
  return assets;
}

async function readWorkSnapshots(creatorIds: number[], snapshotDateFloor?: string) {
  const rows: MyfansWorkSnapshot[] = [];
  for (let start = 0; ; start += PAGE_SIZE) {
      const query = supabaseAdmin
        .from("myfans_public_work_daily_snapshots")
        .select("id,snapshot_date,creator_id,external_work_key,title,work_url,price,is_on_sale,view_count,likes_count,saves_count,field_notes,capture_status")
        .in("creator_id", creatorIds);
      if (snapshotDateFloor) query.gte("snapshot_date", snapshotDateFloor);
      const { data, error } = await query
        .order("snapshot_date", { ascending: false })
        .order("id", { ascending: true })
        .range(start, start + PAGE_SIZE - 1);
      if (error) throw new Error(`myfans作品記録を読み込めません: ${error.message}`);
      rows.push(...((data ?? []) as MyfansWorkSnapshot[]));
      if (!data || data.length < PAGE_SIZE) return rows;
  }
}

export function buildMyfansWorkPlanMatrix(works: MyfansWorkSnapshot[], inclusions: MyfansWorkPlanInclusion[]) {
  const observedWorks = works.filter((work) => inclusions.some((item) => item.external_work_key === work.external_work_key));
  const planNames = [...new Set(inclusions.filter((item) => !item.is_mihoudai_channel).map((item) => item.plan_name))].sort((a, b) => a.localeCompare(b, "ja"));
  const rows = observedWorks.map((work) => {
    const records = inclusions.filter((item) => item.external_work_key === work.external_work_key);
    const plans = new Map(planNames.map((name) => [name, records.filter((item) => !item.is_mihoudai_channel && item.plan_name === name)
      .sort((a, b) => b.observed_at.localeCompare(a.observed_at)).slice(0, 1)]));
    const mihoudai = records.filter((item) => item.is_mihoudai_channel)
      .sort((a, b) => b.observed_at.localeCompare(a.observed_at)).slice(0, 1);
    return { work, plans, mihoudai, observedAt: records.map((item) => item.observed_at).sort((a, b) => b.localeCompare(a)) };
  });
  const recordCount = inclusions.length;
  const observationDates = [...new Set(inclusions.map((item) => item.observed_at))].sort((a, b) => b.localeCompare(a));
  const observationDayCounts = new Map<string, number>();
  for (const item of inclusions) {
    const day = new Date(item.observed_at).toLocaleDateString("sv-SE", { timeZone: "Asia/Tokyo" });
    observationDayCounts.set(day, (observationDayCounts.get(day) ?? 0) + 1);
  }
  const observationDays = [...observationDayCounts].map(([date, count]) => ({ date, count })).sort((a, b) => b.date.localeCompare(a.date));
  return { planNames, rows, recordCount, observationDates, observationDays };
}

export async function getMyfansChristmasSaleWorks(): Promise<MyfansChristmasSaleWork[]> {
  const linksResult = await supabaseAdmin.from("myfans_work_affiliate_links")
    .select("post_id,creator_id,affiliate_url");
  if (linksResult.error) {
    if (linksResult.error.code === "PGRST205") return [];
    throw new Error(`myfans work affiliate links could not be read: ${linksResult.error.message}`);
  }
  const links = ((linksResult.data ?? []) as MyfansWorkAffiliateLink[])
    .filter((link) => link.post_id.trim() && link.affiliate_url.trim());
  if (!links.length) return [];

  const creatorIds = [...new Set(links.map((link) => link.creator_id))];
  const postIds = [...new Set(links.map((link) => link.post_id))];
  const [creatorsResult, snapshotBatches] = await Promise.all([
    supabaseAdmin.from("myfans_creators")
      .select("id,display_name,myfans_url,affiliate_profile_url,genre,is_active,roster_role")
      .in("id", creatorIds)
      .eq("is_active", true),
    Promise.all(Array.from({ length: Math.ceil(postIds.length / 50) }, (_, index) =>
      supabaseAdmin.from("myfans_public_work_daily_snapshots")
        .select("id,snapshot_date,creator_id,external_work_key,title,work_url,price,is_on_sale,view_count,likes_count,saves_count,field_notes,capture_status")
        .in("creator_id", creatorIds)
        .in("external_work_key", postIds.slice(index * 50, (index + 1) * 50))
        .order("snapshot_date", { ascending: false })
        .order("id", { ascending: false }),
    )),
  ]);
  if (creatorsResult.error) throw new Error(`myfansクリエイターを読み込めません: ${creatorsResult.error.message}`);
  const snapshotsError = snapshotBatches.find((result) => result.error)?.error;
  if (snapshotsError) throw new Error(`myfans作品記録を読み込めません: ${snapshotsError.message}`);

  const creators = new Map(((creatorsResult.data ?? []) as MyfansPublicCreator[])
    .filter((creator) => !MYFANS_PUBLIC_EXCLUDED_HANDLES.has(myfansHandle(creator).toLowerCase()))
    .map((creator) => [creator.id, creator]));
  const linkByPostId = new Map(links.map((link) => [link.post_id, link]));
  const latestByPostId = new Map<string, MyfansWorkSnapshot>();
  for (const row of snapshotBatches.flatMap((result) => (result.data ?? []) as MyfansWorkSnapshot[])) {
    if (!latestByPostId.has(row.external_work_key)) latestByPostId.set(row.external_work_key, row);
  }

  return [...latestByPostId.entries()].flatMap(([postId, row]) => {
    const link = linkByPostId.get(postId);
    const creator = link ? creators.get(link.creator_id) : undefined;
    if (!link || !creator || row.creator_id !== link.creator_id || row.price !== 100) return [];
    return [{
      post_id: postId,
      title: row.title,
      creator_name: creator.display_name,
      price: 100 as const,
      snapshot_date: row.snapshot_date,
      affiliate_url: link.affiliate_url,
    }];
  }).sort((a, b) => b.snapshot_date.localeCompare(a.snapshot_date));
}

export function selectMyfansYearEndSaleWorks(
  data: Pick<MyfansPublicData, "creators" | "workSnapshots" | "workAffiliateLinks">,
  asOf: Date = new Date(),
  saleStartsAt: string = MYFANS_SALE_WINDOWS.yearEnd.startsAt,
): MyfansYearEndSaleWork[] {
  const cutoff = timestamp(saleStartsAt);
  const asOfTime = asOf.getTime();
  const creators = new Map(data.creators.filter((creator) => creator.is_active
    && !MYFANS_PUBLIC_EXCLUDED_HANDLES.has(myfansHandle(creator).toLowerCase())).map((creator) => [creator.id, creator]));
  const links = new Map(data.workAffiliateLinks
    .filter((link) => link.post_id.trim() && link.affiliate_url.trim())
    .map((link) => [`${link.creator_id}:${link.post_id}`, link]));
  const histories = new Map<string, MyfansWorkSnapshot[]>();
  for (const row of data.workSnapshots) {
    if (row.capture_status === "failed") continue;
    if (timestamp(row.snapshot_date) > asOfTime) continue;
    const key = `${row.creator_id}:${row.external_work_key}`;
    const history = histories.get(key) ?? [];
    history.push(row);
    histories.set(key, history);
  }

  const selected: MyfansYearEndSaleWork[] = [];
  for (const [key, history] of histories) {
    const [creatorIdText, ...postIdParts] = key.split(":");
    const creatorId = Number(creatorIdText);
    const postId = postIdParts.join(":");
    const link = links.get(key);
    const creator = creators.get(creatorId);
    if (!link || !creator) continue;
    history.sort((a, b) => timestamp(a.snapshot_date) - timestamp(b.snapshot_date) || a.id - b.id);
    const beforeSale = history.filter((row) => timestamp(row.snapshot_date) < cutoff);
    const regular = beforeSale.at(-1);
    const latest = history.at(-1);
    if (!regular || !latest || regular.price === null || latest.price === null
      || !Number.isFinite(regular.price) || !Number.isFinite(latest.price)
      || regular.price < 0 || latest.price < 0 || latest.price >= regular.price) continue;
    const recordedPrices = history.map((row) => row.price).filter((price): price is number => price !== null && Number.isFinite(price) && price >= 0);
    if (!recordedPrices.length) continue;
    const recordLow = Math.min(...recordedPrices);
    selected.push({
      post_id: postId,
      title: latest.title,
      creator_name: creator.display_name,
      regular_price: regular.price,
      sale_price: latest.price,
      record_low: recordLow,
      is_record_low: latest.price === recordLow,
      snapshot_date: latest.snapshot_date,
      affiliate_url: link.affiliate_url,
    });
  }
  return diversifyMyfansYearEndSaleWorks(selected);
}

export function diversifyMyfansYearEndSaleWorks<T extends { creator_name: string; snapshot_date: string }>(works: readonly T[], limit = 12, perCreatorLimit = 4) {
  const ordered = [...works].sort((a, b) => b.snapshot_date.localeCompare(a.snapshot_date));
  const selected: T[] = [];
  const creatorCounts = new Map<string, number>();
  for (const work of ordered) {
    if (selected.length >= limit) break;
    const count = creatorCounts.get(work.creator_name) ?? 0;
    if (count >= perCreatorLimit) continue;
    selected.push(work);
    creatorCounts.set(work.creator_name, count + 1);
  }
  return selected;
}

export async function getMyfansYearEndSaleWorks(asOf: Date = new Date()): Promise<MyfansYearEndSaleWork[]> {
  const linksResult = await supabaseAdmin.from("myfans_work_affiliate_links").select("post_id,creator_id,affiliate_url");
  if (linksResult.error) {
    if (linksResult.error.code === "PGRST205") return [];
    throw new Error(`myfans work affiliate links could not be read: ${linksResult.error.message}`);
  }
  const links = ((linksResult.data ?? []) as MyfansWorkAffiliateLink[]).filter((link) => link.post_id.trim() && link.affiliate_url.trim());
  if (!links.length) return [];
  const creatorIds = [...new Set(links.map((link) => link.creator_id))];
  const postIds = [...new Set(links.map((link) => link.post_id))];
  const [creatorsResult, snapshots] = await Promise.all([
    supabaseAdmin.from("myfans_creators")
      .select("id,display_name,myfans_url,affiliate_profile_url,genre,is_active,roster_role")
      .in("id", creatorIds).eq("is_active", true),
    readLinkedWorkSnapshots(creatorIds, postIds),
  ]);
  if (creatorsResult.error) throw new Error(`myfansクリエイターを読み込めません: ${creatorsResult.error.message}`);
  return selectMyfansYearEndSaleWorks({
    creators: (creatorsResult.data ?? []) as MyfansPublicCreator[],
    workSnapshots: snapshots,
    workAffiliateLinks: links,
  }, asOf);
}

async function readLinkedWorkSnapshots(creatorIds: number[], postIds: string[]) {
  const rows: MyfansWorkSnapshot[] = [];
  for (let start = 0; ; start += PAGE_SIZE) {
    const { data, error } = await supabaseAdmin.from("myfans_public_work_daily_snapshots")
      .select("id,snapshot_date,creator_id,external_work_key,title,work_url,price,is_on_sale,view_count,likes_count,saves_count,field_notes,capture_status")
      .in("creator_id", creatorIds).in("external_work_key", postIds)
      .order("snapshot_date", { ascending: false }).order("id", { ascending: false })
      .range(start, start + PAGE_SIZE - 1);
    if (error) throw new Error(`myfans作品記録を読み込めません: ${error.message}`);
    rows.push(...((data ?? []) as MyfansWorkSnapshot[]));
    if (!data || data.length < PAGE_SIZE) return rows;
  }
}

export async function getMyfansPublicData(options: { creatorHandle?: string } = {}): Promise<MyfansPublicData> {
  const creatorSelection = "id,display_name,myfans_url,affiliate_profile_url,genre,is_active,roster_role";
  const [rosterResult, extraCreatorResult] = await Promise.all([
    supabaseAdmin.from("myfans_creators")
      .select(creatorSelection)
      .eq("roster_role", "primary16")
      .eq("is_active", true)
      .order("id"),
    supabaseAdmin.from("myfans_creators")
      .select(creatorSelection)
      .in("id", MYFANS_PUBLIC_EXTRA_CREATOR_IDS)
      .eq("is_active", true),
  ]);
  if (rosterResult.error) throw new Error(`myfansクリエイターを読み込めません: ${rosterResult.error.message}`);
  if (extraCreatorResult.error) throw new Error(`myfans追加クリエイターを読み込めません: ${extraCreatorResult.error.message}`);

  const publicCreators = [...new Map(
    [...(rosterResult.data ?? []), ...(extraCreatorResult.data ?? [])]
      .map((creator) => [creator.id, creator as MyfansPublicCreator]),
  ).values()]
    .filter((creator) => !MYFANS_PUBLIC_EXCLUDED_HANDLES.has(myfansHandle(creator).toLowerCase()))
    .sort((a, b) => a.id - b.id);
  const handleFilter = options.creatorHandle?.toLowerCase();
  const creators = handleFilter
    ? publicCreators.filter((creator) => myfansHandle(creator).toLowerCase() === handleFilter)
    : publicCreators;
  const creatorIds = creators.map((creator) => creator.id);
  if (!creatorIds.length) return { creators, creatorSnapshots: [], workSnapshots: [], workPlanInclusions: [], captureRuns: [], workAffiliateLinks: [], gachaSnapshots: [], assets: [] };

  const [creatorResult, runResult, workAffiliateLinksResult, bucketResult] = await Promise.all([
    supabaseAdmin
      .from("myfans_creator_daily_snapshots")
      .select("snapshot_date,creator_id,follower_count,post_count,plan_composition,single_price_min,single_price_max,capture_status")
      .in("creator_id", creatorIds)
      .order("snapshot_date", { ascending: false }),
    supabaseAdmin
      .from("myfans_public_work_daily_capture_runs")
      .select("snapshot_date,creator_id,status,discovered_works,recorded_works,observed_at")
      .in("creator_id", creatorIds)
      .order("snapshot_date", { ascending: false }),
    supabaseAdmin
      .from("myfans_work_affiliate_links")
      .select("post_id,creator_id,affiliate_url")
      .in("creator_id", creatorIds),
    supabaseAdmin.storage.listBuckets(),
  ]);

  if (creatorResult.error) throw new Error(`myfans日次プロフィール記録を読み込めません: ${creatorResult.error.message}`);
  if (runResult.error) throw new Error(`myfans取得状況を読み込めません: ${runResult.error.message}`);
  if (bucketResult.error) throw new Error(`myfans素材ストレージを確認できません: ${bucketResult.error.message}`);
  if (workAffiliateLinksResult.error && workAffiliateLinksResult.error.code !== "PGRST205") {
    throw new Error(`myfans work affiliate links could not be read: ${workAffiliateLinksResult.error.message}`);
  }
  const captureRuns = (runResult.data ?? []) as MyfansCaptureRun[];
  const latestUsableRunDates = creatorIds.flatMap((creatorId) => {
    const successful = latestSuccessfulCaptureRun(captureRuns, creatorId);
    if (successful) return [successful.snapshot_date];
    const latestPartial = captureRuns
      .filter((run) => run.creator_id === creatorId && run.status === "partial")
      .sort((a, b) => b.snapshot_date.localeCompare(a.snapshot_date) || b.observed_at.localeCompare(a.observed_at))[0];
    return latestPartial ? [latestPartial.snapshot_date] : [];
  }).sort();
  const ninetyDayFloor = new Date();
  ninetyDayFloor.setUTCDate(ninetyDayFloor.getUTCDate() - 90);
  const ninetyDayDate = ninetyDayFloor.toISOString().slice(0, 10);
  const snapshotDateFloor = latestUsableRunDates[0] && latestUsableRunDates[0] < ninetyDayDate
    ? latestUsableRunDates[0]
    : ninetyDayDate;
  const [workSnapshots, workPlanInclusionsResult] = await Promise.all([
    readWorkSnapshots(creatorIds, snapshotDateFloor),
    supabaseAdmin.from("myfans_work_plan_inclusions")
      .select("creator_id,external_work_key,plan_name,plan_monthly_price,is_mihoudai_channel,observed_at")
      .in("creator_id", creatorIds)
      .order("observed_at", { ascending: false }),
  ]);
  if (workPlanInclusionsResult.error) throw new Error(`myfans作品×プラン収録記録を読み込めません: ${workPlanInclusionsResult.error.message}`);
  const gachaResult = await supabaseAdmin.from("myfans_public_gacha_daily_snapshots")
    .select("snapshot_date,creator_id,price,included_work_count")
    .in("creator_id", creatorIds).order("snapshot_date", { ascending: false });
  if (gachaResult.error && gachaResult.error.code !== "PGRST205") throw new Error(`myfans gacha snapshots could not be read: ${gachaResult.error.message}`);
  const hasMediaBucket = (bucketResult.data ?? []).some((bucket) => bucket.name === MYFANS_PUBLIC_MEDIA_BUCKET);
  const assets = hasMediaBucket
    ? (await Promise.all(creators.flatMap((creator) => {
      const handle = MYFANS_PUBLIC_MEDIA_CREATOR_HANDLES.get(creator.id);
      return handle ? [listCreatorAssets(handle)] : [];
    }))).flat()
    : [];

  return {
    creators,
    creatorSnapshots: (creatorResult.data ?? []) as MyfansCreatorSnapshot[],
    workSnapshots,
    workPlanInclusions: (workPlanInclusionsResult.data ?? []) as MyfansWorkPlanInclusion[],
    captureRuns,
    workAffiliateLinks: (workAffiliateLinksResult.data ?? []) as MyfansWorkAffiliateLink[],
    gachaSnapshots: (gachaResult.data ?? []) as MyfansPublicData["gachaSnapshots"],
    assets: assets.sort((a, b) => (b.created_at ?? "").localeCompare(a.created_at ?? "")),
  };
}

export function myfansHandle(creator: MyfansPublicCreator) {
  try {
    const segments = new URL(creator.myfans_url).pathname.split("/").filter(Boolean);
    return segments.at(-1) ?? String(creator.id);
  } catch {
    return String(creator.id);
  }
}

export function recordedWorkImagePreviewUrl(workUrl: string | null | undefined) {
  if (!workUrl) return undefined;
  try {
    const url = new URL(workUrl);
    if (url.protocol !== "https:" || !["myfans.jp", "www.myfans.jp"].includes(url.hostname.toLowerCase())
      || !/^\/posts\/[0-9a-f-]+\/?$/i.test(url.pathname)) return undefined;
    return `/api/myfans/recorded-work-image?url=${encodeURIComponent(url.toString())}`;
  } catch {
    return undefined;
  }
}

export function myfansDisplayWorkTitle(title: string) {
  return title
    .replace(/https?:\/\/[^\s<>「」『』]+/gi, "")
    .replace(/https?\s*:\s*(?:\/\s*)?/gi, "")
    .replace(/[◆◇■□●○]{1,}\s*[―ー─━—-]{2,}\s*[◆◇■□●○]{1,}/g, " ")
    .replace(/[―ー─━—-]{4,}/g, " ")
    .replace(/\s*\|\s*/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim();
}

export function selectMyfansSingleWorkShelf<T extends { creator_id: number; snapshot_date: string }>(
  works: readonly T[],
  limit = 24,
  perCreatorLimit = 3,
) {
  const latestByIdentity = new Map<string, T>();
  for (const work of works as readonly (T & { external_work_key?: string; id?: number })[]) {
    const key = typeof work.external_work_key === "string" && work.external_work_key.trim()
      ? `${work.creator_id}:${work.external_work_key.trim().toLowerCase()}`
      : `${work.creator_id}:row:${work.id ?? work.snapshot_date}`;
    const previous = latestByIdentity.get(key) as (T & { id?: number }) | undefined;
    if (!previous || work.snapshot_date > previous.snapshot_date
      || (work.snapshot_date === previous.snapshot_date && (work.id ?? 0) > (previous.id ?? 0))) {
      latestByIdentity.set(key, work);
    }
  }
  const byCreator = new Map<number, T[]>();
  for (const work of latestByIdentity.values()) {
    const creatorWorks = byCreator.get(work.creator_id) ?? [];
    creatorWorks.push(work);
    byCreator.set(work.creator_id, creatorWorks);
  }
  const rankedCreators = [...byCreator.entries()]
    .map(([creatorId, creatorWorks]) => ({ creatorId, creatorWorks: [...creatorWorks].sort((a, b) => b.snapshot_date.localeCompare(a.snapshot_date)) }))
    .sort((a, b) => (b.creatorWorks[0]?.snapshot_date ?? "").localeCompare(a.creatorWorks[0]?.snapshot_date ?? "") || a.creatorId - b.creatorId);
  const selected: T[] = [];
  for (let index = 0; selected.length < limit; index += 1) {
    let added = false;
    for (const { creatorWorks } of rankedCreators) {
      const candidate = creatorWorks[index];
      if (index < perCreatorLimit && candidate && selected.length < limit) {
        selected.push(candidate);
        added = true;
      }
    }
    if (!added) break;
  }
  return selected;
}

export function groupMyfansSeriesWorks(works: readonly MyfansWorkSnapshot[]) {
  const groups = new Map<string, MyfansWorkSnapshot[]>();
  for (const work of works) {
    const title = myfansDisplayWorkTitle(work.title).toLocaleLowerCase("ja-JP");
    const key = `${work.creator_id}:${title || work.external_work_key}`;
    groups.set(key, [...(groups.get(key) ?? []), work]);
  }
  return [...groups.values()].map((items) => ({
    representative: items[0],
    works: items,
  }));
}

export function myfansAffiliateProfileUrl(creator: MyfansPublicCreator) {
  const url = creator.affiliate_profile_url?.trim();
  return url || null;
}

export function myfansWorkUrl(creator: MyfansPublicCreator, workUrl: string) {
  return myfansAffiliateProfileUrl(creator) ?? workUrl;
}

export function myfansPostId(work: Pick<MyfansWorkSnapshot, "external_work_key" | "work_url">) {
  const urlMatch = work.work_url.match(/^https?:\/\/(?:www\.)?myfans\.jp\/posts\/([^/?#]+)/i);
  const key = work.external_work_key.trim();
  return urlMatch && urlMatch[1] === key ? key : null;
}

export function myfansRecentWorkUrl(
  creator: MyfansPublicCreator,
  work: Pick<MyfansWorkSnapshot, "external_work_key" | "work_url">,
  links: MyfansWorkAffiliateLink[],
) {
  if (myfansHandle(creator).toLowerCase() === "runa_06") return work.work_url;
  const candidatePostIds = new Set([work.external_work_key.trim().toLowerCase()]);
  const urlPostId = myfansPostId(work);
  if (urlPostId) candidatePostIds.add(urlPostId.toLowerCase());
  const workLink = links.find((link) => link.creator_id === creator.id
    && candidatePostIds.has(link.post_id.trim().toLowerCase()))?.affiliate_url;
  return workLink || work.work_url || myfansWorkUrl(creator, work.work_url);
}

export function planData(snapshot: MyfansCreatorSnapshot | undefined) {
  const value = snapshot?.plan_composition;
  if (!value || typeof value !== "object" || Array.isArray(value)) return { label: "公式ページで確認", unitPrice: null as number | null, includedWorks: null as number | null };
  const plan = value as Record<string, unknown>;
  const nestedPlans = Array.isArray(plan.plans)
    ? plan.plans.filter((candidate): candidate is Record<string, unknown> => typeof candidate === "object" && candidate !== null && !Array.isArray(candidate))
    : [];
  const preferredPlan = nestedPlans.find((candidate) => /おすすめ/.test(String(candidate.name ?? candidate.display_text ?? "")))
    ?? nestedPlans.find((candidate) => typeof candidate.displayed_price === "string" && !/¥\s*0(?:\s|\/)/.test(candidate.displayed_price))
    ?? nestedPlans[0];
  const nestedLabel = typeof preferredPlan?.displayed_price === "string" ? preferredPlan.displayed_price : null;
  const label = typeof plan.plan_price_band === "string" && plan.plan_price_band.trim()
    ? plan.plan_price_band.trim()
    : nestedLabel?.trim()
      ? nestedLabel.trim().replace(/\s+/g, " ")
      : "公式ページで確認";
  const nestedMonthlyPrice = nestedLabel?.match(/¥\s*([\d,]+)/)?.[1].replace(/,/g, "");
  const monthlyPrice = typeof plan.monthly_price === "number" ? plan.monthly_price
    : typeof plan.price === "number" ? plan.price
      : nestedMonthlyPrice ? Number(nestedMonthlyPrice) : null;
  const planCards = Array.isArray(plan.plans) ? plan.plans : [];
  const cardCount = planCards.find((candidate) => candidate && typeof candidate === "object"
    && typeof (candidate as Record<string, unknown>).included_count === "number") as Record<string, unknown> | undefined;
  const includedWorks = typeof cardCount?.included_count === "number"
    ? cardCount.included_count
    : typeof plan.included_work_count === "number"
    ? plan.included_work_count
    : typeof plan.works_count === "number"
      ? plan.works_count
      : typeof plan.post_count === "number"
        ? plan.post_count
        : typeof preferredPlan?.included_count === "number" ? preferredPlan.included_count : null;
  return {
    label,
    unitPrice: monthlyPrice !== null && includedWorks && includedWorks > 0 ? Math.round(monthlyPrice / includedWorks) : null,
    includedWorks,
  };
}

export function latestCreatorSnapshot(data: MyfansPublicData, creatorId: number) {
  return data.creatorSnapshots.find((row) => row.creator_id === creatorId);
}

export function creatorMonthlyPrice(snapshot: MyfansCreatorSnapshot | undefined) {
  const value = snapshot?.plan_composition;
  if (value && typeof value === "object" && !Array.isArray(value)) {
    const plan = value as Record<string, unknown>;
    for (const candidate of [plan.monthly_price, plan.price]) {
      if (typeof candidate === "number" && Number.isFinite(candidate) && candidate >= 0) {
        return { amount: candidate, label: `¥${candidate.toLocaleString("ja-JP")} /月` };
      }
    }
    const plans = Array.isArray(plan.plans) ? plan.plans : [];
    const displayedPrice = plans.find((candidate) => candidate && typeof candidate === "object"
      && typeof (candidate as Record<string, unknown>).displayed_price === "string") as Record<string, unknown> | undefined;
    if (typeof displayedPrice?.displayed_price === "string") {
      const match = displayedPrice.displayed_price.match(/[¥￥]\s*([\d,]+)\s*(~|〜)?/);
      if (match) {
        const amount = Number(match[1].replaceAll(",", ""));
        return { amount, label: `¥${amount.toLocaleString("ja-JP")}${match[2] ? "〜" : ""} /月` };
      }
    }
  }
  const match = planData(snapshot).label.match(/^\s*[¥￥]?\s*([\d,]+)\s*円?\s*$/);
  if (!match) return null;
  const amount = Number(match[1].replaceAll(",", ""));
  return { amount, label: `¥${amount.toLocaleString("ja-JP")} /月` };
}

export function creatorSingleSaleCount(snapshot: MyfansCreatorSnapshot | undefined) {
  const value = snapshot?.plan_composition;
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const count = (value as Record<string, unknown>).single_sale_count;
  return typeof count === "number" && Number.isSafeInteger(count) && count >= 0 ? count : null;
}

export function latestSuccessfulCaptureRun(runs: readonly MyfansCaptureRun[], creatorId: number) {
  return runs.filter((row) => row.creator_id === creatorId && row.status !== "failed")
    .sort((a, b) => b.snapshot_date.localeCompare(a.snapshot_date) || b.observed_at.localeCompare(a.observed_at))[0];
}

export function latestCaptureRun(data: MyfansPublicData, creatorId: number) {
  return [...data.captureRuns].filter((row) => row.creator_id === creatorId)
    .sort((a, b) => b.snapshot_date.localeCompare(a.snapshot_date) || b.observed_at.localeCompare(a.observed_at))[0];
}

export function latestSuccessfulCaptureDate(data: MyfansPublicData, creatorId: number) {
  return latestSuccessfulCaptureRun(data.captureRuns, creatorId)?.snapshot_date ?? null;
}

export function recordAgeDays(date: string | null | undefined, now: Date = new Date()) {
  if (!date) return null;
  const recordedDate = date.slice(0, 10);
  const recorded = Date.parse(`${recordedDate}T00:00:00Z`);
  if (!Number.isFinite(recorded)) return null;
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tokyo", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  const todayUtc = Date.parse(`${today}T00:00:00Z`);
  return Math.max(0, Math.floor((todayUtc - recorded) / 86_400_000));
}

export function recordAgeLabel(date: string | null | undefined, now: Date = new Date()) {
  const days = recordAgeDays(date, now);
  if (days === null) return null;
  return days === 0 ? "本日" : days === 1 ? "昨日" : `${days}日前`;
}

export function latestCreatorWorkSections(data: MyfansPublicData, creatorId: number) {
  const snapshots = data.workSnapshots
    .filter((row) => row.creator_id === creatorId && row.title.trim() && row.capture_status !== "failed")
    .slice();
  const latestDate = snapshots.reduce((latest, row) => row.snapshot_date > latest ? row.snapshot_date : latest, "");
  if (!latestDate) return { newest: [] as MyfansWorkSnapshot[], popular: [] as MyfansWorkSnapshot[] };
  const currentWorks = snapshots.filter((row) => row.snapshot_date === latestDate);
  // Capture follows the MyFans profile DOM order and upserts the rows in that
  // order. The identity id therefore records the observed list position.
  const newest = currentWorks
    .slice()
    .sort((a, b) => b.id - a.id)
    .slice(0, 5);
  const newestKeys = new Set(newest.map((row) => row.external_work_key));
  const popular = currentWorks
    .filter((row) => !newestKeys.has(row.external_work_key))
    .sort((a, b) => (b.likes_count ?? -1) - (a.likes_count ?? -1) || a.title.localeCompare(b.title, "ja"))
    .slice(0, 25);
  return { newest, popular };
}

export function pricedCreatorWorks(data: MyfansPublicData, creatorId?: number) {
  const latestDateByCreator = new Map<number, string>();
  for (const row of data.workSnapshots) {
    if ((creatorId !== undefined && row.creator_id !== creatorId) || row.capture_status === "failed" || !row.title.trim()) continue;
    const previousDate = latestDateByCreator.get(row.creator_id);
    if (!previousDate || row.snapshot_date > previousDate) latestDateByCreator.set(row.creator_id, row.snapshot_date);
  }
  const currentWorkKeys = new Set<string>();
  for (const row of data.workSnapshots) {
    if ((creatorId !== undefined && row.creator_id !== creatorId)
      || row.snapshot_date !== latestDateByCreator.get(row.creator_id)
      || row.capture_status === "failed" || !row.title.trim()) continue;
    currentWorkKeys.add(`${row.creator_id}:${row.external_work_key.trim().toLowerCase()}`);
  }
  const latestByWork = new Map<string, MyfansWorkSnapshot>();
  for (const row of data.workSnapshots) {
    if ((creatorId !== undefined && row.creator_id !== creatorId)
      || !currentWorkKeys.has(`${row.creator_id}:${row.external_work_key.trim().toLowerCase()}`)
      || row.price === null || row.price <= 0 || row.capture_status === "failed" || !row.title.trim()) continue;
    const key = `${row.creator_id}:${row.external_work_key.trim().toLowerCase()}`;
    const previous = latestByWork.get(key);
    if (!previous || row.snapshot_date > previous.snapshot_date
      || (row.snapshot_date === previous.snapshot_date && row.id > previous.id)) latestByWork.set(key, row);
  }
  return [...latestByWork.values()].sort((a, b) => b.snapshot_date.localeCompare(a.snapshot_date));
}

export function latestGachaSnapshot(data: MyfansPublicData, creatorId: number) {
  return data.gachaSnapshots.find((row) => row.creator_id === creatorId && row.price !== null && row.included_work_count !== null);
}

export function latestCreatorWorks(data: MyfansPublicData, creatorId: number) {
  const { newest, popular } = latestCreatorWorkSections(data, creatorId);
  return [...newest, ...popular];
}

export function latestAssets(data: MyfansPublicData, creatorId: number) {
  const handle = MYFANS_PUBLIC_MEDIA_CREATOR_HANDLES.get(creatorId);
  return handle ? data.assets.filter((asset) => asset.asset_key.startsWith(`${handle}/`)
    && !(creatorId === 198 && asset.asset_key.endsWith("/post4-cut.mp4"))
    && !(creatorId === 194 && asset.asset_key.endsWith("/x-2128435549103100025-web.mp4"))
    && !(creatorId === 27 && /\/(?:asa-neback-1-1|asa-chakui)-poster\.jpg$/i.test(asset.asset_key))
    && !asset.asset_key.endsWith("-poster.jpg")
    && !asset.asset_key.endsWith("/maichan-hero-poster.jpg")) : [];
}

export function myfansVideoPoster(asset: MyfansPublicAsset, allAssets: MyfansPublicAsset[]) {
  const videoFilename = asset.asset_key.split("/").at(-1) ?? "";
  const localPoster = MYFANS_LOCAL_VIDEO_POSTER_BY_FILENAME[videoFilename];
  if (localPoster) return localPoster;
  const posterFilename = MYFANS_VIDEO_POSTER_BY_FILENAME[videoFilename];
  if (!posterFilename) return undefined;
  const creatorPrefix = asset.asset_key.slice(0, asset.asset_key.lastIndexOf("/"));
  return allAssets.find((candidate) => candidate.asset_key.startsWith(`${creatorPrefix.split("/")[0]}/`)
    && candidate.asset_key.endsWith(`/${posterFilename}`))?.public_url;
}

function confirmedPriceDrop(history: readonly MyfansWorkSnapshot[]) {
  const byDate = new Map<string, MyfansWorkSnapshot>();
  for (const row of [...history].sort((a, b) => a.snapshot_date.localeCompare(b.snapshot_date) || a.id - b.id)) {
    if (row.capture_status !== "failed" && row.price !== null && row.price > 0 && row.title.trim()) byDate.set(row.snapshot_date, row);
  }
  const dailyHistory = [...byDate.values()];
  const first = dailyHistory[0];
  const latest = dailyHistory.at(-1);
  const previous = dailyHistory.at(-2);
  if (!first || !latest || !previous || latest.price === null || first.price === null || previous.price === null) return null;
  if (latest.price >= first.price || previous.price !== latest.price || previous.price >= first.price) return null;
  return { title: latest.title, oldPrice: first.price, newPrice: latest.price, recordDate: latest.snapshot_date, external_work_key: latest.external_work_key };
}

export function priceAndSaleSignals(data: MyfansPublicData, options: { excludedWorkKeys?: ReadonlySet<string>; priceDropsOnly?: boolean } = {}) {
  const byWork = new Map<string, MyfansWorkSnapshot[]>();
  const currentRunByCreator = new Map<number, MyfansCaptureRun>();
  for (const creatorId of new Set(data.captureRuns.map((run) => run.creator_id))) {
    const run = latestSuccessfulCaptureRun(data.captureRuns, creatorId)
      ?? data.captureRuns
        .filter((candidate) => candidate.creator_id === creatorId && candidate.status === "partial")
        .sort((a, b) => b.snapshot_date.localeCompare(a.snapshot_date) || b.observed_at.localeCompare(a.observed_at))[0];
    if (run) currentRunByCreator.set(creatorId, run);
  }
  for (const row of data.workSnapshots) {
    const run = currentRunByCreator.get(row.creator_id);
    if (!run || row.snapshot_date > run.snapshot_date) continue;
    const key = `${row.creator_id}:${row.external_work_key}`;
    const history = byWork.get(key) ?? [];
    history.push(row);
    byWork.set(key, history);
  }
  const signals: Array<MyfansWorkSnapshot & { signal: "sale" | "price_drop"; previousPrice?: number }> = [];
  for (const history of byWork.values()) {
    history.sort((a, b) => a.snapshot_date.localeCompare(b.snapshot_date) || a.id - b.id);
    const current = [...history].reverse().find((row) => row.price !== null && row.capture_status !== "failed");
    if (!current || current.capture_status === "failed") continue;
    if (!options.priceDropsOnly && current.is_on_sale === true && current.price !== null) signals.push({ ...current, signal: "sale" });
    const drop = confirmedPriceDrop(history);
    if (drop && current.price !== null) {
      signals.push({ ...current, title: drop.title, snapshot_date: drop.recordDate, signal: "price_drop", previousPrice: drop.oldPrice });
    }
  }
  const signalsByWork = new Map<string, (typeof signals)[number]>();
  for (const signal of signals.sort((a, b) => b.snapshot_date.localeCompare(a.snapshot_date))) {
    const key = `${signal.creator_id}:${signal.external_work_key}`;
    if (options.excludedWorkKeys?.has(key)) continue;
    const previous = signalsByWork.get(key);
    if (!previous || signal.signal === "price_drop") signalsByWork.set(key, signal);
  }
  const grouped = new Map<string, (typeof signals)[number][]>();
  for (const signal of signalsByWork.values()) {
    const titleKey = myfansDisplayWorkTitle(signal.title).toLocaleLowerCase("ja-JP");
    const key = `${signal.creator_id}:${titleKey}:${signal.signal}:${signal.previousPrice ?? ""}:${signal.price ?? ""}`;
    grouped.set(key, [...(grouped.get(key) ?? []), signal]);
  }
  return diversifyMyfansPriceSignals([...grouped.values()].map((items) => ({
    ...items.sort((a, b) => b.snapshot_date.localeCompare(a.snapshot_date))[0],
    sameTitleCount: items.length,
  })));
}

export function diversifyMyfansPriceSignals<T extends { creator_id: number; price: number | null; signal: "sale" | "price_drop"; snapshot_date: string }>(signals: readonly T[], limit = 12) {
  const ordered = [...signals].sort((a, b) => Number(b.signal === "price_drop") - Number(a.signal === "price_drop")
    || b.snapshot_date.localeCompare(a.snapshot_date) || (a.price ?? Number.MAX_SAFE_INTEGER) - (b.price ?? Number.MAX_SAFE_INTEGER));
  const selected: T[] = [];
  const creatorCounts = new Map<number, number>();
  const priceBandCounts = new Map<string, number>();
  const band = (price: number | null) => price === null ? "unknown" : price < 2000 ? "under-2000" : price < 5000 ? "2000-4999" : price < 10000 ? "5000-9999" : "10000-plus";
  for (const item of ordered) {
    if (selected.length >= limit) break;
    const creatorCount = creatorCounts.get(item.creator_id) ?? 0;
    const priceBand = band(item.price);
    const bandCount = priceBandCounts.get(priceBand) ?? 0;
    if (creatorCount >= 4 || bandCount >= Math.ceil(limit / 3)) continue;
    selected.push(item);
    creatorCounts.set(item.creator_id, creatorCount + 1);
    priceBandCounts.set(priceBand, bandCount + 1);
  }
  return selected;
}

export function crossCreatorSaleWorks(data: MyfansPublicData) {
  const histories = new Map<string, MyfansWorkSnapshot[]>();
  for (const row of data.workSnapshots) {
    if (row.capture_status === "failed" || !row.external_work_key.trim()) continue;
    const key = `${row.creator_id}:${row.external_work_key.trim().toLowerCase()}`;
    histories.set(key, [...(histories.get(key) ?? []), row]);
  }
  return [...histories.values()].flatMap((history) => {
    history.sort((a, b) => a.snapshot_date.localeCompare(b.snapshot_date) || a.id - b.id);
    const current = [...history].reverse().find((row) => row.price !== null && row.price > 0 && row.title.trim());
    if (!current || current.is_on_sale !== true || current.price === null) return [];
    const previous = history.filter((row) => row.snapshot_date < current.snapshot_date)
      .reverse().find((row) => row.price !== null && row.price > 0);
    if (!previous?.price || previous.price <= current.price) return [];
    return [{ ...current, previousPrice: previous.price, discountPercent: Math.round((1 - current.price / previous.price) * 100) }];
  })
    .sort((a, b) => (a.price ?? Number.MAX_SAFE_INTEGER) - (b.price ?? Number.MAX_SAFE_INTEGER)
      || b.snapshot_date.localeCompare(a.snapshot_date));
}

export function confirmedWorkPriceDrops(data: MyfansPublicData, creatorId: number) {
  const byWork = new Map<string, MyfansWorkSnapshot[]>();
  for (const row of data.workSnapshots) {
    if (row.creator_id !== creatorId || row.capture_status === "failed" || row.price === null || row.price <= 0 || !row.title.trim()) continue;
    const history = byWork.get(row.external_work_key) ?? [];
    history.push(row);
    byWork.set(row.external_work_key, history);
  }
  const drops: Array<{ title: string; oldPrice: number; newPrice: number; recordDate: string; external_work_key: string }> = [];
  for (const history of byWork.values()) {
    const drop = confirmedPriceDrop(history);
    if (drop) drops.push(drop);
  }
  return drops.sort((a, b) => b.recordDate.localeCompare(a.recordDate));
}

export function numericPlanPrice(label: string) {
  if (!/^\s*¥?\s*[\d,]+\s*円?\s*$/.test(label)) return null;
  const value = Number(label.replace(/[^\d]/g, ""));
  return Number.isSafeInteger(value) && value > 0 ? value : null;
}

export function planPriceHistory(data: MyfansPublicData, creatorId: number) {
  const byPlan = new Map<string, { date: string; price: number }[]>();
  const snapshots = data.creatorSnapshots
    .filter((snapshot) => snapshot.creator_id === creatorId && snapshot.capture_status !== "failed")
    .sort((a, b) => a.snapshot_date.localeCompare(b.snapshot_date));
  for (const snapshot of snapshots) {
    const composition = snapshot.plan_composition;
    if (!composition || typeof composition !== "object" || Array.isArray(composition)) continue;
    const plans = (composition as Record<string, unknown>).plans;
    if (!Array.isArray(plans)) continue;
    for (const value of plans) {
      if (!value || typeof value !== "object" || Array.isArray(value)) continue;
      const plan = value as Record<string, unknown>;
      const name = typeof plan.name === "string" ? plan.name.trim() : "";
      const displayedPrice = typeof plan.displayed_price === "string" ? plan.displayed_price : "";
      const match = displayedPrice.match(/[¥￥]\s*([\d,]+)/);
      if (!name || !match) continue;
      const price = Number(match[1].replaceAll(",", ""));
      if (!Number.isSafeInteger(price) || price <= 0) continue;
      const observations = byPlan.get(name) ?? [];
      observations.push({ date: snapshot.snapshot_date, price });
      byPlan.set(name, observations);
    }
  }
  return [...byPlan.entries()].map(([name, observations]) => ({ name, observations }));
}

export function highlightMyfansPlanPriceHistory<T extends {
  creatorId: number;
  creatorName: string;
  handle: string;
  name: string;
  observations: Array<{ date: string; price: number }>;
}>(entries: T[], limit = 5) {
  return entries
    .filter((entry) => entry.observations.length > 0)
    .map((entry) => {
      const first = entry.observations[0];
      const latest = entry.observations.at(-1)!;
      const previous = entry.observations.at(-2);
      return {
        ...entry,
        first,
        latest,
        change: latest.price - first.price,
        recentChange: previous ? latest.price - previous.price : 0,
      };
    })
    .filter((entry) => entry.change !== 0 || entry.recentChange !== 0)
    .sort((a, b) => Number(b.recentChange !== 0) - Number(a.recentChange !== 0)
      || Math.abs(b.change) - Math.abs(a.change)
      || b.latest.date.localeCompare(a.latest.date)
      || a.creatorId - b.creatorId
      || a.name.localeCompare(b.name, "ja"))
    .slice(0, Math.max(0, limit));
}

export function workLikeHistory(data: MyfansPublicData, creatorId: number) {
  const byWork = new Map<string, MyfansWorkSnapshot[]>();
  for (const row of data.workSnapshots) {
    if (row.creator_id !== creatorId || row.likes_count === null) continue;
    const history = byWork.get(row.external_work_key) ?? [];
    history.push(row);
    byWork.set(row.external_work_key, history);
  }
  const candidates = [...byWork.values()].map((history) => history.sort((a, b) => a.snapshot_date.localeCompare(b.snapshot_date)));
  const selected = candidates.sort((a, b) => b.length - a.length || (b.at(-1)?.snapshot_date ?? "").localeCompare(a.at(-1)?.snapshot_date ?? ""))[0] ?? [];
  return selected.map((row) => ({ date: row.snapshot_date, likes: row.likes_count as number, title: row.title, key: row.external_work_key }));
}
