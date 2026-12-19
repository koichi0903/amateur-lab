import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const top = readFileSync(new URL("../src/app/myfans/page.tsx", import.meta.url), "utf8");
const creator = readFileSync(new URL("../src/app/myfans/creators/[id]/page.tsx", import.meta.url), "utf8");
const publicData = readFileSync(new URL("../src/lib/myfansPublic.ts", import.meta.url), "utf8");

assert.ok(top.indexOf("className={styles.v4TopHero}") < top.indexOf('aria-labelledby="pickup-title"'), "TOP hero must precede PICK UP");
assert.match(top, /src=\{video\.public_url\} poster=\{myfansVideoPoster/);
assert.doesNotMatch(top, /work\.likes_count/);
assert.doesNotMatch(top, /作品プレビュー素材なし|未確認/);

assert.equal((creator.match(/<strong>\{planPrice\?\.label \?\? "公式ページで確認"\}<\/strong>/g) ?? []).length, 1, "plan price should render once");
assert.match(creator, /work\.price !== null && <p>/);
assert.doesNotMatch(creator, /work\.likes_count|work\.snapshot_date\}\}/);
assert.doesNotMatch(creator, /未確認|作品プレビュー素材なし/);
assert.match(creator, /WAYS TO JOIN/);
assert.match(creator, /singleSample\?\.price/);

for (const filename of ["yano-pv-01.mp4", "mito-pv-01.mp4", "x-2128435549103100025-site.mp4", "07-asa-fella.mp4"]) {
  assert.ok(publicData.includes(filename), `poster map missing ${filename}`);
}
console.log("MyFans public display contract: PASS");
