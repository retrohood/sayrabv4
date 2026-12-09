import express from 'express';
import mongoose from 'mongoose';
import { randomBytes } from 'node:crypto';
import { authorize, protect } from '../middleware/auth.js';
import { MANAGER_ROLES } from '../constants/index.js';
import MockupShare from '../models/MockupShare.js';
import { DEMO_USER_ID } from '../utils/demoAuth.js';
import { azureFluxSizes, getAzureFluxConfig, renderAzureFlux } from '../services/azureFluxImageService.js';
import { getOpenAiStudioConfig, openAiStudioOptions, readOpenAiImageSettings, renderOpenAiStudioImages } from '../services/openAiStudioImageService.js';
import { getStudioRevision, listStudioRevisions, saveStudioRevision } from '../controllers/studioRevisionController.js';

const router = express.Router();
const requireStudioFundraiser = authorize(...MANAGER_ROLES);
router.get('/revisions', protect, requireStudioFundraiser, listStudioRevisions);
router.get('/projects/:projectId/revisions/:revisionId', protect, requireStudioFundraiser, getStudioRevision);
router.put('/projects/:projectId/revisions/:revisionId', protect, requireStudioFundraiser, saveStudioRevision);
const inFlight = new Set();
const lastRequest = new Map();
const demoShares = new Map();
const ratios = new Set(['1:1', '2:3', '3:2', '4:3', '16:9']);
const sizes = new Set(['1K', '2K', '4K']);
const layouts = {
  mockup: 'Photorealistic studio garment mockup on a ghost mannequin. Compose one unobstructed front view on the left and one matching back view on the right. Keep identical garment dimensions, color, graphics, seams and fabric between views. No labels, text or props unless part of the garment.',
  cad: 'Precise clean technical fashion flat of the garment, front on the left and back on the right. White page, black vector-like construction lines, garment details and seam lines. No labels or dimensions unless requested.',
  fabric: 'Create a straight-on, edge-to-edge, square textile swatch under diffuse light. Show the weave, pattern, finish and colors as specified. No borders or lettering.',
  graphic: 'Create a single print-ready garment artwork, with clean edges and a neutral plain background. For an all-over graphic, the square tile must repeat seamlessly across both axes.',
  campaign: 'Make one fashion campaign photograph using the exact referenced garment design. Preserve garment identity, color, trims, prints and construction. Apply the requested art direction, model, framing and scene. For e-commerce prioritize garment legibility and neutral studio light.',
};
const operations = {
  generate: '',
  edit: 'The first image is the source. Make the requested change to it, retaining the composition and all unrelated details. If a marked guide is supplied, apply the request in the marked region and omit all guide marks from the output.',
  blend: 'The first image contains a manually positioned artwork overlay. Integrate the overlay into the textile naturally, preserving its location, shape, scale, and the source garment.',
  spin: 'Return exactly eight equal-sized, edge-to-edge cells in one 4-column by 2-row contact sheet with no gutters, borders or labels. Show the same garment from angles 0, 45, 90, 135, 180, 225, 270 and 315 degrees, in row-major order. Keep the garment centered, fully visible and equally sized in each cell. Plain white background.',
  upscale: 'Re-render the exact supplied composition at the requested higher resolution, preserving garment shape, fabric, branding, crop and colors. Use the input as the source of truth.',
};

const geminiKey = () => (process.env.MOCKUP_GEMINI_API_KEY || process.env.GEMINI_API_KEY || '').trim();

function studioImageProvider() {
  const selected = process.env.MOCKUP_IMAGE_PROVIDER?.trim().toLowerCase();
  const openai = getOpenAiStudioConfig();
  if (selected === 'openai' || (!selected && openai.apiKey)) {
    const imageOptions = openAiStudioOptions(openai.model);
    return { provider: 'openai', configured: openai.configured, sizes: imageOptions.sizes, imageOptions, openai };
  }
  if (selected === 'azure-flux' || (!selected && process.env.MOCKUP_AZURE_FLUX_API_KEY?.trim())) {
    const azure = getAzureFluxConfig();
    return { provider: 'azure-flux', configured: Boolean(azure), sizes: azureFluxSizes, azure };
  }
  return { provider: 'gemini', configured: Boolean(geminiKey()), sizes: [...sizes] };
}

function imagePart(value) {
  const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(value || '');
  if (!match || match[2].length > 2_500_000) throw new Error('Each reference must be a PNG, JPEG or WebP image within the upload limit.');
  const bytes = Buffer.from(match[2], 'base64');
  const isJpeg = bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8;
  const isPng = bytes.length > 8 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  const isWebp = bytes.length > 12 && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP';
  const recognized = { 'image/jpeg': isJpeg, 'image/png': isPng, 'image/webp': isWebp };
  if (!recognized[match[1]]) throw new Error('A reference did not match its declared image format.');
  return { inlineData: { mimeType: match[1], data: match[2] } };
}

async function renderGemini({ parts, ratio, size, quality }) {
  const model = process.env.MOCKUP_GEMINI_MODEL || 'gemini-3.1-flash-image';
  const detailedModel = process.env.MOCKUP_GEMINI_DETAIL_MODEL || model;
  const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(quality === 'detail' ? detailedModel : model)}:generateContent`, {
    method: 'POST',
    signal: AbortSignal.timeout(150_000),
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': geminiKey() },
    body: JSON.stringify({
      contents: [{ role: 'user', parts }],
      generationConfig: { responseModalities: ['IMAGE'], imageConfig: { aspectRatio: ratio, imageSize: size } },
    }),
  });
  if (!response.ok) {
    const failure = await response.json().catch(() => null);
    const reasons = Array.isArray(failure?.error?.details) ? failure.error.details.map(({ reason }) => reason) : [];
    console.warn('Mockup image provider returned HTTP', response.status, reasons.join(', '));
    if (reasons.includes('API_KEY_INVALID') || response.status === 401 || response.status === 403) {
      throw new Error('The image provider rejected Sayrab’s credentials. Ask a studio administrator to check the image API key.');
    }
    if (response.status === 404) throw new Error('The configured image model is unavailable. Ask a studio administrator to check the model setting.');
    if (response.status === 429) throw new Error('The image service is at capacity. Try again shortly.');
    throw new Error('The image service could not complete this request. Try again or contact Sayrab support.');
  }
  const payload = await response.json();
  for (const candidate of payload.candidates || []) {
    const part = candidate.content?.parts?.find((entry) => /^image\/(png|jpeg|webp)$/.test(entry.inlineData?.mimeType) && entry.inlineData.data);
    if (part) return `data:${part.inlineData.mimeType};base64,${part.inlineData.data}`;
  }
  throw new Error('No image was returned. Try adjusting the prompt or references.');
}

router.get('/status', protect, requireStudioFundraiser, (_req, res) => {
  const { provider, configured, sizes: renderSizes, imageOptions } = studioImageProvider();
  res.json({ provider, configured, sizes: renderSizes, imageOptions });
});

const ownerId = (user) => String(user._id) === DEMO_USER_ID ? `${user._id}:${user.email || ''}` : String(user._id);
const validToken = /^[\w-]{32}$/;
const connected = () => mongoose.connection.readyState === 1;

router.post('/shares', protect, requireStudioFundraiser, async (req, res) => {
  const { image, name, days } = req.body || {};
  if (!Number.isInteger(days) || ![1, 3, 7].includes(days) || typeof name !== 'string' || !name.trim() || name.length > 100) {
    return res.status(400).json({ message: 'Add a name and choose an available link expiration.' });
  }
  try { imagePart(image); }
  catch (error) { return res.status(400).json({ message: error.message }); }
  const owner = ownerId(req.user);
  const token = randomBytes(24).toString('base64url');
  const expiresAt = new Date(Date.now() + days * 86_400_000);
  const share = { token, owner, name: name.trim(), image, expiresAt };
  try {
    if (connected()) await MockupShare.create(share);
    else {
      for (const [id, entry] of demoShares) if (entry.expiresAt <= new Date()) demoShares.delete(id);
      if (demoShares.size >= 30) return res.status(503).json({ message: 'Local share storage is full. Try again after a link expires.' });
      demoShares.set(token, share);
    }
    return res.status(201).json({ token, expiresAt });
  } catch {
    return res.status(503).json({ message: 'Could not create a share link.' });
  }
});

router.get('/shares/:token', async (req, res) => {
  const { token } = req.params;
  res.set({ 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' });
  if (!validToken.test(token)) return res.status(404).json({ message: 'This share link has expired or is unavailable.' });
  try {
    const share = connected() ? await MockupShare.findOne({ token, expiresAt: { $gt: new Date() } }).lean() : demoShares.get(token);
    if (!share || share.expiresAt <= new Date()) return res.status(404).json({ message: 'This share link has expired or is unavailable.' });
    return res.json({ name: share.name, image: share.image, expiresAt: share.expiresAt });
  } catch { return res.status(503).json({ message: 'Could not load this shared image.' }); }
});

router.delete('/shares/:token', protect, requireStudioFundraiser, async (req, res) => {
  const { token } = req.params;
  const owner = ownerId(req.user);
  if (!validToken.test(token)) return res.status(404).json({ message: 'Share link not found.' });
  try {
    const removed = connected() ? (await MockupShare.deleteOne({ token, owner })).deletedCount : demoShares.get(token)?.owner === owner && demoShares.delete(token);
    if (!removed) return res.status(404).json({ message: 'Share link not found.' });
    return res.sendStatus(204);
  } catch { return res.status(503).json({ message: 'Could not revoke this share link.' }); }
});

router.post('/generate', protect, requireStudioFundraiser, async (req, res) => {
  const { mode, operation = 'generate', prompt, ratio, size, quality, count = 1, references = [] } = req.body || {};
  if (!Object.hasOwn(layouts, mode) || !Object.hasOwn(operations, operation) || !Number.isInteger(count) || count < 1 || count > 3
    || typeof prompt !== 'string' || prompt.length > 3000 || !Array.isArray(references) || references.length > 5) {
    return res.status(400).json({ message: 'Check the render settings, prompt and references.' });
  }
  if ((!prompt.trim() && !references.length) || (operation !== 'generate' && !references.length)) {
    return res.status(400).json({ message: 'Add a prompt or a source image to continue.' });
  }
  const imageProvider = studioImageProvider();
  if (!imageProvider.configured) return res.status(503).json({ message: 'Sayrab image generation is not configured.' });
  let openAiSettings;
  if (imageProvider.openai) {
    try {
      const legacy = sizes.has(size) && ['fast', 'detail'].includes(quality);
      const legacySize = size === '4K' ? '3840x2160' : size === '2K' ? '2560x1440' : { '1:1': '1024x1024', '2:3': '1024x1536' }[ratio] || '1536x1024';
      openAiSettings = readOpenAiImageSettings(legacy ? { size: legacySize, quality: quality === 'detail' ? 'high' : 'auto' } : req.body);
    } catch (error) {
      return res.status(400).json({ message: error.message });
    }
  } else if (!ratios.has(ratio) || !sizes.has(size) || !['fast', 'detail'].includes(quality) || !imageProvider.sizes.includes(size)) {
    if (!imageProvider.azure || !sizes.has(size) || imageProvider.sizes.includes(size)) {
      return res.status(400).json({ message: 'Check the render resolution, aspect ratio, and engine.' });
    }
    return res.status(400).json({ message: 'Azure FLUX supports 1K and 2K renders. Select one of those resolutions.' });
  }

  const owner = ownerId(req.user);
  const now = Date.now();
  for (const [id, time] of lastRequest) if (now - time > 60_000) lastRequest.delete(id);
  if (inFlight.has(owner) || now - (lastRequest.get(owner) || 0) < 3000 || inFlight.size >= 6) {
    return res.status(429).json({ message: 'A render is already in progress or the studio is busy. Try again shortly.' });
  }

  let inputs;
  try {
    const roles = new Set(['source', 'reference', 'fabric', 'graphic', 'avatar', 'guide']);
    if (openAiSettings) roles.add('markup');
    inputs = references.map(({ role, image } = {}) => {
      if (!roles.has(role)) throw new Error('A reference has an unsupported role.');
      return { role, ...imagePart(image) };
    });
    const markup = inputs.filter(({ role }) => role === 'markup');
    if (markup.length && (markup.length !== 1 || inputs[0]?.role !== 'source' || markup[0].inlineData.mimeType !== 'image/png')) {
      throw new Error('A markup overlay needs one matching source image and a PNG overlay.');
    }
  } catch (error) {
    return res.status(400).json({ message: error.message });
  }

  inFlight.add(owner);
  lastRequest.set(owner, now);
  const partial = Boolean(openAiSettings?.partialImages);
  const stop = new AbortController();
  const onClose = () => stop.abort();
  res.once('close', onClose);
  const send = (event) => { if (!res.destroyed) res.write(`${JSON.stringify(event)}\n`); };
  let keepAlive;
  try {
    const instruction = operation === 'spin' ? operations.spin : [layouts[mode], operations[operation]].filter(Boolean).join(' ');
    const direction = `${instruction}\n${quality === 'detail' ? 'Prioritize precise construction and consistent garment details.\n' : ''}Design direction: ${prompt.trim()}`;
    const indexedPrompt = [direction, ...inputs.filter(({ role }) => role !== 'markup').map(({ role }, index) => `Image ${index + 1} is the ${role} image.`),
      inputs.some(({ role }) => role === 'markup') && 'Use the markup overlay on the first image as editing instructions. Apply the requested edits in the marked regions and remove every annotation from the finished image.'
    ].filter(Boolean).join('\n');
    if (openAiSettings) {
      const render = (n, onPartial) => renderOpenAiStudioImages({
        config: imageProvider.openai, prompt: indexedPrompt, inputs, settings: openAiSettings, count: n, owner, signal: stop.signal, onPartial,
      });
      if (!partial) {
        const images = await render(count);
        return res.json({ images, incomplete: Math.max(0, count - images.length) });
      }
      res.set({ 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store, no-transform', 'X-Accel-Buffering': 'no' });
      res.flushHeaders();
      keepAlive = setInterval(() => send({ type: 'heartbeat' }), 15000);
      const results = await Promise.allSettled(Array.from({ length: count }, (_, index) =>
        render(1, (image, frame) => send({ type: 'partial', image, index, frame }))));
      const images = results.flatMap((result) => result.status === 'fulfilled' ? result.value : []);
      if (!images.length) throw results[0].reason;
      send({ type: 'complete', images, incomplete: Math.max(0, count - images.length) });
      return res.end();
    }
    const parts = [{ text: direction }, ...inputs.flatMap(({ role, inlineData }) => [{ text: `Attached ${role} image:` }, { inlineData }])];
    const renderOne = imageProvider.azure
      ? () => renderAzureFlux({
        config: imageProvider.azure,
        prompt: indexedPrompt,
        references: inputs.map(({ inlineData }) => inlineData.data),
        ratio, size,
      })
      : () => renderGemini({ parts, ratio, size, quality });
    const results = await Promise.allSettled(Array.from({ length: count }, renderOne));
    const images = results.filter((item) => item.status === 'fulfilled').map((item) => item.value);
    if (!images.length) throw results[0].reason;
    return res.json({ images, incomplete: count - images.length });
  } catch (error) {
    const message = error.name === 'TimeoutError' ? 'The image service took too long. Try again.' : error.message;
    if (res.destroyed) return;
    if (res.headersSent) {
      send({ type: 'error', message });
      return res.end();
    }
    return res.status(502).json({ message });
  } finally {
    clearInterval(keepAlive);
    res.off('close', onClose);
    inFlight.delete(owner);
  }
});

export default router;
