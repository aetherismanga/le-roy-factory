"""Export the interactive reader from the same public PDF as its download link."""
from hashlib import sha256
from pathlib import Path
import re

import fitz
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
PDF = ROOT / "assets/pdf/RANDAL-V04.pdf"
PAGES = ROOT / "assets/img/randal-reader"
READER = ROOT / "randal-catalogue-interactif.html"
# The other index cards use the manufacturer's collection photos.
INDEX_THUMBNAILS = {1, 2, 35, 37, 39, 41, 42, 43}


def export_pages(pdf=PDF, output=PAGES, reader=READER):
    edition = sha256(pdf.read_bytes()).hexdigest()[:16]
    output.mkdir(parents=True, exist_ok=True)
    with fitz.open(str(pdf)) as document:
        if len(document) != 43:
            raise ValueError("Update the Randal V04 section index before publishing a different edition.")
        for number, page in enumerate(document, start=1):
            # ~4 million pixels per A4 page, the previous reader's maximum canvas size.
            zoom = 2380 / max(page.rect.width, page.rect.height)
            pixmap = page.get_pixmap(matrix=fitz.Matrix(zoom, zoom), colorspace=fitz.csRGB, alpha=False)
            image = Image.frombytes("RGB", (pixmap.width, pixmap.height), pixmap.samples)
            image.save(output / f"page-{number:02}.webp", quality=90, method=4)
            if number == 1:
                screen = image.copy()
                screen.thumbnail((1120, 1700), Image.Resampling.LANCZOS)
                screen.save(output / "cover-screen.webp", quality=78, method=4)
            if number in INDEX_THUMBNAILS:
                image.thumbnail((260, 260), Image.Resampling.LANCZOS)
                image.save(output / f"thumb-{number:02}.webp", quality=80)
    html = reader.read_text(encoding="utf-8")
    html, count = re.subn(r'data-page-edition="[a-f0-9]+"', f'data-page-edition="{edition}"', html)
    if count != 1:
        raise ValueError("Missing or duplicate Randal reader edition.")
    reader.write_text(html, encoding="utf-8")


if __name__ == "__main__":
    export_pages()
