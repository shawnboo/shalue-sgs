#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""从官方 cha_spellextend.sgs 的 PXcell / PXreward 生成离线「裴秀十六州」数据。

灵感与玩法呈现参考社区工具 https://peixiu.hmty.top/ ；
本脚本只读取官方静态配置并把必要字段整理成 data-src/peixiu.json，
路线求解器为本项目在 js/app.js 中另行实现的原创代码。

缓存：%TEMP%/shalue-upgrade/cha_spellextend.json.raw（可用 SHAL_CACHE 覆盖目录）。
运行：python tools/build_peixiu_data.py
"""
from __future__ import annotations

import json
import os
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
CACHE = pathlib.Path(os.environ.get("SHAL_CACHE", pathlib.Path(os.environ.get("TEMP", ".")) / "shalue-upgrade"))
CUT_DATE = "2026-12-20"


def nums(value) -> list[int]:
    if value is None:
        return []
    out = []
    for part in str(value).split(","):
        part = part.strip()
        if part.isdigit():
            out.append(int(part))
    return out


def main() -> int:
    path = CACHE / "cha_spellextend.json.raw"
    if not path.exists():
        print(f"缺少缓存文件：{path}\n请先从官方 cha_spellextend.sgs 解压 cha_spellextend.json 并保存为该文件名。")
        return 1
    cfg = json.loads(path.read_text(encoding="utf-8"))
    raw_cells = cfg.get("PXcell", [])
    raw_rewards = cfg.get("PXreward", [])
    if len(raw_cells) != 16:
        print(f"PXcell 应有 16 州，实际 {len(raw_cells)}")
        return 1
    if len(raw_rewards) != 80:
        print(f"PXreward 应有 80 条城市技能，实际 {len(raw_rewards)}")
        return 1

    cells = []
    for item in raw_cells:
        special = []
        for chunk in str(item.get("spcell", "")).split("|"):
            a = nums(chunk)
            if len(a) >= 2:
                special.append({"cellId": a[0], "effectId": a[1], "param1": a[2] if len(a) > 2 else 0, "param2": a[3] if len(a) > 3 else 0})
        rewards = []
        for chunk in str(item.get("reward", "")).split("|"):
            a = nums(chunk)
            if len(a) >= 2:
                rewards.append({"cellId": a[0], "rewardId": a[1]})
        cells.append({
            "cellID": int(item["cellID"]), "name": str(item["name"]).strip(),
            "cells": sorted(nums(item.get("cell"))), "preCell": int(item.get("precell") or 0),
            "specialCells": special, "rewards": rewards, "color": int(item.get("color") or 0),
            "mapPos": str(item.get("bigMapPos") or ""),
        })
    rewards = []
    for item in raw_rewards:
        rewards.append({
            "id": int(item["ID"]), "name": re.sub(r"\s+", " ", str(item.get("name") or "")).strip(),
            "desc": re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", str(item.get("desc") or ""))).strip(),
            "text": re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", str(item.get("text") or ""))).strip(),
        })

    # 完整性校验：州格合法、起始格在州内、特殊格与奖励都指向有效城市、奖励 id 都能解释。
    reward_ids = {r["id"] for r in rewards}
    for c in cells:
        assert c["cellID"] and c["name"], c
        assert c["cells"] and set(c["cells"]) <= set(range(1, 26)), (c["name"], c["cells"])
        assert c["preCell"] in c["cells"], (c["name"], c["preCell"])
        for s in c["specialCells"]:
            assert 1 <= s["cellId"] <= 25 and s["effectId"] in (1, 2, 3), (c["name"], s)
        for r in c["rewards"]:
            assert r["cellId"] == 26 or r["cellId"] in c["cells"], (c["name"], r)
            assert r["rewardId"] in reward_ids, (c["name"], r)

    data = {
        "meta": {
            "title": "裴秀 · 十六州地图", "subtitle": "官方地图数据的离线路线搜索器",
            "sourceUrl": "https://web.sanguosha.com/220/u3d/AppCfgData/cha_spellextend.sgs",
            "sourceFields": "cha_spellextend.json → PXcell / PXreward",
            "referenceUrl": "https://peixiu.hmty.top/",
            "updatedAt": CUT_DATE,
            "note": "地图、效果与城市技能数据取自三国杀OL公开静态配置（2026-12-20 读取）；路线求解为本应用原创实现，参考了社区工具 peixiu.hmty.top 的玩法呈现。界面与数据仅供个人学习，版权归权利人所有。",
        },
        "cells": cells, "rewards": rewards,
    }
    out = ROOT / "data-src" / "peixiu.json"
    out.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"✓ 裴秀十六州地图：{len(cells)} 州 / {len(rewards)} 条城市技能 → {out.relative_to(ROOT)}（{out.stat().st_size / 1024:.1f} KB）")
    return 0


if __name__ == "__main__":
    sys.exit(main())
