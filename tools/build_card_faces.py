#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""生成「杀略 · 主题绘卷」牌面（v5 视觉升级）。

用本应用已经收录的官方武将 / 皮肤原画，搭配原创的深色收藏卡框、题签、金箔字与
朱砂小印，为 43 种牌各生成一张 540×756 的主题插画牌面。

重要：这些是「杀略」为离线学习重新设计的主题绘卷牌面，不是游戏内原版牌面；
      牌名、牌类、张数、花色点数与规则仍按官方军争 160 张牌表（cards.json）。
      所有插画来自本应用 assets/generals 或 assets/skins 中已有的官方原画，
      不引入外部新图。

用法：
  python tools/build_card_faces.py                # 写入 assets/cards/*.webp
  python tools/build_card_faces.py --out <dir>    # 输出到临时目录预览
  python tools/build_card_faces.py --only sha,tao --out <dir>
"""
from __future__ import annotations

import argparse
import json
import math
import pathlib
import sys

from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageFont, ImageOps

ROOT = pathlib.Path(__file__).resolve().parent.parent
W, H = 540, 756

# ── 主题插画映射：牌 id → 官方原画来源 ───────────────────────────────────────
# g:xxx = 武将经典原画；s:xxxxx = 皮肤原画（均来自 generals.json 已收录资产）
ART_MAP = {
    # 基本牌：从主题意境与画面张力出发
    "sha": "g:g690",           # 界关兴张苞 · 双将夹击的进攻感
    "huosha": "g:g479",        # 界祝融 · 火焰与南蛮战意
    "leisha": "g:g227",        # 神张角 · 雷电法阵
    "shan": "g:g688",          # 闪赵云 · 龙骑闪避（牌名与武将同名）
    "tao": "g:g457",           # 界小乔 · 桃花春色
    "jiu": "g:g629",           # 界曹植 · 月下举杯
    # 普通锦囊
    "wuxie": "g:g717",         # 谋诸葛亮 · 白衣谋主
    "guohe": "g:g224",         # 神甘宁 · 夜袭拆桥
    "tiesuo": "g:g455",        # 界庞统 · 连环火计
    "shunshou": "g:g225",      # 神张辽 · 突袭夺锐
    "wuzhong": "g:g441",       # 界黄月英 · 智巧生息
    "nanman": "g:g492",        # 界孟获 · 南蛮猛将
    "juedou": "g:g714",        # 魔吕布 · 无双对决
    "huogong": "g:g221",       # 神陆逊 · 夷陵业火
    "jiedao": "g:g406",        # 许攸 · 献计借力
    "wugu": "g:g485",          # 界鲁肃 · 江东粮道 / 好施
    "taoyuan": "g:g220",       # 神刘备 · 昭烈帝姿
    "wanjian": "g:g476",       # 曹性 · 弓弩齐发
    "lebu": "g:g451",          # 界刘禅 · 安乐宴饮
    "bingliang": "g:g471",     # 界邓艾 · 屯田断粮
    "shandian": "g:g710",      # 魔司马懿 · 紫电幽冥
    # 武器
    "liannu": "g:g353",        # 曹婴 · 魏营弩将
    "cixiong": "g:g664",       # SP刘备 · 仁德之主
    "qinggang": "g:g517",      # 文鸯 · 青釭剑气
    "guding": "g:g609",        # 谋孙坚 · 江东猛虎
    "hanbing": "g:g444",       # 界甄姬 · 洛水寒冰
    "qinglong": "g:g593",      # 谋关羽 · 武圣青龙
    "zhangba": "g:g750",       # 魔张飞 · 业火蛇矛
    "guanshi": "g:g496",       # 界徐晃 · 开山战斧
    "fangtian": "g:g463",      # 界太史慈 · 长戟破军
    "zhuque": "g:g770",        # 谋周瑜 · 赤壁羽扇
    "qilin": "g:g26",          # 界黄忠 · 神射之弓
    # 防具
    "bagua": "s:44004",        # 界诸葛亮皮肤「隆中观局」· 八阵
    "tengjia": "g:g479",       # 界祝融 · 浴火藤甲
    "renwang": "g:g587",       # 界徐盛 · 江东铁壁
    "baiyin": "g:g696",        # 界马岱 · 白银战甲
    # 坐骑
    "jueying": "g:g426",       # 曹纯 · 虎豹骑
    "dilu": "g:g664",          # SP刘备 · 的卢跃马（仁德之主）
    "zhuahuang": "g:g452",     # 界孙策 · 小霸王
    "hualiu": "g:g561",        # 马玩 · 西凉骑将
    "chitu": "g:g714",         # 魔吕布 · 人中赤兔
    "dawan": "g:g538",         # 马休马铁 · 西凉双骑
    "zixing": "g:g648",        # 谋公孙瓒 · 白马将军
}

# 牌类色调：深色底、暖色题签、金箔字
TONES = {
    "basic":     {"deep": (26, 15, 13), "accent": (236, 196, 135), "light": (252, 236, 205)},
    "ordinary":  {"deep": (13, 33, 28), "accent": (164, 211, 190), "light": (237, 244, 226)},
    "delayed":   {"deep": (37, 26, 13), "accent": (235, 187, 110), "light": (255, 240, 207)},
    "weapon":    {"deep": (34, 24, 14), "accent": (226, 186, 123), "light": (251, 237, 207)},
    "armor":     {"deep": (17, 30, 37), "accent": (179, 208, 222), "light": (236, 245, 247)},
    "horsePlus": {"deep": (17, 34, 25), "accent": (176, 208, 175), "light": (238, 246, 226)},
    "horseMinus":{"deep": (34, 23, 37), "accent": (209, 179, 211), "light": (246, 234, 246)},
}

FONT_KAI = r"C:\Windows\Fonts\STXINGKA.TTF"
FONT_LI = r"C:\Windows\Fonts\STLITI.TTF"
FONT_BOLD = r"C:\Windows\Fonts\msyhbd.ttc"
FONT_UI = r"C:\Windows\Fonts\msyh.ttc"
FONT_GEO = r"C:\Windows\Fonts\georgiab.ttf"


def load_source(card, by_id, by_skin):
    ref = ART_MAP[card["id"]]
    kind, sid = ref.split(":", 1)
    if kind == "g":
        g = by_id[sid]
        return pathlib.Path(ROOT) / g["art"], f"{g['name']}（经典原画）"
    if kind == "s":
        entry = by_skin[sid]
        return pathlib.Path(ROOT) / entry["file"], f"{entry['general']} · {entry['name']}（皮肤原画）"
    raise ValueError(ref)


def rgba(c, a=255):
    return (int(c[0]), int(c[1]), int(c[2]), int(a))


def vertical_gradient(w, h, stops):
    """stops: [(position 0..1, (r,g,b,a)), ...]"""
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    px = img.load()
    for y in range(h):
        t = y / max(1, h - 1)
        for i in range(len(stops) - 1):
            p0, c0 = stops[i]; p1, c1 = stops[i + 1]
            if p0 <= t <= p1:
                k = (t - p0) / (p1 - p0) if p1 > p0 else 0
                c = tuple(int(round(c0[j] + (c1[j] - c0[j]) * k)) for j in range(4))
                break
        else:
            c = stops[-1][1]
        for x in range(w):
            px[x, y] = c
    return img


def fit_title(draw, text, max_width, max_height):
    """从大字号开始寻找能放进题签区的行楷字。"""
    start = {1: 156, 2: 140, 3: 118, 4: 100, 5: 86}.get(len(text), 78)
    for size in range(start, 44, -2):
        f = ImageFont.truetype(FONT_KAI, size)
        b = draw.textbbox((0, 0), text, font=f)
        if b[2] - b[0] <= max_width and b[3] - b[1] <= max_height:
            return f, b
    f = ImageFont.truetype(FONT_KAI, 44)
    return f, draw.textbbox((0, 0), text, font=f)


def gold_text(base, text, font, bbox, x, y, accent, light, alpha=255):
    """在 base(RGBA) 上贴一层由亮到金的渐变文字，带墨色投影。"""
    w, h = base.size
    # 投影
    shadow = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow)
    sd.text((x + 3, y + 4), text, font=font, fill=(8, 10, 8, 190))
    shadow = shadow.filter(ImageFilter.GaussianBlur(2.2))
    base.alpha_composite(shadow)
    # 文字蒙版
    mask = Image.new("L", (w, h), 0)
    md = ImageDraw.Draw(mask)
    md.text((x, y), text, font=font, fill=255)
    # 渐变填充（亮顶 → 暖金底）
    b = bbox
    th = max(1, b[3] - b[1])
    grad = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    gp = grad.load()
    for yy in range(y + b[1], y + b[3] + 1):
        t = max(0.0, min(1.0, (yy - (y + b[1])) / th))
        col = tuple(int(round(light[j] * (1 - t * .42) + accent[j] * (t * .42))) for j in range(3)) + (alpha,)
        for xx in range(w):
            gp[xx, yy] = col
    grad.putalpha(mask)
    base.alpha_composite(grad)


def make_card(card, group_label, out_path, src_path, src_label):
    tone = TONES.get(card["group"], TONES["ordinary"])
    deep = tone["deep"]; accent = tone["accent"]; light = tone["light"]
    art = Image.open(src_path).convert("RGB")
    art = ImageOps.fit(art, (W, H), method=Image.Resampling.LANCZOS, centering=(0.5, 0.40))
    art = ImageEnhance.Color(art).enhance(1.08)
    art = ImageEnhance.Contrast(art).enhance(1.035)
    art = ImageEnhance.Sharpness(art).enhance(1.06)
    canvas = art.convert("RGBA")

    # 顶部压暗（让牌类标签与张数清晰），底部深色渐层（题签区）
    top = vertical_gradient(W, H, [
        (0.00, rgba(deep, 168)), (0.10, rgba(deep, 112)), (0.22, rgba(deep, 0)), (1.00, rgba(deep, 0)),
    ])
    bottom = vertical_gradient(W, H, [
        (0.00, rgba(deep, 0)), (0.40, rgba(deep, 0)), (0.54, rgba(deep, 45)),
        (0.68, rgba(deep, 150)), (0.82, rgba(deep, 228)), (0.94, rgba(deep, 247)), (1.00, rgba(deep, 252)),
    ])
    canvas.alpha_composite(top)
    canvas.alpha_composite(bottom)

    # 四边一层很轻的压角，让中心插画更聚焦
    edge = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ep = edge.load()
    for yy in range(H):
        for xx in range(W):
            dx = min(xx, W - 1 - xx) / (W * .5)
            dy = min(yy, H - 1 - yy) / (H * .5)
            # 只做边缘轻微压暗，不影响题签区
            d = min(1.0, min(dx, dy) * 2.2)
            a = int((1 - d) ** 2 * 80)
            if a > 0:
                ep[xx, yy] = rgba(deep, a)
    canvas.alpha_composite(edge)

    draw = ImageDraw.Draw(canvas, "RGBA")

    # 收藏牌双线细框
    draw.rounded_rectangle([10, 10, W - 11, H - 11], radius=24, outline=rgba(accent, 205), width=2)
    draw.rounded_rectangle([17, 17, W - 18, H - 18], radius=19, outline=rgba(light, 78), width=1)
    # 四角小菱形
    for cx, cy in [(30, 30), (W - 30, 30), (30, H - 30), (W - 30, H - 30)]:
        s = 4
        draw.polygon([(cx, cy - s), (cx + s, cy), (cx, cy + s), (cx - s, cy)], fill=rgba(accent, 225))

    # 顶部：牌类标签（左）与张数（右）
    tag_font = ImageFont.truetype(FONT_BOLD, 15)
    tag_text = f"军争牌堆 · {group_label}"
    tb = draw.textbbox((0, 0), tag_text, font=tag_font)
    tw, th = tb[2] - tb[0], tb[3] - tb[1]
    tag_x, tag_y, tag_h = 30, 30, 34
    tag_w = tw + 26
    draw.rounded_rectangle([tag_x, tag_y, tag_x + tag_w, tag_y + tag_h], radius=17, fill=rgba(deep, 196), outline=rgba(accent, 145), width=1)
    draw.text((tag_x + 13 - tb[0], tag_y + (tag_h - th) / 2 - tb[1]), tag_text, font=tag_font, fill=rgba(light, 242))

    count_font = ImageFont.truetype(FONT_GEO, 27)
    count_text = f"×{card['count']}"
    cb = draw.textbbox((0, 0), count_text, font=count_font)
    cx = W - 32 - (cb[2] - cb[0]) - cb[0]
    cy = 32 - cb[1]
    draw.text((cx + 2, cy + 2), count_text, font=count_font, fill=(0, 0, 0, 150))
    draw.text((cx, cy), count_text, font=count_font, fill=rgba(light, 235))

    # 标题：行楷金箔字（自动适配 1–5 字牌名）
    title_font, tbbox = fit_title(draw, card["name"], W - 42 - 112, 142)
    tw_title, th_title = tbbox[2] - tbbox[0], tbbox[3] - tbbox[1]
    tx = 42 - tbbox[0]
    ty = H - 51 - th_title - tbbox[1]
    # 题签上方的一抹短线与金点
    line_y = ty + tbbox[1] - 24
    draw.line([(42, line_y), (42 + 56, line_y)], fill=rgba(accent, 220), width=2)
    draw.polygon([(42 + 68, line_y - 5), (42 + 73, line_y), (42 + 68, line_y + 5), (42 + 63, line_y)], fill=rgba(accent, 235))
    gold_text(canvas, card["name"], title_font, tbbox, tx, ty, accent, light)

    # 朱砂小印：牌名关键字（如 杀 / 火 / 闪 / 弩）
    seal = 58
    sx, sy = W - 35 - seal, H - 51 - seal
    draw.rounded_rectangle([sx, sy, sx + seal, sy + seal], radius=11, fill=(143, 44, 32, 236), outline=rgba(light, 180), width=1)
    inner = 4
    draw.rounded_rectangle([sx + inner, sy + inner, sx + seal - inner, sy + seal - inner], radius=7, outline=rgba(light, 105), width=1)
    glyph = card.get("glyph") or card["name"][0]
    glyph_size = 36 if len(glyph) == 1 else 25
    gf = ImageFont.truetype(FONT_LI, glyph_size)
    gb = draw.textbbox((0, 0), glyph, font=gf)
    gx = sx + (seal - (gb[2] - gb[0])) / 2 - gb[0]
    gy = sy + (seal - (gb[3] - gb[1])) / 2 - gb[1] - 1
    draw.text((gx, gy), glyph, font=gf, fill=rgba(light, 242))

    # 底部极小品牌行
    brand_font = ImageFont.truetype(FONT_UI, 11)
    brand = "杀 略 牌 谱  ·  主 题 绘 卷"
    bb = draw.textbbox((0, 0), brand, font=brand_font)
    bx = (W - (bb[2] - bb[0])) / 2 - bb[0]
    by = H - 31 - bb[1]
    draw.text((bx, by), brand, font=brand_font, fill=rgba(light, 128))

    out_path.parent.mkdir(parents=True, exist_ok=True)
    canvas.convert("RGB").save(out_path, "WEBP", quality=90, method=6)
    return src_label


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=str(ROOT / "assets" / "cards"))
    ap.add_argument("--only", default="")
    args = ap.parse_args()
    out_dir = pathlib.Path(args.out)
    cards_doc = json.loads((ROOT / "data-src" / "cards.json").read_text(encoding="utf-8"))
    generals_doc = json.loads((ROOT / "data-src" / "generals.json").read_text(encoding="utf-8"))
    cards = cards_doc["cards"]; groups = cards_doc["groups"]
    by_id = {g["id"]: g for g in generals_doc["generals"]}
    by_skin = {}
    for g in generals_doc["generals"]:
        for s in g.get("skins", []):
            by_skin[str(s["id"])] = {**s, "general": g["name"]}
    missing = [c["id"] for c in cards if c["id"] not in ART_MAP]
    if missing:
        print("缺少主题插画映射：", missing); return 1
    only = set(x.strip() for x in args.only.split(",") if x.strip())
    todo = [c for c in cards if not only or c["id"] in only]
    done = 0
    for c in todo:
        src, label = load_source(c, by_id, by_skin)
        if not src.exists():
            print("缺少源图：", src); return 1
        out = out_dir / (c["id"] + ".webp")
        make_card(c, groups[c["group"]]["label"], out, src, label)
        done += 1
        print(f"  {c['id']:11} {c['name']:6} ← {label}  ({out.stat().st_size / 1024:.0f} KB)")
    total = sum(f.stat().st_size for f in out_dir.glob("*.webp")) if out_dir.exists() else 0
    print(f"✓ 主题绘卷牌面 {done} 张 → {out_dir}（当前目录共 {total / 1024:.0f} KB）")
    return 0


if __name__ == "__main__":
    sys.exit(main())
