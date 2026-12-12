import { existsSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeApi } from './api.mjs';
import { openCatalog } from './catalog.mjs';
import { openQuotes } from './quotes.mjs';
import { createMailer, scheduleMail } from './mail.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const host = process.env.HOST ?? '127.0.0.1';
const port = Number(process.env.PORT ?? 8080);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT must be between 1 and 65535.');
const data = resolve(process.env.CATALOG_DIR ?? join(root, 'data'));
if (process.env.NODE_ENV === 'production' && existsSync(join(data, 'demo.json'))) {
  throw new Error('Production requires a reviewed catalog.');
}
const state = resolve(process.env.STATE_DIR ?? join(root, 'state'));
const origins = (process.env.CORS_ORIGINS ?? '').split(',').map((value) => value.trim()).filter(Boolean);
const send = await createMailer(process.env);
const catalog = openCatalog(join(data, 'catalog.sqlite'));
mkdirSync(state, { recursive: true });
const quotes = openQuotes(join(state, 'quotes.sqlite'));
const server = makeApi({ catalog, quotes, imageDirectory: join(data, 'images'), origins, mailConfigured: Boolean(send) });
const stopMail = scheduleMail(quotes, send);
server.listen(port, host, () => console.log('Dongyue API listening on ' + host + ':' + port));

let closing = false;
function shutdown() {
  if (closing) return;
  closing = true;
  server.close(async () => {
    await stopMail();
    quotes.close();
    catalog.close();
  });
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
