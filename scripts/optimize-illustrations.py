#!/usr/bin/env python3
"""One-off: resize and compress illustrations into assets/illustrations/*.webp (lossy WebP with alpha).

Sizes are ~3x the largest on-screen size (xxhdpi). Requirements: pip install pillow
Usage (from the repo root): python3 scripts/optimize-illustrations.py <web-assets-dir> <asset-drafts-dir>
"""
import sys
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
WEB, DRAFTS = Path(sys.argv[1]), Path(sys.argv[2])
OUT = ROOT / 'assets/illustrations'
JOBS = [  # (source, output name, longest side px)
    (WEB / 'feedback-applied-coach.png', 'coach-applied', 480),
    (WEB / 'feedback-loading-message.png', 'coach-thinking', 360),
    (WEB / 'feedback-reflection-coach.png', 'coach-reflection', 480),
    (WEB / 'loading1-runner.png', 'runner', 600),  # same image as the old assets/routine-figure.png
    (DRAFTS / 'photo-guide-example-b.png', 'photo-guide', 900),
    (DRAFTS / 'workout-complete-celebration-a.png', 'workout-complete', 660),
    (ROOT / 'assets/onboarding-hero-phone.png', 'onboarding-hero', 1080),
]
OUT.mkdir(parents=True, exist_ok=True)
for source, name, longest in JOBS:
    image = Image.open(source).convert('RGBA')
    image.thumbnail((longest, longest), Image.LANCZOS)
    target = OUT / f'{name}.webp'
    image.save(target, 'WEBP', quality=82, method=6)
    print(f'{target.relative_to(ROOT)} {image.size} {target.stat().st_size // 1024}KB (from {source.stat().st_size // 1024}KB)')
