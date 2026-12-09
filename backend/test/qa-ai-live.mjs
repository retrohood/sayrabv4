import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const api = process.env.SAYRAB_QA_AI_API;
assert.equal(api, 'http://127.0.0.1:5020/api', 'Use the isolated, OpenAI-enabled QA server.');
assert.equal(process.env.SAYRAB_QA_ISOLATED, 'yes');
const out = join(dirname(fileURLToPath(import.meta.url)), '../../docs/ai_test_outputs');

async function request(path, { token, body } = {}) {
  return fetch(api + path, {
    method: body ? 'POST' : 'GET',
    headers: {
      ...(token && { Authorization: `Bearer ${token}` }),
      ...(body && { 'Content-Type': 'application/json' }),
    },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(240_000),
  });
}

const registration = await request('/auth/register/fundraiser', { body: {
  fullName: 'Sayrab AI QA', email: `ai-qa-${randomUUID()}@example.test`, password: `Fixture-${randomUUID()}`,
} });
assert.equal(registration.status, 201);
const auth = await registration.json();
assert.notEqual(auth.demoMode, true);
const token = auth.token;
const status = await (await request('/mockup-studio/status', { token })).json();
assert.equal(status.imageOptions?.model, 'gpt-image-2.6-sunburst');
assert.equal(status.configured, true);

// At most three paid requests, one 1536 × 1024 image each, low quality and no partial previews.
// An upstream rejection stops the live run. Independent UI tests use the separate QA server.
const runId = new Date().toISOString().replaceAll(':', '-');
const runDir = join(out, runId);
await mkdir(runDir, { recursive: true });
const results = [];
async function render(name, prompt, source) {
  const start = performance.now();
  const response = await request('/mockup-studio/generate', { token, body: {
    mode: 'mockup', operation: source ? 'edit' : 'generate',
    prompt, size: '1536x1024', quality: 'low', complexity: 'low', count: 1,
    outputFormat: 'png', background: 'opaque', moderation: 'auto', partialImages: 0,
    references: source ? [{ role: 'source', image: source }] : [],
  } });
  const payload = await response.json();
  const row = { name, operation: source ? 'edit' : 'generation', status: response.status, durationMs: Math.round(performance.now() - start) };
  if (!response.ok) {
    row.result = payload.message || 'Request rejected';
    results.push(row);
    return null;
  }
  const image = payload.images?.[0];
  const encoded = typeof image === 'string' && /^data:image\/png;base64,([A-Za-z0-9+/]+={0,2})$/.exec(image);
  if (!encoded) {
    row.result = 'No valid PNG image payload';
    results.push(row);
    return null;
  }
  const bytes = Buffer.from(encoded[1], 'base64');
  if (bytes.length < 24 || !bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) {
    row.result = 'PNG header verification failed';
    results.push(row);
    return null;
  }
  Object.assign(row, { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20), file: `${name}.png`, result: 'PNG saved for visual review' });
  results.push(row);
  await writeFile(join(runDir, row.file), bytes);
  return image;
}

try {
  const satin = await render('01-black-satin-bomber',
    'Create one plain black satin bomber jacket on a white background. Full front on the left and matching full back on the right. Show smooth satin sheen, a center zipper and ribbed cuffs, collar and hem. No logos, graphics, lettering or labels.');
  if (satin && satin.length <= 2_500_000) {
    const edit = await render('02-red-sleeves',
      'Change only the sleeves of this exact black satin bomber jacket to deep red on both views. Keep the body, collar, cuffs, hem, zipper, original fabric texture, garment geometry and background unchanged. No text or logos.', satin);
    if (edit) await render('03-heavyweight-fleece-hoodie',
      'Create one plain navy heavyweight cotton fleece pullover hoodie, front and back on a white background. Soft matte fleece appearance, kangaroo pocket on the front, rib-knit cuffs and hem. No text, logos, or graphic.');
  } else if (satin) {
    results.push({ name: '02-red-sleeves', result: 'Blocked by the Studio reference-size limit' });
  }
} finally {
  const summary = { model: status.imageOptions.model, runId, maxRequests: 3, results };
  await writeFile(join(runDir, 'run.json'), JSON.stringify(summary, null, 2) + '\n');
  console.log(JSON.stringify(summary));
}
