import fs from 'node:fs/promises';
const [localPath, livePath] = process.argv.slice(2);
if (!localPath || !livePath) throw new Error('Usage: node compare-myfans-local-live-snapshots.mjs local.json live.json');
const local = JSON.parse(await fs.readFile(localPath, 'utf8'));
const live = JSON.parse(await fs.readFile(livePath, 'utf8'));
const latestDate = (rows) => rows.map((row) => row.snapshot_date).sort().at(-1) ?? null;
function compare(rowsA, rowsB, keys, ignore = []) {
  const getKey = (row) => keys.map((key) => row[key] ?? '').join('|');
  const a = new Map(rowsA.map((row) => [getKey(row), row]));
  const b = new Map(rowsB.map((row) => [getKey(row), row]));
  let added = 0, removed = 0, changed = 0;
  const changedKeys = [];
  for (const [key, row] of b) {
    if (!a.has(key)) { added++; continue; }
    const normalize = (value) => Object.fromEntries(Object.entries(value).filter(([name]) => !ignore.includes(name)));
    if (JSON.stringify(normalize(a.get(key))) !== JSON.stringify(normalize(row))) { changed++; changedKeys.push(key); }
  }
  for (const key of a.keys()) if (!b.has(key)) removed++;
  return { local: rowsA.length, live: rowsB.length, added, removed, changed, changedKeys, localLatestDate: latestDate(rowsA), liveLatestDate: latestDate(rowsB) };
}
console.log(JSON.stringify({
  localCreatorCount: local.creators.length,
  liveCreatorCount: live.creators.length,
  creatorIdsMissingLive: local.creators.filter((x) => !live.creators.some((y) => y.id === x.id)).map((x) => x.id),
  creatorSnapshot: compare(local.creatorSnapshots, live.creatorSnapshots, ['snapshot_date', 'creator_id']),
  workSnapshot: compare(local.workSnapshots, live.workSnapshots, ['snapshot_date', 'creator_id', 'external_work_key'], ['id']),
  captureRuns: compare(local.captureRuns, live.captureRuns, ['snapshot_date', 'creator_id']),
}, null, 2));
