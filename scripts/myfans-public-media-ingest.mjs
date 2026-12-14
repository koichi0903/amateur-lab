import { config as loadEnv } from "dotenv";
import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { extname, relative, resolve, sep } from "node:path";
import { createClient } from "@supabase/supabase-js";

loadEnv({ path: resolve(process.cwd(), ".env.local"), quiet: true });

const root = resolve(process.env.MYFANS_ASSET_DIR || "F:/HakkutsuLAB/myfans-v1-assets");
const bucketName = "myfans-public-media";
const MAX_FILE_BYTES = 50_000_000;
const allowedCreators = new Map([[27, "alain"], [198, "hentaicouplejp"], [194, "msr_466"], [434, "mitoakane"], [429, "airi_yanooo"]]);
const mimeByExtension = new Map([
  [".jpg", "image/jpeg"], [".jpeg", "image/jpeg"], [".png", "image/png"],
  [".webp", "image/webp"], [".avif", "image/avif"], [".mp4", "video/mp4"],
]);
const apply = process.argv.includes("--apply");
const creatorIdArg = process.argv.find((arg) => arg.startsWith("--creator-id="));
const scopedCreatorId = creatorIdArg ? Number(creatorIdArg.split("=")[1]) : null;
const deactivateArg = process.argv.find((arg) => arg.startsWith("--deactivate-creator="));
const deactivateCreatorId = deactivateArg ? Number(deactivateArg.split("=")[1]) : null;
const selectedFileNames = new Set(process.argv.filter((arg) => arg.startsWith("--file=")).map((arg) => arg.slice("--file=".length)));
const preserveExistingObjects = process.argv.includes("--no-prune");
if (creatorIdArg && (!Number.isSafeInteger(scopedCreatorId) || !allowedCreators.has(scopedCreatorId))) {
  throw new Error("対象外のクリエイターIDです。");
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
if (!url || !key) throw new Error(".env.local にSupabaseのサーバー認証が必要です。");
const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

function handleFromUrl(value) {
  try { return new URL(value).pathname.split("/").filter(Boolean).at(-1)?.toLowerCase() ?? ""; }
  catch { return ""; }
}

async function requireAuthorizedCreator(creatorId) {
  if (!allowedCreators.has(creatorId)) throw new Error("対象外のクリエイターIDです。");
  const { data, error } = await db.from("myfans_creators")
    .select("id,display_name,myfans_url,is_active")
    .eq("id", creatorId).maybeSingle();
  if (error) throw error;
  if (!data || !data.is_active || handleFromUrl(data.myfans_url) !== allowedCreators.get(creatorId)) {
    throw new Error(`creator ${creatorId} の公開対象ロスターを確認できません。`);
  }
  return data;
}

async function collectFiles(directory, folderRoot, output = []) {
  const entries = await readdir(directory, { withFileTypes: true }).catch((error) => {
    if (error?.code === "ENOENT") return [];
    throw error;
  });
  for (const entry of entries) {
    const path = resolve(directory, entry.name);
    if (entry.isDirectory()) await collectFiles(path, folderRoot, output);
    else if (entry.isFile()) {
      const relativePath = relative(folderRoot, path);
      if (relativePath.startsWith(`..${sep}`) || relativePath === "..") throw new Error("素材フォルダの外を参照しています。");
      output.push(path);
    }
  }
  return output;
}

async function listObjectKeys(folder, output = []) {
  const { data, error } = await db.storage.from(bucketName).list(folder, { limit: 1000, sortBy: { column: "name", order: "asc" } });
  if (error) throw error;
  for (const item of data ?? []) {
    const objectPath = `${folder}/${item.name}`;
    if (item.id) output.push(objectPath);
    else await listObjectKeys(objectPath, output);
  }
  return output;
}

async function runDeactivation() {
  const creator = await requireAuthorizedCreator(deactivateCreatorId);
  const { data: buckets, error: bucketError } = await db.storage.listBuckets();
  if (bucketError) throw bucketError;
  if (!buckets?.some((bucket) => bucket.name === bucketName)) {
    console.log(JSON.stringify({ mode: "deactivated", creator: creator.display_name, removedAssets: 0 }));
    return;
  }
  const keys = await listObjectKeys(allowedCreators.get(deactivateCreatorId));
  if (keys.length) {
    const { error: removeError } = await db.storage.from(bucketName).remove(keys);
    if (removeError) throw removeError;
  }
  console.log(JSON.stringify({ mode: "deactivated", creator: creator.display_name, removedAssets: keys.length }));
}

async function runIngest() {
  const creators = new Map();
  const targetCreatorIds = [...allowedCreators.keys()].filter((creatorId) => scopedCreatorId === null || creatorId === scopedCreatorId);
  for (const creatorId of targetCreatorIds) creators.set(creatorId, await requireAuthorizedCreator(creatorId));

  const assets = [];
  const invalidFiles = [];
  for (const [creatorId, creator] of creators) {
    const folder = resolve(root, String(creatorId));
    for (const filePath of await collectFiles(folder, folder)) {
      const originalName = filePath.split(/[\\/]/).at(-1) ?? "";
      if (selectedFileNames.size && !selectedFileNames.has(originalName)) continue;
      const extension = extname(filePath).toLowerCase();
      const mimeType = mimeByExtension.get(extension);
      if (!mimeType) { invalidFiles.push({ creatorId, reason: "unsupported_extension" }); continue; }
      const file = await readFile(filePath);
      if (file.byteLength > MAX_FILE_BYTES) { invalidFiles.push({ creatorId, reason: "file_too_large" }); continue; }
      const sha256 = createHash("sha256").update(file).digest("hex");
      const safeName = originalName.normalize("NFKC").replace(/[^\p{L}\p{N}._-]+/gu, "-").replace(/^-+|-+$/g, "").slice(-100) || `asset${extension}`;
      const assetKey = `${allowedCreators.get(creatorId)}/${sha256}/${safeName}`;
      assets.push({
        creator,
        creatorId,
        file,
        filePath,
        assetKey,
        sha256,
        mimeType,
        mediaType: mimeType.startsWith("video/") ? "video" : "image",
        altText: `${creator.display_name}の${mimeType.startsWith("video/") ? "動画" : "画像"}`,
        publicUrl: db.storage.from(bucketName).getPublicUrl(assetKey).data.publicUrl,
      });
    }
  }

  if (!apply) {
    console.log(JSON.stringify({
      mode: "dry-run", assetRoot: root, creatorIds: [...creators.keys()], filesFound: assets.length,
      files: assets.map(({ creatorId, filePath, assetKey, file, sha256, mimeType }) => ({ creatorId, fileName: filePath.split(/[\\/]/).at(-1), bytes: file.byteLength, sha256, mimeType, assetKey })),
      invalidFiles, pruneEnabled: !preserveExistingObjects, uploadsPerformed: 0,
    }));
    return;
  }

  const { data: buckets, error: bucketError } = await db.storage.listBuckets();
  if (bucketError) throw bucketError;
  const existingBucket = buckets?.find((bucket) => bucket.name === bucketName);
  if (existingBucket && !existingBucket.public) throw new Error(`${bucketName} バケットがprivateです。公開設定を確認してください。`);
  if (!existingBucket) {
    const { error } = await db.storage.createBucket(bucketName, {
      public: true,
      fileSizeLimit: MAX_FILE_BYTES,
      allowedMimeTypes: [...mimeByExtension.values()],
    });
    if (error && !error.message.toLowerCase().includes("already exists")) throw error;
  }

  let uploaded = 0;
  for (const asset of assets) {
    const { error: uploadError } = await db.storage.from(bucketName).upload(asset.assetKey, asset.file, {
      contentType: asset.mimeType,
      cacheControl: "60",
      upsert: true,
      metadata: {
        creator_id: String(asset.creatorId),
        alt_text: asset.altText,
        sha256: asset.sha256,
        public_url: asset.publicUrl,
        mime_type: asset.mimeType,
      },
    });
    if (uploadError) throw uploadError;
    uploaded += 1;
  }
  for (const [creatorId] of creators) {
    const handle = allowedCreators.get(creatorId);
    if (preserveExistingObjects) continue;
    const remote = await listObjectKeys(handle);
    const expected = new Set(assets.filter((asset) => asset.creatorId === creatorId).map((asset) => asset.assetKey));
    const removed = remote.filter((path) => !expected.has(path));
    if (removed.length) {
      const { error } = await db.storage.from(bucketName).remove(removed);
      if (error) throw error;
    }
  }
  console.log(JSON.stringify({ mode: "applied", allowedCreatorCount: creators.size, uploaded, invalidFiles }));
}

if (deactivateCreatorId !== null) await runDeactivation();
else await runIngest();
