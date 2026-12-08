import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import CatalogMedia from '../models/CatalogMedia.js';
import CatalogMetadata from '../models/CatalogMetadata.js';
import { catalogCloudinaryConfig, isCatalogDeliveryUrl } from '../services/cloudinaryCatalog.js';

const root = fileURLToPath(new URL('../../', import.meta.url));
const dataDir = join(root, 'frontend', 'src', 'data');
const readCatalog = async (name) => JSON.parse(await readFile(join(dataDir, `labwearos-${name}.json`), 'utf8'));

async function readSnapshot() {
  const [imported, library, materials, constructionModule, details, fabricOptions, materialCompatibility] = await Promise.all([
    readCatalog('import'), readCatalog('library'), readCatalog('materials'),
    readFile(join(dataDir, 'labwearos-construction.js'), 'utf8'),
    readCatalog('details'), readCatalog('fabric-options'), readCatalog('material-compatibility'),
  ]);
  const { styles, exampleProducts } = imported;
  const { categories } = library;
  const { fabrics, trims, packaging, explicitProductUses } = materials;
  const construction = JSON.parse(constructionModule.trim().replace(/^export default\s+/, '').replace(/;$/, ''));
  const snapshot = {
    catalog: { styles: styles.map(({ name, category, image }) => ({ name, category, image })), exampleProducts },
    libraryIndex: { categories },
    materials: { fabrics, trims, packaging, explicitProductUses: explicitProductUses.map(({ assetId, use }) => ({ assetId, use })) },
    construction,
    catalogDetails: details.map(({ sourceUrl: _sourceUrl, ...detail }) => detail),
    fabricOptions,
    materialCompatibility,
  };
  const serialized = JSON.stringify(snapshot);
  if (!styles.length || !fabrics.length || !construction.length || !details.length) throw new Error('The exported catalog is incomplete.');
  if (Buffer.byteLength(serialized) > 2_000_000 || /https?:\/\/|mongodb(?:\+srv)?:\/\/|cloudinary:\/\/|[\w.%+-]+@[\w.-]+\.[a-z]{2,}/i.test(serialized)) {
    throw new Error('Catalog metadata must contain only the public catalog fields and local media references.');
  }
  return {
    snapshot,
    paths: new Set(Array.from(serialized.matchAll(/"(\/labwearos\/[^"]+)"/g), ([, path]) => path)),
  };
}

async function main() {
  const args = process.argv.slice(2);
  if (args.length && (args.length !== 1 || args[0] !== '--apply')) throw new Error('Use --apply to publish. The default is a dry run.');
  const { snapshot, paths } = await readSnapshot();
  console.log(JSON.stringify({ styles: snapshot.catalog.styles.length, details: snapshot.catalogDetails.length, imageReferences: paths.size }));
  if (!args.length) return;

  dotenv.config({ path: join(root, 'backend', '.env'), override: false, quiet: true });
  const uri = process.env.MONGODB_URI || process.env.MONGO_URI;
  if (!uri) throw new Error('Set MONGODB_URI in the backend environment.');
  const { cloudName } = catalogCloudinaryConfig(process.env, { requireCredentials: false });
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 8000, autoIndex: false, autoCreate: false });
  try {
    const assets = await CatalogMedia.find({ cloudName }, 'sourcePath secureUrl -_id').lean();
    const available = new Set(assets.filter(({ secureUrl }) => isCatalogDeliveryUrl(secureUrl, cloudName)).map(({ sourcePath }) => sourcePath));
    const missing = [...paths].filter((path) => !available.has(path));
    if (missing.length) throw new Error(`Missing delivery URLs for ${missing.length} catalog image references.`);
    await CatalogMetadata.updateOne({ _id: cloudName }, { $set: { data: snapshot } }, { upsert: true });
    console.log(`Published the catalog metadata for ${paths.size} verified image references.`);
  } finally {
    await mongoose.disconnect();
  }
}

try {
  await main();
} catch (error) {
  const actionable = /^(Catalog metadata|The exported|Missing delivery|Set |Use --)/.test(error.message);
  console.error(actionable ? error.message : `Catalog metadata publication failed (${error.name}).`);
  process.exitCode = 1;
}
