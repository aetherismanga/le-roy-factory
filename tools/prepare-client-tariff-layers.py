"""Prepare private, redacted tariff templates. No price data enters Git or logs.

Only version-pinned supplier layouts are accepted. Product dimensions, quantities,
percentages and identifiers are not monetary tokens and must remain unchanged.
"""
import argparse
import hashlib
import io
import json
import pathlib
import re
import subprocess
import csv

import fitz

DECIMAL = re.compile(r"(?<![\w.,])(?:\d{1,3}(?:\.\d{3})+|\d+),\d{2}(?![\w.,])")
NUMBER = r"(?:\d{1,3}(?:[.\u00a0 ]\d{3})+|\d+)(?:,\d{2})?"
MONEY = re.compile(r"(?<![\w.,])(" + NUMBER + r")\s*€|€\s*(" + NUMBER + r")(?![\w.,])")


def amount(text):
    return float(text.replace('\u00a0', '').replace(' ', '').replace('.', '').replace(',', '.'))


def line_records(page):
    for block in page.get_text('rawdict')['blocks']:
        for line in block.get('lines', []):
            chars = [(char, span) for span in line['spans'] for char in span['chars']]
            if chars:
                yield ''.join(char['c'] for char, _ in chars), chars


def entry(chars, start, end, page_number):
    selected = chars[start:end]
    rect = fitz.Rect(selected[0][0]['bbox'])
    for char, _ in selected[1:]:
        rect |= fitz.Rect(char['bbox'])
    span = selected[0][1]
    return {'page': page_number, 'rect': list(rect), 'amount': amount(''.join(c['c'] for c, _ in selected)),
            'size': span['size'], 'font': 'Times-Roman' if 'Times' in span['font'] else 'Helvetica',
            'color': span['color'], 'baseline': selected[0][0]['origin'][1]}


def text_prices(page, page_number, mode):
    records = list(line_records(page))
    headers = []
    if mode == 'saxso-public':
        for text, chars in records:
            for match in re.finditer(r'€\s*/\s*[A-Za-z²2]+', text, re.I):
                box = fitz.Rect(chars[match.start()][0]['bbox'])
                box |= fitz.Rect(chars[match.end()-1][0]['bbox'])
                headers.append(box)
    result = []
    for text, chars in records:
        # Commercial order thresholds and percentages are conditions, not prices.
        if re.search(r'achats? supérieurs?|riduzione.*acquist|command[ei].*minim', text, re.I):
            continue
        spans = set()
        for match in MONEY.finditer(text):
            spans.add(match.span(1) if match.group(1) is not None else match.span(2))
        if mode in ('decimal', 'saxso-net', 'saxso-public', 'petracers', 'fenice-world'):
            for match in DECIMAL.finditer(text):
                if re.search(r'[x×%]', text[max(0, match.start()-2):match.start()] + text[match.end():match.end()+2], re.I):
                    continue
                spans.add(match.span())
        for start, end in sorted(spans):
            item = entry(chars, start, end, page_number)
            if mode == 'fenice-world' and not (429 <= item['rect'][0] <= 448 and 130 <= item['rect'][1] <= 700):
                continue  # NET price column only, not list prices, packaging or technical data.
            if mode == 'saxso-net' and item['rect'][0] <= 480:
                continue
            if mode == 'petracers' and page_number > 0:
                continue  # subsequent pages contain packaging and dimensions
            if mode == 'saxso-public' and not any(a <= start and end <= b for a, b in [m.span(1) if m.group(1) else m.span(2) for m in MONEY.finditer(text)]):
                center = (item['rect'][0] + item['rect'][2]) / 2
                preceding = [box for box in headers if box.y1 < item['rect'][1]]
                if not preceding:
                    continue
                latest = max(box.y1 for box in preceding)
                row = [box for box in preceding if abs(box.y1-latest) < 20]
                if not any(abs((box.x0+box.x1)/2-center) < 21 for box in row):
                    continue
            result.append(item)
    return result


def view_prices(page, page_number, output):
    # This pinned VIEW original is a scan. Read only the known monetary cells;
    # never OCR/rewrite formats, labels, dates, percentages or telephone numbers.
    rows = ([150.5,161,171.5], [187.8,203.8,214.3,230.3,246,256.5,272.3,293.5,319,345,365.5,381,396.5,417.3,438.3])
    cells = []
    if page_number == 0:
        cells += [(y,391,413) for y in rows[0]]
        cells += [(y,x,x+23) for y in rows[1] for x in (353.5,432)]
        cells += [(y,x,x+23) for y in (502,512.3,522.8,533.3) for x in (351.5,430.5)]
        cells.append((453.7,418,435))
    else:
        cells += [(y,x,x+25) for y in (163.2,184,204.7,225.5,241,257,277.8,299,319.8,340.5,361.3) for x in (321.5,418)]
        cells.append((377,217,233))
    result = []
    for index, (y, left, right) in enumerate(cells):
        rect = fitz.Rect(left,y-.5,right,y+8.5)
        png = output / f'view-{page_number}-{index}.png'
        page.get_pixmap(matrix=fitz.Matrix(6,6), clip=rect).save(png)
        text = subprocess.check_output(['tesseract',str(png),'stdout','--psm','7','-c','tessedit_char_whitelist=0123456789,.'],stderr=subprocess.DEVNULL).decode().strip()
        png.unlink()
        text = text.strip('.,')
        match = re.fullmatch(r'\d+(?:[,.]\d{2})?',text)
        if not match:
            raise ValueError(f'Uncertain VIEW monetary cell: page {page_number+1}, cell {index}')
        result.append({'page':page_number,'rect':list(rect),'amount':float(text.replace(',','.')),'size':8.3,'font':'Times-Roman','color':0,'baseline':y+7.5})
    return result


def prepare(source, spec, output):
    data = source.read_bytes()
    digest = hashlib.sha256(data).hexdigest()
    if digest != spec['sha256']:
        raise ValueError('Supplier PDF revision changed: '+source.name)
    document = fitz.open(stream=data,filetype='pdf')
    entries = []
    for index, page in enumerate(document):
        if spec['mode'] == 'view':
            entries += view_prices(page,index,output)
        elif spec['mode'] != 'no-prices':
            entries += text_prices(page,index,spec['mode'])
    if 'count' in spec and len(entries) != spec['count']:
        raise ValueError('Unexpected monetary cell count: '+source.name)
    amounts_hash=hashlib.sha256(json.dumps([item['amount'] for item in entries],separators=(',',':')).encode()).hexdigest()
    if amounts_hash != spec['amountsSha256']:
        raise ValueError('Monetary extraction changed: '+source.name)
    target = output / digest
    target.mkdir(exist_ok=True)
    for item in entries:
        page=document[item['page']]
        rect=fitz.Rect(item['rect'])
        if spec['mode']=='view':
            sample=page.get_pixmap(matrix=fitz.Matrix(3,3),clip=rect,colorspace=fitz.csRGB)
            pixels=sample.samples
            background=tuple(sorted(pixels[channel::3])[int(len(pixels)/3*.75)] for channel in range(3))
            page.add_redact_annot(rect,fill=tuple(value/255 for value in background))
        else:
            # A narrow strip removes the selected text glyphs without touching
            # characters on closely spaced neighbouring lines or table fills.
            y=item['baseline']-item['size']*.3
            page.add_redact_annot(fitz.Rect(rect.x0,y-.2,rect.x1,y+.2),fill=False)
    for page in document:
        page.apply_redactions(images=2 if spec['mode']=='view' else 0,graphics=0,text=0)
    template = document.tobytes(garbage=4,deflate=True)
    (target/'template.pdf').write_bytes(template)
    manifest = {'version':1,'sourceSha256':digest,'templateSha256':hashlib.sha256(template).hexdigest(),'pages':len(document),'entries':entries}
    (target/'layout.json').write_text(json.dumps(manifest),encoding='utf-8')
    print(json.dumps({'tariff':source.stem,'pages':len(document),'monetaryCells':len(entries),'sourceSha256':digest}),flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('input')
    parser.add_argument('output')
    parser.add_argument('--registry',default='functions/client-tariff-sources.json')
    args = parser.parse_args()
    output = pathlib.Path(args.output)
    output.mkdir(parents=True,exist_ok=True)
    registry = json.loads(pathlib.Path(args.registry).read_text())
    for name,spec in registry.items():
        if not spec.get('lazyDrive'):
            prepare(pathlib.Path(args.input)/(name+'.pdf'),spec,output)
