"""Rebuild the selectable merchandising from Ghislaine's full 136-page PDF.

Only printed, unambiguous merchandising references are selectable. Tile
references mentioned in a merchandising description are not orderable here.
"""
import argparse
from concurrent.futures import ProcessPoolExecutor
import hashlib
import json
from pathlib import Path
import re
import shutil

import fitz
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
TITLE = 'Merchandising Elios 2027'
ORIGINAL = 'Elios_Merchandising_2027.pdf'
VERSION = '20261202-elios-v9-merchandising-2027'
PDF_PATH = 'assets/pdf/elios-merchandising-2027.pdf'
IMAGE_DIR = 'assets/img/elios-merchandising-2027'
CATALOGUES = ['assets/data/elios-samples.json', 'functions/elios-samples-catalogue.json']
CODE = re.compile(r'^\s*cod\.\s*(E[A-Z0-9]{4,8}|[0-9]{3}[A-Z]{2}[0-9]{2}[A-Z]?|00[0-9]{5})\b', re.I)
PRICE = re.compile(r'^€[ \t]*(\d[\d. \t]*(?:,\d{1,2})?)[ \t]*$', re.M)
BLOCKED = {'ESTI06', 'EMNB04', 'E99179'}  # Reused/inconsistent printed labels; no substitution.
SECTIONS = (
    (2, 'Socles et présentoirs'), (7, 'OUTDOOR'), (10, 'POOL'), (12, 'ALLURE'),
    (15, 'AZULI MOOD'), (20, 'BAVARIA STONE'), (22, 'BELGIAN MOOD'), (23, 'BROOKLYN'),
    (28, 'CLAY'), (30, 'CRETA'), (35, 'D_ESIGN EVO'), (38, 'DECO'), (40, 'DOLOMITI'),
    (43, 'DOMUS'), (47, 'DUST'), (51, 'DYNASTY'), (58, 'GLOW'), (62, 'GOLDEN HOUR'),
    (66, 'HEXAGON'), (68, 'MARECHIARO'), (70, 'MILLENNIUM QUARTZ'), (76, 'MONTBLANC'),
    (82, 'MYSTERIUM'), (85, 'QUERCIA'), (87, 'ROMA'), (90, 'SEDIMENTI'), (100, 'SEGMENTO'),
    (104, 'SHELL'), (109, 'SKULTURA'), (110, 'SLATE'), (114, 'STONE ICON'),
    (123, 'TERRAFORMA'), (124, 'TERRE ETRUSCHE'), (127, 'VENERE'), (132, 'YOSEMITE'),
)


def collection_for(number):
    return next(name for first, name in reversed(SECTIONS) if first <= number)


def make_entries(block):
    lines = block.splitlines()
    for i, line in enumerate(lines):
        match = CODE.match(line)
        if not match:
            continue
        description = [line[match.end():].strip(' :-')]
        for item in lines[i + 1:]:
            if item.lstrip().startswith('€') or re.match(r'^\s*(cod\.|misure\b)', item, re.I):
                break
            description.append(item.strip())
        tail = []
        for item in lines[i + 1:]:
            if re.match(r'^\s*cod\.', item, re.I):
                break
            tail.append(item.strip())
        price = PRICE.search('\n'.join(tail))
        yield match[1].upper(), ' '.join(x for x in description if x), (
            float(price[1].replace(' ', '').replace('.', '').replace(',', '.')) if price else None)


def visual_for(number):
    name = f'page-{number:03}'
    return {'image': f'{IMAGE_DIR}/{name}.webp', 'thumbnail': f'{IMAGE_DIR}/{name}-thumb.webp',
            'page': number, 'book': TITLE}


def render(job):
    source, number = job
    with fitz.open(source) as pdf:
        page = pdf[number - 1]
        # Retain catalogue typography and the exact printed artwork, but omit
        # printed values in the previews, as in the previous catalogue.
        for block in page.get_text('dict', flags=fitz.TEXTFLAGS_TEXT)['blocks']:
            for line in block.get('lines', []):
                if any('€' in span['text'] for span in line['spans']):
                    page.add_redact_annot(fitz.Rect(line['bbox']), fill=(1, 1, 1))
        page.apply_redactions(images=0, graphics=0)
        if '€' in page.get_text():
            raise ValueError(f'Price retained in preview page {number}')
        pix = page.get_pixmap(matrix=fitz.Matrix(2.4, 2.4), alpha=False)
        image = Image.frombytes('RGB', (pix.width, pix.height), pix.samples)
        paths = visual_for(number)
        image.save(ROOT / paths['image'], quality=92, method=4)
        width = 560
        image.thumbnail((width, round(width * image.height / image.width)), Image.Resampling.LANCZOS)
        image.save(ROOT / paths['thumbnail'], quality=85, method=4)


def update(path, reuse_visuals=False):
    data = json.loads((ROOT / CATALOGUES[0]).read_text())
    old = {item['id']: item for item in data['merchandising']}
    pages, matches = [], {}
    with fitz.open(path) as pdf:
        if len(pdf) != 136 or not all(word in pdf[0].get_text().upper() for word in ('STONE ICON', 'AZULI', 'DYNASTY')):
            raise ValueError('Not the expected full merchandising edition')
        for index, page in enumerate(pdf, 1):
            if index == 1:
                continue
            codes = []
            for block in page.get_text('blocks'):
                if block[6] != 0:
                    continue
                for code, description, price in make_entries(block[4]):
                    if code not in BLOCKED and code not in codes:
                        codes.append(code)
                    matches.setdefault(code, []).append((index, description, price))
            if codes:
                pages.append({**visual_for(index), 'codes': codes})
    items = []
    for code, occurrences in matches.items():
        previous = old.get(code, {})
        page_numbers = list(dict.fromkeys(x[0] for x in occurrences))
        first = page_numbers[0]
        collections = list(dict.fromkeys(collection_for(i) for i in page_numbers))
        if collections[0] == 'OUTDOOR' and len(collections) > 1 and not code.startswith('E99'):
            collections.append(collections.pop(0))
        primary = collections[0]
        page_numbers.sort(key=lambda i: collection_for(i) != primary)
        description = next((desc for i, desc, _ in occurrences if i == page_numbers[0] and desc), '')
        price_list = {(value, i) for i, _, value in occurrences if value is not None}
        values = {value for value, _ in price_list}
        value = next(iter(values)) if len(values) == 1 else None
        price_page = min(i for _, i in price_list) if value is not None else None
        item = {'id': code, 'reference': code, 'collection': primary,
                'description': description or previous.get('description') or f'Merchandising Elios · {primary}',
                'unit': 'pièce', 'status': 'Selon disponibilité', 'sourceSheet': TITLE,
                'images': [visual_for(i) for i in page_numbers], 'valueUnitHT': value,
                'payable': False, 'factoryApprovalRequired': True}
        if code in BLOCKED:
            item.update(orderable=False, status='Code fabricant à vérifier', valueUnitHT=None)
            price_page = None
        if code in {'ESTI14', 'ESTI15'}:
            item['dimensions'] = '100 × 200 cm'
        if len(collections) > 1:
            item['relatedCollections'] = collections[1:]
        if price_page is not None:
            item['priceSource'] = {'file': ORIGINAL, 'page': price_page}
        items.append(item)
    if len(items) < 280 or len(pages) < 120:
        raise ValueError('Incomplete merchandising import')
    data.update(version=VERSION, sourceDate='2026-12-02', merchandising=items, documents=pages)
    data.pop('cersaieSupplement', None)
    data['merchandisingCatalogue'] = {'title': TITLE, 'path': PDF_PATH, 'pages': 136}
    data['sources'] = [s for s in data.get('sources', []) if s['file'].lower().endswith('.xlsx')]
    data['sources'].append({'file': ORIGINAL, 'sha256': hashlib.sha256(path.read_bytes()).hexdigest()})
    (ROOT / IMAGE_DIR).mkdir(parents=True, exist_ok=True)
    (ROOT / PDF_PATH).parent.mkdir(parents=True, exist_ok=True)
    if reuse_visuals and not all((ROOT / p[key]).is_file() for p in pages for key in ('image', 'thumbnail')):
        raise ValueError('Missing pre-rendered 2027 assets')
    if not reuse_visuals:
        with ProcessPoolExecutor(max_workers=6) as pool:
            list(pool.map(render, ((str(path), p['page']) for p in pages)))
    shutil.copyfile(path, ROOT / PDF_PATH)
    payload = json.dumps(data, ensure_ascii=False, separators=(',', ':'))
    for catalogue in CATALOGUES:
        (ROOT / catalogue).write_text(payload)
    print(f'{sum(item.get("orderable", True) for item in items)} selectable references, {len(pages)} illustrated pages, '
          f'{len(matches.keys() - old.keys())} additions, {len(old.keys() - matches.keys())} replaced entries')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    parser.add_argument('--reuse-visuals', action='store_true')
    args = parser.parse_args()
    update(args.source.resolve(), args.reuse_visuals)
