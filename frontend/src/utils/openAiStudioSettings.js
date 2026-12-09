import api from '../api/client';
import { compactImage } from './mockupStudio';

export const defaultOpenAiSettings = {
  size: 'auto', width: '1536', height: '1024', quality: 'auto', complexity: 'default',
  outputFormat: 'png', background: 'auto', moderation: 'auto', partialImages: 0,
};

export const sizeLabels = {
  auto: 'Auto', '1024x1024': 'Square (1024 × 1024)', '1024x1536': 'Portrait (1024 × 1536)',
  '1536x1024': 'Landscape (1536 × 1024)', '2560x1440': '2K (2560 × 1440)', '3840x2160': '4K (3840 × 2160)',
};

export function validOpenAiSize(settings, limits) {
  if (settings.size !== 'custom') return true;
  const [width, height] = [Number(settings.width), Number(settings.height)];
  const { edge, multiple, aspectRatio, minPixels, maxPixels } = limits;
  return Number.isInteger(width) && Number.isInteger(height) && width > 0 && height > 0 &&
    Math.max(width, height) <= edge && width % multiple === 0 && height % multiple === 0 &&
    Math.max(width, height) / Math.min(width, height) <= aspectRatio && width * height >= minPixels && width * height <= maxPixels;
}

export async function openAiInputImage(src) {
  const enlarged = await compactImage(src, 2048);
  return enlarged.length < 2_500_000 ? enlarged : compactImage(src);
}

export async function requestStudioImages(payload, onPartial) {
  const url = '/mockup-studio/generate';
  if (!payload.partialImages) {
    const { data } = await api.post(url, payload, { timeout: 245_000 });
    return data;
  }

  const response = await api.post(url, payload, { adapter: 'fetch', responseType: 'stream', timeout: 245_000, validateStatus: () => true });
  if (response.status >= 400) {
    const data = await new Response(response.data).json().catch(() => null);
    throw new Error(data?.message || 'The image service could not start a preview.');
  }
  const reader = response.data.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let newline;
      while ((newline = buffer.indexOf('\n')) >= 0) {
        const event = JSON.parse(buffer.slice(0, newline));
        buffer = buffer.slice(newline + 1);
        if (event.type === 'error') throw new Error(event.message);
        if (event.type === 'partial') onPartial(event);
        if (event.type === 'complete') return event;
      }
    }
    throw new Error('The image preview ended before a completed render arrived. Try again.');
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}
