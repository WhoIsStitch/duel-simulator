"""Copies the card look from the Card Maker, so the simulator draws exactly the same cards.

    python tools/build_card_look.py

Takes the drawing code out of ../Card Maker/app.js (into js/card-render.js) and makes smaller web copies of its
templates, icons and fonts (into assets/card/). Run it again after changing the Card Maker's templates or layout.
"""
import glob
import os
import shutil

from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MAKER = os.path.join(ROOT, '..', 'Card Maker')
OUT = os.path.join(ROOT, 'assets', 'card')


def code():
    with open(os.path.join(MAKER, 'app.js'), encoding='utf8') as fh:
        src = fh.read()
    end = src.index('// ---------- storage')
    part = src[:end]
    for folder in ('frames', 'link', 'icons', 'levels', 'fonts'):
        part = part.replace(f'assets/{folder}/', f'assets/card/{folder}/')
    part = part.replace('.png`', '.webp`').replace(".png'", ".webp'")
    assert 'async function renderCard' in part and '.png' not in part
    with open(os.path.join(ROOT, 'js', 'card-render.js'), 'w', encoding='utf8', newline='\n') as fh:
        fh.write('// Made by tools/build_card_look.py from the Card Maker. Change the Card Maker, not this file.\n'
                 + part + 'export { renderCard, loadFonts, loadImage, W as CARD_W, H as CARD_H };\n')


def pictures():
    for folder, size, quality in (('frames', None, 90), ('link', None, 88), ('icons', 120, 90), ('levels', 640, 92)):
        os.makedirs(os.path.join(OUT, folder), exist_ok=True)
        for path in glob.glob(os.path.join(MAKER, 'assets', folder, '*.png')):
            img = Image.open(path).convert('RGBA')
            name = os.path.splitext(os.path.basename(path))[0]
            # the frames must keep their size, and the attribute sheet is cut up by exact pixel positions
            if size and name != 'attributes' and img.width > size:
                img = img.resize((size, round(img.height * size / img.width)), Image.LANCZOS)
            img.save(os.path.join(OUT, folder, name + '.webp'), quality=quality, method=6)
    os.makedirs(os.path.join(OUT, 'fonts'), exist_ok=True)
    for path in glob.glob(os.path.join(MAKER, 'assets', 'fonts', '*.ttf')):
        shutil.copyfile(path, os.path.join(OUT, 'fonts', os.path.basename(path)))


if __name__ == '__main__':
    code()
    pictures()
    total = sum(os.path.getsize(p) for p in glob.glob(os.path.join(OUT, '**', '*.*'), recursive=True))
    print(f'Card look copied: {total // 1024} KB')
