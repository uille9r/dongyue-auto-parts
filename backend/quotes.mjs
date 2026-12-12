import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

const cartLifetime = 30 * 24 * 60 * 60 * 1000;
const hash = (value) => createHash('sha256').update(value).digest('hex');

export function openQuotes(path) {
  const db = new DatabaseSync(path);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000; PRAGMA foreign_keys = ON;');
  db.exec(
    'CREATE TABLE IF NOT EXISTS carts (token_hash TEXT PRIMARY KEY, expires INTEGER NOT NULL);' +
    'CREATE TABLE IF NOT EXISTS cart_lines (token_hash TEXT REFERENCES carts ON DELETE CASCADE,' +
    ' product_id TEXT, quantity INTEGER NOT NULL, PRIMARY KEY(token_hash, product_id));' +
    'CREATE TABLE IF NOT EXISTS inquiries (id TEXT PRIMARY KEY, created INTEGER NOT NULL,' +
    ' request_key TEXT UNIQUE, request_hash TEXT NOT NULL, payload TEXT NOT NULL,' +
    ' state TEXT NOT NULL, attempts INTEGER NOT NULL DEFAULT 0, next_attempt INTEGER NOT NULL,' +
    ' lease_until INTEGER NOT NULL DEFAULT 0, lease_id TEXT);',
  );
  const getCart = db.prepare('SELECT expires FROM carts WHERE token_hash = ? AND expires > ?');
  const lines = db.prepare('SELECT product_id AS productId, quantity FROM cart_lines WHERE token_hash = ? ORDER BY product_id');
  const updateLine = db.prepare(
    'INSERT INTO cart_lines VALUES (?, ?, ?) ON CONFLICT(token_hash, product_id) DO UPDATE SET quantity=excluded.quantity',
  );
  const deleteLine = db.prepare('DELETE FROM cart_lines WHERE token_hash = ? AND product_id = ?');
  const refresh = db.prepare('UPDATE carts SET expires = ? WHERE token_hash = ?');
  const getInquiry = db.prepare('SELECT id, request_hash, state FROM inquiries WHERE request_key = ?');
  const addInquiry = db.prepare(
    'INSERT INTO inquiries(id, created, request_key, request_hash, payload, state, next_attempt) VALUES (?, ?, ?, ?, ?, ?, ?)' +
    ' ON CONFLICT(request_key) DO NOTHING',
  );
  const leaseInquiry = db.prepare(
    "UPDATE inquiries SET state='sending', attempts=attempts+1, lease_until=?, lease_id=? WHERE id=(" +
    " SELECT id FROM inquiries WHERE (state='queued' AND next_attempt<=?) OR (state='sending' AND lease_until<=?)" +
    " ORDER BY created LIMIT 1) RETURNING id, payload, attempts, lease_id",
  );
  const settle = db.prepare(
    "UPDATE inquiries SET state=?, next_attempt=?, lease_until=0, lease_id=NULL WHERE id=? AND lease_id=?",
  );
  function withCart(token, action) {
    const key = hash(token);
    db.exec('BEGIN IMMEDIATE');
    try {
      const now = Date.now();
      const row = getCart.get(key, now);
      const result = row ? action(key, now) : null;
      db.exec('COMMIT');
      return result;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }
  return {
    createCart() {
      const token = randomBytes(32).toString('base64url');
      const now = Date.now();
      db.prepare('DELETE FROM carts WHERE expires <= ?').run(now);
      db.prepare('INSERT INTO carts VALUES (?, ?)').run(hash(token), now + cartLifetime);
      return { token, items: [] };
    },
    getCart(token) {
      return withCart(token, (key) => ({ items: lines.all(key) }));
    },
    updateCart(token, productId, quantity, increment = false) {
      return withCart(token, (key, now) => {
        if (quantity === null) {
          deleteLine.run(key, productId);
        } else {
          const existing = lines.all(key);
          const current = existing.find((item) => item.productId === productId);
          if (existing.length >= 50 && !current) {
            return { full: true };
          }
          const nextQuantity = increment ? (current?.quantity ?? 0) + quantity : quantity;
          if (nextQuantity > 999999) return { quantityExceeded: true };
          updateLine.run(key, productId, nextQuantity);
        }
        refresh.run(now + cartLifetime, key);
        return { items: lines.all(key) };
      });
    },
    addInquiry(payload, key, request, configured) {
      const digest = hash(JSON.stringify(request));
      const id = randomUUID();
      const now = Date.now();
      const state = configured ? 'queued' : 'disabled';
      const saved = addInquiry.run(id, now, key, digest, JSON.stringify(payload), state, now);
      if (saved.changes) return { id, state, created: true };
      const earlier = getInquiry.get(key);
      if (earlier.request_hash !== digest) return null;
      return { id: earlier.id, state: earlier.state, created: false };
    },
    takeInquiry() {
      const now = Date.now();
      return leaseInquiry.get(now + 5 * 60 * 1000, randomUUID(), now, now);
    },
    completeInquiry(job, sent) {
      const state = sent ? 'sent' : job.attempts >= 10 ? 'failed' : 'queued';
      const delay = Math.min(6 * 60 * 60, 60 * 2 ** (job.attempts - 1));
      settle.run(state, Date.now() + delay * 1000, job.id, job.lease_id);
    },
    close() {
      db.close();
    },
  };
}
