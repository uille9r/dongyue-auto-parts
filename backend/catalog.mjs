import { DatabaseSync } from 'node:sqlite';

const categoryLabels = {
  'air-intake-hose': 'Air Intake Hoses',
  'radiator-hose': 'Radiator Hoses',
  'stabilizer-bar-bushing': 'Stabilizer Bar Bushings',
  'suspension-bump-stop': 'Suspension Bump Stops',
  'strut-mount-pad': 'Strut Mount Pads',
  'spring-pad': 'Spring Pads',
  washer: 'Washers',
};

const normalize = (value) => value.normalize('NFKC').trim().toLowerCase();
const compact = (value) => normalize(value).toUpperCase().replace(/[^A-Z0-9]/g, '');
const imagePath = (file) => file ? '/api/images/' + file : null;

function product(row, detail = false) {
  const result = {
    id: row.id,
    name: row.name,
    category: categoryLabels[row.category] ?? row.name,
    categoryId: row.category,
    makes: JSON.parse(row.makes),
    references: JSON.parse(row.numbers),
    image: imagePath(row.image),
  };
  if (detail) result.fitmentSource = JSON.parse(row.fitment);
  return result;
}

export function openCatalog(path) {
  const db = new DatabaseSync(path, { readOnly: true });
  const byId = db.prepare('SELECT * FROM products WHERE id = ?');
  const makes = db.prepare('SELECT DISTINCT make FROM product_makes ORDER BY make');
  // Prefer a photo specific to one make. Use the same tie-breakers as the unfiltered catalog.
  const brandPhotos = db.prepare(`
    WITH ranked AS (
      SELECT m.make, p.image, ROW_NUMBER() OVER (
        PARTITION BY m.make
        ORDER BY p.image IS NULL, json_array_length(p.makes), p.category, p.id
      ) AS position
      FROM product_makes m JOIN products p ON p.id = m.product_id
    )
    SELECT make, image FROM ranked WHERE position = 1 ORDER BY make
  `);
  const categories = db.prepare('SELECT DISTINCT category FROM products ORDER BY category');
  return {
    get(id) {
      const row = byId.get(id);
      return row ? product(row, true) : null;
    },
    brands() {
      return { brands: brandPhotos.all().map(({ make, image }) => ({ name: make, image: imagePath(image) })) };
    },
    filters() {
      return {
        makes: makes.all().map((row) => row.make),
        categories: categories.all().map(({ category }) => ({ id: category, label: categoryLabels[category] ?? category })),
      };
    },
    search({ q, make, category, page, pageSize }) {
      const clauses = [];
      const params = [];
      const oem = compact(q);
      const words = normalize(q).split(/\s+/).filter(Boolean);
      if (words.length) {
        const keyword = words.map(() => 'instr(p.search_text, ?) > 0').join(' AND ');
        clauses.push(oem
          ? '(' + keyword + ' OR EXISTS (SELECT 1 FROM product_oem o WHERE o.product_id = p.id AND instr(o.code, ?) > 0))'
          : '(' + keyword + ')');
        params.push(...words);
        if (oem) params.push(oem);
      }
      if (make) {
        clauses.push('EXISTS (SELECT 1 FROM product_makes m WHERE m.product_id = p.id AND m.make = ? COLLATE NOCASE)');
        params.push(make);
      }
      if (category) {
        clauses.push('p.category = ?');
        params.push(category);
      }
      const where = clauses.length ? ' WHERE ' + clauses.join(' AND ') : '';
      const rank = oem ? 'EXISTS (SELECT 1 FROM product_oem o WHERE o.product_id = p.id AND o.code = ?) DESC, ' : '';
      const total = db.prepare('SELECT count(*) AS n FROM products p' + where).get(...params).n;
      const rows = db.prepare(
        'SELECT p.* FROM products p' + where + ' ORDER BY ' + rank +
        'p.image IS NULL, p.category, p.id LIMIT ? OFFSET ?',
      ).all(...params, ...(oem ? [oem] : []), pageSize, (page - 1) * pageSize);
      return { products: rows.map((row) => product(row)), page, pageSize, total };
    },
    close() {
      db.close();
    },
  };
}
