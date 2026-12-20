#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""从 BWIKI「概念」分类的 49 个概念页生成离线机制百科 data-src/concepts.json。

缓存：%TEMP%/shalue-upgrade/concept_pages.json（{页面标题: 概念页 wikitext}）
这些页面是社区对官方术语 / 技能定位的整理，与 OL 配置自带的 31 条 spellnotes
互为补充；生成时保留来源页面链接与“社区整理”标注，不冒充官方手册原文。
"""
from __future__ import annotations

import html
import json
import os
import pathlib
import re
import sys
import urllib.parse

ROOT = pathlib.Path(__file__).resolve().parent.parent
CACHE = pathlib.Path(os.environ.get("SHAL_CACHE", pathlib.Path(os.environ.get("TEMP", ".")) / "shalue-upgrade"))

GROUPS = {
    "技能类型与标签": {"锁定技", "限定技", "觉醒技", "转换技", "主公技", "宗族技", "势力技", "副将技", "主将技", "阵法技", "衍生技"},
    "技能与武将定位词": {"爆发", "保护", "辅助", "控制", "防御", "攻击", "改判", "全能", "屯牌", "回血", "换牌", "过牌", "生存", "发育", "续航", "卖血", "中性", "负面"},
    "操作与结算术语": {"拼点", "翻面", "横置", "重置", "复原", "重铸", "展示", "亮出", "伤害牌", "入魔", "隐匿", "议事"},
    "国战专属术语": {"军令", "暗置", "明置", "叠置", "平置", "队列", "围攻", "易位"},
}
GROUP_ORDER = list(GROUPS)


def clean_wiki(value: str) -> str:
    text = str(value or "")
    text = re.sub(r"<br\s*/?>", " ", text, flags=re.I)
    text = re.sub(r"<[^>]+>", " ", text)
    text = re.sub(r"\{\{[^{}]*\}\}", " ", text)
    text = re.sub(r"\[https?://\S+\s+([^\]]+)\]", r"\1", text)
    text = re.sub(r"\[\[(?:[^\]|]*\|)?([^\]]+)\]\]", r"\1", text)
    text = html.unescape(text).replace("\xa0", " ")
    return re.sub(r"\s+", " ", text).strip(" |")


def extract_explain(raw: str) -> str:
    idx = raw.find("|解释=")
    if idx >= 0:
        text = raw[idx + len("|解释="):]
    else:
        # 少数可能使用命名参数 |解释 = ...
        m = re.search(r"\|\s*解释\s*=", raw)
        text = raw[m.end():] if m else raw
    text = text.strip()
    # 关闭模板；只删除末尾的 }}，不动正文内可能出现的双括号说明。
    text = re.sub(r"\}\}+\s*$", "", text).strip()
    return clean_wiki(text)


def main() -> int:
    path = CACHE / "concept_pages.json"
    if not path.exists():
        print(f"缺少缓存文件：{path}\n请先从 BWIKI Category:概念 的页面 wikitext 保存为 {{标题: 内容}} JSON。")
        return 1
    raw = json.loads(path.read_text(encoding="utf-8"))
    all_terms = set().union(*GROUPS.values())
    concepts = []
    seen = set()
    for group in GROUP_ORDER:
        for name in sorted(GROUPS[group], key=lambda s: list(raw).index(s) if s in raw else 9999):
            if name in seen:
                continue
            if name not in raw:
                print(f"概念页缺少：{name}")
                return 1
            explain = extract_explain(raw[name])
            if not explain:
                print(f"概念页解释为空：{name}")
                return 1
            seen.add(name)
            concepts.append({
                "name": name, "group": group, "explain": explain,
                "url": "https://wiki.biligame.com/sgsol/" + urllib.parse.quote(name),
                "source": "三国杀OL BWIKI · 概念页（社区整理）",
            })
    missing = set(raw) - seen
    # 若 BWIKI 将来新增了概念页，不强行猜测分类；让生成器提示人工补组。
    if missing:
        print("未归类的新概念页：", "、".join(sorted(missing)))
        return 1
    data = {
        "meta": {
            "title": "机制与定位概念", "count": len(concepts),
            "source": "三国杀OL BWIKI · Category:概念（49 个概念页，逐页读取 wikitext）",
            "sourceUrl": "https://wiki.biligame.com/sgsol/技能概念介绍",
            "updatedAt": "2026-12-20",
            "note": "这些是 BWIKI 社区对技能标签、技能 / 武将定位与结算术语的整理，不是官方规则手册；个别词条带社区评价色彩（如“全能”的释义）。已去除模板 / HTML 展示文本，保留语义。与 OL 配置的 31 条 spellnotes 互为补充。",
        },
        "groups": GROUP_ORDER,
        "concepts": concepts,
    }
    out = ROOT / "data-src" / "concepts.json"
    out.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"✓ 机制 / 定位 / 国战概念 {len(concepts)} 条，{len(GROUP_ORDER)} 类 → {out.relative_to(ROOT)}（{out.stat().st_size / 1024:.1f} KB）")
    for group in GROUP_ORDER:
        print("   ", group, sum(1 for c in concepts if c["group"] == group))
    return 0


if __name__ == "__main__":
    sys.exit(main())
