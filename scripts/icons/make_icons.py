#!/usr/bin/env python3
"""Generate the Weekly app icon SVG variants, then render them to PNG with headless Chrome.

Usage: python3 scripts/icons/make_icons.py
Writes PNG/ICO/SVG files into public/ and public/icons/.
"""
import os
import subprocess
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
PUBLIC = ROOT / "public"
GLYPH = (HERE / "w-glyph.txt").read_text().strip()
# glyph bounds in its own coordinates
GX0, GY0, GX1, GY1 = 0.0, 6.1, 146.034, 97.6
GW, GH = GX1 - GX0, GY1 - GY0

CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"

BRAND_STOPS = """
  <stop offset="0" stop-color="#FFE48A"/>
  <stop offset="0.23" stop-color="#B7FF9D"/>
  <stop offset="0.49" stop-color="#9AE7FF"/>
  <stop offset="0.73" stop-color="#85D6FF"/>
  <stop offset="1" stop-color="#FFE2FE"/>"""

SIDE_STOPS = """
  <stop offset="0" stop-color="#b8892e"/>
  <stop offset="0.23" stop-color="#5fa84a"/>
  <stop offset="0.49" stop-color="#3a95b5"/>
  <stop offset="0.73" stop-color="#3a78b8"/>
  <stop offset="1" stop-color="#b06aae"/>"""


def svg(variant: str) -> str:
    """variant: 'mac' (padded squircle + shadow), 'bleed' (full-bleed square), 'favicon' (squircle edge to edge)."""
    S = 1024
    if variant == "mac":
        bx, by, bw, r = 100, 100, 824, 185
        glyph_w = 520
    elif variant == "favicon":
        bx, by, bw, r = 0, 0, 1024, 230
        glyph_w = 760
    else:  # bleed: background fills the square, glyph within the maskable safe zone
        bx, by, bw, r = 0, 0, 1024, 0
        glyph_w = 600

    k = glyph_w / GW
    gh = GH * k
    depth = glyph_w * 0.075  # extrusion depth
    cx = bx + bw / 2
    cy = by + bw / 2 - depth * 0.35
    tx = cx - glyph_w / 2 - GX0 * k
    ty = cy - gh / 2 - GY0 * k
    g = f'transform="translate({tx:.2f} {ty:.2f}) scale({k:.4f})"'

    # extrusion: stacked copies moving down
    steps = max(int(depth), 12)
    layers = []
    for i in range(steps, 0, -1):
        dy = depth / k * i / steps  # glyph units
        layers.append(f'<use href="#w" transform="translate(0 {dy:.2f})" fill="url(#side)"/>')
    extrude = "\n    ".join(layers)

    # seven faint day columns on the tile = a week
    cols = []
    col_w = bw / 7
    for i in range(1, 7):
        x = bx + col_w * i
        cols.append(f'<line x1="{x:.1f}" y1="{by}" x2="{x:.1f}" y2="{by + bw}"/>')
    cols_svg = "\n    ".join(cols)
    today_x = bx + col_w * 4

    tile_shadow = (
        f'<rect x="{bx}" y="{by + 12}" width="{bw}" height="{bw}" rx="{r}" fill="#000" opacity=".35" filter="url(#tileShadow)"/>'
        if variant == "mac" else ""
    )
    gloss_w = gh * 0.55

    return f"""<svg xmlns="http://www.w3.org/2000/svg" width="{S}" height="{S}" viewBox="0 0 {S} {S}">
<defs>
  <path id="w" d="{GLYPH}"/>
  <clipPath id="tile"><rect x="{bx}" y="{by}" width="{bw}" height="{bw}" rx="{r}"/></clipPath>
  <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#34312b"/>
    <stop offset="1" stop-color="#151412"/>
  </linearGradient>
  <radialGradient id="glow" cx=".5" cy=".42" r=".55">
    <stop offset="0" stop-color="#9AE7FF" stop-opacity=".22"/>
    <stop offset=".6" stop-color="#B7FF9D" stop-opacity=".05"/>
    <stop offset="1" stop-color="#000" stop-opacity="0"/>
  </radialGradient>
  <linearGradient id="rim" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#fff" stop-opacity=".28"/>
    <stop offset=".25" stop-color="#fff" stop-opacity="0"/>
    <stop offset=".85" stop-color="#000" stop-opacity="0"/>
    <stop offset="1" stop-color="#000" stop-opacity=".5"/>
  </linearGradient>
  <linearGradient id="today" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#f8f2d8" stop-opacity=".10"/>
    <stop offset="1" stop-color="#f8f2d8" stop-opacity=".02"/>
  </linearGradient>
  <linearGradient id="face" gradientUnits="userSpaceOnUse" x1="{GX0}" y1="{GY0}" x2="{GX1}" y2="{GY1 * 0.6}">{BRAND_STOPS}
  </linearGradient>
  <linearGradient id="side" gradientUnits="userSpaceOnUse" x1="{GX0}" y1="{GY0}" x2="{GX1}" y2="{GY1 * 0.6}">{SIDE_STOPS}
  </linearGradient>
  <linearGradient id="gloss" gradientUnits="userSpaceOnUse" x1="0" y1="{GY0}" x2="0" y2="{GY1}">
    <stop offset="0" stop-color="#fff" stop-opacity=".75"/>
    <stop offset=".45" stop-color="#fff" stop-opacity=".12"/>
    <stop offset=".46" stop-color="#fff" stop-opacity="0"/>
    <stop offset="1" stop-color="#fff" stop-opacity="0"/>
  </linearGradient>
  <linearGradient id="shade" gradientUnits="userSpaceOnUse" x1="0" y1="{GY0}" x2="0" y2="{GY1}">
    <stop offset=".55" stop-color="#3a2a60" stop-opacity="0"/>
    <stop offset="1" stop-color="#3a2a60" stop-opacity=".28"/>
  </linearGradient>
  <filter id="tileShadow" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="14"/></filter>
  <filter id="dropShadow" x="-30%" y="-30%" width="160%" height="180%"><feGaussianBlur stdDeviation="{glyph_w * 0.03:.1f}"/></filter>
  <filter id="soft" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="0.35"/></filter>
  <clipPath id="wclip"><use href="#w"/></clipPath>
</defs>

{tile_shadow}
<g clip-path="url(#tile)">
  <rect x="{bx}" y="{by}" width="{bw}" height="{bw}" fill="url(#bg)"/>
  <rect x="{today_x:.1f}" y="{by}" width="{col_w:.1f}" height="{bw}" fill="url(#today)"/>
  <g stroke="#f8f2d8" stroke-opacity=".07" stroke-width="3">
    {cols_svg}
  </g>
  <rect x="{bx}" y="{by}" width="{bw}" height="{bw}" fill="url(#glow)"/>

  <g {g}>
    <use href="#w" fill="#000" opacity=".55" transform="translate(2 {depth / k + 5:.2f})" filter="url(#dropShadow)"/>
  </g>
  <g {g}>
    {extrude}
    <use href="#w" fill="url(#face)"/>
    <g clip-path="url(#wclip)">
      <rect x="-5" y="0" width="160" height="110" fill="url(#shade)"/>
      <rect x="-5" y="0" width="160" height="110" fill="url(#gloss)"/>
    </g>
    <use href="#w" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="0.9" clip-path="url(#wclip)" filter="url(#soft)"/>
  </g>
  <rect x="{bx + 1.5}" y="{by + 1.5}" width="{bw - 3}" height="{bw - 3}" rx="{max(r - 1.5, 0)}" fill="none" stroke="url(#rim)" stroke-width="3"/>
</g>
</svg>
"""


def render(svg_text: str, out_png: Path, size: int = 1024):
    with tempfile.TemporaryDirectory() as tmp:
        html = Path(tmp) / "icon.html"
        html.write_text(
            f'<!doctype html><html><body style="margin:0;background:transparent">'
            f'<div style="width:{size}px;height:{size}px">{svg_text.replace("width=\"1024\" height=\"1024\"", f"width=\"{size}\" height=\"{size}\"")}</div>'
            f"</body></html>"
        )
        subprocess.run(
            [CHROME, "--headless=new", "--disable-gpu", "--hide-scrollbars",
             "--default-background-color=00000000", f"--window-size={size},{size}",
             f"--user-data-dir={tmp}/profile", f"--screenshot={out_png}", html.as_uri()],
            check=True, capture_output=True,
        )


def resize(src: Path, dst: Path, size: int):
    subprocess.run(["magick", str(src), "-filter", "Lanczos", "-resize", f"{size}x{size}", "-strip", str(dst)], check=True)


def main():
    icons = PUBLIC / "icons"
    icons.mkdir(exist_ok=True)
    work = Path(tempfile.mkdtemp())
    masters = {}
    for v in ("mac", "bleed", "favicon"):
        text = svg(v)
        (HERE / f"icon-{v}.svg").write_text(text)
        masters[v] = work / f"{v}.png"
        render(text, masters[v])

    # PWA "any" icons: macOS-style padded squircle with shadow
    resize(masters["mac"], icons / "icon-1024.png", 1024)
    resize(masters["mac"], icons / "icon-512.png", 512)
    resize(masters["mac"], icons / "icon-192.png", 192)
    # maskable (platform applies its own shape) + Safari/iOS touch icon (Safari rounds it)
    resize(masters["bleed"], icons / "icon-maskable-512.png", 512)
    resize(masters["bleed"], icons / "icon-maskable-192.png", 192)
    resize(masters["bleed"], PUBLIC / "apple-touch-icon.png", 180)
    # favicons
    resize(masters["favicon"], icons / "favicon-32.png", 32)
    resize(masters["favicon"], icons / "favicon-16.png", 16)
    fav = [work / f"fav-{s}.png" for s in (16, 32, 48)]
    for s, f in zip((16, 32, 48), fav):
        resize(masters["favicon"], f, s)
    subprocess.run(["magick", *map(str, fav), str(PUBLIC / "favicon.ico")], check=True)
    print("done:", work)


if __name__ == "__main__":
    main()
