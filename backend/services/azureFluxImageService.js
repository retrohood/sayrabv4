const foundryHost = /^[a-z\d-]+\.(?:services\.ai\.azure\.com|api\.cognitive\.microsoft\.com)$/i;
const resultHost = /^[a-z\d.-]+\.(?:blob\.core\.windows\.net|bfl\.ai)$/i;
const generationPath = '/providers/blackforestlabs/v1/flux-2-pro';
const maxImageBytes = 12 * 1024 * 1024;
const pngSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

export const azureFluxSizes = Object.freeze(['1K', '2K']);

export function getAzureFluxConfig(env = process.env) {
  const apiKey = env.MOCKUP_AZURE_FLUX_API_KEY?.trim();
  const address = env.MOCKUP_AZURE_FLUX_ENDPOINT?.trim();
  if (!apiKey || !address) return null;

  let endpoint;
  try { endpoint = new URL(address); }
  catch { return null; }

  if (!isSecureUrl(endpoint) || !foundryHost.test(endpoint.hostname) || endpoint.pathname !== generationPath
    || [...endpoint.searchParams.keys()].some((name) => name !== 'api-version')) return null;

  endpoint.searchParams.set('api-version', 'preview');
  const model = env.MOCKUP_AZURE_FLUX_MODEL?.trim() || 'FLUX.2-pro';
  return { endpoint, apiKey, model };
}

function isSecureUrl(url) {
  return url.protocol === 'https:' && !url.username && !url.password && !url.port && !url.hash;
}

function imageDataUrl(bytes) {
  const mime = bytes.subarray(0, 8).equals(pngSignature) ? 'image/png'
    : bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff ? 'image/jpeg'
    : null;
  if (!mime) throw new Error('Azure did not return a valid PNG or JPEG image.');
  return `data:${mime};base64,${bytes.toString('base64')}`;
}

async function readSignedImage(address, origin, signal, request) {
  let url;
  try { url = new URL(address); }
  catch { throw new Error('Azure returned an invalid image URL.'); }
  if (!isSecureUrl(url) || !(url.origin === origin || resultHost.test(url.hostname))) {
    throw new Error('Azure returned an unexpected image delivery host.');
  }

  const response = await request(url, { signal, redirect: 'error' });
  if (!response.ok || !response.body) throw new Error('The Azure image could not be retrieved.');
  if (Number(response.headers.get('content-length')) > maxImageBytes) throw new Error('The Azure image exceeded the upload limit.');

  const chunks = [];
  let length = 0;
  for await (const chunk of response.body) {
    length += chunk.length;
    if (length > maxImageBytes) throw new Error('The Azure image exceeded the upload limit.');
    chunks.push(chunk);
  }
  return imageDataUrl(Buffer.concat(chunks, length));
}

export async function renderAzureFlux({ config, prompt, references, ratio, size }, request = fetch) {
  const [horizontal, vertical] = ratio.split(':').map(Number);
  const longestSide = size === '2K' ? 2048 : 1024;
  const longRatio = Math.max(horizontal, vertical);
  const scale = (side) => Math.round(side * longestSide / longRatio / 16) * 16;
  const images = Object.fromEntries(references.map((encoded, index) => [
    index === 0 ? 'input_image' : `input_image_${index + 1}`, encoded,
  ]));
  const signal = AbortSignal.timeout(150_000);
  const response = await request(config.endpoint, {
    method: 'POST',
    signal,
    redirect: 'error',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${config.apiKey}` },
    body: JSON.stringify({
      model: config.model,
      prompt,
      width: scale(horizontal),
      height: scale(vertical),
      output_format: 'jpeg',
      ...images,
    }),
  });

  if (!response.ok) {
    console.warn('Azure FLUX image provider returned HTTP', response.status);
    if ([401, 403].includes(response.status)) throw new Error('Azure rejected the image service key. Check the key for the configured Foundry resource.');
    if (response.status === 404) throw new Error('The Azure FLUX deployment was not found. Check the endpoint and deployment name.');
    if (response.status === 429) throw new Error('Azure FLUX is at capacity. Try again shortly.');
    if (response.status === 400 || response.status === 422) throw new Error('Azure FLUX could not accept this prompt, size, or reference image.');
    throw new Error('The Azure image service could not complete this request.');
  }

  const payload = await response.json().catch(() => null);
  const image = payload?.data?.[0];
  if (typeof image?.b64_json === 'string') {
    const encoded = image.b64_json;
    if (encoded.length > Math.ceil(maxImageBytes / 3) * 4 || !/^[A-Za-z\d+/]+={0,2}$/.test(encoded)) {
      throw new Error('Azure returned invalid or oversized image data.');
    }
    return imageDataUrl(Buffer.from(encoded, 'base64'));
  }
  if (typeof image?.url === 'string') return readSignedImage(image.url, config.endpoint.origin, signal, request);
  throw new Error('Azure did not return an image. Try adjusting the prompt or references.');
}
