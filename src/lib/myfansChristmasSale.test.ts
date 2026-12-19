import assert from "node:assert/strict";
import {
  isMyfansChristmasSaleShelfVisible,
  isMyfansChristmasSaleWorkVisible,
  visibleMyfansChristmasSaleWorks,
  type MyfansChristmasSaleWork,
} from "@/lib/myfansPublic";

const firstWavePostId = "027f6f1e-f647-47d4-a801-c31a33901507";
const secondWavePostId = "9ad03021-c4d1-4091-9b93-23949e6c6577";
const works: MyfansChristmasSaleWork[] = [
  { post_id: firstWavePostId, title: "第1弾", creator_name: "えむ。", price: 100, snapshot_date: "2026-12-19", affiliate_url: "https://example.test/first" },
  { post_id: secondWavePostId, title: "第2弾", creator_name: "ﾐﾙ", price: 100, snapshot_date: "2026-12-19", affiliate_url: "https://example.test/second" },
];

assert.equal(isMyfansChristmasSaleWorkVisible(firstWavePostId, new Date("2026-12-22T17:59:00+09:00")), true);
assert.equal(isMyfansChristmasSaleWorkVisible(firstWavePostId, new Date("2026-12-22T17:59:59.999+09:00")), true);
assert.equal(isMyfansChristmasSaleWorkVisible(firstWavePostId, new Date("2026-12-22T18:00:00+09:00")), false);
assert.equal(isMyfansChristmasSaleWorkVisible(secondWavePostId, new Date("2026-12-22T18:00:00+09:00")), true);
assert.equal(isMyfansChristmasSaleShelfVisible(new Date("2026-12-25T23:59:00+09:00")), true);
assert.equal(isMyfansChristmasSaleShelfVisible(new Date("2026-12-25T23:59:59.999+09:00")), true);
assert.equal(isMyfansChristmasSaleShelfVisible(new Date("2026-12-26T00:00:00+09:00")), false);
assert.deepEqual(visibleMyfansChristmasSaleWorks([], new Date("2026-12-19T12:00:00+09:00")), []);
assert.deepEqual(visibleMyfansChristmasSaleWorks(works, new Date("2026-12-19T12:00:00+09:00")), works);
assert.deepEqual(visibleMyfansChristmasSaleWorks(works, new Date("2026-12-23T00:00:00+09:00")), [works[1]]);
assert.deepEqual(visibleMyfansChristmasSaleWorks(works, new Date("2026-12-26T00:00:00+09:00")), []);
