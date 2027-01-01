#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""从三国杀OL公开静态配置更新「全量已上线武将库」。

数据源（与 https://olziyuan.hmty.top/ 所用的官方入口一致）：
  https://web.sanguosha.com/220/u3d/AppCfgData/character.sgs
  https://web.sanguosha.com/220/u3d/AppCfgData/cha_spell.sgs
  图片 https://web.sanguosha.com/220/h5_2/res/runtime/pc/general/big/static/<id>00.png

做三件事：
  1. 读取最新 character.sgs / cha_spell.sgs，筛出已启用（q=1 或上线日期）且有品质的武将，
     同名多版本只保留一个主版本（保留现有武将；否则避开国战 / 1v1 / 3v3 版本，取最小 id）。
  2. 新武将：补齐称号、定位、台词、画师、小传等（BWIKI 本地缓存有则用，否则用官方配置），
     下载缺失的经典原画并转 WebP；现有武将保留人工整理资料与皮肤，只刷新技能原文。
  3. 调用 enrich_skill_refs.build_references 重算技能引用、修改后描述、可获得技能，
     再调用 node tools/build-data.mjs 生成 js/data.js。
  4. 工具页“技能图谱”不再需要另一个抓取源：它的“技能卡”和“技阵”
     （类型 × 标签分布）都由 js/app.js 从更新后的 generals[].skills 实时派生
     （技能名分组、原文版本、标签推演、相似 / 互补、类型 / 标签去重计数）。
     本脚本只统计这些输入并确认可被发现；更新技能后仍走 build-data 即可。
  5. 非离线模式会调用 build_acquisitions.sync_acquisitions 从 BWIKI 重抓
     每位武将的“经典获取方式”（缺失时回退“国战获取方式”），写入 data-src/acquisitions.json；
     BWIKI 暂时失败时保留现有文件并警告，不阻断武将 / 技能更新。
  
常用：
  python tools/update_library.py --refresh        # 重新下载官方配置并更新
  python tools/update_library.py --offline        # 用缓存配置更新（不访问网络）
  python tools/update_library.py --source-dir ... # 指定已下载的 .sgs 缓存目录

可选：更新后运行 python tools/build_pinyin_map.py（需要 pip install pypinyin）
刷新拼音搜索字符表；不装 pypinyin 时沿用已有拼音表（新字只会少一项拼音匹配）。
"""
from __future__ import annotations

import argparse
import concurrent.futures
import io
import json
import os
import pathlib
import re
import sys
import time
import urllib.request
import zipfile
from collections import Counter, defaultdict
from datetime import date

from PIL import Image, ImageFilter

ROOT = pathlib.Path(__file__).resolve().parent.parent
CACHE = pathlib.Path(os.environ.get("SHAL_CACHE", pathlib.Path(os.environ.get("TEMP", ".")) / "shalue-upgrade"))
DATA_PATH = ROOT / "data-src" / "generals.json"
ART_DIR = ROOT / "assets" / "generals"
SOURCES = {
    "character.sgs": "https://web.sanguosha.com/220/u3d/AppCfgData/character.sgs",
    "cha_spell.sgs": "https://web.sanguosha.com/220/u3d/AppCfgData/cha_spell.sgs",
}
RESOURCE_BASE = "https://web.sanguosha.com/220/h5_2/res/runtime/pc"
UA = "Mozilla/5.0 (compatible; ShalueUpdater/1.0; +https://shawnboo.github.io/shalue-sgs/)"

sys.path.insert(0, str(ROOT / "tools"))
from enrich_skill_refs import build_references  # noqa: E402
from build_recent_library import (  # noqa: E402
    clean_text, strip_font, detect_kinds, extract_timing, derive_tags, extract_limits,
    clean_wiki_text, parse_field, split_roles,
)

FACTIONS = {1: "wei", 2: "shu", 3: "wu", 4: "qun", 5: "shen", 6: "jin"}
QUALITY_BY_P = {0: "普通", 1: "稀有", 2: "史诗", 3: "传说", 4: "限定"}
FACTION_META = {
    "wei": {"label": "魏", "full": "曹魏", "color": "#526c86"},
    "shu": {"label": "蜀", "full": "蜀汉", "color": "#aa4939"},
    "wu": {"label": "吴", "full": "东吴", "color": "#347f70"},
    "qun": {"label": "群", "full": "群雄", "color": "#8b6b44"},
    "shen": {"label": "神", "full": "神将", "color": "#9a793f"},
    "jin": {"label": "晋", "full": "晋势力", "color": "#75618f"},
}
MODE_CLASS_RE = re.compile(r"^(GuoZhan|New1V1|New3V3|New3v3|Poker|Mystery|ShiBing|Race)")
AVOID_E = {0, 18, 21, 23, 49, 55}


def read_sgs(path: pathlib.Path):
    """解压 ZIP 并解码 character.sgs / cha_spell.sgs 内的 JSON。"""
    data = path.read_bytes()
    for _ in range(4):
        if data[:4] == b"PK\x03\x04":
            with zipfile.ZipFile(io.BytesIO(data)) as zf:
                entries = [i for i in zf.infolist() if not i.is_dir()]
                pick = next((i for i in entries if i.filename.lower().endswith((".json", ".sgs"))), entries[0])
                data = zf.read(pick)
        else:
            break
    text = data.decode("utf-8-sig").replace("\x00", "").strip()
    first = min((p for p in (text.find("{"), text.find("[")) if p >= 0), default=0)
    last = max(text.rfind("}"), text.rfind("]"))
    return json.loads(text[first:last + 1])


def download(url: str, dest: pathlib.Path, force: bool = False, timeout: int = 120):
    if dest.exists() and not force:
        return dest
    dest.parent.mkdir(parents=True, exist_ok=True)
    last_err = None
    for attempt in range(3):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=timeout) as response:
                body = response.read()
            tmp = dest.with_suffix(dest.suffix + ".part")
            tmp.write_bytes(body)
            tmp.replace(dest)
            return dest
        except Exception as exc:  # network retry
            last_err = exc
            time.sleep(1.5 * (attempt + 1))
    raise RuntimeError(f"下载失败 {url}: {last_err}")


def display_name(c: dict) -> str:
    return (str(c.get("ai") or "") + str(c.get("b") or "")).strip()


def is_eligible(c: dict) -> bool:
    q = str(c.get("q") or "")
    # exType=0 的一批“英魂”是守卫剑阁 / 剑阁决战活动场 NPC（枯目元让、百计文远等），
    # 不是可获取的身份武将；它们没有经典原画，故不纳入“已上线武将”。
    return bool(c.get("b")) and c.get("p") is not None and str(c.get("e")) != "0" and (q == "1" or q.startswith("20"))


def is_mode_variant(c: dict) -> bool:
    return bool(MODE_CLASS_RE.match(str(c.get("d") or ""))) or c.get("e") in AVOID_E


def choose_roster(chars: list[dict], existing: list[dict]) -> tuple[list[dict], int]:
    """同名多版本去重；已有武将的 sourceId 保持不变。"""
    existing_ids = {int(g["sourceId"]) for g in existing if g.get("sourceId") is not None}
    by_name = defaultdict(list)
    for c in chars:
        if is_eligible(c):
            by_name[display_name(c)].append(c)
    chosen = []
    for name, arr in by_name.items():
        old = next((c for c in arr if int(c["a"]) in existing_ids), None)
        if old:
            chosen.append(old)
        else:
            good = [c for c in arr if not is_mode_variant(c)]
            chosen.append(min(good or arr, key=lambda c: int(c["a"])))
    return chosen, len(chars) - sum(1 for c in chars if is_eligible(c))


def make_skills(c: dict, spell: dict[int, dict], mechanics: list[dict]) -> list[dict]:
    g_skills, seen = [], set()
    for key in ("j", "k", "l", "m", "n", "o"):
        sid = c.get(key)
        if not sid or int(sid) in seen:
            continue
        seen.add(int(sid))
        s = spell.get(int(sid))
        if not s:
            continue
        rule = clean_text(s.get("o", ""))
        if not rule:
            continue
        matched = [m["name"] for m in mechanics if m["name"] in rule and len(m["name"]) <= 18][:8]
        g_skills.append({
            "id": int(sid),
            "name": strip_font(s.get("c", "")),
            "kind": detect_kinds(rule, s.get("h")),
            "timing": extract_timing(rule),
            "tags": derive_tags(rule),
            "rule": rule,
            "strategy": clean_text(s.get("az", "")),
            "mechanics": matched,
        })
    return g_skills


def make_guide(g_skills: list[dict]) -> list[str]:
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
    return guides


def wiki_profile(name: str, wiki: dict[str, str], c: dict) -> dict:
    wt = wiki.get(name)
    if not wt:
        alt = wiki.get("晋" + name) if c.get("g") == 6 else None
        wt = alt
    if not wt:
        return {"title": name, "date": "", "pack": "", "quality": "", "honor": "", "roles": [],
                "story": "", "wikiArtist": "", "quote": ""}
    date_s = parse_field(wt, "经典上线时间")
    m = re.search(r"20\d\d-\d\d-\d\d", date_s)
    return {
        "title": name,
        "date": m.group(0) if m else "",
        "pack": parse_field(wt, "武将包"),
        "quality": parse_field(wt, "经典品质"),
        "honor": clean_wiki_text(parse_field(wt, "称号")),
        "roles": split_roles(parse_field(wt, "经典定位")),
        "story": clean_wiki_text(parse_field(wt, "经典形象故事")),
        "wikiArtist": clean_wiki_text(parse_field(wt, "经典形象画师")),
        "quote": clean_wiki_text(parse_field(wt, "经典阵亡台词")),
    }


def new_general_record(c: dict, wiki: dict[str, str], mechanics: list[dict], spell: dict[int, dict]) -> dict:
    gid = int(c["a"])
    name = display_name(c)
    if not name:
        raise ValueError(f"character {gid} 没有名称")
    if c.get("g") == 6 and not name.startswith("晋"):
        # 与既有 396 位 BWIKI 命名习惯一致（例如 晋司马懿）；新晋将若已有 ai 前缀则不重复。
        name = "晋" + name
    if c.get("g") not in FACTIONS:
        raise ValueError(f"character {gid} 势力未知：{c.get('g')}")
    wp = wiki_profile(display_name(c), wiki, c)
    g_skills = make_skills(c, spell, mechanics)
    if not g_skills:
        raise ValueError(f"character {gid} {name} 没有可用技能")
    raw_pack = wp["pack"] or "经典武将"
    pack = raw_pack.replace("-", "·")
    family = raw_pack.split("-")[0] or "经典武将"
    date_ = wp["date"]
    bio = clean_text(c.get("y", "")) or wp["story"] or "暂无官方小传。"
    if len(bio) > 280:
        bio = bio[:278].rstrip("，。；、 ") + "…"
    point = clean_text(c.get("z", "")) or wp["honor"] or (f"{date_[:4]} 年首发武将。" if date_ else "三国杀OL经典武将。")
    artist = str(c.get("ad") or "").replace("画师:", "").replace("画师：", "").strip() or wp["wikiArtist"] or "未署名"
    quality = wp["quality"] or QUALITY_BY_P.get(c.get("p"), "普通")
    return {
        "id": f"g{gid}", "sourceId": gid, "name": name,
        "faction": FACTIONS[c.get("g")], "hp": int(c.get("i") or 4),
        "gender": "女" if c.get("h") == 2 else "男", "quality": quality,
        "releaseDate": date_, "year": int(date_[:4]) if date_ else 0,
        "pack": pack, "family": family, "series": pack,
        "tagline": point, "summary": point, "bio": bio, "artist": artist,
        "skills": g_skills, "skins": [],
        "art": f"assets/generals/g{gid}.webp", "guide": make_guide(g_skills),
        "roles": wp["roles"], "honor": wp["honor"], "quote": wp["quote"], "wikiTitle": wp["title"],
    }


def fetch_art(gid: int, dest: pathlib.Path, force: bool = False) -> tuple[int, str]:
    if dest.exists() and not force:
        return gid, "cached"
    urls = [
        f"{RESOURCE_BASE}/general/big/static/{gid}00.png",
        f"{RESOURCE_BASE}/general/skinShop/{gid}00.png",
    ]
    last = None
    for url in urls:
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=60) as resp:
                body = resp.read()
            im = Image.open(io.BytesIO(body)).convert("RGBA")
            if im.width > 640:
                im = im.resize((640, round(im.height * 640 / im.width)), Image.Resampling.LANCZOS)
                im = im.filter(ImageFilter.UnsharpMask(radius=1.0, percent=45, threshold=3))
            dest.parent.mkdir(parents=True, exist_ok=True)
            im.save(dest, "WEBP", quality=82, method=6)
            return gid, "downloaded"
        except Exception as exc:
            last = exc
    raise RuntimeError(f"原画下载失败 {gid}: {last}")


def skill_atlas_coverage(generals: list[dict]) -> dict:
    """技能图谱所需的只读统计；图谱本身在浏览器运行时从 generals[].skills 派生。

    - 技能名（families）是“技能第一视角”的主卡片单位，也是“技阵”的计数单位。
    - name + rule 的精确组合是不同原文版本数；同名不同文会分开展示。
    - kindCount / tagCount 是技阵的矩阵行列数：kind 按“·”拆分，同一技能的
      多个类型 / 标签可重复计数（所以行列合计不可简单相加）。
    不写回 generals.json，避免更新链引入第二份可能过期的技能数据。
    """
    by_name: dict[str, list[dict]] = defaultdict(list)
    kinds: set[str] = set()
    tags: set[str] = set()
    for g in generals:
        for s in g.get("skills", []):
            if not s.get("name") or not s.get("rule"):
                raise ValueError(f"技能名或原文缺失：{g.get('name')} / {s.get('name', '?')}")
            by_name[s["name"]].append(s)
            kinds.update(k.strip() for k in s.get("kind", "").split("·") if k.strip())
            tags.update(s.get("tags", []))
    entries = [s for group in by_name.values() for s in group]
    return {
        "families": len(by_name),
        "entries": len(entries),
        "nameRule": len({(s["name"], s["rule"]) for s in entries}),
        "sharedNames": sum(1 for group in by_name.values() if len(group) > 1),
        "multiRuleNames": sum(1 for group in by_name.values() if len({s["rule"] for s in group}) > 1),
        "kindCount": len(kinds),
        "tagCount": len(tags),
    }


def library_change_report(old_data: dict, new_data: dict) -> dict:
    """更新体检：对比上一次落盘的 generals.json 与本次抓取结果。

    只描述数据差异，不评价哪条改动强弱；摘要写入 meta.lastUpdateReport，
    build-data 会带入 DATA.meta，网页“数据体检与更新日志”可显示。
    """
    old_generals = {g.get("id"): g for g in old_data.get("generals", [])}
    new_generals = {g.get("id"): g for g in new_data.get("generals", [])}
    added = [new_generals[i].get("name", i) for i in new_generals.keys() - old_generals.keys()]
    removed = [old_generals[i].get("name", i) for i in old_generals.keys() - new_generals.keys()]
    renamed, changed_fields = [], {}
    skills_added, skills_removed, skills_changed = [], [], []
    for gid in sorted(old_generals.keys() & new_generals.keys()):
        old_g, new_g = old_generals[gid], new_generals[gid]
        gname = new_g.get("name", gid)
        if old_g.get("name") != new_g.get("name"):
            renamed.append(f"{old_g.get('name')} → {new_g.get('name')}")
        for field in ("faction", "hp", "quality", "pack", "tagline", "summary", "bio", "artist",
                      "roles", "honor", "quote", "art", "skins", "guide"):
            if old_g.get(field) != new_g.get(field):
                changed_fields[field] = changed_fields.get(field, 0) + 1
        old_skills = {(s.get("name"), s.get("rule")): s for s in old_g.get("skills", [])}
        new_skills = {(s.get("name"), s.get("rule")): s for s in new_g.get("skills", [])}
        for name, rule in new_skills.keys() - old_skills.keys():
            # 同名同将已有技能但原文改了 → 标成“修改”；全新技能才叫“新增”。
            if any(n == name for n, _ in old_skills):
                skills_changed.append(f"{gname} · {name}")
            else:
                skills_added.append(f"{gname} · {name}")
        for name, rule in old_skills.keys() - new_skills.keys():
            if any(n == name for n, _ in new_skills):
                if f"{gname} · {name}" not in skills_changed:
                    skills_changed.append(f"{gname} · {name}")
            else:
                skills_removed.append(f"{gname} · {name}")
        for key in old_skills.keys() & new_skills.keys():
            if old_skills[key] != new_skills[key]:
                label = f"{gname} · {key[0]}"
                if label not in skills_changed:
                    skills_changed.append(label)

    report = {
        "generatedAt": date.today().isoformat(),
        "oldGeneralCount": len(old_generals),
        "newGeneralCount": len(new_generals),
        "addedGenerals": sorted(added),
        "removedGenerals": sorted(removed),
        "renamedGenerals": sorted(renamed),
        "changedFields": changed_fields,
        "skillsAdded": sorted(skills_added),
        "skillsRemoved": sorted(skills_removed),
        "skillsChanged": sorted(skills_changed),
    }
    report["hasChanges"] = any(report[k] for k in ("addedGenerals", "removedGenerals", "renamedGenerals",
                                                    "changedFields", "skillsAdded", "skillsRemoved", "skillsChanged"))
    return report


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description="从三国杀OL官方静态配置更新全量已上线武将库")
    ap.add_argument("--refresh", action="store_true", help="重新下载 character.sgs / cha_spell.sgs")
    ap.add_argument("--offline", action="store_true", help="不访问网络（只使用 source-dir 中已有 .sgs 与已有图片）")
    ap.add_argument("--source-dir", type=pathlib.Path, default=CACHE, help=".sgs 缓存目录（默认 SHAL_CACHE）")
    ap.add_argument("--no-images", action="store_true", help="不下载缺失的经典原画")
    ap.add_argument("--refresh-images", action="store_true", help="重新下载并转换所有内置武将原画")
    args = ap.parse_args(argv)

    if not args.offline:
        for fname, url in SOURCES.items():
            download(url, args.source_dir / fname, force=args.refresh)
    char_path = args.source_dir / "character.sgs"
    spell_path = args.source_dir / "cha_spell.sgs"
    if not char_path.exists() or not spell_path.exists():
        print(f"缺少官方配置：{char_path} / {spell_path}；请先联网运行或把 .sgs 放进该目录", file=sys.stderr)
        return 1

    old_data = json.loads(DATA_PATH.read_text(encoding="utf-8"))
    old_generals = old_data["generals"]
    old_by_sid = {int(g["sourceId"]): g for g in old_generals if g.get("sourceId") is not None}
    chars = read_sgs(char_path)["GameCharacters"]["character"]
    spell_list = read_sgs(spell_path)["GameSpells"]["spell"]
    spell = {int(s["a"]): s for s in spell_list}
    mechanics = old_data.get("mechanics", [])
    wiki = json.loads((CACHE / "wiki_general_pages.json").read_text(encoding="utf-8")) if (CACHE / "wiki_general_pages.json").exists() else {}

    chosen, _ = choose_roster(chars, old_generals)
    # 所有旧武将都必须保留
    chosen_ids = {int(c["a"]) for c in chosen}
    missing_old = [g["name"] for g in old_generals if int(g["sourceId"]) not in chosen_ids]
    if missing_old:
        raise RuntimeError(f"最新官方配置未返回部分旧将：{missing_old[:12]}（共 {len(missing_old)}）")

    out = []
    new_count = 0
    for c in chosen:
        gid = int(c["a"])
        old = old_by_sid.get(gid)
        if old:
            g = json.loads(json.dumps(old, ensure_ascii=False))
            g["skills"] = make_skills(c, spell, mechanics)
            if not g["skills"]:
                raise RuntimeError(f"旧将 {g['name']} 的最新配置没有技能")
            g["guide"] = make_guide(g["skills"])
        else:
            g = new_general_record(c, wiki, mechanics, spell)
            new_count += 1
        out.append(g)

    # 2027-01-01 元旦新将：BWIKI 页面尚未更新上线日期（或还未建页），
    # 官方 1.1–1.9 元旦公告明确 2027-01-01 上线；仅在官方配置完全没有日期时补正。
    # 之后若 BWIKI / 官方配置提供了日期，则以那边的真实日期为准（不覆盖非空日期）。
    release_date_overrides = {"族诸葛果": "2027-01-01", "谋孟获": "2027-01-01", "界辛宪英": "2027-01-01"}
    for g in out:
        override = release_date_overrides.get(g["name"])
        if override and not g.get("releaseDate"):
            g["releaseDate"] = override
            g["year"] = int(override[:4])

    # 排序：已知年份 / 日期升序；未知上线的“经典旧将”放最前（year=0）。
    out.sort(key=lambda g: (int(g.get("year") or 0), str(g.get("releaseDate") or ""), g["name"]))
    for i, g in enumerate(out, 1):
        g["index"] = i - 1

    names = [g["name"] for g in out]
    if len(set(names)) != len(names):
        dup = [n for n, k in Counter(names).items() if k > 1]
        raise RuntimeError(f"合并后出现重名武将：{dup[:20]}")
    ids = [g["id"] for g in out]
    if len(set(ids)) != len(ids):
        raise RuntimeError("合并后出现重复武将 id")

    # 新增武将的原画：缺失才下载；现有 art 不动。
    if not args.no_images:
        todo = [g for g in out if not (ROOT / g["art"]).exists()]
        if todo:
            print(f"下载缺失原画 {len(todo)} 张…")
            errors = []
            def work(g):
                return fetch_art(int(g["sourceId"]), ROOT / g["art"], force=args.refresh_images)
            with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:
                futs = [pool.submit(work, g) for g in todo]
                for k, fut in enumerate(concurrent.futures.as_completed(futs), 1):
                    try:
                        gid, st = fut.result()
                        if k % 20 == 0 or k == len(todo):
                            print(f"  原画 {k}/{len(todo)}")
                    except Exception as exc:
                        errors.append(str(exc))
            if errors:
                print("原画失败：\n" + "\n".join(errors[:30]), file=sys.stderr)
                return 2

    missing_images = [g["name"] for g in out if not (ROOT / g["art"]).exists()]
    if missing_images:
        print(f"缺少原画 {len(missing_images)} 张：{missing_images[:20]}", file=sys.stderr)
        return 2

    tmp_data = {"meta": old_data.get("meta", {}), "factions": old_data.get("factions") or FACTION_META,
                "mechanics": mechanics, "generals": out}
    stats = build_references(out, spell_list)

    dates = [g["releaseDate"] for g in out if g.get("releaseDate")]
    meta = dict(old_data.get("meta", {}))
    meta.update({
        "count": len(out),
        "skillCount": sum(len(g["skills"]) for g in out),
        "uniqueSkillCount": len({s["name"] for g in out for s in g["skills"]}),
        "skinImageCount": sum(len(g.get("skins", [])) for g in out),
        "withSkins": sum(1 for g in out if g.get("skins")),
        "dateFrom": min(dates) if dates else "",
        "dateTo": max(dates) if dates else "",
        "updatedAt": date.today().isoformat(),
        "libraryTitle": "全量已上线武将",
        "sourceNote": "名册与技能原文取自三国杀OL公开静态配置 character.sgs / cha_spell.sgs（更新当天核对，入口与 olziyuan.hmty.top 资源站所用官方地址一致）；经典原画来自同站官方静态资源；称号 / 经典定位 / 画师 / 小传 / 台词优先沿用既有 BWIKI 缓存，新增旧将缓存有则补、无则留空。",
        "scopeNote": f"范围：三国杀OL已启用（GeneralEnable=1 或上线日期）且有品质的全部主版本武将，共 {len(out)} 位；同一显示名的国战 / 1v1 / 3v3 等模式版本只保留一个主版本（已有 396 位保持原版本，避免重复）；含 2017 年以前的经典旧将。上线日期未知的经典旧将 year=0，在“经典旧将”分组显示。",
        "skillReferenceUpdatedAt": date.today().isoformat(),
        "skillReferenceCount": stats["refs"],
        "withSkillReferences": stats["withRefs"],
        "skillVariantUpdatedAt": date.today().isoformat(),
        "skillVariantCount": stats["variants"],
        "withSkillVariants": stats["withVariants"],
        "skillGrantUpdatedAt": date.today().isoformat(),
        "skillGrantGroupCount": stats["grantGroups"],
        "skillGrantItemCount": stats["grantItems"],
        "withSkillGrantGroups": stats["withGrantGroups"],
        "updateNote": "运行 python tools/update_library.py --refresh 可重新抓取官方配置；工具页“技能图谱”的技能卡与“技阵”（类型 × 标签）都会随更新的 generals[].skills 自动重建；详细步骤见 docs/使用手册.html。",
    })
    # 旧 excluded 是 2017–2026 范围的候选说明，保留原记录但注明新口径。
    meta["excluded"] = old_data.get("meta", {}).get("excluded", [])
    change_report = library_change_report(old_data, tmp_data)
    meta["lastUpdateReport"] = change_report
    tmp_data["meta"] = meta

    # 先落盘，再让 build-data 做完整断言。
    backup = CACHE / "generals.before-update.json"
    backup.write_text(json.dumps(old_data, ensure_ascii=False, indent=2), encoding="utf-8")
    DATA_PATH.write_text(json.dumps(tmp_data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    print(f"✓ 全量武将 {len(out)} 位（本次新增 {new_count}），技能词条 {meta['skillCount']} 个（不重复名 {meta['uniqueSkillCount']}）")
    print(f"✓ 重算技能引用 {stats['refs']} / {stats['withRefs']}，修改后描述 {stats['variants']} / {stats['withVariants']}，未点名可获得技能 {stats['grantGroups']} 组 / {stats['grantItems']} 项")
    print(f"✓ 经典原画 {len(out)} 张；有额外皮肤 {meta['withSkins']} 位 / {meta['skinImageCount']} 张")
    print(f"✓ 日期范围 {meta['dateFrom']} ~ {meta['dateTo']}；未知上线年份（经典旧将）{sum(1 for g in out if g['year']==0)} 位")
    atlas = skill_atlas_coverage(out)
    print(f"✓ 技能图谱输入：{atlas['families']} 个技能名 / {atlas['entries']} 条技能词条 / {atlas['nameRule']} 个名称+原文版本；同名共享 {atlas['sharedNames']} 组、同名不同文 {atlas['multiRuleNames']} 组")
    print(f"✓ 技阵输入：{atlas['kindCount']} 类型 × {atlas['tagCount']} 标签；与技能卡共用同一批技能名，类型 / 标签可重叠计数，无需额外导出")
    print(f"✓ 更新体检：新增武将 {len(change_report['addedGenerals'])}、移除 {len(change_report['removedGenerals'])}、改名 {len(change_report['renamedGenerals'])}、字段改动 {sum(change_report['changedFields'].values())} 项；技能新增 {len(change_report['skillsAdded'])} / 移除 {len(change_report['skillsRemoved'])} / 修改 {len(change_report['skillsChanged'])}；hasChanges={change_report['hasChanges']}")
    try:
        sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
        from build_acquisitions import sync_acquisitions
        acq = sync_acquisitions(out, offline=args.offline)
        acq_meta = acq["meta"]
        print(f"✓ 获取途径：{acq_meta['withAcquisition']} / {acq_meta['totalGenerals']} 位（国战字段回退 {acq_meta['fallbackGuozhanCount']} 位，缺 {acq_meta['missingCount']} 位）· 来源 BWIKI · {acq_meta['fetchedAt']}")
    except Exception as exc:  # noqa: BLE001
        print(f"⚠ 获取方式同步失败（保留现有 data-src/acquisitions.json）：{exc}", file=sys.stderr)
    print("下一步：node tools/build-data.mjs（技能卡与技阵会由 js/app.js 从新的 generals[].skills 自动重建）；如已安装 pypinyin，再运行 python tools/build_pinyin_map.py（建议在改词条/新增武将后运行）")
    return 0


if __name__ == "__main__":
    sys.exit(main())
