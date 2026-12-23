#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""从现有 data-src JSON 提取全部汉字，生成离线拼音搜索字符表。

用法：
  pip install pypinyin
  python tools/build_pinyin_map.py
本脚本只在更新数据后运行；浏览器运行时不会加载 pypinyin。
"""
from __future__ import annotations

import json
import os
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
# 开发/更新环境可能把 pypinyin 装在临时目录；若已安装则直接 import。
_temp_pinyin = pathlib.Path(os.environ.get("TEMP", ".")) / "shalue-v55-py-pinyin"
if _temp_pinyin.exists():
    sys.path.insert(0, str(_temp_pinyin))
try:
    from pypinyin import lazy_pinyin
except ImportError:
    print("缺少 pypinyin：请执行 pip install pypinyin 后重试（浏览器运行不需要该库）", file=sys.stderr)
    sys.exit(1)


def collect_strings(value, out):
    if isinstance(value, str):
        out.append(value)
    elif isinstance(value, dict):
        for v in value.values():
            collect_strings(v, out)
    elif isinstance(value, list):
        for v in value:
            collect_strings(v, out)


def main() -> int:
    strings = []
    for name in ("generals.json", "cards.json", "mechanics.json", "concepts.json"):
        path = ROOT / "data-src" / name
        if path.exists():
            collect_strings(json.loads(path.read_text(encoding="utf-8")), strings)
    chars = sorted({ch for s in strings for ch in s if "\u3400" <= ch <= "\u9fff"})
    mapping = {}
    for ch in chars:
        # 取默认单字读音，转小写无调拼音；首字母用于首字母缩写搜索。
        py = "".join(lazy_pinyin(ch)).lower()
        mapping[ch] = py
    out = ROOT / "data-src" / "pinyin-map.json"
    out.write_text(json.dumps(mapping, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"✓ 拼音字符表 {len(mapping)} 字 → {out.relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
