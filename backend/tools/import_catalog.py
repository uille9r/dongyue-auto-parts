"""Build a fresh catalog from the customer-supplied XLSX files."""
import argparse
from collections import Counter, defaultdict
from hashlib import sha256
from io import BytesIO
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile
import json
import re
import sqlite3
import unicodedata

from PIL import Image, ImageOps
from ooxml import drawings, read_rows, sheets, strings, xml

CATEGORIES = {
    'air-intake-hose': ('Air intake hose', r'进气软管|air\s+hose'),
    'radiator-hose': ('Radiator hose', r'散热器软管|r[ao]di[ao]tor\s+hose|rodiotor\s+hose'),
    'stabilizer-bar-bushing': ('Stabilizer bar bushing', r'平衡杆衬套|balanc\w+\s+(pole|rod)\s+bushing'),
    'suspension-bump-stop': ('Suspension bump stop', r'悬架缓冲胶|聚氨酯缓冲块|buffer\s+(block|rubber)'),
    'strut-mount-pad': ('Strut mount pad', r'前机[上下]胶垫|rubber\s+pad'),
    'spring-pad': ('Spring pad', r'后机弹簧垫|spring\s+washer'),
    'washer': ('Washer', r'^垫片$'),
}
MAKES = {
    'Audi': r'audi|奥迪',
    'BMW': r'bmw|宝马',
    'Buick': r'buick|别克',
    'Cadillac': r'cadillac|凯迪拉克',
    'Chevrolet': r'chevrolet|雪佛兰|爱唯欧',
    'Chrysler': r'chrysler|克莱斯勒',
    'Citroën': r'citro[eë]n|雪铁龙',
    'Daewoo': r'daewoo|大宇',
    'Fiat': r'fiat|菲亚特',
    'Ford': r'ford|福特|蒙迪欧|新嘉年华',
    'Honda': r'honda|本田',
    'Hyundai': r'hyundai|现代',
    'Isuzu': r'isuzu|五十铃',
    'Jaguar': r'jaguar|捷豹',
    'Jeep': r'jeep|吉普',
    'Kia': r'kia|起亚',
    'Land Rover': r'land\s*rover|range\s*rover|路虎|揽胜|揽运',
    'Mazda': r'mazda|马自达',
    'Mercedes-Benz': r'mercedes(?:[- ]benz)?|benz|奔驰',
    'Mitsubishi': r'mitsubishi|三菱',
    'Nissan': r'nissan|尼桑|日产',
    'Oldsmobile': r'oldsmobile|奥兹莫比尔',
    'Opel': r'opel|欧宝',
    'Renault': r'renault|雷诺',
    'SEAT': r'seat|西雅特',
    'Škoda': r'[sš]koda|斯柯达',
    'SsangYong': r'ssangyong|双龙',
    'Subaru': r'subaru|斯巴鲁',
    'Suzuki': r'suzuki|铃木',
    'Toyota': r'toyota|丰田',
    'Volkswagen': r'volkswagen|vw|大众',
    'Volvo': r'volvo|沃尔沃',
}
MAKE_PATTERNS = {name: re.compile(rf'(?<![a-z])(?:{pattern})(?![a-z])', re.I | re.ASCII)
                 for name, pattern in MAKES.items()}
GROUPED_CODES = [
    r'\d{4} \d{4} \d{3}', r'[A-Z]\d{3} \d{3} \d{2} \d{2}', r'\d{3} \d{3} \d{3}[A-Z]{0,2}',
    r'\d[A-Z]?[A-Z0-9] \d{3} \d{3}[A-Z]{0,2}', r'OK \d{3} \d{2} \d{3}',
    r'[A-Z]{2} \d{6}', r'[A-Z0-9]{4} [A-Z0-9]{6,8}',
]
CODE_TOKEN = re.compile('|'.join(GROUPED_CODES + [r'[A-Z0-9]+(?:[-.][A-Z0-9]+)*']), re.I | re.ASCII)

def compact(code):
    return re.sub(r'[^A-Z0-9]', '', code.upper())

def codes_from(raw):
    if not raw or re.search(r'[/+()：:]|\d[，,]\d{1,3}(?:\D|$)', raw) or not raw.isascii():
        return []
    codes = []
    remaining = raw.strip().upper()
    while remaining:
        match = CODE_TOKEN.match(remaining)
        if not match:
            return []
        code = match.group()
        tail = remaining[match.end():]
        joined = compact(code)
        if not 5 <= len(joined) <= 17 or not re.search(r'\d', joined):
            return []
        if tail and not re.match(r'[\s,;.]', tail):
            return []
        if joined not in {compact(existing) for existing in codes}:
            codes.append(code)
        remaining = tail.lstrip(' \t\n\r,;.')
    return codes

def extract_photo(book, path, images):
    with Image.open(BytesIO(book.read(path))) as original:
        photo = ImageOps.exif_transpose(original).convert('RGBA')
        photo.thumbnail((920, 920), Image.Resampling.LANCZOS)
        matte = Image.new('RGBA', photo.size, 'white')
        matte.alpha_composite(photo)
        result = BytesIO()
        matte.convert('RGB').save(result, format='WEBP', quality=86, method=4)
    blob = result.getvalue()
    filename = sha256(blob).hexdigest()[:32] + '.webp'
    (images / filename).write_bytes(blob)
    return filename

def text_value(row, column):
    return row.get(column, '').strip()

def add_catalogue_row(row, locator, supplemental):
    raw = text_value(row, 'D')
    kind = text_value(row, 'B')
    makes = text_value(row, 'E')
    supplemental.append({**locator, 'name': kind, 'itemNumber': raw, 'vehicleText': makes})

def prepare(source_dir, target, sample_codes):
    files = sorted(source_dir.rglob('*.xlsx'))
    files = [f for f in files if not f.name.startswith('~$')]
    if not files:
        raise ValueError('No XLSX files found')
    images = target / 'images'
    images.mkdir()
    reports = target / 'reports'
    reports.mkdir()
    review, supplemental, stats, records = [], [], {}, {}
    for file in sorted(files, key=lambda f: (f.name.split('（')[0] in ['Japanese', 'Korea', 'USA', 'European'], f.name)):
        tally = Counter()
        stats[file.name] = tally
        with ZipFile(file) as book:
            shared = strings(book)
            seen_media = {}
            for title, path in sheets(book):
                tree = xml(book, path)
                rows = dict(read_rows(tree, shared))
                if not rows:
                    continue
                general = rows.get(1, {}).get('D', '').strip().lower() == 'item no'
                anchors = defaultdict(list)
                if not general:
                    for row, column, media in drawings(book, path, tree):
                        if column == 4 and media not in anchors[row]:
                            anchors[row].append(media)
                for row, cells in rows.items():
                    if row == 1:
                        continue
                    tally['read'] += 1
                    locator = dict(workbook=file.name, sheet=title, row=row)
                    if general:
                        add_catalogue_row(cells, locator, supplemental)
                        tally['supplemental'] += 1
                        continue
                    raw_oem = text_value(cells, 'C')
                    original_name = text_value(cells, 'B')
                    fitment = ' '.join(text_value(cells, 'A').split())
                    makes = [name for name, pattern in MAKE_PATTERNS.items() if pattern.search(fitment)]
                    category = next((key for key, (_, pattern) in CATEGORIES.items()
                                     if re.search(pattern, original_name, re.I)), None)
                    codes = codes_from(unicodedata.normalize('NFKC', raw_oem))
                    source = {**locator, 'oemCell': f'C{row}', 'oemText': raw_oem, 'vehicleText': fitment,
                              'productName': original_name, 'imageParts': anchors[row]}
                    reasons = [reason for field, reason in [(makes, 'unmapped_make'), (category, 'unmapped_category'),
                                                           (codes, 'missing_or_ambiguous_oem')] if not field]
                    if reasons:
                        review.append({**source, 'reasons': reasons})
                        tally['held'] += 1
                        continue
                    keys = sorted(compact(code) for code in codes)
                    group = (category, tuple(makes), tuple(keys))
                    fitment_key = unicodedata.normalize('NFKC', fitment).casefold()
                    product = records.get(group)
                    if product is None:
                        stable_key = '|'.join([category, *makes, ':', *keys])
                        id_ = sha256(stable_key.encode()).hexdigest()[:24]
                        product = dict(id=id_, name=CATEGORIES[category][0], category=category, makes=makes,
                                       oemNumbers=codes, fitment=[], image=None, sources=[])
                        records[group] = product
                        tally['unique'] += 1
                    else:
                        tally['duplicates'] += 1
                    product['sources'].append(source)
                    if fitment and all(old.casefold() != fitment_key for old in product['fitment']):
                        product['fitment'].append(fitment)
                    media = anchors[row]
                    if len(media) != 1:
                        review.append({**source, 'productId': product['id'],
                                       'reasons': ['no_image_anchor' if not media else 'multiple_image_anchors']})
                        continue
                    if media[0] not in seen_media:
                        try:
                            seen_media[media[0]] = extract_photo(book, media[0], images)
                        except (OSError, ValueError, KeyError, Image.DecompressionBombError):
                            seen_media[media[0]] = None
                    current_image = seen_media[media[0]]
                    if not current_image:
                        review.append({**source, 'productId': product['id'], 'reasons': ['unreadable_image']})
                    elif not product['image']:
                        product['image'] = current_image
                    elif current_image != product['image']:
                        review.append({**source, 'productId': product['id'], 'reasons': ['duplicate_with_alternative_image']})

    all_products = list(records.values())
    by_code = defaultdict(list)
    for product in all_products:
        for code in product['oemNumbers']:
            by_code[compact(code)].append(product)
    overlap = [{'normalizedOem': code, 'productIds': [product['id'] for product in items]}
               for code, items in sorted(by_code.items()) if len(items) > 1]
    for row in supplemental:
        refs = codes_from(unicodedata.normalize('NFKC', row['itemNumber']))
        row['matchingProductIds'] = sorted({p['id'] for ref in refs for p in by_code[compact(ref)]})
    summary = {
        'workbooks': stats, 'inputRows': sum(tally['read'] for tally in stats.values()),
        'catalogProducts': len(all_products), 'productsWithImage': sum(bool(p['image']) for p in all_products),
        'duplicateRows': sum(tally['duplicates'] for tally in stats.values()),
        'reviewHeldRows': sum(tally['held'] for tally in stats.values()),
        'supplementalRows': len(supplemental),
        'supplementalRowsWithCodeMatch': sum(bool(row['matchingProductIds']) for row in supplemental),
        'overlappingCodes': len(overlap),
    }
    if not all_products:
        raise ValueError('No products passed validation')
    used = {p['image'] for p in all_products}
    for image in images.glob('*.webp'):
        if image.name not in used:
            image.unlink()
    write_database(target / 'catalog.sqlite', all_products)
    sample = []
    for make, code in sample_codes:
        matches = [item for item in by_code[compact(code)] if make in item['makes']]
        if len(matches) == 1 and matches[0]['image']:
            sample.append(matches[0])
    (target / 'sample-products.json').write_text(json.dumps(sample, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
    for name, result in [('import-summary', summary), ('review', review), ('provenance', [
        {'id': p['id'], 'sources': p['sources']} for p in all_products
    ]), ('oem-overlaps', overlap), ('supplemental-catalog', supplemental)]:
        (reports / f'{name}.json').write_text(json.dumps(result, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    return summary

def write_database(path, products):
    with sqlite3.connect(path) as db:
        schema = Path(__file__).resolve().parent.parent / 'database' / 'catalog.sql'
        db.executescript(schema.read_text(encoding='utf-8'))
        for p in products:
            terms = [p['name'], *p['makes'], *p['fitment'], *(r['productName'] for r in p['sources'])]
            db.execute('INSERT INTO products VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
                       (p['id'], p['name'], p['category'], json.dumps(p['makes']), json.dumps(p['oemNumbers']),
                        json.dumps(p['fitment'], ensure_ascii=False), p['image'], ' '.join(terms).lower()))
            db.executemany('INSERT INTO product_oem VALUES (?, ?)', [(p['id'], compact(c)) for c in p['oemNumbers']])
            db.executemany('INSERT INTO product_makes VALUES (?, ?)', [(p['id'], m) for m in p['makes']])

if __name__ == '__main__':
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument('source_dir', type=Path)
    args.add_argument('output_dir', type=Path)
    args.add_argument('--sample-list', type=Path, help='Private JSON file containing [make, OEM] pairs')
    config = args.parse_args()
    if not config.source_dir.is_dir() or config.output_dir.exists():
        args.error('Source must be an existing directory and output must be a new directory')
    sample_codes = json.loads(config.sample_list.read_text(encoding='utf-8')) if config.sample_list else []
    if not isinstance(sample_codes, list) or any(
        not isinstance(pair, list) or len(pair) != 2 or not all(isinstance(value, str) for value in pair)
        for pair in sample_codes
    ):
        args.error('--sample-list must contain an array of [make, OEM] string pairs')
    config.output_dir.parent.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(prefix='catalog-build-', dir=config.output_dir.parent) as temporary:
        stage = Path(temporary) / 'catalog'
        stage.mkdir()
        result = prepare(config.source_dir.resolve(), stage, sample_codes)
        stage.rename(config.output_dir)
    print(json.dumps({key: value for key, value in result.items() if key != 'workbooks'}))
