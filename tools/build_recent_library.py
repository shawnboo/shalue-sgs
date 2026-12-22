#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""从官方静态配置 + 三国杀OL BWIKI 上线时间页生成「2024–2026 首发新武将」库。

本脚本是数据整理过程的留档工具，日常使用应用不需要运行它。
运行前需准备（放在 SHAL_CACHE 指定目录，或默认 %TEMP%/shalue-upgrade）：
  character.json.raw      官方 character.sgs 解压后的 JSON
  cha_spell.json.raw      官方 cha_spell.sgs 解压后的 JSON
  list2.json.raw          官方 list2.sgs 解压后的 JSON
  wiki_general_pages.json 由 BWIKI api.php 抓取的武将页面 wikitext（见 docs/数据来源.md）
以及本机已下载的图片目录 %SGS_LOCAL_RES%（默认 D:\\三国杀OL\\图片资源）。

运行：python tools/build_recent_library.py
输出：data-src/generals.json、assets/generals/g<id>.webp、assets/skins/s<skinId>[_formN].webp
"""
from __future__ import annotations

import html
import json
import os
import pathlib
import re
import sys
from collections import Counter, defaultdict

from PIL import Image, ImageFilter

ROOT = pathlib.Path(__file__).resolve().parent.parent
CACHE = pathlib.Path(os.environ.get("SHAL_CACHE", pathlib.Path(os.environ.get("TEMP", ".")) / "shalue-upgrade"))
LOCAL_RES = pathlib.Path(os.environ.get("SGS_LOCAL_RES", r"D:\三国杀OL\图片资源"))
CUT_START, CUT_END = "2017-01-01", "2026-12-20"
EXPECTED_GENERALS = 396

# 与独立后处理脚本共用：修复技能原文占位符 + 补全“技能里提到的技能”引用解释
if str(ROOT / "tools") not in sys.path:
    sys.path.insert(0, str(ROOT / "tools"))
from enrich_skill_refs import build_references
FACTIONS = {
    1: "wei", 2: "shu", 3: "wu", 4: "qun", 5: "shen", 6: "jin",
}
FACTION_META = {
    "wei": {"label": "魏", "full": "曹魏", "color": "#526c86"},
    "shu": {"label": "蜀", "full": "蜀汉", "color": "#aa4939"},
    "wu": {"label": "吴", "full": "东吴", "color": "#347f70"},
    "qun": {"label": "群", "full": "群雄", "color": "#8b6b44"},
    "shen": {"label": "神", "full": "神将", "color": "#9a793f"},
    "jin": {"label": "晋", "full": "晋势力", "color": "#75618f"},
}
QUALITY_BY_P = {0: "普通", 1: "稀有", 2: "史诗", 3: "传说", 4: "限定"}
# 这 3 位 2023 新将的经典版（583/585/584）在官方 CDN 无独立立绘；
# 使用同角色 1V1 版（3041/3043/3042）的官方原画作为经典原画回退，并在文档中注明。
ART_FALLBACKS = {583: "何进_3041", 585: "韩遂_3043", 584: "牛金_3042"}
# 2017–2023 旧版本的 e 值里，21/49 是国战、23 是 1v1、18 是 3v3；不能当作“经典身份”主版本。
AVOID_E = {0, 18, 21, 23, 49, 55}
PREFERRED_E = {44, 46, 50, 51, 52, 53, 54, 26, 33, 34, 35, 40, 17, 9, 14}


def clean_text(value: str) -> str:
    text = str(value or "").split("###", 1)[0]
    text = re.sub(r"<br\s*/?>", " ", text, flags=re.I)
    text = re.sub(r"<[^>]+>", " ", text)
    text = html.unescape(text).replace("\xa0", " ")
    return re.sub(r"\s+", " ", text).strip()


def parse_field(wt: str, key: str) -> str:
    m = re.search(r"^\|" + re.escape(key) + r"=(.*)$", wt, re.M)
    return m.group(1).strip() if m else ""


def strip_font(s: str) -> str:
    return re.sub(r"<[^>]+>", "", html.unescape(str(s or ""))).strip()


def clean_wiki_text(value: str) -> str:
    """把 BWIKI 字段里的模板、链接与富文本清成可显示的纯文本。"""
    text = str(value or "")
    text = re.sub(r"\{\{[^{}]*\}\}", " ", text)
    text = re.sub(r"\[https?://\S+\s+([^\]]+)\]", r"\1", text)
    text = re.sub(r"\[\[(?:[^\]|]*\|)?([^\]]+)\]\]", r"\1", text)
    text = re.sub(r"'''?", "", text)
    return clean_text(text).strip()


def split_roles(value: str) -> list[str]:
    parts = re.split(r"[,，、;；/|\s]+", str(value or ""))
    return list(dict.fromkeys(p.strip() for p in parts if p.strip()))


def detect_kinds(rule: str, active) -> str:
    found = []
    for term in ["转换技", "限定技", "觉醒技", "使命技", "蓄力技", "阵法技", "主公技", "宗族技", "持恒技", "副将技", "主将技"]:
        if term in rule:
            found.append(term)
    if re.search(r"[\u4e00-\u9fff]势力技", rule) or "势力技" in rule:
        found.append("势力技")
    if "锁定技" in rule:
        found.append("锁定技")
    if not found:
        found = ["主动技" if (str(active) == "1" or "出牌阶段" in rule) else "触发技"]
    # 以醒目度排序但保留锁定的组合说明
    order = {"转换技": 0, "限定技": 1, "觉醒技": 2, "使命技": 3, "蓄力技": 4, "阵法技": 5, "主公技": 6, "宗族技": 7, "持恒技": 8, "势力技": 9, "锁定技": 10, "主动技": 11, "触发技": 12}
    return " · ".join(sorted(dict.fromkeys(found), key=lambda x: order.get(x, 20)))


TIMING_PATTERNS = [
    "出牌阶段开始时", "出牌阶段结束时", "出牌阶段", "准备阶段开始时", "准备阶段", "判定阶段", "判定牌生效前", "判定牌生效后",
    "摸牌阶段开始时", "摸牌阶段", "弃牌阶段开始时", "弃牌阶段", "结束阶段开始时", "结束阶段", "回合开始时", "回合结束时",
    "每轮开始时", "每轮结束时", "游戏开始时", "受到伤害后", "受到伤害时", "受到1点伤害后", "受到1点伤害时", "造成伤害后", "造成伤害时",
    "成为目标时", "成为目标后", "指定目标后", "指定目标时", "进入濒死状态时", "脱离濒死状态后", "失去牌后", "失去手牌后",
    "摸牌时", "使用牌时", "使用牌后", "打出牌时", "打出牌后", "回复体力后", "失去体力后", "拼点时", "拼点后", "翻面后", "重铸后",
]


def extract_timing(rule: str) -> str:
    hits = []
    for t in TIMING_PATTERNS:
        if t in rule:
            # 去掉被更长同类项包含的重复短词
            if any(t != h and t in h for h in hits):
                continue
            if t not in hits:
                hits.append(t)
    # 按文本出现顺序排一下，读起来更自然
    positions = sorted(((rule.find(t), t) for t in hits if rule.find(t) >= 0), key=lambda x: x[0])
    ordered = []
    for _, t in positions:
        if t not in ordered:
            ordered.append(t)
    if not ordered:
        if "锁定技" in rule:
            return "常驻生效"
        return "按技能原文"
    return " · ".join(ordered[:4]) + ("…" if len(ordered) > 4 else "")


def derive_tags(rule: str) -> list[str]:
    checks = [
        ("过牌", r"摸[一二三四五六七八九十0-9Xx]+张?(?:手)?牌|观看[^，。；]{0,6}牌|牌堆顶|牌堆底"),
        ("伤害", r"造成[^，。；]{0,10}伤害|伤害\+1|伤害值|受到[^，。；]{0,6}伤害"),
        ("回复", r"回复[^，。；]{0,8}体力"),
        ("牌差", r"获得[^，。；]{0,12}(?:手牌|一张牌|牌)|交给|令其获得"),
        ("拆牌", r"弃置[^，。；]{0,12}牌|弃置其|弃牌"),
        ("转化", r"视为使用|当【|当作|代替[^，。；]{0,6}牌|改为【"),
        ("判定", r"判定"),
        ("拼点", r"拼点"),
        ("次数/距离", r"无次数限制|无距离限制|不计入次数|距离[-+]?1"),
        ("翻面", r"翻面"),
        ("形态", r"入魔|觉醒|变更势力|修改“|替换[^，。；]{0,6}武将"),
        ("限定", r"限定技|使命技"),
    ]
    tags = [name for name, pat in checks if re.search(pat, rule)]
    return tags[:6] or ["技能"]


def extract_limits(rule: str) -> list[str]:
    pats = [
        r"每回合每项各限[一二三四五六七八九十0-9]+次", r"每回合每个时机限发动[一二三四五六七八九十0-9]+次", r"每种颜色每回合限[一二三四五六七八九十0-9]+次",
        r"(?:出牌阶段|准备阶段|结束阶段|摸牌阶段|弃牌阶段|每回合|每轮|每个回合|每阶段|每名角色|每项)[^，。；]{0,14}?限[一二三四两1-9][次项名张]?",
    ]
    out = []
    for pat in pats:
        for m in re.finditer(pat, rule):
            s = m.group(0)
            s = s.strip("，。； ")
            if s and s not in out:
                out.append(s)
    return out[:4]


def make_webp(src: pathlib.Path, dst: pathlib.Path, max_width: int, quality: int = 82) -> None:
    dst.parent.mkdir(parents=True, exist_ok=True)
    im = Image.open(src).convert("RGBA")
    if im.width > max_width:
        im = im.resize((max_width, round(im.height * max_width / im.width)), Image.Resampling.LANCZOS)
        im = im.filter(ImageFilter.UnsharpMask(radius=1.0, percent=45, threshold=3))
    im.save(dst, "WEBP", quality=quality, method=6)


def main() -> int:
    char = json.loads((CACHE / "character.json.raw").read_text(encoding="utf-8"))["GameCharacters"]["character"]
    sp = json.loads((CACHE / "cha_spell.json.raw").read_text(encoding="utf-8"))
    sp_data = sp["GameSpells"]
    spell = {s["a"]: s for s in sp_data["spell"]}
    list2 = json.loads((CACHE / "list2.json.raw").read_text(encoding="utf-8"))
    wiki = json.loads((CACHE / "wiki_general_pages.json").read_text(encoding="utf-8"))

    # ---- 机制词典 ----
    mechanics = []
    seen_mech = set()
    for n in sp_data.get("spellnotes", []):
        name = str(n.get("name") or "").strip()
        if not name or name in seen_mech:
            continue
        seen_mech.add(name)
        mechanics.append({"name": name, "explain": clean_text(n.get("explain", ""))})
    mechanics.sort(key=lambda x: -len(x["name"]))

    # ---- BWIKI 上线页 -> 候选 ----
    wiki_rows = []
    for title, wt in wiki.items():
        m = re.search(r"20\d\d-\d\d-\d\d", parse_field(wt, "经典上线时间"))
        if not m or not (CUT_START <= m.group(0) <= CUT_END):
            continue
        wiki_rows.append({
            "title": title, "date": m.group(0), "pack": parse_field(wt, "武将包"),
            "quality": parse_field(wt, "经典品质"), "wt": wt,
            "honor": clean_wiki_text(parse_field(wt, "称号")),
            "roles": split_roles(parse_field(wt, "经典定位")),
            "story": clean_wiki_text(parse_field(wt, "经典形象故事")),
            "wikiArtist": clean_wiki_text(parse_field(wt, "经典形象画师")),
            "quote": clean_wiki_text(parse_field(wt, "经典阵亡台词")),
        })
    by_display = defaultdict(list)
    for c in char:
        by_display[(c.get("ai") or "") + c.get("b", "")].append(c)

    def candidate_tuples(title: str):
        """返回 (配置条目, 输出显示名, 用于匹配原画文件的配置名)。"""
        exact = by_display.get(title)
        if exact:
            return [(c, (c.get("ai") or "") + c.get("b", ""), (c.get("ai") or "") + c.get("b", "")) for c in exact]
        if title.startswith("晋"):
            base = title[1:]
            arr = [(c, title, base) for c in by_display.get(base, []) if c.get("g") == 6]
            if arr:
                return arr
        # 例：BWIKI 页面标题“界卧龙诸葛”，配置显示名“界卧龙诸葛亮”。
        arr = []
        for disp, cs in by_display.items():
            if not disp:
                continue
            if disp != title and (disp.startswith(title) or title.startswith(disp)):
                arr.extend((c, disp, disp) for c in cs)
        return arr

    def choose(row):
        cs = candidate_tuples(row["title"])
        ymd = row["date"].replace("-", "")
        for tup in cs:
            c = tup[0]
            if str(c.get("q") or "") == ymd:
                return tup
        good = [t for t in cs if t[0].get("e") not in AVOID_E and not re.match(r"^(GuoZhan|New1V1|New3V3|Poker|Mystery|ShiBing|Race)", str(t[0].get("d") or ""))]
        if not good:
            good = [t for t in cs if t[0].get("e") not in (0, 55)]
        if not good:
            good = cs
        if not good:
            return None
        good.sort(key=lambda t: (str(t[0].get("q")) in ("1", "2"), t[0].get("e") in PREFERRED_E, int(t[0].get("a", 0))), reverse=True)
        return good[0]

    selected, excluded = [], []
    for row in wiki_rows:
        tup = choose(row)
        if not tup:
            flagged = ("不会上线" in row["wt"] or "测试中" in row["wt"] or "即将上线" in row["wt"])
            excluded.append({"name": row["title"], "date": row["date"], "sourceId": None,
                             "reason": "BWIKI 标为不会上线 / 测试中，OL 配置中无可用正式版本" if flagged else "OL 主配置中找不到可用的正式版本"})
            continue
        c, out_name, art_name = tup
        q = str(c.get("q") or "")
        is_test = ("即将上线" in row["wt"] or "测试中" in row["wt"] or "不会上线" in row["wt"] or q in ("0", "2") or c.get("p") is None)
        if is_test:
            excluded.append({"name": row["title"], "date": row["date"], "sourceId": c.get("a"), "reason": "OL 主配置尚未启用 / BWIKI 标为测试中或不会上线"})
            continue
        selected.append(({**row, "outName": out_name, "artName": art_name}, c))
    selected.sort(key=lambda x: (x[0]["date"], x[0]["outName"]))
    assert len(selected) == EXPECTED_GENERALS, f"expected {EXPECTED_GENERALS} released generals, got {len(selected)}"

    # ---- 皮肤 / 原画索引 ----
    root_res = LOCAL_RES
    art_files = {p.stem: p for p in (root_res / "武将原画").glob("*.png")}
    skin_files = defaultdict(list)
    for p in (root_res / "皮肤原画").glob("*.png"):
        m = re.match(r"^(.*)_(\d+)(?:_形态(\d+))?$", p.stem)
        if m:
            skin_files[int(m.group(2))].append((int(m.group(3) or 1), p))
    for sid in skin_files:
        skin_files[sid].sort(key=lambda x: x[0])

    skin_rows = []
    for item in list2["cha_gs_dbs_fs_skininfo"]["generalskin"]["items"]["item"]:
        if isinstance(item, dict) and item.get("a") and item.get("b") and item.get("c"):
            skin_rows.append(item)
    by_gen_skin = defaultdict(list)
    for item in skin_rows:
        by_gen_skin[item["b"]].append(item)

    out_generals = []
    missing_art, missing_skin = [], []
    counts_written = 0
    skins_out = ROOT / "assets" / "skins"
    skins_out.mkdir(parents=True, exist_ok=True)
    gens_out = ROOT / "assets" / "generals"
    gens_out.mkdir(parents=True, exist_ok=True)

    for row, c in selected:
        gid = int(c["a"])
        name = row["outName"]
        art_name = row["artName"]
        source_art = art_files.get(f"{art_name}_{gid}")
        if not source_art and gid in ART_FALLBACKS:
            source_art = art_files.get(ART_FALLBACKS[gid])
        if not source_art:
            missing_art.append((name, gid, art_name))
            continue
        art_rel = f"assets/generals/g{gid}.webp"
        make_webp(source_art, ROOT / art_rel, 640, 82)
        counts_written += 1

        # 皮肤：同名武将行 -> 本地按皮肤编号匹配
        g_skins = []
        for sr in by_gen_skin.get(gid, []):
            sid = int(sr["a"])
            skin_label = str(sr.get("c", "")).split("*", 1)[0].strip() or f"皮肤 {sid}"
            # “经典形象”与顶部经典原画重复，不再放进额外皮肤列表
            if skin_label.startswith("经典形象"):
                continue
            files = skin_files.get(sid, [])
            if not files:
                missing_skin.append((name, sid, sr.get("c")))
                continue
            for form, path in files:
                dst_name = f"s{sid}" + (f"_f{form}" if form > 1 else "") + ".webp"
                dst = skins_out / dst_name
                make_webp(path, dst, 560, 80)
                label = skin_label + (f" · 形态{form}" if form > 1 else "")
                g_skins.append({"id": str(sid), "name": label, "form": form, "file": f"assets/skins/{dst_name}"})
        # 去重（同名同图）
        seen_files = set()
        g_skins = [s for s in g_skins if not (s["file"] in seen_files or seen_files.add(s["file"]))]

        # 技能
        g_skills = []
        seen_ids = set()
        for k in ["j", "k", "l", "m", "n", "o"]:
            sid = c.get(k)
            if not sid or sid in seen_ids or sid not in spell:
                continue
            seen_ids.add(sid)
            s = spell[sid]
            rule = clean_text(s.get("o", ""))
            if not rule:
                continue
            kind = detect_kinds(rule, s.get("h"))
            timing = extract_timing(rule)
            tags = derive_tags(rule)
            matched_mech = [m["name"] for m in mechanics if m["name"] in rule and len(m["name"]) <= 18][:8]
            g_skills.append({
                "id": int(sid), "name": strip_font(s.get("c", "")), "kind": kind, "timing": timing,
                "tags": tags, "rule": rule, "strategy": clean_text(s.get("az", "")),
                "mechanics": matched_mech,
            })
        if not g_skills:
            missing_art.append(name + "（无技能）")
            continue

        # 通用自动“上手速览”（全部来自原文摘录，不假装是高阶实战结论）
        kinds_counter = Counter(term for sk in g_skills for term in re.split(r" · ", sk["kind"]))
        kinds_text = "、".join(f"{n} 个{k}" for k, n in kinds_counter.items())
        limits = []
        for sk in g_skills:
            for lim in extract_limits(sk["rule"]):
                if lim not in limits:
                    limits.append(lim)
        all_mech = []
        for sk in g_skills:
            for m in sk["mechanics"]:
                if m not in all_mech:
                    all_mech.append(m)
        timings = []
        for sk in g_skills:
            t = sk["timing"]
            if t and t not in ("按技能原文", "常驻生效") and t not in timings:
                timings.append(t)
        guides = []
        if timings:
            guides.append("发动窗口：" + "；".join(timings[:4]) + ("…" if len(timings) > 4 else "") + "。")
        guides.append("技能结构：" + kinds_text + "。")
        if limits:
            guides.append("次数提醒：" + "、".join(limits[:4]) + "。")
        else:
            guides.append("未提取到明确的回合次数限制；重点读原文中的发动条件与代价。")
        if all_mech:
            guides.append("关键词：" + "、".join(all_mech[:7]) + "。读不懂时点开下方技能卡里的关键词词典。")

        bio = clean_text(c.get("y", "")) or row.get("story") or "暂无官方小传。"
        if len(bio) > 280:
            bio = bio[:278].rstrip("，。；、 ") + "…"
        point = clean_text(c.get("z", "")) or row.get("honor") or f"{row['date'][:4]} 年首发武将。"
        pack = row["pack"] or "其他"
        family = pack.split("-")[0] or "其他"
        quality = row["quality"] or QUALITY_BY_P.get(c.get("p"), "") or "普通"
        config_artist = str(c.get("ad") or "").replace("画师:", "").replace("画师：", "").strip()
        artist = config_artist or row.get("wikiArtist") or "未署名"

        out_generals.append({
            "id": f"g{gid}", "sourceId": gid, "name": name, "faction": FACTIONS.get(c.get("g"), "qun"),
            "hp": int(c.get("i") or 4), "gender": "女" if c.get("h") == 2 else "男",
            "quality": quality, "releaseDate": row["date"], "year": int(row["date"][:4]),
            "pack": pack.replace("-", "·"), "family": family, "series": pack.replace("-", "·"),
            "tagline": point, "summary": point, "bio": bio, "artist": artist,
            "skills": g_skills, "skins": g_skins, "art": art_rel, "guide": guides,
            "roles": row.get("roles", []), "honor": row.get("honor", ""), "quote": row.get("quote", ""),
            "wikiTitle": row["title"],
        })

    if missing_art or missing_skin:
        print("MISSING ART:", missing_art)
        print("MISSING SKIN:", missing_skin)
        return 1

    # 修复 4 条官方规则中的运行时占位符；为每个技能补充 references 技能解释。
    ref_stats = build_references(out_generals, list(spell.values()))

    meta = {
        "count": len(out_generals), "skillCount": sum(len(g["skills"]) for g in out_generals),
        "uniqueSkillCount": len({s["name"] for g in out_generals for s in g["skills"]}),
        "skinImageCount": sum(len(g["skins"]) for g in out_generals),
        "withSkins": sum(1 for g in out_generals if g["skins"]),
        "dateFrom": CUT_START, "dateTo": CUT_END, "updatedAt": CUT_END,
        "libraryTitle": "近十年已上线武将",
        "sourceNote": "名册、上线日期、称号、经典定位、经典画师、形象故事与阵亡台词据三国杀OL BWIKI（截至 2026-12-20，仅纳入已正式上线者）；技能原文取自三国杀OL公开静态配置 cha_spell.sgs（同日核对）；原画、皮肤来自本地官方静态资源存档。",
        "scopeNote": "范围：2017-01-01 至 2026-12-20 期间首发且在 OL 主配置中已启用、可查到原画与技能原文的 396 位武将；不含 21 位不会上线 / 测试中 / 配置未启用的候选，也不含 2017 年之前的老将。",
        "skillReferenceUpdatedAt": "2026-12-22",
        "skillReferenceNote": "技能原文中的 {0} 等运行时占位符已按官方公告 / BWIKI 当前正式描述修复为可读文本；富文本标签剥离后留下的引号 / 括号内空格、标点前空格、中英文混用引号与三条混合括号已统一为中文排版，缺失的技能名引号已补回（语义不变）；技能对象新增 references：来自官方 cha_spell 配置的 font href / m 字段与引号技能名，引用解释采用同一份官方原文（经典技能也保留），仅作离线速查，不代表官方裁定。",
        "skillReferenceCount": ref_stats["refs"],
        "withSkillReferences": ref_stats["withRefs"],
        "skillVariantUpdatedAt": "2026-12-22",
        "skillVariantNote": "v5.3：技能新增 variants[]，记录被其他技能修改后的描述（官方 ap/aq/ar 备选文本 + 诗怨/才望按修改技能原文派生）；引用对象新增 modifies，界面可跳转到目标技能的修改后描述。",
        "skillVariantCount": ref_stats["variants"],
        "withSkillVariants": ref_stats["withVariants"],
        "skillGrantUpdatedAt": "2026-12-22",
        "skillGrantNote": "v5.4：技能新增 grantGroups[]，补全未点名但可确定的“可获得技能”：天启的 5 种属性伤害牌对应技能，以及许劭世论/濯名共享的 62 个“评鉴”技能池（社区整理，版本可能变化）。",
        "skillGrantGroupCount": ref_stats["grantGroups"],
        "skillGrantItemCount": ref_stats["grantItems"],
        "withSkillGrantGroups": ref_stats["withGrantGroups"],
        "excluded": excluded,
    }
    data = {"meta": meta, "factions": FACTION_META, "mechanics": mechanics, "generals": out_generals}
    (ROOT / "data-src" / "generals.json").write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    print(f"✓ 武将 {len(out_generals)} 位，技能词条 {meta['skillCount']} 个（不重复技能名 {meta['uniqueSkillCount']} 个），皮肤图 {meta['skinImageCount']} 张")
    print(f"✓ 技能原文占位符修复 {ref_stats['placeholderFixed']} 条；技能引用 {ref_stats['refs']} 条，覆盖 {ref_stats['withRefs']} 个技能")
    print(f"✓ 技能修改后形态 {ref_stats['variants']} 条，覆盖 {ref_stats['withVariants']} 个技能")
    print(f"✓ 未点名的可获得技能组 {ref_stats['grantGroups']} 组 / {ref_stats['grantItems']} 项")
    print("  年份：", dict(Counter(g["year"] for g in out_generals)))
    print("  品质：", dict(Counter(g["quality"] or "未标" for g in out_generals)))
    print("  系列：", dict(Counter(g["family"] for g in out_generals)))
    print("  皮肤覆盖：", sum(1 for g in out_generals if g["skins"]), "位有额外皮肤；其余使用经典原画")
    print(f"  剔除测试/未启用：{len(excluded)} 位")
    print(f"  data-src/generals.json = {(ROOT / 'data-src' / 'generals.json').stat().st_size / 1024:.1f} KB")
    return 0


if __name__ == "__main__":
    sys.exit(main())
