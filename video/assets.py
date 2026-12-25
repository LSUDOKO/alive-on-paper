"""Prepare the still pictures the film needs from the photographs in assets/generated.

    python3 video/assets.py        needs numpy and Pillow

letter.jpg        the bank's letter with its printed stamp removed
letter-stamp.png  that same stamp on its own, so the film can land it on the letter
mark.js           the logo, copied so the film can bring in its parts one after another
paper.jpg, ink.png  paper grain for the record cards, worn ink for the stamps
"""
import json
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw

HERE = Path(__file__).resolve().parent
SRC, OUT = HERE.parent / "assets" / "generated", HERE / "assets"
OUT.mkdir(exist_ok=True)
rng = np.random.default_rng(7)


def blur(a, r):
    """Gaussian blur on float arrays (Pillow only blurs 8-bit pictures). Edges wrap around."""
    fy, fx = np.fft.fftfreq(a.shape[0])[:, None], np.fft.rfftfreq(a.shape[1])
    g = np.exp(-2 * (np.pi * r) ** 2 * (fy ** 2 + fx ** 2))
    g = g[..., None] if a.ndim == 3 else g
    return np.fft.irfft2(np.fft.rfft2(a, axes=(0, 1)) * g, s=a.shape[:2], axes=(0, 1)).astype(np.float32)


def noise(h, w, r):
    n = blur(rng.standard_normal((h, w)), r) if r else rng.standard_normal((h, w))
    return (n - n.mean()) / n.std()


# ---- the letter, without and with its stamp
photo = np.asarray(Image.open(SRC / "letter.png").convert("RGB")).astype(np.float32)
h, w = photo.shape[:2]
area = Image.new("L", (w, h))
ImageDraw.Draw(area).polygon([(1166, 548), (1480, 622), (1456, 716), (1132, 636)], fill=255)
area = np.asarray(area) > 0
red = photo[..., 0] - photo[..., 1:].mean(-1)
ink = np.clip((red - 62) / 60, 0, 1) * area
hole = blur((ink > 0.02).astype(np.float32), 2.2) > 0.06
keep = (~hole).astype(np.float32) * (photo.sum(-1) > 200)
smooth = blur(photo * keep[..., None], 9) / np.maximum(blur(keep, 9), 1e-3)[..., None]
grain = (3.2 * noise(h, w, 0.7) + 2.2 * noise(h, w, 2.2))[..., None]
soft = blur(hole.astype(np.float32), 1.2)[..., None]
clean = photo * (1 - soft) + (smooth + grain) * soft
Image.fromarray(np.clip(clean, 0, 255).astype(np.uint8)).save(OUT / "letter.jpg", quality=93)
cover = np.clip((clean - photo)[..., 1:].mean(-1) / np.maximum(clean[..., 1:].mean(-1) - 30, 1), 0, 1) * soft[..., 0]
stamp = np.dstack([np.full((h, w), 158), np.full((h, w), 24), np.full((h, w), 26), cover * 255]).astype(np.uint8)
Image.fromarray(stamp, "RGBA").crop((1112, 528, 1500, 736)).save(OUT / "letter-stamp.png")

# ---- worn ink: opaque, with small losses
n = 0.55 * noise(700, 1400, 1.1) + 0.6 * noise(700, 1400, 9) + 0.5 * noise(700, 1400, 40)
alpha = np.clip(1.0 - np.clip((n - 1.25) * 1.6, 0, 0.85), 0, 1) * np.clip(0.93 + 0.05 * noise(700, 1400, 3), 0, 1)
Image.fromarray(np.dstack([np.full((700, 1400, 3), 255), alpha * 255]).astype(np.uint8), "RGBA").save(OUT / "ink.png", optimize=True)

# ---- paper: near white, multiplied over the card colour
p = 243 + 3.2 * noise(900, 900, 0.6) + 2.4 * noise(900, 900, 2.5) + 3.0 * noise(900, 900, 45)
Image.fromarray(np.clip(p, 0, 255).astype(np.uint8), "L").save(OUT / "paper.jpg", quality=88)

# ---- the logo as it is on the site: one cream group (the letter) and one cobalt group (corner, then pulse)
mark = (HERE.parent / "sites" / "desk" / "media" / "mark.svg").read_text()
(OUT / "mark.js").write_text("// Copied from sites/desk/media/mark.svg by assets.py.\nwindow.MARK = " + json.dumps(mark[mark.index("<svg"):]) + ";\n")
