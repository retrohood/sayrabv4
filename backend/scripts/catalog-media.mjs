import { createHash } from 'node:crypto';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { extname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import CatalogMedia from '../models/CatalogMedia.js';
import { catalogCloudinaryConfig, catalogPublicId, isCatalogDeliveryUrl, uploadCatalogImage } from '../services/cloudinaryCatalog.js';

const root = fileURLToPath(new URL('../../', import.meta.url));
const publicDir = join(root, 'frontend', 'public');
const catalogDir = join(publicDir, 'labwearos');
const imageTypes = Object.freeze({ '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.gif': 'image/gif', '.avif': 'image/avif' });
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');

async function* filesUnder(directory) {
  for (const entry of (await readdir(directory, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) yield* filesUnder(path);
    if (entry.isFile()) yield path;
  }
}

async function buildInventory() {
  const files = [];
  const groups = {};
  for await (const path of filesUnder(catalogDir)) {
    const contentType = imageTypes[extname(path).toLowerCase()];
    if (!contentType) continue;
    const sourcePath = `/${relative(publicDir, path).split(sep).join('/')}`;
    const data = await readFile(path);
    const group = sourcePath.split('/').slice(2, sourcePath.startsWith('/labwearos/library/') ? 4 : 3).join('/');
    groups[group] = (groups[group] || 0) + 1;
    files.push({ path, sourcePath, contentType, bytes: data.byteLength, sha256: hash(data) });
  }
  const paths = new Set(files.map((file) => file.sourcePath));
  const referenced = new Set();
  for await (const path of filesUnder(join(root, 'frontend', 'src'))) {
    if (!['.json', '.js', '.jsx', '.mjs'].includes(extname(path).toLowerCase())) continue;
    const content = await readFile(path, 'utf8');
    for (const match of content.matchAll(/["'`](\/labwearos\/[^"'`]+?\.(?:png|jpe?g|svg|webp|gif|avif))["'`]/gi)) {
      if (!match[1].includes('${')) referenced.add(match[1]);
    }
  }
  return {
    files,
    summary: {
      images: files.length,
      bytes: files.reduce((total, file) => total + file.bytes, 0),
      referencedImages: referenced.size,
      missingReferences: [...referenced].filter((path) => !paths.has(path)).sort(),
      groups,
    },
  };
}

function readOptions(args) {
  let mode = 'dry-run';
  let limit;
  let manifest;
  let concurrency = 1;
  for (const arg of args) {
    if (['--apply', '--verify'].includes(arg) && mode === 'dry-run') mode = arg.slice(2);
    else if (arg.startsWith('--limit=') && /^\d+$/.test(arg.slice(8))) limit = Number(arg.slice(8));
    else if (arg.startsWith('--concurrency=') && /^[1-6]$/.test(arg.slice(14))) concurrency = Number(arg.slice(14));
    else if (arg.startsWith('--manifest=') && arg.length > 11) manifest = arg.slice(11);
    else throw new Error('Use --apply, --verify, --limit=<positive number>, --concurrency=<1–6>, or --manifest=<output path>. Default is dry-run.');
  }
  if (limit !== undefined && (mode === 'verify' || !Number.isSafeInteger(limit) || limit < 1)) throw new Error('--limit requires a positive integer in dry-run or apply mode.');
  return { mode, limit, manifest, concurrency };
}

function matchesAsset(row, file, config) {
  return row && row.sha256 === file.sha256 && row.cloudName === config.cloudName
    && row.publicId === catalogPublicId(config.prefix, file.sourcePath, file.sha256)
    && isCatalogDeliveryUrl(row.secureUrl, config.cloudName);
}

async function updateCatalog(file, previous, config) {
  if (matchesAsset(previous, file, config)) return 'reused';
  const { path, ...asset } = file;
  const data = await readFile(path);
  if (hash(data) !== file.sha256) throw new Error('File changed after inventory. Rerun the importer.');
  const remote = await uploadCatalogImage(config, asset, data);
  const values = { ...asset, ...remote };
  if (previous) {
    const written = await CatalogMedia.updateOne({ _id: previous._id, cloudName: previous.cloudName, sha256: previous.sha256, publicId: previous.publicId }, { $set: values });
    if (written.matchedCount) return 'registered';
  } else {
    try { await CatalogMedia.create(values); return 'registered'; }
    catch (error) { if (error.code !== 11000) throw error; }
  }
  const current = await CatalogMedia.findOne({ sourcePath: file.sourcePath }).lean();
  if (matchesAsset(current, file, config)) return 'reused';
  throw new Error('Another import changed this catalog path. Rerun against the current inventory.');
}

async function verifyCatalog(files, rows, config) {
  const missing = files.filter((file) => !matchesAsset(rows.get(file.sourcePath), file, config)).map(({ sourcePath }) => sourcePath);
  const candidates = files.filter((file) => matchesAsset(rows.get(file.sourcePath), file, config));
  const unreachable = [];
  for (let index = 0; index < candidates.length; index += 8) {
    await Promise.all(candidates.slice(index, index + 8).map(async ({ sourcePath }) => {
      try {
        const response = await fetch(rows.get(sourcePath).secureUrl, { method: 'HEAD', signal: AbortSignal.timeout(12_000) });
        if (!response.ok || !response.headers.get('content-type')?.startsWith('image/')) unreachable.push({ sourcePath, status: response.status });
      } catch { unreachable.push({ sourcePath, status: 'unreachable' }); }
    }));
  }
  console.log(JSON.stringify({ verified: candidates.length - unreachable.length, missing, unreachable }, null, 2));
  if (missing.length || unreachable.length) process.exitCode = 1;
}

async function main() {
  const { mode, limit, manifest, concurrency } = readOptions(process.argv.slice(2));
  const { files, summary } = await buildInventory();
  console.log(JSON.stringify({ mode, ...summary }, null, 2));
  if (manifest) await writeFile(manifest, JSON.stringify({ ...summary, assets: files.map(({ path: _path, ...asset }) => asset) }, null, 2) + '\n', { flag: 'wx' });
  if (summary.missingReferences.length || !files.length) {
    process.exitCode = 1;
    return;
  }
  if (mode === 'dry-run') return;

  dotenv.config({ path: join(root, 'backend', '.env'), override: false, quiet: true });
  const uri = process.env.MONGODB_URI || process.env.MONGO_URI;
  if (!uri) throw new Error('Set MONGODB_URI in the backend environment.');
  const config = catalogCloudinaryConfig(process.env, { requireCredentials: mode === 'apply' });
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 8000, autoIndex: mode === 'apply', autoCreate: mode === 'apply' });
  try {
    if (mode === 'apply') await CatalogMedia.init();
    const rows = new Map((await CatalogMedia.find().lean()).map((row) => [row.sourcePath, row]));
    if (mode === 'verify') return await verifyCatalog(files, rows, config);
    const result = { registered: 0, reused: 0, failed: 0 };
    const selected = limit ? files.slice(0, limit) : files;
    let progressAt = 50;
    for (let offset = 0; offset < selected.length; offset += concurrency) {
      const batch = selected.slice(offset, offset + concurrency);
      const outcomes = await Promise.allSettled(batch.map((file) => updateCatalog(file, rows.get(file.sourcePath), config)));
      let blocked = false;
      for (const [index, outcome] of outcomes.entries()) {
        if (outcome.status === 'fulfilled') result[outcome.value] += 1;
        else {
          result.failed += 1;
          console.error(`${batch[index].sourcePath}: ${outcome.reason.message}`);
          if (/HTTP (400|401|403|420|429)/.test(outcome.reason.message)) blocked = true;
        }
      }
      const processed = offset + batch.length;
      if (processed >= progressAt && processed < selected.length) {
        console.log(`Processed ${processed}/${selected.length} images (${result.registered} uploaded, ${result.reused} reused, ${result.failed} failed).`);
        progressAt = processed + 50;
      }
      if (blocked) break;
    }
    console.log(JSON.stringify(result, null, 2));
    if (result.failed) process.exitCode = 1;
  } finally { await mongoose.disconnect(); }
}

try { await main(); }
catch (error) {
  const safe = /^(Set (?:a valid )?CLOUDINARY|Set MONGODB_URI|CLOUDINARY_CATALOG_PREFIX|Use --|--limit)/.test(error.message);
  console.error(safe ? error.message : `Catalog media operation failed (${error.name}). Check the backend environment and connection.`);
  process.exitCode = 1;
}
