import { createHash } from 'node:crypto';

const safeCloudName = /^[a-z\d_-]+$/i;
const safePrefix = /^[a-z\d_-]+(?:\/[a-z\d_-]+)*$/i;

export function catalogCloudinaryConfig(env = process.env, { requireCredentials = true } = {}) {
  const cloudName = (env.CLOUDINARY_CLOUD_NAME || '').trim();
  const apiKey = (env.CLOUDINARY_API_KEY || '').trim();
  const apiSecret = (env.CLOUDINARY_API_SECRET || '').trim();
  const prefix = (env.CLOUDINARY_CATALOG_PREFIX || 'sayrab/catalog').trim();
  if (!safeCloudName.test(cloudName)) throw new Error('Set a valid CLOUDINARY_CLOUD_NAME in the backend environment.');
  if (requireCredentials && (!apiKey || !apiSecret)) throw new Error('Set CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET in the backend environment.');
  if (!safePrefix.test(prefix) || prefix.length > 80) throw new Error('CLOUDINARY_CATALOG_PREFIX must be a short Cloudinary folder path.');
  return { cloudName, apiKey, apiSecret, prefix };
}

const hash = (value) => createHash('sha256').update(value).digest('hex');

export function catalogPublicId(prefix, sourcePath, sha256) {
  const parts = sourcePath.replace(/^\/labwearos\//, '').replace(/\.[^.]*$/, '').split('/');
  const normalized = parts.map((segment) => segment.toLowerCase().replace(/[^a-z\d_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 65) || 'asset');
  return `${prefix}/${normalized.join('-').slice(0, 100)}-${hash(sourcePath).slice(0, 12)}-${sha256.slice(0, 20)}`;
}

export function isCatalogDeliveryUrl(value, cloudName) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.hostname === 'res.cloudinary.com'
      && !url.username && !url.password && !url.port
      && url.pathname.startsWith(`/${cloudName}/image/upload/`);
  } catch { return false; }
}

export async function uploadCatalogImage(config, asset, data, request = fetch) {
  const publicId = catalogPublicId(config.prefix, asset.sourcePath, asset.sha256);
  const params = { overwrite: 'false', public_id: publicId, timestamp: String(Math.floor(Date.now() / 1000)), type: 'upload' };
  const signature = hash(Object.keys(params).sort().map((key) => `${key}=${params[key]}`).join('&') + config.apiSecret);
  const form = new FormData();
  for (const [key, value] of Object.entries(params)) form.set(key, value);
  form.set('api_key', config.apiKey);
  form.set('signature', signature);
  form.set('file', new Blob([data], { type: asset.contentType }), asset.sourcePath.split('/').at(-1));

  const response = await request(`https://api.cloudinary.com/v1_1/${config.cloudName}/image/upload`, {
    method: 'POST', body: form, signal: AbortSignal.timeout(120_000),
  });
  if (!response.ok) throw new Error(`Cloudinary upload returned HTTP ${response.status}`);
  const result = await response.json();
  if (result.public_id !== publicId || !isCatalogDeliveryUrl(result.secure_url, config.cloudName)) {
    throw new Error('Cloudinary returned an unexpected asset identity or delivery URL');
  }
  return {
    cloudName: config.cloudName, publicId, secureUrl: result.secure_url, assetId: result.asset_id,
    version: result.version, width: result.width, height: result.height,
  };
}
