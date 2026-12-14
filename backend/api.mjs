import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

const productId = '[A-Za-z0-9_-]{1,80}';
const detailRoute = new RegExp('^/api/products/(' + productId + ')$');
const cartLineRoute = new RegExp('^/api/quote/items/(' + productId + ')$');
const imageRoute = /^\/api\/images\/([a-f0-9]{32}\.webp)$/;
const idRule = new RegExp('^' + productId + '$');
const tokenRule = /^Bearer ([A-Za-z0-9_-]{43})$/;
const maxBody = 32 * 1024;

class RequestError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function fail(status, code, message) {
  throw new RequestError(status, code, message);
}

function json(response, status, data) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  response.end(JSON.stringify(data));
}

async function readJson(request) {
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers['content-type'] ?? '')) {
    fail(415, 'json_required', 'Use application/json.');
  }
  if (Number(request.headers['content-length']) > maxBody) fail(413, 'too_large', 'Request body is too large.');
  const chunks = [];
  let length = 0;
  for await (const chunk of request) {
    length += chunk.length;
    if (length <= maxBody) chunks.push(chunk);
  }
  if (length > maxBody) fail(413, 'too_large', 'Request body is too large.');
  let result;
  try {
    result = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    fail(400, 'invalid_json', 'Invalid JSON body.');
  }
  if (!result || typeof result !== 'object' || Array.isArray(result)) fail(400, 'invalid_json', 'Expected a JSON object.');
  return result;
}

function queryValue(url, key, limit) {
  const text = (url.searchParams.get(key) ?? '').trim();
  if (text.length > limit) fail(400, 'invalid_filter', key + ' is too long.');
  return text;
}

function integer(value, name, min, max) {
  if (!Number.isInteger(value) || value < min || value > max) {
    fail(400, 'invalid_' + name, name + ' must be an integer from ' + min + ' to ' + max + '.');
  }
  return value;
}

function field(data, key, limit, required) {
  const value = data[key] ?? '';
  if (typeof value !== 'string' || value.length > limit || (required && !value.trim()) ||
      (key !== 'message' && /[\r\n\0]/.test(value)) || value.includes('\0')) {
    fail(400, 'invalid_' + key, 'Invalid ' + key + '.');
  }
  return value.trim();
}

function lookup(catalog, id) {
  const product = catalog.get(id);
  if (!product) fail(404, 'product_not_found', 'Product not found.');
  return product;
}

function cartToken(request) {
  const match = tokenRule.exec(request.headers.authorization ?? '');
  if (!match) fail(401, 'quote_token_required', 'Provide the quote token as a Bearer token.');
  return match[1];
}

function cartResult(catalog, cart) {
  if (!cart) fail(404, 'quote_not_found', 'Quote list not found or expired.');
  if (cart.full) fail(400, 'quote_full', 'A quote list can contain up to 50 products.');
  if (cart.quantityExceeded) fail(400, 'invalid_quantity', 'Total quantity must not exceed 999999.');
  return { items: cart.items.map((item) => ({ ...item, product: catalog.get(item.productId) })) };
}

function inquiryData(body, catalog) {
  if (!body.contact || typeof body.contact !== 'object' || Array.isArray(body.contact)) {
    fail(400, 'missing_contact', 'Contact details are required.');
  }
  const input = body.contact;
  const contact = {
    name: field(input, 'name', 120, true),
    company: field(input, 'company', 180, true),
    email: field(input, 'email', 254, true),
    phone: field(input, 'phone', 60, false),
    message: field(input, 'message', 4000, false),
  };
  if (!/^[^\s@<>(),:;\\"]+@[^\s@<>(),:;\\"]+\.[^\s@<>(),:;\\"]+$/.test(contact.email)) {
    fail(400, 'invalid_email', 'Enter a valid email address.');
  }
  if (!Array.isArray(body.items) || !body.items.length || body.items.length > 50) {
    fail(400, 'invalid_items', 'Provide between 1 and 50 products.');
  }
  const ids = new Set();
  const items = body.items.map((item) => {
    if (!item || typeof item.productId !== 'string' || !idRule.test(item.productId) || ids.has(item.productId)) {
      fail(400, 'invalid_items', 'Each item must have a distinct product ID.');
    }
    ids.add(item.productId);
    return { productId: item.productId, quantity: integer(item.quantity, 'quantity', 1, 999999) };
  }).sort((a, b) => a.productId.localeCompare(b.productId));
  return {
    request: { contact, items },
    payload: { contact, items: items.map((item) => ({ ...item, product: lookup(catalog, item.productId) })) },
  };
}

export function makeApi({ catalog, quotes, imageDirectory, origins = [], mailConfigured = false }) {
  const originSet = new Set(origins);
  return createServer({ requestTimeout: 20000, headersTimeout: 10000 }, async (request, response) => {
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Vary', 'Origin');
    const origin = request.headers.origin;
    if (originSet.has(origin)) {
      response.setHeader('Access-Control-Allow-Origin', origin);
      response.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, Idempotency-Key');
      response.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, POST, PUT, DELETE, OPTIONS');
    }
    try {
      const url = new URL(request.url, 'http://localhost');
      const { pathname } = url;
      const { method } = request;
      if (method === 'OPTIONS' && pathname.startsWith('/api/') && originSet.has(origin)) {
        response.writeHead(204).end();
        return;
      }
      if (method === 'GET' && pathname === '/api/health') {
        json(response, 200, { status: 'ok', inquiryMailConfigured: mailConfigured });
        return;
      }
      if (method === 'GET' && pathname === '/api/brands') {
        json(response, 200, catalog.brands());
        return;
      }
      if (method === 'GET' && pathname === '/api/products/filters') {
        json(response, 200, catalog.filters());
        return;
      }
      if (method === 'GET' && pathname === '/api/products') {
        json(response, 200, catalog.search({
          q: queryValue(url, 'q', 100),
          make: queryValue(url, 'make', 60),
          category: queryValue(url, 'category', 60),
          page: integer(Number(url.searchParams.get('page') ?? 1), 'page', 1, 10000),
          pageSize: integer(Number(url.searchParams.get('pageSize') ?? 24), 'pageSize', 1, 100),
        }));
        return;
      }
      const detail = detailRoute.exec(pathname);
      if (method === 'GET' && detail) {
        json(response, 200, { product: lookup(catalog, detail[1]) });
        return;
      }
      const image = imageRoute.exec(pathname);
      if ((method === 'GET' || method === 'HEAD') && image) {
        let bytes;
        try {
          bytes = await readFile(join(imageDirectory, image[1]));
        } catch (error) {
          if (error.code === 'ENOENT') fail(404, 'image_not_found', 'Image not found.');
          throw error;
        }
        response.writeHead(200, {
          'Content-Type': 'image/webp', 'Content-Length': bytes.length,
          'Cache-Control': 'public, max-age=31536000, immutable',
        });
        response.end(method === 'HEAD' ? undefined : bytes);
        return;
      }
      if (pathname === '/api/quote' && method === 'POST') {
        json(response, 201, quotes.createCart());
        return;
      }
      if (pathname === '/api/quote' && method === 'GET') {
        json(response, 200, cartResult(catalog, quotes.getCart(cartToken(request))));
        return;
      }
      const line = cartLineRoute.exec(pathname);
      if (line && ['POST', 'PUT', 'DELETE'].includes(method)) {
        const token = cartToken(request);
        let quantity = null;
        if (method !== 'DELETE') {
          lookup(catalog, line[1]);
          const data = await readJson(request);
          quantity = integer(data.quantity, 'quantity', 1, 999999);
        }
        json(response, 200, cartResult(catalog, quotes.updateCart(token, line[1], quantity, method === 'POST')));
        return;
      }
      if (pathname === '/api/inquiries' && method === 'POST') {
        const key = request.headers['idempotency-key'] ?? null;
        if (key !== null && !/^[A-Za-z0-9._-]{16,128}$/.test(key)) {
          fail(400, 'invalid_idempotency_key', 'Use a unique idempotency key of 16 to 128 characters.');
        }
        const { payload, request: data } = inquiryData(await readJson(request), catalog);
        const result = quotes.addInquiry(payload, key, data, mailConfigured);
        if (!result) fail(409, 'inquiry_conflict', 'The idempotency key was already used with different details.');
        json(response, result.created ? 202 : 200, { inquiryId: result.id, notification: result.state });
        return;
      }
      fail(404, 'not_found', 'Route not found.');
    } catch (error) {
      if (response.destroyed) return;
      if (error instanceof RequestError) {
        json(response, error.status, { error: { code: error.code, message: error.message } });
        return;
      }
      console.error('API request failed', error.code ?? error.name);
      json(response, 500, { error: { code: 'internal_error', message: 'Unable to complete the request.' } });
    }
  });
}
