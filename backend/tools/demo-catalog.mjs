import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath, pathToFileURL } from 'node:url';

export function makeDemoCatalog(directory) {
  mkdirSync(join(directory, 'images'), { recursive: true });
  const schema = readFileSync(new URL('../database/catalog.sql', import.meta.url), 'utf8');
  const db = new DatabaseSync(join(directory, 'catalog.sqlite'));
  try {
    db.exec(schema);
    db.prepare('INSERT INTO products VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(
      'sample-01', 'Air Intake Hose', 'air-intake-hose',
      '["Example Make"]', '["DEMO-001","000123"]', '["Example model"]', null, 'air intake hose example make example model',
    );
    db.prepare('INSERT INTO product_oem VALUES (?, ?), (?, ?)').run('sample-01', 'DEMO001', 'sample-01', '000123');
    db.prepare('INSERT INTO product_makes VALUES (?, ?)').run('sample-01', 'Example Make');
    writeFileSync(join(directory, 'demo.json'), '{"synthetic":true}\n');
  } finally {
    db.close();
  }
}

if (import.meta.url === pathToFileURL(resolve(process.argv[1] ?? '.')).href) {
  const destination = fileURLToPath(new URL('../../demo-data/', import.meta.url));
  makeDemoCatalog(destination);
  console.log('Synthetic catalog created in ' + destination);
}
