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

function product(row, detail = false) {
  const result = {
    id: row.id,
    name: row.name,
    category: categoryLabels[row.category] ?? row.name,
    categoryId: row.category,
    makes: JSON.parse(row.makes),
    references: JSON.parse(row.numbers),
    image: row.image ? '/api/images/' + row.image : null,
  };
  if (detail) result.fitmentSource = JSON.parse(row.fitment);
  return result;
}

export function openCatalog(path) {
  const db = new DatabaseSync(path, { readOnly: true });
  const byId = db.prepare('SELECT * FROM products WHERE id = ?');
  const makes = db.prepare('SELECT DISTINCT make FROM product_makes ORDER BY make');
  const categories = db.prepare('SELECT DISTINCT category FROM products ORDER BY category');
  return {
    get(id) {
      const row = byId.get(id);
      return row ? product(row, true) : null;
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
