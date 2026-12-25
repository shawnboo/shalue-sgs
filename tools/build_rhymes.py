#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""把根目录两份用户提供的顺口溜 Markdown 编成浏览器可读的 data-src/rhymes.json。

运行：python tools/build_rhymes.py
然后：node tools/build-data.mjs
"""
from __future__ import annotations

import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CARDS_MD = ROOT / "卡牌记忆顺口溜.md"
PEIXIU_MD = ROOT / "裴秀走地图顺口溜.md"
OUT = ROOT / "data-src" / "rhymes.json"


def parse_cards(text: str) -> dict:
    blocks = []
    current = None
    child = None
    for raw in text.splitlines():
        line = raw.strip()
        if not line:
            continue
        if line.startswith("## "):
            if current is None:
                current = {"title": "牌堆口诀", "lines": [], "children": []}
                blocks.append(current)
            child = {"title": line[3:].strip().rstrip("：:"), "lines": []}
            current.setdefault("children", []).append(child)
        elif line.startswith("# "):
            current = {"title": line[2:].strip(), "lines": [], "children": []}
            blocks.append(current)
            child = None
        elif child is not None:
            child["lines"].append(line)
        elif current is not None:
            current["lines"].append(line)
    return {"title": "牌堆记忆顺口溜", "source": CARDS_MD.name, "blocks": blocks}


def parse_peixiu(text: str) -> dict:
    lines = [line.strip() for line in text.splitlines()]
    sections = []
    buf = []
    head = None
    for line in lines:
        if not line:
            if buf and head:
                sections.append({"title": head, "lines": buf})
            head, buf = None, []
            continue
        if line.endswith("：") and not re.search(r"[，。；]", line):
            if buf and head:
                sections.append({"title": head, "lines": buf})
            head, buf = line.rstrip("："), []
        else:
            buf.append(line)
    if buf and head:
        sections.append({"title": head, "lines": buf})
    rhyme = next((s for s in sections if "顺口溜" in s["title"]), sections[0] if sections else {"title": "", "lines": []})
    mapping_sec = next((s for s in sections if "州名" in s["title"]), {"title": "对应州名展开", "lines": []})
    joined = "".join(mapping_sec["lines"])
    mapping = [{"word": word, "state": state} for word, state in re.findall(r"([\u4e00-\u9fff])（([^（）]+州)）", joined)]
    return {
        "title": "裴秀走地图顺口溜",
        "source": PEIXIU_MD.name,
        "rhymeTitle": rhyme["title"],
        "rhymeLines": rhyme["lines"],
        "mappingTitle": mapping_sec["title"],
        "mappingLines": mapping_sec["lines"],
        "mapping": mapping,
        "image": "assets/peixiu/peixiu-map-mnemonic.webp",
        "imageAlt": "裴秀走地图助记图：羊拉车载着徐娘向西，蚂蚁在下方，青眼拥着她向东看，手机屏幕上私域流量走低；用谐音记十六州方向。",
    }


def main() -> int:
    data = {"cards": parse_cards(CARDS_MD.read_text(encoding="utf-8")), "peixiu": parse_peixiu(PEIXIU_MD.read_text(encoding="utf-8"))}
    OUT.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"✓ 顺口溜 → {OUT.relative_to(ROOT)}：牌堆 {len(data['cards']['blocks'])} 组；裴秀 {len(data['peixiu']['rhymeLines'])} 行 / {len(data['peixiu']['mapping'])} 个州名对照")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
