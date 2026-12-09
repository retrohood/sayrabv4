import { createHash } from 'node:crypto';
import { Readable } from 'node:stream';
import { createInterface } from 'node:readline';

const sunburst = 'gpt-image-2.6-sunburst';
const models = new Set([sunburst, 'gpt-image-2.6-flare']);
const mimeTypes = { png: 'image/png', jpeg: 'image/jpeg', webp: 'image/webp' };
const presetSizes = ['auto', '1024x1024', '1024x1536', '1536x1024', '2560x1440', '3840x2160'];
const qualities = ['auto', 'low', 'medium', 'high', 'xhigh', 'max'];
const complexities = ['default', 'low', 'medium', 'high'];
const backgrounds = ['auto', 'opaque', 'transparent'];
const moderationLevels = ['auto', 'low'];
const sizeLimits = { edge: 3840, multiple: 16, aspectRatio: 3, minPixels: 655360, maxPixels: 8294400 };

export function getOpenAiStudioConfig(env = process.env) {
  const apiKey = env.MOCKUP_OPENAI_API_KEY?.trim() || env.OPENAI_API_KEY?.trim() || '';
  const model = env.MOCKUP_OPENAI_MODEL?.trim() || sunburst;
  return { apiKey, model, configured: Boolean(apiKey) && models.has(model) };
}

export function openAiStudioOptions(model) {
  return { model, sizes: presetSizes, qualities, complexities, backgrounds, moderationLevels, formats: Object.keys(mimeTypes), sizeLimits };
}

export function readOpenAiImageSettings(body) {
  const { size = 'auto', quality = 'auto', complexity = 'default', outputFormat = 'png',
    background = 'auto', moderation = 'auto', partialImages = 0 } = body;
  const dimensions = typeof size === 'string' && /^(\d{1,4})x(\d{1,4})$/.exec(size);
  if (size !== 'auto') {
    const [width, height] = dimensions ? dimensions.slice(1).map(Number) : [0, 0];
    const { edge, multiple, aspectRatio, minPixels, maxPixels } = sizeLimits;
    if (!width || !height || Math.max(width, height) > edge || width % multiple || height % multiple ||
        Math.max(width, height) / Math.min(width, height) > aspectRatio || width * height < minPixels || width * height > maxPixels) {
      throw new Error('Use a preset or enter valid custom dimensions in multiples of 16, up to 3840 pixels per edge and a 3:1 aspect ratio.');
    }
  }
  if (!qualities.includes(quality) || !complexities.includes(complexity) ||
      !Object.hasOwn(mimeTypes, outputFormat) || !backgrounds.includes(background) || !moderationLevels.includes(moderation) ||
      !Number.isInteger(partialImages) || partialImages < 0 || partialImages > 3) {
    throw new Error('Check the OpenAI image settings.');
  }
  if (background === 'transparent' && outputFormat === 'jpeg') {
    throw new Error('Select PNG or WebP for a transparent background.');
  }
  return { size, quality, complexity, outputFormat, background, moderation, partialImages };
}

function providerError(payload, status) {
  const { code, param } = payload?.error || {};
  if (code === 'content_policy_violation' || code === 'moderation_blocked') return new Error('OpenAI could not render this content. Try a different prompt or image.');
  if (status === 401) return new Error('OpenAI rejected the API key. Check the Studio key in the backend environment.');
  if (status === 403 || status === 404) return new Error('This OpenAI API project cannot access the selected image model. Check its model access and permissions.');
  if (status === 429) return new Error(code === 'insufficient_quota' ? 'The OpenAI API project has run out of quota.' : 'OpenAI is rate limiting this project. Try again shortly.');
  if (status === 400 && /^(size|quality|complexity|output_format|background|moderation|partial_images|markup|image)$/.test(param || '')) {
    return new Error(`OpenAI rejected the ${param.replaceAll('_', ' ')} setting. Check the dimensions, format, and selected model settings.`);
  }
  return new Error('OpenAI could not complete the image request. Try again or contact Sayrab support.');
}

function imageData(item, outputFormat) {
  return typeof item?.b64_json === 'string' && item.b64_json ? `data:${mimeTypes[outputFormat]};base64,${item.b64_json}` : null;
}

async function readPartialImages(body, outputFormat, onPartial) {
  const stream = createInterface({ input: Readable.fromWeb(body), crlfDelay: Infinity });
  const completed = [];
  try {
    for await (const line of stream) {
      if (!line.startsWith('data:')) continue;
      const data = line.slice(5).trim();
      if (!data || data === '[DONE]') continue;
      const event = JSON.parse(data);
      if (event.error || event.type === 'error') throw providerError(event);
      const image = imageData(event, outputFormat);
      if (image && event.type?.endsWith('.partial_image')) onPartial(image, event.partial_image_index);
      if (image && event.type?.endsWith('.completed')) completed.push(image);
    }
  } finally {
    stream.close();
  }
  return completed;
}

export async function renderOpenAiStudioImages({ config, prompt, inputs, settings, count, owner, signal, onPartial }) {
  const { size, quality, complexity, outputFormat, background, moderation, partialImages } = settings;
  const parameters = {
    model: config.model, prompt, size, quality, output_format: outputFormat, background, moderation, n: count,
    safety_identifier: createHash('sha256').update(owner).digest('hex'),
    ...(complexity !== 'default' && { complexity }),
    ...(onPartial && { stream: true, partial_images: partialImages }),
  };
  const inputImages = inputs.filter(({ role }) => role !== 'markup');
  const edit = inputImages.length > 0;
  const headers = { Authorization: `Bearer ${config.apiKey}` };
  let body;
  if (edit) {
    body = new FormData();
    for (const [key, value] of Object.entries(parameters)) body.set(key, String(value));
    for (const [index, { role, inlineData }] of inputImages.entries()) {
      const { mimeType, data } = inlineData;
      body.append('image[]', new Blob([Buffer.from(data, 'base64')], { type: mimeType }), `${index + 1}-${role}.${mimeType.split('/')[1]}`);
    }
    const markup = inputs.find(({ role }) => role === 'markup');
    if (markup) body.set('markup', new Blob([Buffer.from(markup.inlineData.data, 'base64')], { type: 'image/png' }), 'guide.png');
  } else {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(parameters);
  }
  const response = await fetch(`https://api.openai.com/v1/images/${edit ? 'edits' : 'generations'}`, {
    method: 'POST', headers, body, redirect: 'error',
    signal: AbortSignal.any([AbortSignal.timeout(230_000), signal]),
  });
  if (!response.ok) throw providerError(await response.json().catch(() => null), response.status);
  const images = onPartial && response.headers.get('content-type')?.includes('text/event-stream')
    ? await readPartialImages(response.body, outputFormat, onPartial)
    : ((await response.json()).data || []).map((item) => imageData(item, outputFormat)).filter(Boolean);
  if (!images.length) throw new Error('OpenAI returned no completed image. Try a different prompt or reference.');
  return images;
}
