from pathlib import PurePosixPath
from xml.etree import ElementTree as ET
import posixpath
import re

S = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
XDR = 'http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing'
A = 'http://schemas.openxmlformats.org/drawingml/2006/main'

def xml(book, path):
    return ET.fromstring(book.read(path))

def relationships(book, path):
    p = PurePosixPath(path)
    relpath = str(p.parent / '_rels' / (p.name + '.rels'))
    if relpath not in book.namelist():
        return {}
    return {rel.get('Id'): posixpath.normpath(posixpath.join(str(p.parent), rel.get('Target'))).lstrip('/')
            for rel in xml(book, relpath) if rel.get('TargetMode') != 'External'}

def sheets(book):
    source = 'xl/workbook.xml'
    rel = relationships(book, source)
    return [(n.get('name'), rel[n.get(f'{{{R}}}id')]) for n in xml(book, source).iter(f'{{{S}}}sheet')]

def strings(book):
    if 'xl/sharedStrings.xml' not in book.namelist():
        return []
    return [''.join(n.text or '' for n in item.iter(f'{{{S}}}t')) for item in xml(book, 'xl/sharedStrings.xml')]

def read_rows(tree, shared):
    for row in tree.iter(f'{{{S}}}row'):
        cells = {}
        for cell in row.findall(f'{{{S}}}c'):
            value = cell.findtext(f'{{{S}}}v')
            kind = cell.get('t')
            formula = cell.findtext(f'{{{S}}}f')
            if formula and 'DISPIMG' in formula:
                value = formula
            elif kind == 's' and value is not None:
                value = shared[int(value)]
            elif kind == 'inlineStr':
                value = ''.join(n.text or '' for n in cell.iter(f'{{{S}}}t'))
            elif kind == 'e':
                value = None
            if value is not None and value.strip():
                cells[re.match(r'[A-Z]+', cell.get('r')).group(0)] = value
        if cells:
            yield int(row.get('r')), cells

def drawings(book, path, tree):
    ids = relationships(book, path)
    for drawing in tree.findall(f'{{{S}}}drawing'):
        drawpath = ids[drawing.get(f'{{{R}}}id')]
        rel = relationships(book, drawpath)
        for anchor in xml(book, drawpath):
            start = anchor.find(f'{{{XDR}}}from')
            if start is None:
                continue
            for pic in anchor.iter(f'{{{A}}}blip'):
                target = rel.get(pic.get(f'{{{R}}}embed'))
                if target:
                    yield (int(start.findtext(f'{{{XDR}}}row')) + 1, int(start.findtext(f'{{{XDR}}}col')) + 1, target)
