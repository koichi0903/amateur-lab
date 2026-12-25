import { readFileSync } from "node:fs";
import path from "node:path";
import type { MyfansPublicData } from "@/lib/myfansPublic";

const snapshotPath = path.join(process.cwd(), "src", "lib", "data", "myfans-receiver-loop4-2026-12-22.json");
let cachedSnapshot: MyfansPublicData | undefined;

export function myfansLocalPreviewData(): MyfansPublicData {
  if (cachedSnapshot) return cachedSnapshot;
  const sourcePath = process.env.MYFANS_LOCAL_QA_DB_SNAPSHOT_PATH || snapshotPath;
  const snapshot = JSON.parse(readFileSync(sourcePath, "utf8")) as MyfansPublicData;
  if (!Array.isArray(snapshot.creators) || !Array.isArray(snapshot.workSnapshots) || !Array.isArray(snapshot.creatorSnapshots)) {
    throw new Error(`Invalid myfans QA snapshot: ${sourcePath}`);
  }
  cachedSnapshot = snapshot;
  return cachedSnapshot;
}
