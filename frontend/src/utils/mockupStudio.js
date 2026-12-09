import { downloadCatalogMedia, isCatalogSource, loadCatalogMedia, resolveCatalogMedia } from './catalogMedia';

export const modes = {
  mockup: { label: 'Mockup', ratio: '3:2', hint: 'A boxy olive canvas jacket with brass hardware and ribbed cuffs' },
  cad: { label: 'CAD', ratio: '3:2', hint: 'A technical flat of a raglan hoodie with a split kangaroo pocket' },
  fabric: { label: 'Fabric', ratio: '1:1', hint: 'Heavy brushed cotton fleece with a heathered charcoal face' },
  graphic: { label: 'Graphic', ratio: '1:1', hint: 'A two-color botanical artwork for a left-chest print' },
  campaign: { label: 'Campaign', ratio: '2:3', hint: 'A relaxed streetwear campaign in soft morning light' },
};

export const styles = ['E-commerce', 'Luxury', 'Modern magazine', 'Black and white', '35mm street', 'Polaroid', 'iPhone', 'Sportswear', 'Classic', 'Jewelry', 'Bag', 'Indie Sleaze', 'Surrealist'];
export const graphicStyles = ['None', 'Hand-drawn', 'Vector', 'Graffiti', 'Typographic', 'Painterly', 'Photographic', 'Halftone', '3D'];
export const logoStyles = ['None', 'Wordmark', 'Emblem', 'Monogram', 'Minimal'];

export const newDraft = (mode) => ({
  projectId: null, revisionId: null, prompt: '', refs: [], specs: [], layers: [], strokes: [],
  settings: { quality: 'fast', size: '1K', ratio: modes[mode].ratio, count: 1, background: 'White',
    style: mode === 'campaign' ? 'E-commerce' : 'None', type: 'Placed', color: '', view: 'Front', model: 'Ghost mannequin', placement: '' },
});

export const newStudio = () => ({ mode: 'mockup', projects: [], assets: [], drafts: {} });

const openDatabase = () => new Promise((resolve, reject) => {
  const request = indexedDB.open('sayrab-mockup-studio', 1);
  request.onupgradeneeded = () => request.result.createObjectStore('studios');
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});

export async function readStudio(owner) {
  const db = await openDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const request = db.transaction('studios').objectStore('studios').get(owner);
      request.onsuccess = () => resolve(request.result || newStudio());
      request.onerror = () => reject(request.error);
    });
  } finally {
    db.close();
  }
}

function mergeList(saved, previous, next, mergeItem = (_, __, item) => item) {
  const previousById = new Map(previous.map((item) => [item.id, item]));
  const merged = new Map(saved.map((item) => [item.id, item]));
  for (const item of next) {
    const before = previousById.get(item.id);
    if (item !== before) merged.set(item.id, mergeItem(merged.get(item.id), before, item));
  }
  return [...merged.values()];
}

export async function saveStudio(owner, studio, previous) {
  const db = await openDatabase();
  try {
    await new Promise((resolve, reject) => {
      const transaction = db.transaction('studios', 'readwrite');
      const store = transaction.objectStore('studios');
      const current = store.get(owner);
      current.onsuccess = () => {
        const saved = current.result || previous;
        const changedDrafts = Object.fromEntries(Object.entries(studio.drafts).filter(([mode, draft]) => draft !== previous.drafts[mode]));
        store.put({
          ...studio,
          drafts: { ...saved.drafts, ...changedDrafts },
          assets: mergeList(saved.assets, previous.assets, studio.assets),
          projects: mergeList(saved.projects, previous.projects, studio.projects, (persisted, before, next) => {
            if (!persisted || !before) return next;
            const revisions = mergeList(persisted.revisions, before.revisions, next.revisions, (entry, old, incoming) => {
              if (!entry || !old) return incoming;
              return { ...entry, ...Object.fromEntries(Object.entries(incoming).filter(([key, value]) => value !== old[key])) };
            });
            return { ...next, revisions };
          }),
        }, owner);
      };
      transaction.oncomplete = resolve;
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    db.close();
  }
}

function loadImageUrl(src, cors = false) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    if (cors) image.crossOrigin = 'anonymous';
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Could not open this image.'));
    image.src = src;
  });
}

export async function loadImage(src) {
  if (isCatalogSource(src)) {
    const images = await loadCatalogMedia();
    const delivery = resolveCatalogMedia(src, { images });
    if (delivery !== src) {
      try { return await loadImageUrl(delivery, true); }
      catch { /* Fall back to the bundled catalog on CDN or CORS errors. */ }
    }
  }
  return loadImageUrl(src);
}

export function makeCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  return canvas;
}

export async function readUpload(file) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 12 * 1024 * 1024) {
    throw new Error('Choose a PNG, JPEG or WebP image up to 12 MB.');
  }
  const url = URL.createObjectURL(file);
  try {
    const image = await loadImage(url);
    const scale = Math.min(1, 2048 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = makeCanvas(image.naturalWidth * scale, image.naturalHeight * scale);
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/webp', 0.93);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function compactImage(src, maxSize = 1200) {
  const image = await loadImage(src);
  const scale = Math.min(1, maxSize / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = makeCanvas(image.naturalWidth * scale, image.naturalHeight * scale);
  canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
  const result = canvas.toDataURL('image/webp', 0.85);
  return result;
}

export function paintStrokes(ctx, strokes, width, height) {
  const lineGuides = strokes.filter(({ kind, points }) => kind === 'line' && points.length);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const { kind, points, size } of [...strokes.filter(({ kind }) => kind !== 'line'), ...lineGuides]) {
    if (!points.length) continue;
    ctx.globalCompositeOperation = kind === 'erase' ? 'destination-out' : 'source-over';
    ctx.strokeStyle = kind === 'line' ? '#2563eb' : '#53a92c';
    ctx.lineWidth = size * Math.min(width, height);
    const [start, ...rest] = points;
    ctx.beginPath();
    ctx.moveTo(start.x * width, start.y * height);
    for (const point of rest) ctx.lineTo(point.x * width, point.y * height);
    if (!rest.length) ctx.lineTo(start.x * width + 0.1, start.y * height);
    ctx.stroke();
  }
  ctx.globalCompositeOperation = 'source-over';
  const radius = Math.max(9, Math.min(width, height) * 0.025);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 ${Math.round(radius * 1.2)}px sans-serif`;
  lineGuides.forEach(({ points: [start] }, index) => {
    const x = Math.max(radius, Math.min(width - radius, start.x * width));
    const y = Math.max(radius, Math.min(height - radius, start.y * height));
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fillStyle = '#1d4ed8';
    ctx.fill();
    ctx.fillStyle = 'white';
    ctx.fillText(String(index + 1), x, y);
  });
}

export async function compositeImage(src, { layers = [], strokes = [] } = {}) {
  const image = await loadImage(src);
  const canvas = makeCanvas(image.naturalWidth, image.naturalHeight);
  const { width, height } = canvas;
  const context = canvas.getContext('2d');
  context.drawImage(image, 0, 0);
  for (const layer of layers.filter(({ hidden }) => !hidden)) {
    const artwork = await loadImage(layer.image);
    const w = layer.width * width;
    const h = w * artwork.naturalHeight / artwork.naturalWidth;
    context.save();
    context.translate(layer.x * width, layer.y * height);
    context.rotate(layer.rotation * Math.PI / 180);
    context.drawImage(artwork, -w / 2, -h / 2, w, h);
    context.restore();
  }
  if (strokes.length) {
    const marks = makeCanvas(width, height);
    paintStrokes(marks.getContext('2d'), strokes, width, height);
    context.drawImage(marks, 0, 0);
  }
  return canvas.toDataURL('image/png');
}

export async function imageMarkup(src, strokes) {
  const image = await loadImage(src);
  const canvas = makeCanvas(image.naturalWidth, image.naturalHeight);
  paintStrokes(canvas.getContext('2d'), strokes, canvas.width, canvas.height);
  return canvas.toDataURL('image/png');
}

export async function removeWhiteBackground(src) {
  const image = await loadImage(src);
  const canvas = makeCanvas(image.naturalWidth, image.naturalHeight);
  const { width, height } = canvas;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(image, 0, 0);
  const pixels = ctx.getImageData(0, 0, width, height);
  const visited = new Uint8Array(width * height);
  const queue = new Uint32Array(width * height);
  let end = 0;
  const mark = (index) => {
    if (visited[index]) return;
    visited[index] = 1;
    const offset = index * 4;
    if (pixels.data[offset + 3] === 0 || (pixels.data[offset] > 235 && pixels.data[offset + 1] > 235 && pixels.data[offset + 2] > 235)) queue[end++] = index;
  };
  for (let x = 0; x < width; x += 1) { mark(x); mark((height - 1) * width + x); }
  for (let y = 0; y < height; y += 1) { mark(y * width); mark(y * width + width - 1); }
  for (let i = 0; i < end; i += 1) {
    const index = queue[i];
    pixels.data[index * 4 + 3] = 0;
    const x = index % width;
    if (x > 0) mark(index - 1);
    if (x < width - 1) mark(index + 1);
    if (index >= width) mark(index - width);
    if (index < width * (height - 1)) mark(index + width);
  }
  if (!end) throw new Error('No white background was found along the image edges.');
  ctx.putImageData(pixels, 0, 0);
  return canvas.toDataURL('image/png');
}

export async function splitImage(src, columns = 2, rows = 1) {
  const image = await loadImage(src);
  const w = Math.floor(image.naturalWidth / columns);
  const h = Math.floor(image.naturalHeight / rows);
  return Array.from({ length: columns * rows }, (_, index) => {
    const canvas = makeCanvas(w, h);
    canvas.getContext('2d').drawImage(image, index % columns * w, Math.floor(index / columns) * h, w, h, 0, 0, w, h);
    return canvas.toDataURL('image/webp', 0.9);
  });
}

export async function combineMockupViews(front, back) {
  const images = await Promise.all([loadImage(front), loadImage(back)]);
  const width = Math.min(1200, Math.max(...images.map((image) => image.naturalWidth)));
  const height = Math.min(1200, Math.max(...images.map((image) => image.naturalHeight)));
  const canvas = makeCanvas(width * 2, height);
  const context = canvas.getContext('2d');
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  images.forEach((image, index) => {
    const scale = Math.min(width / image.naturalWidth, height / image.naturalHeight);
    const w = image.naturalWidth * scale;
    const h = image.naturalHeight * scale;
    context.drawImage(image, index * width + (width - w) / 2, (height - h) / 2, w, h);
  });
  return canvas.toDataURL('image/webp', 0.94);
}

export function downloadImage(src, name) {
  const type = /^data:image\/(\w+)/.exec(src)?.[1] || /\.(png|jpe?g|webp)(?:[?#]|$)/i.exec(src)?.[1] || 'webp';
  const filename = `${name.replace(/[^\w-]+/g, '-').replace(/^-|-$/g, '') || 'sayrab-design'}.${type}`;
  if (isCatalogSource(src)) return downloadCatalogMedia(src, filename);
  const link = document.createElement('a');
  link.href = src;
  link.download = filename;
  link.click();
}

export async function downloadTurntable(frames, name) {
  const format = ['video/webm;codecs=vp9', 'video/webm'].find((type) => window.MediaRecorder?.isTypeSupported(type));
  if (!format || !HTMLCanvasElement.prototype.captureStream) throw new Error('Video export is not available in this browser. You can still download individual angles.');
  const images = await Promise.all(frames.map(loadImage));
  const canvas = makeCanvas(images[0].naturalWidth, images[0].naturalHeight);
  const stream = canvas.captureStream(24);
  const context = canvas.getContext('2d');
  const recorder = new MediaRecorder(stream, { mimeType: format });
  const chunks = [];
  recorder.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data); };
  const recording = new Promise((resolve, reject) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: 'video/webm' }));
    recorder.onerror = () => reject(new Error('Could not export the turntable video.'));
  });
  try {
    recorder.start();
    for (const image of [...images, ...images]) {
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      await new Promise((resolve) => setTimeout(resolve, 135));
    }
    recorder.stop();
    const url = URL.createObjectURL(await recording);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${name.replace(/[^\w-]+/g, '-') || 'sayrab'}-turntable.webm`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
  } finally { stream.getTracks().forEach((track) => track.stop()); }
}
