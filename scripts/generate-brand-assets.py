#!/usr/bin/env python3
"""One-off generator for the RE:FIT app icon, adaptive icon foreground and splash logo.

The wordmark is drawn from the bundled brand font (assets/fonts/GongGothic-Bold.ttf): glyph outlines are
converted to SVG paths (the SVGs do not depend on the font), then rendered to PNG with resvg.
No image-generation AI is involved.

Requirements (any virtualenv): pip install fonttools resvg-py
Run from the repository root:   python3 scripts/generate-brand-assets.py
Outputs: assets/brand/{icon,adaptive-foreground,splash-logo}.{svg,png}
"""
from pathlib import Path

from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont
import resvg_py

ROOT = Path(__file__).resolve().parent.parent
FONT = ROOT / 'assets/fonts/GongGothic-Bold.ttf'
OUT = ROOT / 'assets/brand'
INK, ACCENT, BG = '#F6F6F6', '#FFE250', '#222222'
TRACKING = -0.03  # em, same as the web wordmark letter-spacing

font = TTFont(FONT)
glyphs = font.getGlyphSet()
cmap = font.getBestCmap()
UPM = font['head'].unitsPerEm
ASC = font['hhea'].ascent


def bounds_of(text: str):
    """Ink bounds (font units) of `text` laid out from x=0 with tracking."""
    from fontTools.pens.boundsPen import BoundsPen
    x = 0.0; box = None
    for ch in text:
        name = cmap[ord(ch)]
        pen = BoundsPen(glyphs)
        glyphs[name].draw(TransformPen(pen, (1, 0, 0, 1, x, 0)))
        if pen.bounds:
            b = pen.bounds
            box = b if box is None else (min(box[0], b[0]), min(box[1], b[1]), max(box[2], b[2]), max(box[3], b[3]))
        x += glyphs[name].width + TRACKING * UPM
    return box


def line_paths(parts, scale, left, baseline):
    """SVG <path> elements for [(text, color)] drawn at `scale` px per font unit."""
    out = []; x = 0.0
    for text, color in parts:
        for ch in text:
            name = cmap[ord(ch)]
            pen = SVGPathPen(glyphs)
            # font units → px, y flipped (font y-up, SVG y-down)
            glyphs[name].draw(TransformPen(pen, (scale, 0, 0, -scale, left + x * scale, baseline)))
            d = pen.getCommands()
            if d: out.append(f'<path d="{d}" fill="{color}"/>')
            x += glyphs[name].width + TRACKING * UPM
    return out


def wordmark(lines, box, size, background=None):
    """Center `lines` (list of [(text, color)]) inside a square `box` (px, centered) of a size×size canvas."""
    texts = [''.join(t for t, _ in line) for line in lines]
    bounds = [bounds_of(t) for t in texts]
    widths = [b[2] - b[0] for b in bounds]
    cap = max(b[3] for b in bounds)  # cap height from the baseline
    gap = cap * 0.22
    total_h = cap * len(lines) + gap * (len(lines) - 1)
    scale = min(box / max(widths), box / total_h)
    top = (size - total_h * scale) / 2
    body = []
    for i, (line, b) in enumerate(zip(lines, bounds)):
        baseline = top + (cap * (i + 1) + gap * i) * scale
        left = (size - (b[2] - b[0]) * scale) / 2 - b[0] * scale
        body += line_paths(line, scale, left, baseline)
    bg = f'<rect width="{size}" height="{size}" fill="{background}"/>' if background else ''
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="{size}" height="{size}" viewBox="0 0 {size} {size}">{bg}{"".join(body)}</svg>'


def render(name, svg):
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / f'{name}.svg').write_text(svg)
    (OUT / f'{name}.png').write_bytes(bytes(resvg_py.svg_to_bytes(svg_string=svg)))
    print('wrote', OUT / f'{name}.png')


# Two stacked lines read better than one long line at launcher size (48dp): each glyph is ~2x larger.
STACKED = [[('RE:', INK)], [('FIT', ACCENT)]]
ONE_LINE = [[('RE:', INK), ('FIT', ACCENT)]]
# Full icon (opaque, legacy launchers / Expo icon): content in ~70% of the canvas.
render('icon', wordmark(STACKED, box=720, size=1024, background=BG))
# Adaptive foreground: transparent, content inside the 66% safe zone and the circular mask (~600px box).
render('adaptive-foreground', wordmark(STACKED, box=560, size=1024))
# Splash logo: transparent one-line wordmark; Android 12+ shows it inside a circle, so keep it in ~62%.
render('splash-logo', wordmark(ONE_LINE, box=640, size=1024))
