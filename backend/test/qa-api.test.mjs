import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { describe, it } from 'node:test';

const base = process.env.SAYRAB_QA_API;
const enabled = base === 'http://127.0.0.1:5019/api' && process.env.SAYRAB_QA_ISOLATED === 'yes';
const suffix = randomUUID();
const password = 'Test-' + randomUUID();
const userData = (label) => ({
  fullName: `QA Fundraiser ${label}`,
  email: `qa-${label.toLowerCase()}-${suffix}@example.test`,
  password,
  phone: '03000000001',
});
const image = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a9V0AAAAASUVORK5CYII=';

async function request(path, { method = 'GET', token, body } = {}) {
  const response = await fetch(base + path, {
    method,
    headers: {
      ...(body !== undefined && { 'Content-Type': 'application/json' }),
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
  });
  return { status: response.status, data: response.status === 204 ? null : await response.json() };
}

async function register(label) {
  const profile = userData(label);
  const result = await request('/auth/register/fundraiser', { method: 'POST', body: profile });
  assert.equal(result.status, 201);
  assert.notEqual(result.data.demoMode, true, 'This suite requires persistent account storage');
  assert.match(result.data.user._id, /^[a-f0-9]{24}$/);
  assert.ok(typeof result.data.token === 'string' && result.data.token.length > 0);
  assert.equal(result.data.user.email, profile.email);
  return { ...profile, id: result.data.user._id, token: result.data.token };
}

const spec = { garment: { type: 't-shirt', fabric: 'cotton jersey' }, fabrics: [{ type: 'cotton jersey' }] };

describe('QA against Sayrab routes with a dedicated local database', { skip: !enabled }, () => {
  it('registers, rejects duplicates and incorrect credentials, and returns the correct profile', async () => {
    const account = await register('AUTH');
    assert.equal((await request('/auth/register/fundraiser', { method: 'POST', body: account })).status, 400);
    assert.equal((await request('/auth/login', { method: 'POST', body: { email: account.email, password: 'wrong-fixture-password' } })).status, 401);
    assert.equal((await request('/auth/login', { method: 'POST', body: {} })).status, 401);
    const login = await request('/auth/login', { method: 'POST', body: { email: account.email, password } });
    assert.equal(login.status, 200);
    const me = await request('/auth/me', { token: login.data.token });
    assert.equal(me.status, 200);
    assert.equal(me.data._id, account.id);
    assert.ok(!Object.hasOwn(me.data, 'password'));
    assert.equal((await request('/auth/me')).status, 401);
    assert.equal((await request('/auth/me', { token: 'invalid-fixture-token' })).status, 401);
  });

  it('rejects a registration with missing required fields as a client error', async () => {
    const result = await request('/auth/register/fundraiser', { method: 'POST', body: {} });
    assert.ok(result.status >= 400 && result.status < 500, `Received HTTP ${result.status}`);
  });

  it('rejects an invalid email with an otherwise valid password', async () => {
    const result = await request('/auth/register/fundraiser', { method: 'POST', body: {
      ...userData('INVALID'), email: `invalid-${suffix}`,
    } });
    assert.ok(result.status >= 400 && result.status < 500, `Received HTTP ${result.status}`);
  });

  it('rejects a weak password as a client error', async () => {
    const result = await request('/auth/register/fundraiser', { method: 'POST', body: { ...userData('WEAK'), password: 'x' } });
    assert.ok(result.status >= 400 && result.status < 500, `Received HTTP ${result.status}`);
  });

  it('persists isolated Studio revisions and keeps a repeated save idempotent', async () => {
    const accounts = await Promise.all([register('A'), register('B')]);
    const fixtures = await Promise.all(accounts.map(async (account) => {
      const projectId = randomUUID();
      const revisionId = randomUUID();
      const path = `/mockup-studio/projects/${projectId}/revisions/${revisionId}`;
      const record = {
        title: `Private ${account.fullName}`, mode: 'mockup', time: new Date().toISOString(),
        prompt: 'Plain test garment', paired: false, thumbnail: image,
        content: { image, baseImage: image, spin: null, specs: [],
          layers: [{ id: randomUUID(), name: 'Fixture artwork', image, width: 0.3, x: 0.5, y: 0.5, rotation: 0, hidden: false }] },
      };
      const auth = { token: account.token };
      assert.equal((await request(path, { ...auth, method: 'PUT', body: record })).status, 204);
      assert.equal((await request(path, { ...auth, method: 'PUT', body: record })).status, 204);
      const versions = await request('/mockup-studio/revisions', auth);
      assert.equal(versions.status, 200);
      assert.deepEqual(versions.data.map((entry) => entry.revisionId), [revisionId]);
      const found = await request(path, auth);
      assert.equal(found.status, 200);
      assert.deepEqual(found.data.content, record.content);
      return { path, auth };
    }));
    for (const [index, fixture] of fixtures.entries()) {
      assert.equal((await request(fixture.path, fixtures[1 - index].auth)).status, 404);
      assert.equal((await request(fixture.path)).status, 401);
    }
  });

  it('deduplicates two draft creates, rejects a stale write, and archives the fixture', async () => {
    const account = await register('DRAFT');
    const token = account.token;
    const body = { title: 'QA cotton top', styleName: 'T-Shirt Regular', creationKey: randomUUID() };
    const [first, second] = await Promise.all([
      request('/techpacks', { method: 'POST', body, token }),
      request('/techpacks', { method: 'POST', body, token }),
    ]);
    assert.equal(first.status, 200);
    assert.equal(second.status, 200);
    assert.equal(first.data._id, second.data._id);
    const path = `/techpacks/${first.data._id}`;
    const changed = await request(path, { method: 'PATCH', token, body: { title: 'QA renamed top', updatedAt: first.data.updatedAt } });
    assert.equal(changed.status, 200);
    assert.equal(changed.data.title, 'QA renamed top');
    const stale = await request(path, { method: 'PATCH', token, body: { title: 'Stale draft copy', updatedAt: first.data.updatedAt } });
    assert.equal(stale.status, 409);
    assert.equal((await request(path, { method: 'DELETE', token })).status, 204);
    const list = await request('/techpacks/my', { token });
    assert.equal(list.status, 200);
    assert.equal(list.data.length, 0);
  });

  it('rejects invalid Studio revision images, draft fields and nonexistent records', async () => {
    const token = (await register('VALIDATION')).token;
    const path = `/mockup-studio/projects/${randomUUID()}/revisions/${randomUUID()}`;
    assert.equal((await request(path, { token })).status, 404);
    assert.equal((await request(path, { token, method: 'PUT', body: { content: { image: 'invalid fixture image' } } })).status, 400);
    assert.equal((await request('/techpacks', { token, method: 'POST', body: { title: '', styleName: ' ' } })).status, 400);
  });

  it('returns an indicative estimate for a valid quantity', async () => {
    const result = await request('/quotations/preview', { method: 'POST', body: { designSpec: spec, quantity: 30 } });
    assert.equal(result.status, 200);
    assert.equal(result.data.indicative, true);
    assert.equal(result.data.source, 'sayrab_rate_engine');
    assert.ok(result.data.estimate && typeof result.data.estimate === 'object');
  });

  for (const quantity of [0, -2, 2.5]) {
    it(`rejects non-positive or fractional manufacturing quantity ${quantity}`, async () => {
      const result = await request('/quotations/preview', { method: 'POST', body: { designSpec: spec, quantity } });
      assert.ok(result.status >= 400 && result.status < 500, `Received HTTP ${result.status}`);
    });
  }
});
