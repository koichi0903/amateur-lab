import fs from 'node:fs/promises';
import { pricedCreatorWorks, selectMyfansSingleWorkShelf, myfansDisplayWorkTitle } from '../src/lib/myfansPublic.ts';

const snapshotPath = process.argv[2];
if (!snapshotPath) throw new Error('Pass the read-only snapshot JSON path');
const data = JSON.parse(await fs.readFile(snapshotPath, 'utf8'));
const selected = selectMyfansSingleWorkShelf(pricedCreatorWorks(data), 24, 3);
const normalize = (title) => myfansDisplayWorkTitle(title).normalize('NFKC').replace(/[\s　\p{P}\p{S}]+/gu, '').toLocaleLowerCase('ja-JP');
const byCreatorAndTitle = new Map();
for (const work of selected) {
  const key = `${work.creator_id}:${normalize(work.title)}`;
  byCreatorAndTitle.set(key, [...(byCreatorAndTitle.get(key) ?? []), work]);
}
const duplicates = [...byCreatorAndTitle.values()].filter((rows) => rows.length > 1).map((rows) => rows.map((work) => ({
  creator_id: work.creator_id,
  external_work_key: work.external_work_key,
  title: work.title,
  snapshot_date: work.snapshot_date,
  price: work.price,
})));
console.log(JSON.stringify({ selected: selected.length, duplicateGroups: duplicates.length, duplicates, creator26: selected.filter((work) => work.creator_id === 26).map((work) => ({ external_work_key: work.external_work_key, title: work.title, price: work.price })) }, null, 2));
