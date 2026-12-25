#!/usr/bin/env python
"""Maak vrijstaande kaartfoto's: uploads/products/x.jpg -> uploads/products/cut/x.webp.

Draai lokaal na het uploaden van nieuwe productfoto's (originelen blijven ongemoeid):
    python tools/cutout_products.py            # alleen ontbrekende
    python tools/cutout_products.py a.webp b.webp --force
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from rembg import new_session, remove
from scipy import ndimage

ROOT = Path(__file__).resolve().parent.parent / "uploads" / "products"
W, H, FILL = 640, 800, 0.90  # zelfde 4:5-vlak en zelfde schaal voor elk shirt


# Bewust als originele foto tonen (detailfoto, of het masker sneed een stuk shirt weg).
SKIP = {'kit_1777135649_a9e93bd3', 'kit_1777214817_9edeafb3'}

# Foto's waar het model faalt: omtrek met de hand, in punten op een foto van 1000 px breed.
MANUAL = {
    'kit_1777135641_dd207480': "378,171 406,156 450,168 500,173 560,168 607,145 628,156 680,172 790,230 862,258 992,338 915,517 815,485 822,560 830,700 838,900 847,1114 600,1113 400,1112 175,1109 185,900 196,700 212,560 210,490 185,470 98,524 8,367 90,320 160,277 260,215",
    'kit_1777135645_29f46237': "388,52 405,46 450,62 500,67 550,62 588,47 603,54 700,93 800,139 900,175 982,207 920,374 850,355 777,348 772,500 775,650 787,866 600,864 400,863 188,864 196,700 206,500 212,345 150,355 75,373 16,207 100,175 187,141 300,93",
    'kit_1777218906_fc99c4d9': "392,142 408,122 440,138 480,148 520,150 560,142 594,125 610,138 660,160 725,188 812,214 895,265 992,313 936,478 880,463 800,455 798,520 810,650 828,800 846,1015 700,1019 500,1022 300,1016 146,1008 160,850 186,700 206,520 212,452 130,462 66,468 10,303 100,258 190,210 280,168",
    'kit_1777278315_c38c01d6': "385,253 420,237 470,250 520,255 580,250 626,235 662,255 730,285 830,345 1000,550 858,698 812,655 808,800 815,900 826,1000 834,1191 700,1203 560,1211 380,1205 180,1185 188,1050 205,850 210,665 170,697 50,587 122,440 168,378 235,320 320,280",
    'kit_1777278313_b45ff06f': "398,262 430,244 480,252 560,252 628,234 668,255 720,278 830,335 880,380 1000,545 1000,600 885,704 842,660 846,800 850,900 862,1050 873,1196 700,1210 560,1222 420,1215 224,1201 232,1000 250,800 248,668 205,711 46,567 100,500 170,400 215,355 260,320 330,292",
}


def manual_mask(size, points):
    s = 4 * size[0] / 1000  # 4x groter tekenen voor een zachte rand
    big = Image.new("L", (size[0] * 4, size[1] * 4), 0)
    ImageDraw.Draw(big).polygon([tuple(float(v) * s for v in p.split(",")) for p in points.split()], fill=255)
    return big.resize(size, Image.LANCZOS)


def cutout(src: Path, session) -> Image.Image:
    photo = Image.open(src).convert("RGB")
    if src.stem in MANUAL:
        alpha = manual_mask(photo.size, MANUAL[src.stem])
    else:
        # Alleen het masker van het model gebruiken en dat dichtmaken: het model laat anders
        # doorschijnende vlekken achter in witte shirts en achter bedrukking.
        mask = np.array(remove(photo, session=session, only_mask=True)) > 40
        mask = ndimage.binary_opening(mask, iterations=3)
        mask = ndimage.binary_fill_holes(ndimage.binary_closing(np.pad(mask, 8), iterations=4))[8:-8, 8:-8]
        labels, n = ndimage.label(mask)
        if n:
            sizes = ndimage.sum(mask, labels, range(1, n + 1))
            mask = np.isin(labels, 1 + np.where(sizes > sizes.max() * 0.15)[0])
        if mask.mean() < 0.2:  # detailfoto of mislukt: dan liever de gewone foto
            raise ValueError("te weinig shirt herkend")
        alpha = Image.fromarray((ndimage.gaussian_filter(mask.astype(float), 1.2) * 255).astype("uint8"))
    im = photo.convert("RGBA")
    im.putalpha(alpha)
    im = im.crop(alpha.getbbox())
    s = min(W * FILL / im.width, H * FILL / im.height)
    im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
    out = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    out.paste(im, ((W - im.width) // 2, (H - im.height) // 2), im)
    return out


def main(argv):
    force = "--force" in argv
    names = [a for a in argv if a != "--force"]
    files = [ROOT / n for n in names] if names else sorted(
        p for p in ROOT.iterdir() if p.suffix.lower() in {".jpg", ".jpeg", ".png", ".webp"}
    )
    (ROOT / "cut").mkdir(exist_ok=True)
    session = new_session("isnet-general-use")  # ~1 GB; birefnet vroeg 7 GB
    for i, src in enumerate(files, 1):
        dst = ROOT / "cut" / (src.stem + ".webp")
        if src.stem in SKIP or (dst.exists() and not force):
            continue
        try:
            cutout(src, session).save(dst, "WEBP", quality=66, method=6, alpha_quality=80)
            print(f"{i}/{len(files)} {src.name}", flush=True)
        except Exception as e:  # één kapotte foto mag de rest niet stoppen
            dst.unlink(missing_ok=True)
            print(f"{i}/{len(files)} {src.name} MISLUKT: {e}", flush=True)


if __name__ == "__main__":
    main(sys.argv[1:])
