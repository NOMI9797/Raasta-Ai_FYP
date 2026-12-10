/**
 * Copies everything in local storage (STORAGE_LOCAL_DIR, default ./.storage) to the S3 / R2 bucket in
 * the S3_* settings: recordings, resumes and saved emails, keeping each file's key and content type.
 * Files already in the bucket with the same size are skipped, so it is safe to run again. Nothing local
 * is deleted. Run it once when switching STORAGE_DRIVER from local to s3 (docs/ai-hiring/15).
 *
 *   npm run storage:copy            # copy
 *   npm run storage:copy -- --dry   # only list what would be copied
 */
import "../libs/load-env";
import fs from "fs";
import path from "path";

const dry = process.argv.includes("--dry");
const root = path.resolve(process.env.STORAGE_LOCAL_DIR || "./.storage");
const META = ".meta.json";

function localFiles(dir, base = dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) localFiles(full, base, out);
    else if (!entry.name.endsWith(META)) out.push(path.relative(base, full).split(path.sep).join("/"));
  }
  return out;
}

function contentType(file) {
  try {
    return JSON.parse(fs.readFileSync(file + META, "utf8")).contentType || "application/octet-stream";
  } catch {
    return "application/octet-stream";
  }
}

async function main() {
  for (const name of ["S3_BUCKET", "S3_ACCESS_KEY_ID", "S3_SECRET_ACCESS_KEY"]) {
    if (!String(process.env[name] || "").trim()) throw new Error(`${name} is not set in .env.local`);
  }
  const { S3Client, PutObjectCommand, HeadObjectCommand } = await import("@aws-sdk/client-s3");
  const endpoint = process.env.S3_ENDPOINT || undefined;
  const client = new S3Client({
    region: process.env.S3_REGION || "auto",
    endpoint,
    forcePathStyle: Boolean(endpoint),
    credentials: { accessKeyId: process.env.S3_ACCESS_KEY_ID, secretAccessKey: process.env.S3_SECRET_ACCESS_KEY },
  });
  const Bucket = process.env.S3_BUCKET;
  const keys = localFiles(root);
  let copied = 0;
  let skipped = 0;
  let bytes = 0;
  for (const key of keys) {
    const file = path.join(root, key);
    const size = fs.statSync(file).size;
    const there = await client.send(new HeadObjectCommand({ Bucket, Key: key })).catch(() => null);
    if (there && Number(there.ContentLength) === size) {
      skipped += 1;
      continue;
    }
    if (!dry) await client.send(new PutObjectCommand({ Bucket, Key: key, Body: fs.readFileSync(file), ContentType: contentType(file) }));
    copied += 1;
    bytes += size;
  }
  console.log(`${dry ? "Would copy" : "Copied"} ${copied} files (${(bytes / 1048576).toFixed(1)} MB) from ${root} to bucket ${Bucket}; ${skipped} already there.`);
}

main().then(() => process.exit(0), (error) => {
  console.error(`storage:copy failed: ${error.message}`);
  process.exit(1);
});
