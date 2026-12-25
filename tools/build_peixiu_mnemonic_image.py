#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""把用户提供的裴秀助记图重制为与站点“纸墨绿 · 朱砂 · 古金”一致的离线资产。

输入：根目录 裴秀走地图助记图.jpg（保留原图不改）
输出：assets/peixiu/peixiu-map-mnemonic.webp
"""
from __future__ import annotations

import json
import math
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "裴秀走地图助记图.jpg"
OUT = ROOT / "assets" / "peixiu" / "peixiu-map-mnemonic.webp"
RHYMES = ROOT / "data-src" / "rhymes.json"
FONTS = Path("C:/Windows/Fonts")


def font(name: str, size: int) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(str(FONTS / name), size)


def make_background(w: int, h: int) -> Image.Image:
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    nx, ny = xx / w, yy / h
    # 宣纸底：暖米色为主，右上角微金、右下角微绿，轻微纸纹
    warm = np.exp(-(((nx - 0.92) / 0.50) ** 2 + ((ny - 0.0) / 0.55) ** 2))
    cool = np.exp(-(((nx - 0.08) / 0.55) ** 2 + ((ny - 1.0) / 0.8) ** 2))
    base = np.zeros((h, w, 3), dtype=np.float32)
    base[..., 0] = 244 - 13 * cool - 2 * warm
    base[..., 1] = 238 - 9 * cool - 9 * warm
    base[..., 2] = 224 - 22 * cool - 23 * warm
    rng = np.random.default_rng(20261225)
    noise = rng.normal(0, 1.15, (h, w, 1)).astype(np.float32)
    base += noise
    return Image.fromarray(np.clip(base, 0, 255).astype("uint8"), "RGB").convert("RGBA")


def rounded_mask(size: tuple[int, int], radius: int) -> Image.Image:
    m = Image.new("L", size, 0)
    ImageDraw.Draw(m).rounded_rectangle((0, 0, size[0] - 1, size[1] - 1), radius=radius, fill=255)
    return m


def main() -> int:
    if not SRC.exists():
        raise SystemExit(f"缺少原图：{SRC}")
    W, H = 1480, 1060
    bg = make_background(W, H)
    draw = ImageDraw.Draw(bg)

    # 纸页双线边框
    draw.rounded_rectangle((22, 22, W - 22, H - 22), radius=32, outline=(183, 151, 94, 210), width=2)
    draw.rounded_rectangle((34, 34, W - 34, H - 34), radius=25, outline=(203, 181, 142, 150), width=1)

    # 题头
    draw.rectangle((70, 57, 73, 122), fill=(156, 59, 47, 230))
    draw.text((88, 45), "PEIXIU · SIXTEEN PROVINCES · MAP MEMORY", font=font("georgia.ttf", 17), fill=(151, 108, 58, 255))
    draw.text((86, 66), "裴秀走地图", font=font("simsun.ttc", 57), fill=(29, 51, 44, 255))
    draw.text((382, 91), "十六州方位 · 一句顺口溜记住", font=font("simsun.ttc", 25), fill=(97, 112, 101, 255))
    draw.line((76, 144, W - 76, 144), fill=(177, 145, 88, 130), width=2)

    # 朱砂小印
    seal = (1374, 52, 1440, 118)
    draw.rounded_rectangle(seal, radius=11, fill=(166, 59, 47, 255), outline=(255, 223, 174, 100), width=2)
    sf = font("simkai.ttf", 45)
    tb = draw.textbbox((0, 0), "图", font=sf)
    draw.text((1407 - (tb[2] - tb[0]) / 2, 85 - (tb[3] - tb[1]) / 2 - tb[1] + 2), "图", font=sf, fill=(255, 244, 222, 255))

    # 原图浅暖色统一，再放入带阴影的圆角画框
    src = Image.open(SRC).convert("RGB")
    src = ImageEnhance.Color(src).enhance(0.93)
    src = ImageEnhance.Contrast(src).enhance(1.025)
    src = ImageEnhance.Brightness(src).enhance(1.01)
    iw, ih = 1376, 768
    if src.size != (iw, ih):
        src = src.resize((iw, ih), Image.Resampling.LANCZOS)
    src_rgba = src.convert("RGBA")
    mask = rounded_mask((iw, ih), 24)
    x0, y0 = 52, 159
    shadow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(shadow).rounded_rectangle((x0 - 5, y0 + 3, x0 + iw + 5, y0 + ih + 7), radius=27, fill=(45, 38, 24, 115))
    shadow = shadow.filter(ImageFilter.GaussianBlur(15))
    bg = Image.alpha_composite(bg, shadow)
    bg.paste(src_rgba, (x0, y0), mask)
    draw = ImageDraw.Draw(bg)
    draw.rounded_rectangle((x0, y0, x0 + iw, y0 + ih), radius=24, outline=(173, 141, 85, 210), width=2)
    draw.rounded_rectangle((x0 + 7, y0 + 7, x0 + iw - 7, y0 + ih - 7), radius=19, outline=(255, 247, 225, 105), width=1)

    # 底部：州名谐音对照，读一句、看一眼
    mapping = []
    if RHYMES.exists():
        mapping = json.loads(RHYMES.read_text(encoding="utf-8")).get("peixiu", {}).get("mapping", [])
    if not mapping:
        mapping = [{"word": w, "state": s} for w, s in [("羊", "扬州"), ("蚁", "益州"), ("徐", "徐州"), ("娘", "梁州"), ("青", "青州"), ("眼", "兖州"), ("拥", "雍州"), ("私", "司州"), ("域", "豫州")]]
    pill = (70, 951, 196, 982)
    draw.rounded_rectangle(pill, radius=15, fill=(35, 68, 56, 255))
    pf = font("simsun.ttc", 16)
    pt = "州名谐音对照"
    pb = draw.textbbox((0, 0), pt, font=pf)
    draw.text((133 - (pb[2] - pb[0]) / 2, 967 - (pb[3] - pb[1]) / 2 - pb[1]), pt, font=pf, fill=(244, 228, 194, 255))
    mf = font("simsun.ttc", 22)
    first = mapping[:6]
    second = mapping[6:]
    def mapping_text(items):
        return "    ".join(f"{m['word']}= {m['state']}" for m in items)
    t1, t2 = mapping_text(first), mapping_text(second)
    draw.text((224, 954), t1, font=mf, fill=(39, 66, 54, 255))
    draw.text((224, 986), t2, font=mf, fill=(39, 66, 54, 255))
    # 底部小注
    draw.text((W - 76 - draw.textlength("读口诀 · 记方位 · 再用路线规划器验证", font=font("simsun.ttc", 16)), 1021), "读口诀 · 记方位 · 再用路线规划器验证", font=font("simsun.ttc", 16), fill=(125, 126, 112, 255))

    OUT.parent.mkdir(parents=True, exist_ok=True)
    bg.convert("RGB").save(OUT, "WEBP", quality=90, method=6)
    print(f"✓ {OUT.relative_to(ROOT)}（{OUT.stat().st_size} bytes，{W}×{H}）")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
