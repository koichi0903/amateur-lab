import { readFileSync } from "node:fs";
import path from "node:path";
import type { MyfansPublicData } from "@/lib/myfansPublic";

const snapshotPath = path.join(process.cwd(), "src", "lib", "data", "myfans-receiver-loop4-2026-12-22.json");

export function myfansLocalPreviewData(): MyfansPublicData {
  const snapshot = JSON.parse(readFileSync(snapshotPath, "utf8")) as MyfansPublicData;
  if (!Array.isArray(snapshot.creators) || !Array.isArray(snapshot.workSnapshots) || !Array.isArray(snapshot.creatorSnapshots)) {
    throw new Error(`myfansローカル実データスナップショットの形式が不正です: ${snapshotPath}`);
  }
  return snapshot;
}
