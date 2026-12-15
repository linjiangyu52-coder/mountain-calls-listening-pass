#!/usr/bin/env python3
"""Rasterise the game's recorded canvas frame (tools/dump-shot.mjs)
into the entry screenshots. The browser draws the identical frame;
this exists because the build machine has no usable headless Chrome.
Usage: python3 tools/render-shots.py
"""
import json
import re
import subprocess
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
FONT = "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf"
FONT_BOLD = "/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf"
SHOTS = [
    ("cover", "1-cover.jpg"),
    ("encounter", "2-encounter.jpg"),
    ("return", "3-changed-return.jpg"),
    ("end", "4-outcome.jpg"),
]

_font_cache = {}


def font_for(spec):
    size = float(re.search(r"([\d.]+)px", spec).group(1))
    bold = "bold" in spec
    key = (round(size), bold)
    if key not in _font_cache:
        _font_cache[key] = ImageFont.truetype(FONT_BOLD if bold else FONT, round(size))
    return _font_cache[key]


def parse_color(value, alpha):
    if value.startswith("rgba"):
        parts = [float(p) for p in re.findall(r"[\d.]+", value)]
        r, g, b, a = parts[0], parts[1], parts[2], parts[3]
        return (int(r), int(g), int(b), int(255 * a * alpha))
    hexpart = value.lstrip("#")
    if len(hexpart) == 3:
        hexpart = "".join(c * 2 for c in hexpart)
    r, g, b = (int(hexpart[i : i + 2], 16) for i in (0, 2, 4))
    return (r, g, b, int(255 * alpha))


def render(shot, out_name):
    raw = subprocess.run(
        ["node", str(ROOT / "tools" / "dump-shot.mjs"), shot],
        capture_output=True, text=True, check=True,
    ).stdout
    frame = json.loads(raw)
    img = Image.new("RGBA", (frame["width"], frame["height"]), (11, 16, 21, 255))
    overlay = Image.new("RGBA", img.size, (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)
    for op in frame["ops"]:
        alpha = op.get("alpha", 1)
        kind = op["op"]
        if kind == "fillRect":
            draw.rectangle(
                [op["x"], op["y"], op["x"] + op["w"], op["y"] + op["h"]],
                fill=parse_color(op["fill"], alpha),
            )
        elif kind == "strokeRect":
            draw.rectangle(
                [op["x"], op["y"], op["x"] + op["w"], op["y"] + op["h"]],
                outline=parse_color(op["stroke"], alpha),
            )
        elif kind in ("arc", "ellipse"):
            rx = op.get("rx", op.get("r"))
            ry = op.get("ry", op.get("r"))
            draw.ellipse(
                [op["x"] - rx, op["y"] - ry, op["x"] + rx, op["y"] + ry],
                outline=parse_color(op["stroke"], alpha),
                width=max(1, round(op.get("lineWidth", 1))),
            )
        elif kind == "text":
            font = font_for(op["font"])
            size = float(re.search(r"([\d.]+)px", op["font"]).group(1))
            x = op["x"]
            if op.get("align") == "center":
                x -= draw.textlength(op["text"], font=font) / 2
            draw.text(
                (x, op["y"] - size),
                op["text"],
                font=font,
                fill=parse_color(op["fill"], alpha),
            )
    img.alpha_composite(overlay)
    out = ROOT / "screenshots" / out_name
    img.convert("RGB").save(out, quality=76)
    print(out, out.stat().st_size, "bytes")


if __name__ == "__main__":
    for shot, name in SHOTS:
        render(shot, name)
