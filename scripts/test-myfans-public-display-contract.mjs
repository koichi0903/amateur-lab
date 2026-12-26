import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const top = readFileSync(new URL("../src/app/myfans/page.tsx", import.meta.url), "utf8");
const creator = readFileSync(new URL("../src/app/myfans/creators/[id]/page.tsx", import.meta.url), "utf8");
const publicData = readFileSync(new URL("../src/lib/myfansPublic.ts", import.meta.url), "utf8");
const localPreview = readFileSync(new URL("../src/lib/myfansLocalPreview.ts", import.meta.url), "utf8");
const localSnapshot = JSON.parse(readFileSync(new URL("../src/lib/data/myfans-receiver-loop4-2026-12-22.json", import.meta.url), "utf8"));

assert.ok(top.indexOf("className={styles.v4TopHero}") < top.indexOf('aria-labelledby="pickup-title"'), "TOP hero must precede PICK UP");
assert.match(top, /crossCreatorSaleWorks\(data\)/);
assert.match(top, /priceDropsOnly: true/);
assert.match(top, /reservedKeys/);
assert.doesNotMatch(top, /work\.likes_count/);
assert.doesNotMatch(top, /作品プレビュー素材なし|未確認/);
assert.match(top, /shouldUseMyfansTitleList/);
assert.match(top, /const singleWorkGroups = groupMyfansSeriesWorks\(singleWorkShelf\)/);
assert.match(top, /series\.slice\(0, 3\)/, "TOP series links should show three at first");
assert.match(top, /他の\{series\.length - 3\}件を見る/);
assert.match(top, /<details className=\{styles\.v4SeriesMore\}>/);
assert.match(top, /<div className=\{styles\.v4TopShelfSlots\}>\{singleWorkGroups\.map/);
assert.match(top, /className=\{styles\.v4WorkPoster\} src=\{creatorPoster\(creator\.id, data\)\}/);
assert.doesNotMatch(top, /singleWorkShelfTitleList/);
assert.match(top, /v4PickupImage/);
assert.match(top, /localChristmasSaleWorks\(data\)/);
assert.match(top, /latestByWork\.set\(key, work\)/);
assert.doesNotMatch(top, /LOCAL_YEAR_END_PREVIEW_WORKS/);
assert.match(localPreview, /myfans-receiver-loop4-2026-12-22\.json/);
assert.doesNotMatch(localPreview, /preview-/);
assert.equal(localSnapshot.workSnapshots.length, 24031, "local preview must use the captured DB work rows");
assert.ok(localSnapshot.workAffiliateLinks.length > 0, "local preview should use captured work links");
assert.ok(localSnapshot.gachaSnapshots.length > 0, "local preview should use captured gacha snapshots");
assert.match(top, /v4PriceRecordsHead/);
assert.match(top, /recordAgeLabel/);
assert.match(top, /crossSaleKeys/);

assert.equal((creator.match(/<strong>\{planPrice\?\.label \?\? "価格記録なし"\}<\/strong>/g) ?? []).length, 1, "plan price should render once");
assert.match(creator, /shouldUseMyfansTitleList/);
assert.match(creator, /const singleWorkGroups = groupMyfansSeriesWorks\(singleWorks\)/);
assert.match(creator, /series\.slice\(0, 3\)/, "creator series links should show three at first");
assert.match(creator, /他の\{series\.length - 3\}件を見る/);
assert.match(creator, /<details className=\{styles\.v4SeriesMore\}>/);
assert.match(creator, /isPaidMyfansPrice\(tier\.monthlyAmount\)/);
assert.match(creator, /recordAgeLabel/);
assert.match(creator, /記録された実質月額/);
assert.match(creator, /概算 ¥/);
assert.doesNotMatch(creator, /手数料10%込み概算/);
assert.match(creator, /記録のない作品は表示していません/);
assert.doesNotMatch(creator, /DBに記録された|観測日ごとの行数|>未観測</);
assert.match(creator, /記録日 \{dateLabel\(representative\.snapshot_date\)\}/);
assert.doesNotMatch(creator, /work\.likes_count|期間合計 未記録/);
assert.doesNotMatch(creator, /作品プレビュー素材なし/);
assert.match(creator, /WAYS TO JOIN/);
assert.match(creator, /singlePriceRange/);

for (const filename of ["yano-pv-01.mp4", "yano-karaoke-hero.mp4", "mito-pv-01.mp4", "x-2128435549103100025-site.mp4", "07-asa-fella.mp4"]) {
  assert.ok(publicData.includes(filename), `poster map missing ${filename}`);
}
console.log("MyFans public display contract: PASS");
