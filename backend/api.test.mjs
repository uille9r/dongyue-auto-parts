import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { makeApi } from './api.mjs';
import { openCatalog } from './catalog.mjs';
import { scheduleMail } from './mail.mjs';
import { openQuotes } from './quotes.mjs';
import { makeDemoCatalog } from './tools/demo-catalog.mjs';

test('catalog search, persistent quote list and idempotent inquiry', async (t) => {
  const temp = await mkdtemp(join(tmpdir(), 'dongyue-test-'));
  makeDemoCatalog(temp);
  const path = join(temp, 'quotes.sqlite');
  const catalog = openCatalog(join(temp, 'catalog.sqlite'));
  const quotes = openQuotes(path);
  const server = makeApi({
    catalog, quotes, imageDirectory: join(temp, 'images'),
    origins: ['http://localhost:5173'], mailConfigured: true,
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    catalog.close();
    quotes.close();
    await rm(temp, { recursive: true });
  });
  const base = 'http://127.0.0.1:' + server.address().port;
  async function call(path, options) {
    const response = await fetch(base + path, options);
    return { status: response.status, body: await response.json() };
  }
  const preflight = await fetch(base + '/api/inquiries', { method: 'OPTIONS', headers: { Origin: 'http://localhost:5173' } });
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get('Access-Control-Allow-Origin'), 'http://localhost:5173');
  assert.equal((await call('/api/products/filters')).body.makes[0], 'Example Make');
  const gallery = await call('/api/brands');
  assert.equal(gallery.status, 200);
  assert.deepEqual(gallery.body, { brands: [{ name: 'Example Make', image: null }] });
  assert.equal((await call('/api/products?page=0')).status, 400);
  for (const query of ['DEMO-001', 'demo001', '000123', 'air%20intake', 'Example%20model']) {
    const list = await call('/api/products?category=air-intake-hose&make=Example%20Make&q=' + query);
    assert.equal(list.body.products[0]?.id, 'sample-01');
  }
  const detail = await call('/api/products/sample-01');
  assert.deepEqual(detail.body.product.references, ['DEMO-001', '000123']);
  assert.equal(detail.body.product.image, null);
  const create = await call('/api/quote', { method: 'POST' });
  assert.equal(create.status, 201);
  assert.equal((await call('/api/quote')).status, 401);
  const headers = { Authorization: 'Bearer ' + create.body.token, 'Content-Type': 'application/json' };
  const line = '/api/quote/items/sample-01';
  await Promise.all([1, 1].map((quantity) => call(line, { method: 'POST', headers, body: JSON.stringify({ quantity }) })));
  assert.equal((await call('/api/quote', { headers })).body.items[0].quantity, 2);
  assert.equal((await call(line, { method: 'PUT', headers, body: '{"quantity":0}' })).status, 400);
  assert.equal((await call(line, { method: 'PUT', headers, body: '{"quantity":5}' })).body.items[0].quantity, 5);
  const reopened = openQuotes(path);
  assert.equal(reopened.getCart(create.body.token).items[0].quantity, 5);
  reopened.close();
  const request = {
    contact: { name: 'Test Buyer', company: 'Example Company', email: 'buyer@example.test' },
    items: [{ productId: 'sample-01', quantity: 5 }],
  };
  const send = (body) => call('/api/inquiries', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Idempotency-Key': submissionKey },
    body: JSON.stringify(body),
  });
  const submissionKey = randomUUID();
  assert.equal((await send({ ...request, contact: { ...request.contact, email: 'invalid' } })).status, 400);
  const concurrent = await Promise.all([send(request), send(request)]);
  assert.deepEqual(concurrent.map((result) => result.status).sort(), [200, 202]);
  assert.equal(concurrent[0].body.inquiryId, concurrent[1].body.inquiryId);
  assert.equal((await send({ ...request, items: [{ productId: 'sample-01', quantity: 6 }] })).status, 409);

  const fail = scheduleMail(quotes, async () => { throw new Error('Simulated SMTP outage'); }, () => {});
  await fail();
  assert.equal(quotes.takeInquiry(), undefined);
  const admin = new DatabaseSync(path);
  admin.prepare('UPDATE inquiries SET next_attempt=0 WHERE id=?').run(concurrent[0].body.inquiryId);
  admin.close();
  const delivered = [];
  const finish = scheduleMail(quotes, async (id, payload) => delivered.push({ id, payload }));
  await finish();
  assert.equal(delivered.length, 1);
  assert.equal(delivered[0].payload.items[0].quantity, 5);
  assert.equal((await send(request)).body.notification, 'sent');
  assert.deepEqual((await call(line, { method: 'DELETE', headers })).body.items, []);
});

test('brand photos use the full catalog, with a stable choice for shared and missing images', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'dongyue-brands-'));
  t.after(() => rm(directory, { recursive: true }));
  makeDemoCatalog(directory);
  const path = join(directory, 'catalog.sqlite');
  const db = new DatabaseSync(path);
  const shared = 'a'.repeat(32) + '.webp';
  const single = 'b'.repeat(32) + '.webp';
  try {
    const insert = db.prepare('INSERT INTO products VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
    const link = db.prepare('INSERT INTO product_makes VALUES (?, ?)');
    const add = (id, makes, image) => {
      insert.run(id, 'Hose', 'air-intake-hose', JSON.stringify(makes), '[]', '[]', image, 'hose');
      for (const make of makes) link.run(id, make);
    };
    add('a', ['Alpha', 'Beta'], shared);
    add('b', ['Alpha'], null);
    add('c', ['Alpha'], single);
    add('d', ['Alpha'], 'c'.repeat(32) + '.webp');
  } finally {
    db.close();
  }
  const catalog = openCatalog(path);
  try {
    const expected = [
      { name: 'Alpha', image: '/api/images/' + single },
      { name: 'Beta', image: '/api/images/' + shared },
      { name: 'Example Make', image: null },
    ];
    assert.deepEqual(catalog.brands().brands, expected);
    catalog.search({ q: 'hose', make: 'Alpha', category: '', page: 2, pageSize: 1 });
    assert.deepEqual(catalog.brands().brands, expected);
    assert.deepEqual(catalog.filters().makes, expected.map(brand => brand.name));
  } finally {
    catalog.close();
  }
});
