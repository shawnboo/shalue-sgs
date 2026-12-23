#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""修复技能原文占位符，为「技能中提到的技能」补充解释，并补全技能被修改后的描述。

数据来源：
  - data-src/generals.json（即将写入的目标文件）
  - %TEMP%/shalue-upgrade/cha_spell.json.raw（官方 cha_spell.sgs 解压后的原始配置）

做三件事：
  1. 修复 4 条规则中的运行时占位符 {0}/{1}：
       3521 矜名、3543 思泣、3845 理贤、4015 元嫡
     取值依据官方公告 / BWIKI 当前正式描述（见 PLACEHOLDER_RULES 注释）。
  2. 为每个技能计算 references[]：
       - 优先使用官方原文中 <font href='技能ID'> 与 m 字段的显式技能引用；
       - 再用规则引号内的技能名补充（如“连计”“先辅”等没有 font 标签的引用）；
       - 跳过装备 / 卡牌 / 标记等非技能条目、占位内部技能，以及自身；
       - 目标技能若在 2017–2026 名册里，标出归属武将；否则用官方配置原文。
     结果直接写回技能对象，供 js/app.js 在技能原文下渲染「技能中提到的技能」。
  3. 为会被修改描述的技能生成 variants[]：
       - 官方 cha_spell 的 ap/aq/ar 是修改后的备选描述（按触发顺序）；
       - 两个官方配置没有单独备选文本的修改（诗怨·余威、才望·纳降），按修改技能
         的原文做最小文字替换（每回合每项限一次→两次；弃置其一张牌→获得其一张牌）；
       - 每个 variant 带 label、condition、sourceId、sourceName、rule 与 key。
     并在引用对象上补 modifies（该引用技能会修改哪些同页技能），供界面直接跳转。

不会改变技能数量、名称、机制标签、武将名册、皮肤、题库或既有个人进度。
可单独运行：python tools/enrich_skill_refs.py
"""
from __future__ import annotations

import html
import json
import os
import pathlib
import re
import sys
from collections import defaultdict

ROOT = pathlib.Path(__file__).resolve().parent.parent
CACHE = pathlib.Path(os.environ.get("SHAL_CACHE", pathlib.Path(os.environ.get("TEMP", ".")) / "shalue-upgrade"))

# 官方公告与 BWIKI 当前正式描述交叉核对后的完整原文。
# 3521 矜名：官方 2025-01-14 新品武公告 / cha_spell w 字段条件列表
# 3543 思泣：官方 2025-02-25 新品武公告「至多3张」
# 3845 理贤：官方 2025-10-14 公告（并才解锁准备阶段，基础描述为结尾的结束阶段）
# 4015 元嫡：BWIKI 当前正式文本【杀】【闪】【桃】；用户指定以「杀、闪、桃」展示
PLACEHOLDER_RULES = {
    3521: "锁定技，回合开始时，你选择以下一项条件：1.回复过1点体力；2.弃置过两张牌；3.使用过三种类别的牌；4.造成过4点伤害。然后此回合结束时，你摸X张牌，若本回合未满足条件，则你删除对应“矜名”选项（X为你上次“矜名”选择的选项序号数）。",
    3543: "你的红色牌进入弃牌堆时，将之置于牌堆底。当你受到伤害后，你可以亮出牌堆底至多3张连续的红色牌，使用其中的【桃】、【无中生有】与装备牌（可指定其他角色为目标），然后摸等同于其中无法使用的牌数的牌。",
    3845: "当你受到伤害后，你可将一张牌当【无中生有】使用。当你以此法使用过三种不同牌名的锦囊牌后，此技能于你的结束阶段也可发动。",
    4015: "锁定技，当每回合首次有杀、闪、桃为一组的牌名均进入过弃牌堆后，你摸一张牌。若其中有牌不因使用进入弃牌堆，且剩余牌名大于一，你移除一个牌名。",
}

# 官方原文用 <font href> 标记技能名，清洗成纯文本时会留下引号内空格或丢失引号。
# 这里只修复排版，不改动规则语义；另把 3 条混用半角/全角括号统一为中文括号。
RULE_OVERRIDES = {
    4028: "锁定技，当【彩莲】进入你的装备栏后，你切换为不同的形态：武器—荡魔；防具—济惠；宝物—霞举。",
}
AFTER_NORMALIZE_REPLACEMENTS = {
    3109: [("获得“执笏。", "获得“执笏”。")],       # 刘宏·鬻爵：font 标签后缺少右引号
    7179: [("获得 震寰。", "获得“震寰”。")],        # 魔张角·天启：font 标签剥离后成了裸技能名
}
# 规则正文里未加引号、也未带 font/m 链接的同将技能提及（自审补充）。
EXTRA_REFERENCE_IDS = {
    3531: [3530],  # 陈登·旋回 → 丰积（同将技能，规则正文写作“丰积角色 / 丰积项效果”）
}

# v5.3：会修改其他技能描述的官方备选文本（ap/aq/ar）。键为目标技能 id；值按
# 「修改阶段」逐个给出 label / condition / 来源技能 id。文本取官方 raw 的对应字段。
VARIANT_FIELDS = ("ap", "aq", "ar")
VARIANT_META = {
    793: {
        "ap": ("诫训 · 修改后", "结束阶段，若你以“诫训”令其他角色弃置了所有牌，你失去“诫训”并修改“复难”。", 794),
    },
    965: {
        "ap": ("调令 · 觉醒后", "调令觉醒：若你以“募兵”累计获得了至少六张【杀】、伤害锦囊牌和武器牌，你回复1点体力或摸两张牌，并修改“募兵”。", 967),
    },
    3150: {
        "ap": ("仇决 · 觉醒后", "仇决觉醒后，将“膂力”改为“你的回合限两次”。", 3151),
        "aq": ("背水 · 觉醒后", "获得“背水”后，将“膂力”改为受到伤害后也可发动。", 3152),
    },
    3132: {
        "ap": ("洗墨 · 第 1 次修改后", "洗墨：当你发动“笔心”后，移除其描述的前五个字符。", 3133),
        "aq": ("洗墨 · 第 2 次修改后", "再次发动“笔心”后，再移除其描述的前五个字符。", 3133),
        "ar": ("洗墨 · 第 3 次修改后", "第三次发动“笔心”后：再移除前五个字符、交换描述中的两个数字，并失去“洗墨”、获得“飞白”。", 3133),
    },
    3870: {
        "ap": ("瞋视 · 入魔后", "瞋视：你因【杀】和【决斗】首次造成了或受到了至少3点伤害后，你回复1点体力，修改“灼魂”并入魔。", 3871),
    },
    3774: {
        "ap": ("殚心 · 第 1 次修改后", "当你受到伤害后发动“殚心”，第 1 次修改“矫诏”。", 3775),
        "aq": ("殚心 · 第 2 次修改后", "当你受到伤害后再次发动“殚心”，第 2 次修改“矫诏”。", 3775),
    },
    3835: {
        "ap": ("秋暮 · 改色后", "秋暮：本回合成为过你的红色牌目标的角色进入濒死状态时，将“春晖”“夏晟”或“秋暮”描述中的“红色”改为“黑色”。", 4008),
    },
    4007: {
        "ap": ("秋暮 · 改色后", "秋暮：本回合成为过你的红色牌目标的角色进入濒死状态时，将“春晖”“夏晟”或“秋暮”描述中的“红色”改为“黑色”。", 4008),
    },
    4008: {
        "ap": ("秋暮 · 改色后", "秋暮：本回合成为过你的红色牌目标的角色进入濒死状态时，将“春晖”“夏晟”或“秋暮”描述中的“红色”改为“黑色”。", 4008),
    },
    7178: {
        "ap": ("震寰 · 修改后", "入魔后发动“震寰”：对牌的花色或类型进行排序，将弃牌堆的牌按组洗入牌堆顶，然后修改“济宇”。", 7180),
    },
    # 以下 3 项来自全量经典旧将（v5.5 扩库后纳入）；来源技能也使用旧将 id。
    255: {
        "ap": ("逢亮 · 修改后", "逢亮觉醒：当你进入濒死状态时，你减少1点体力上限并回复至2点体力，获得“挑衅”并修改“困奋”。", 257),
    },
    743: {
        "ap": ("宴诛 · 修改后", "宴诛：出牌阶段限一次，你可以令一名其他角色选择一项：1.你获得其装备区里的所有牌，失去本技能并修改“兴学”；2.弃置一张牌。", 742),
    },
    762: {
        "ap": ("殚心 · 第 1 次修改后", "当你受到伤害后发动“殚心”，第 1 次修改“矫诏”。", 763),
        "aq": ("殚心 · 第 2 次修改后", "当你受到伤害后再次发动“殚心”，第 2 次修改“矫诏”。", 763),
    },
}
# 官方配置没有单独 alt 文本的两条可见修改：按修改技能的原文做等价文字替换。
DERIVED_VARIANTS = {
    3050: [{
        "label": "余威 · 群雄回合内",
        "condition": "余威：其他群雄角色的回合内，你的“诗怨”改为每回合每项限两次。",
        "sourceId": 3052,
        "replace": [("每回合每项限一次", "每回合每项限两次")],
    }],
    7030: [{
        "label": "纳降 · 对该角色生效后",
        "condition": "纳降：该角色对你造成伤害或受到你的伤害后，直到你的回合开始，你对其发动“才望”的“弃置”改为“获得”。",
        "sourceId": 7031,
        "replace": [("你可以弃置其一张牌", "你可以获得其一张牌")],
    }],
}

# v5.4：规则里没有写出名字、但存在固定对应关系的“可获得技能”。
# 天启：2026-12-07 魔张角首发公告（17173 转载官方推文）的“天启对应技能”表。
# 评鉴：官方社区玩家整理（2026-12-09，62 个）的许劭“评鉴”技能池。
TIANQI_GRANT_SPECS = [
    ("火【杀】", 3470),   # 界程普 · 疠火
    ("雷【杀】", 3488),   # 蔡瑁 · 佐练
    ("【火攻】", 3260),   # 界卧龙诸葛亮 · 火计
    ("【闪电】", 882),    # 界张角 · 雷击
    ("冰【杀】", 7022),   # 晋张春华 · 清冷
]
PINGJIAN_POOL_SPECS = [
    ("出牌阶段", ["制衡", "乱击", "散谣", "奇策", "观骨", "缮甲", "雄乱", "剑合", "焚城", "乱武",
                  "平端", "蛮王", "募讨", "刃掣", "鼓舌", "整兵", "宴戏", "迁附", "西向", "清议",
                  "神工", "蛮嗣", "仁德", "醉锋", "晏如", "逐北", "采风", "心幽", "狂狷"]),
    ("受到伤害后", ["奸雄", "失路", "惶汗", "恇守", "放逐", "节命", "烈节", "称象", "恢拓", "谏旋",
                    "蓍算", "理贤", "思泣", "雅士", "鸡肋", "反馈"]),
    ("结束阶段", ["闭月", "据守", "默识", "直言", "罪论", "燃己", "苦渡", "秘计", "焚巢", "追忆",
                  "镇骨", "义叱", "联句", "才媛", "星卜", "襄戍", "避乱"]),
]


def normalize_name(value) -> str:
    text = re.sub(r"<[^>]+>", "", html.unescape(str(value or "")))
    return re.sub(r"\s+", "", text)


def raw_rule_clean(value) -> str:
    """与 build_recent_library.clean_text 相同的清洗方式（只取 ### 前的当前形态）。"""
    text = str(value or "").split("###", 1)[0]
    text = re.sub(r"<br\s*/?>", " ", text, flags=re.I)
    text = re.sub(r"<[^>]+>", " ", text)
    text = html.unescape(text).replace("\xa0", " ")
    return re.sub(r"\s+", " ", text).strip()


def fix_rule(skill_id: int, rule: str) -> str:
    return PLACEHOLDER_RULES.get(int(skill_id), rule)


def _normalize_ascii_quotes(text: str) -> str:
    """把规则里的 ASCII 双引号按中文成对引号处理（兼容 “赂" 这种混用）。"""
    out = []
    open_cn = False
    for ch in text:
        if ch == "“":
            open_cn = True; out.append(ch)
        elif ch == "”":
            open_cn = False; out.append(ch)
        elif ch == '"':
            if open_cn:
                out.append("”"); open_cn = False
            else:
                out.append("“"); open_cn = True
        else:
            out.append(ch)
    return "".join(out)


def normalize_display_text(value: str) -> str:
    """清理富文本剥离后的可见排版残留（空格、引号、混合括号）。"""
    text = str(value or "")
    text = _normalize_ascii_quotes(text)
    # 只修复一边半角、一边全角的括号；成对的 ASCII 括号保留原样。
    for _ in range(2):
        text = re.sub(r"\(([^()（）]*?)）", r"（\1）", text)
        text = re.sub(r"（([^()（）]*?)\)", r"（\1）", text)
    # 含中文的成对半角括号统一为全角；中文后的半角冒号统一为全角
    text = re.sub(r"\(([^()]*[\u4e00-\u9fff][^()]*)\)", r"（\1）", text)
    text = re.sub(r"(?<=[\u4e00-\u9fff]):\s*", "：", text)
    # font 标签剥离后会在中文引号 / 括号内或标点前留下空格
    text = re.sub(r"([“「『（【《])\s+", r"\1", text)
    text = re.sub(r"\s+([”」』）】》])", r"\1", text)
    text = re.sub(r"\s+([，。；：、！？])", r"\1", text)
    return text.strip()


def normalize_rule(skill_id: int, rule: str) -> str:
    sid = int(skill_id)
    text = normalize_display_text(fix_rule(sid, str(rule)))
    for old, new in AFTER_NORMALIZE_REPLACEMENTS.get(sid, []):
        text = text.replace(old, new)
    if sid in RULE_OVERRIDES:
        text = RULE_OVERRIDES[sid]
    return text


def usable_skill_record(rec: dict) -> bool:
    """判断原始 cha_spell 条目是不是可取用的正式技能（排除卡牌 / 装备 / 内部占位）。"""
    if not rec:
        return False
    o = str(rec.get("o", ""))
    if not o or "基础触发在这里实现" in o or "静态效果在这里实现" in o or "天书技能拓展" in o:
        return False
    modes = {x.strip() for x in str(rec.get("b", "")).split(",") if x.strip()}
    return "3" in modes  # 身份 / 经典主版本


def build_references(generals: list[dict], raw_spells: list[dict]):
    raw_by_id = {int(x["a"]): x for x in raw_spells if str(x.get("a", "")).isdigit()}
    raw_by_name = defaultdict(list)
    for x in raw_spells:
        name = normalize_name(x.get("c"))
        if name:
            raw_by_name[name].append(x)

    # 先修复名册内 842 条技能，再以修复后的文本 / 名称建立本应用技能索引。
    for g in generals:
        for field in ("tagline", "summary", "bio", "honor", "quote", "artist"):
            if isinstance(g.get(field), str):
                g[field] = normalize_display_text(g[field])
        for s in g["skills"]:
            s["rule"] = normalize_rule(int(s["id"]), str(s["rule"]))
            if isinstance(s.get("strategy"), str):
                s["strategy"] = normalize_display_text(s["strategy"])

    display_by_id = {}
    display_owners = defaultdict(list)
    display_by_name = defaultdict(list)
    for g in generals:
        for s in g["skills"]:
            display_by_id[int(s["id"])] = s
            display_owners[int(s["id"])].append(g)
            display_by_name[normalize_name(s["name"])].append(s)

    def make_ref(target_id: int, target_display: dict | None, target_raw: dict | None, via: str):
        if target_display:
            name = str(target_display["name"])
            rule = str(target_display["rule"])
            owners = display_owners.get(target_id, [])
        else:
            name = normalize_name(target_raw.get("c"))
            rule = normalize_rule(target_id, raw_rule_clean(target_raw.get("o", "")))
            owners = []
        if not name or not rule:
            return None
        owner = owners[0] if owners else None
        return {
            "id": int(target_id),
            "name": name,
            "rule": rule,
            "ownerId": owner["id"] if owner else "",
            "ownerName": owner["name"] if owner else "",
            "via": via,
        }

    def make_grant_item(target_id: int, trigger: str, target_display: dict | None):
        """“可获得的对应技能”里的一项：对应触发（牌 / 时机）+ 官方原文。"""
        target_id = int(target_id)
        target_raw = raw_by_id.get(target_id)
        if target_display:
            name = str(target_display["name"])
            rule = str(target_display["rule"])
            owners = display_owners.get(target_id, [])
        else:
            if not target_raw:
                raise ValueError(f"应得技能 id 不存在：{target_id}")
            name = normalize_name(target_raw.get("c"))
            rule = normalize_rule(target_id, raw_rule_clean(target_raw.get("o", "")))
            owners = []
        if not name or not rule:
            raise ValueError(f"应得技能缺少名称或原文：{target_id}")
        owner = owners[0] if owners else None
        return {
            "trigger": trigger,
            "id": target_id,
            "name": name,
            "rule": rule,
            "ownerId": owner["id"] if owner else "",
            "ownerName": owner["name"] if owner else "",
        }

    def grant_item_by_name(name: str, trigger: str):
        """优先用本应用名册中的显示技能，否则用官方 raw 的同名有效技能。"""
        candidates = display_by_name.get(name) or []
        if candidates:
            target_display = candidates[0]
            return make_grant_item(int(target_display["id"]), trigger, target_display)
        raw_candidates = [x for x in raw_by_name.get(name, []) if usable_skill_record(x)]
        if not raw_candidates:
            raise ValueError(f"评鉴技能池无法解析：{name}")
        return make_grant_item(int(raw_candidates[0]["a"]), trigger, None)

    stats = {
        "withRefs": 0, "refs": 0, "officialHref": 0, "quoteOnly": 0, "ruleText": 0,
        "placeholderFixed": 0, "variants": 0, "withVariants": 0, "officialVariants": 0, "derivedVariants": 0,
        "grantGroups": 0, "grantItems": 0, "withGrantGroups": 0,
    }
    # 统计实际被占位符修复命中的名册技能
    for g in generals:
        for s in g["skills"]:
            if int(s["id"]) in PLACEHOLDER_RULES:
                stats["placeholderFixed"] += 1

    # 为“可以被修改”的技能补全修改后的描述；并记录修改者 → 目标技能的关系。
    modifier_targets = defaultdict(list)
    for g in generals:
        for s in g["skills"]:
            sid = int(s["id"])
            raw = raw_by_id.get(sid, {})
            variants = []
            for key in VARIANT_FIELDS:
                if key not in raw:
                    continue
                meta = VARIANT_META.get(sid, {}).get(key)
                if not meta:
                    raise ValueError(f"缺少 {sid}/{s['name']} 的 {key} 修改阶段说明")
                label, condition, source_id = meta
                source_raw = raw_by_id.get(int(source_id), {})
                variants.append({
                    "key": key,
                    "label": label,
                    "condition": condition,
                    "sourceId": int(source_id),
                    "sourceName": normalize_name(source_raw.get("c")),
                    "rule": normalize_display_text(raw_rule_clean(raw[key])),
                })
                stats["officialVariants"] += 1
            for spec in DERIVED_VARIANTS.get(sid, []):
                rule = str(s["rule"])
                for old, new in spec["replace"]:
                    if old not in rule:
                        raise ValueError(f"{sid}/{s['name']} 的派生修改找不到替换文本：{old}")
                    rule = rule.replace(old, new)
                source_id = int(spec["sourceId"])
                variants.append({
                    "key": "derived",
                    "label": spec["label"],
                    "condition": spec["condition"],
                    "sourceId": source_id,
                    "sourceName": normalize_name(raw_by_id.get(source_id, {}).get("c")),
                    "rule": rule,
                })
                stats["derivedVariants"] += 1
            s["variants"] = variants
            if variants:
                stats["withVariants"] += 1
                stats["variants"] += len(variants)
            for v in variants:
                if sid not in modifier_targets[v["sourceId"]]:
                    modifier_targets[v["sourceId"]].append(sid)

    # “获得对应技能”等未点名指代的固定集合：天启（属性牌→技能）与许劭·评鉴池。
    tianqi_items = [
        make_grant_item(tid, trigger, display_by_id.get(tid))
        for trigger, tid in TIANQI_GRANT_SPECS
    ]
    pingjian_items = [
        grant_item_by_name(name, trigger)
        for trigger, names in PINGJIAN_POOL_SPECS
        for name in names
    ]
    tianqi_group = {
        "key": "tianqi-attribute-card-skills",
        "title": "属性伤害牌对应的技能",
        "summary": "重铸哪种能造成属性伤害的牌，就获得其对应的技能；获得后若你的技能数为全场最多，你入魔并获得“震寰”。",
        "source": "来源：三国杀官方 2026-12-07 魔张角首发公告（17173 转载）；技能释义取官方配置",
        "sourceUrl": "https://news.17173.com/content/12072026/233121607.shtml",
        "collapsible": False,
        "items": tianqi_items,
    }
    pingjian_group = {
        "key": "pingjian-skill-pool",
        "title": "“评鉴”技能池",
        "summary": "完成“评鉴”小游戏后，按连线战功的时机获得对应技能；每回合每个时机限发动一次。以下为当前玩家整理的 62 个池内技能，后续版本可能调整。",
        "source": "来源：官方社区玩家整理（2026-12-09；出牌阶段 29 / 受到伤害后 16 / 结束阶段 17，共 62 个）。同名多版本取本工具名册或官方配置中的一版，后续调整以游戏内为准。",
        "sourceUrl": "https://club.sanguosha.com/thread-2506953-1-1.html",
        "collapsible": True,
        "items": pingjian_items,
    }
    grant_groups_by_skill = {
        7179: [tianqi_group],       # 魔张角 · 天启
        3911: [pingjian_group],     # 许劭 · 世论
        3912: [pingjian_group],     # 许劭 · 濯名
    }
    for g in generals:
        for s in g["skills"]:
            groups = grant_groups_by_skill.get(int(s["id"]), [])
            s["grantGroups"] = groups
            if groups:
                stats["withGrantGroups"] += 1
                stats["grantGroups"] += len(groups)
                stats["grantItems"] += sum(len(group["items"]) for group in groups)

    for g in generals:
        for s in g["skills"]:
            sid = int(s["id"]); sname = normalize_name(s["name"])
            raw = raw_by_id.get(sid, {})
            raw_o = str(raw.get("o", ""))
            refs = []
            seen_ids = {sid}
            seen_names = {sname}

            explicit_ids = []
            for hid in re.findall(r"<font[^>]*href=['\"]([^'\"]+)['\"]", raw_o, flags=re.I):
                if str(hid).isdigit():
                    explicit_ids.append((int(hid), "official-link"))
            m_field = str(raw.get("m") or "")
            for token in re.split(r"[,，;；|/\s]+", m_field):
                if token.strip().isdigit():
                    explicit_ids.append((int(token.strip()), "official-link"))
            for token in EXTRA_REFERENCE_IDS.get(sid, []):
                explicit_ids.append((int(token), "rule-text"))

            for tid, via in explicit_ids:
                if tid in seen_ids or tid not in raw_by_id:
                    continue
                tr = raw_by_id[tid]
                if not usable_skill_record(tr):
                    continue
                tdisp = display_by_id.get(tid)
                if not tdisp and not normalize_name(tr.get("c")):
                    continue
                ref = make_ref(tid, tdisp, tr, via)
                if not ref:
                    continue
                tn = normalize_name(ref["name"])
                if tn == sname or tid in seen_ids or tn in seen_names:
                    continue
                refs.append(ref); seen_ids.add(tid); seen_names.add(tn)
                if via == "official-link":
                    stats["officialHref"] += 1
                else:
                    stats["ruleText"] += 1

            # 规则里用引号点名的其他技能；没有 font/m 的引用也补上解释。
            for m in re.finditer(r"[“「『\"]([^”」』\"\n]{1,14}?)[”」』\"]", str(s["rule"])):
                term = normalize_name(m.group(1))
                if not term or term == sname or term in seen_names:
                    continue
                target_display = None
                if display_by_name.get(term):
                    target_display = display_by_name[term][0]
                    tid = int(target_display["id"])
                else:
                    candidates = [x for x in raw_by_name.get(term, []) if usable_skill_record(x)]
                    if not candidates:
                        continue
                    tr = candidates[0]
                    tid = int(tr["a"]); target_display = None
                if tid in seen_ids or tid == sid:
                    continue
                if target_display is None and not normalize_name(raw_by_id.get(tid, {}).get("c")):
                    continue
                ref = make_ref(tid, target_display, raw_by_id.get(tid), "quote")
                if not ref:
                    continue
                tn = normalize_name(ref["name"])
                if tn == sname or tn in seen_names or tid in seen_ids:
                    continue
                refs.append(ref); seen_ids.add(tid); seen_names.add(tn); stats["quoteOnly"] += 1

            s["references"] = refs
            if refs:
                stats["withRefs"] += 1; stats["refs"] += len(refs)

    # 给“会修改某个技能描述”的引用加上跳转线索（如 震寰 → 济宇）。
    for g in generals:
        for s in g["skills"]:
            for ref in s.get("references", []):
                targets = modifier_targets.get(int(ref["id"]), [])
                if not targets:
                    continue
                ref["modifies"] = [
                    {
                        "id": tid,
                        "name": display_by_id[tid]["name"] if tid in display_by_id else normalize_name(raw_by_id.get(tid, {}).get("c")),
                    }
                    for tid in targets
                ]

    return stats


def main() -> int:
    path = ROOT / "data-src" / "generals.json"
    raw_path = CACHE / "cha_spell.json.raw"
    if not raw_path.exists():
        print(f"缺少官方技能缓存：{raw_path}（需要先准备 cha_spell.json.raw）")
        return 1
    data = json.loads(path.read_text(encoding="utf-8"))
    raw = json.loads(raw_path.read_text(encoding="utf-8-sig"))["GameSpells"]["spell"]
    stats = build_references(data["generals"], raw)
    # 占位符 / 残留 HTML 自检
    left = []
    for g in data["generals"]:
        for s in g["skills"]:
            if re.search(r"\{[^{}]*\}|<[^>]+>|&nbsp;|&[a-z]+;", str(s["rule"])):
                left.append(f"{g['name']}/{s['name']}")
            for ref in s.get("references", []):
                if re.search(r"\{[^{}]*\}|<[^>]+>|&nbsp;|&[a-z]+;", str(ref["rule"])):
                    left.append(f"{g['name']}/{s['name']} → {ref['name']}")
            for variant in s.get("variants", []):
                if re.search(r"\{[^{}]*\}|<[^>]+>|&nbsp;|&[a-z]+;|[“「『（【《]\s+|\s+[”」』）】》]|\s+[，。；：、！？]|\"", str(variant["rule"])):
                    left.append(f"{g['name']}/{s['name']} → 修改后：{variant['label']}")
            for group in s.get("grantGroups", []):
                for item in group["items"]:
                    if re.search(r"\{[^{}]*\}|<[^>]+>|&nbsp;|&[a-z]+;|[“「『（【《]\s+|\s+[”」』）】》]|\s+[，。；：、！？]|\"", str(item["rule"])):
                        left.append(f"{g['name']}/{s['name']} → {group['title']}：{item['name']}")
    if left:
        print("仍然存在未处理占位符：", left)
        return 1
    data.setdefault("meta", {})["skillReferenceUpdatedAt"] = "2026-12-22"
    data["meta"]["skillReferenceNote"] = (
        "技能原文中的 {0} 等运行时占位符已按官方公告 / BWIKI 当前正式描述修复为可读文本；富文本标签剥离后留下的引号 / 括号内空格、标点前空格、中英文混用引号与三条混合括号已统一为中文排版，缺失的技能名引号已补回（语义不变）；"
        "技能对象新增 references：来自官方 cha_spell 配置的 font href / m 字段与引号技能名，"
        "引用解释采用同一份官方原文（经典技能也保留），仅作离线速查，不代表官方裁定。"
    )
    data["meta"]["skillReferenceCount"] = stats["refs"]
    data["meta"]["withSkillReferences"] = stats["withRefs"]
    data["meta"]["skillVariantUpdatedAt"] = "2026-12-22"
    data["meta"]["skillVariantNote"] = (
        "v5.3：每个技能新增 variants[]，记录被其他技能修改后的描述。ap/aq/ar 取官方 cha_spell 的修改后备选文本，"
        "按修改阶段标注 label / condition / sourceId / sourceName；诗怨（余威）与才望（纳降）没有官方备选字段，"
        "按修改技能原文做等价文字替换。引用对象新增 modifies，供界面把“修改某技能”的说明直接链接到目标技能的修改后描述。"
    )
    data["meta"]["skillVariantCount"] = stats["variants"]
    data["meta"]["withSkillVariants"] = stats["withVariants"]
    data["meta"]["skillGrantUpdatedAt"] = "2026-12-22"
    data["meta"]["skillGrantNote"] = (
        "v5.4：技能新增 grantGroups[]，补全未点名但可确定的“可获得技能”：天启的 5 种属性伤害牌对应技能，"
        "以及许劭世论 / 濯名共享的 62 个“评鉴”技能池（社区整理，版本可能变化）。每项含触发（牌或时机）、"
        "技能 id / 名称 / 官方原文 / 归属；天启按 2026-12-07 首发公告的对应表。"
    )
    data["meta"]["skillGrantGroupCount"] = stats["grantGroups"]
    data["meta"]["skillGrantItemCount"] = stats["grantItems"]
    data["meta"]["withSkillGrantGroups"] = stats["withGrantGroups"]
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"✓ 占位符修复 {stats['placeholderFixed']} 条；技能引用 {stats['refs']} 条，覆盖 {stats['withRefs']} 个技能（显式官方链接 {stats['officialHref']} / 引号补充 {stats['quoteOnly']} / 同将正文补充 {stats['ruleText']}）")
    print(f"✓ 技能修改后形态 {stats['variants']} 条，覆盖 {stats['withVariants']} 个技能（官方 ap/aq/ar {stats['officialVariants']} / 依据修改技能派生 {stats['derivedVariants']}）")
    print(f"✓ 未点名的可获得技能组 {stats['grantGroups']} 组 / {stats['grantItems']} 项，覆盖 {stats['withGrantGroups']} 个技能（天启 5 + 世论/濯名各 62 的评鉴池）")
    for sid, label in [(3521, "矜名"), (3543, "思泣"), (3845, "理贤"), (4015, "元嫡")]:
        for g in data["generals"]:
            for s in g["skills"]:
                if int(s["id"]) == sid:
                    print(f"  {g['name']} · {s['name']}：{s['rule']}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
