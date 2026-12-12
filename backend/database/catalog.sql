CREATE TABLE products (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  makes TEXT NOT NULL,
  numbers TEXT NOT NULL,
  fitment TEXT NOT NULL,
  image TEXT,
  search_text TEXT NOT NULL
);

CREATE TABLE product_oem (
  product_id TEXT NOT NULL REFERENCES products(id),
  code TEXT NOT NULL,
  PRIMARY KEY(product_id, code)
);
CREATE INDEX product_oem_code ON product_oem(code);

CREATE TABLE product_makes (
  product_id TEXT NOT NULL REFERENCES products(id),
  make TEXT NOT NULL,
  PRIMARY KEY(product_id, make)
);
CREATE INDEX product_makes_make ON product_makes(make);
CREATE INDEX products_category ON products(category);
