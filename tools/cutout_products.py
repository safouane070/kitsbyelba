#!/usr/bin/env python
"""Maak vrijstaande kaartfoto's: uploads/products/x.jpg -> uploads/products/cut/x.webp.

Draai lokaal na het uploaden van nieuwe productfoto's (originelen blijven ongemoeid):
    python tools/cutout_products.py            # alleen ontbrekende
    python tools/cutout_products.py a.webp b.webp --force
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from rembg import new_session, remove
from scipy import ndimage

ROOT = Path(__file__).resolve().parent.parent / "uploads" / "products"
W, H, FILL = 640, 800, 0.90  # zelfde 4:5-vlak en zelfde schaal voor elk shirt


# Bewust als originele foto tonen (bleke shirts vallen weg op de beige tegel).
SKIP = {'kit_1777135641_dd207480', 'kit_1777135645_29f46237', 'kit_1777135649_a9e93bd3',
        # masker sneed een mouw of het halve shirt weg
        'kit_1777214817_9edeafb3', 'kit_1777218906_fc99c4d9', 'kit_1777278313_b45ff06f', 'kit_1777278315_c38c01d6'}


def cutout(src: Path, session) -> Image.Image:
    photo = Image.open(src).convert("RGB")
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
            cutout(src, session).save(dst, "WEBP", quality=80, method=6)
            print(f"{i}/{len(files)} {src.name}", flush=True)
        except Exception as e:  # één kapotte foto mag de rest niet stoppen
            dst.unlink(missing_ok=True)
            print(f"{i}/{len(files)} {src.name} MISLUKT: {e}", flush=True)


if __name__ == "__main__":
    main(sys.argv[1:])
