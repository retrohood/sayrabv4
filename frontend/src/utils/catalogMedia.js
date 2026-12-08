import api from '../api/client';

const listeners = new Set();
let index = null;
let pending = null;

export const isCatalogSource = (source) => typeof source === 'string' && source.startsWith('/labwearos/');
export const catalogMediaSnapshot = () => index;

export function subscribeToCatalogMedia(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function validDelivery(value) {
  if (typeof value !== 'string') return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.hostname === 'res.cloudinary.com'
      && !url.username && !url.password && !url.port && /^\/[^/]+\/image\/upload\//.test(url.pathname);
  } catch { return false; }
}

export function loadCatalogMedia() {
  if (index) return Promise.resolve(index);
  if (!pending) {
    pending = api.get('/catalog-media', { timeout: 3500 })
      .then(({ data }) => Object.fromEntries(Object.entries(data?.images || {})
        .filter(([source, delivery]) => isCatalogSource(source) && validDelivery(delivery))))
      .catch(() => ({}))
      .then((images) => {
        index = images;
        pending = null;
        listeners.forEach((listener) => listener());
        return images;
      });
  }
  return pending;
}

export function resolveCatalogMedia(source, { thumbnail = false, images = index } = {}) {
  const delivery = isCatalogSource(source) ? images?.[source] : null;
  if (!delivery) return source;
  if (!thumbnail || /\.svg$/i.test(source)) return delivery;
  const url = new URL(delivery);
  url.pathname = url.pathname.replace(/^(\/[^/]+\/image\/upload\/)/, '$1c_limit,w_400,f_auto,q_auto/');
  return url.href;
}

function clickDownload(url, name) {
  const link = document.createElement('a');
  link.href = url;
  link.download = typeof name === 'string' ? name : '';
  link.click();
}

export async function downloadCatalogMedia(source, name) {
  const images = await loadCatalogMedia();
  const delivery = resolveCatalogMedia(source, { images });
  if (delivery !== source) {
    try {
      const response = await fetch(delivery, { credentials: 'omit', signal: AbortSignal.timeout(15000) });
      if (response.ok) {
        const objectUrl = URL.createObjectURL(await response.blob());
        clickDownload(objectUrl, name);
        setTimeout(() => URL.revokeObjectURL(objectUrl), 30_000);
        return;
      }
    } catch { /* The bundled copy remains available in standard builds. */ }
  }
  clickDownload(source, name);
}
