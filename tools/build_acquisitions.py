#!/usr/bin/env python3
"""从三国杀OL BWIKI 抓取每位武将的获取方式，写入 data-src/acquisitions.json。

- 主字段：wikitext 的 `经典获取方式`
- 没有经典字段的国战专属武将：退回 `国战获取方式`（meta 记录 field 和 fallback 数）
- 只保存整理后的短文本、字段名、来源页面、页面更新时间、拆分片段和渠道标签；
  不保存原始长 wikitext。正文仍以官方当期公告 / 游戏内为准。
- update_library.py --refresh（非 --offline）会自动调用 sync_acquisitions()；
  也可单独运行：python tools/build_acquisitions.py
"""
from __future__ import annotations

import argparse
import datetime as dt
import html
import json
import pathlib
import re
import sys
import time
import urllib.parse
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
GENERALS_PATH = ROOT / "data-src" / "generals.json"
OUT_PATH = ROOT / "data-src" / "acquisitions.json"
CURRENT_PATH = ROOT / "data-src" / "acquisition-current.json"
API = "https://wiki.biligame.com/sgsol/api.php"
SOURCE_PAGE = "https://wiki.biligame.com/sgsol/"
UA = "shalue-acquisition-sync/1.0 (offline personal study tool)"

# 仅 wiki 页面名与配置显示名不同、且已核对确为同一人的别名。
# 不用“自动猜名字”，避免把 李典 重定向到 界李典 的字段误配给标准版李典。
TITLE_ALIASES = {"卧龙诸葛亮": "卧龙诸葛"}
EXPECTED_MISMATCH_SKIP = {"g2062": "BWIKI 的“李典”页面重定向到界李典，没有独立的标准版李典获取方式字段"}

CHANNELS = [
    ("元宝", "元宝"), ("玉玺", "玉玺"), ("同心结", "同心结"), ("如意结", "如意结"),
    ("祈福灯", "祈福灯"), ("灵宝", "灵宝"), ("银两", "银两"), ("星石币", "星石币"),
    ("箭羽", "箭羽"), ("翻翻乐积分", "翻翻乐积分"), ("节钺碎片", "节钺碎片"),
    ("武将招募", "武将招募"), ("招募", "招募"), ("酒馆", "酒馆"), ("亲密度", "酒馆/亲密度"),
    ("武将包", "武将包"), ("礼盒", "礼盒"), ("宝箱", "宝箱"), ("夺宝", "夺宝"),
    ("祈愿台", "祈愿台"), ("翻翻乐", "翻翻乐"), ("军典", "军典"), ("排位", "排位"),
    ("山河图", "山河图"), ("活动", "活动"), ("任务", "任务"), ("签到", "签到"),
    ("新手教程", "新手教程"), ("账号升级", "账号升级"), ("登录", "登录"), ("首充", "首充"),
]


def wiki_title(g: dict) -> str:
    name = g.get("wikiTitle") or g.get("name") or ""
    return TITLE_ALIASES.get(name, name)


def clean_value(value: str) -> str:
    value = re.sub(r"<!--.*?-->", "", value, flags=re.S)
    value = re.sub(r"\{\{\s*头像[^{}]*\|\s*([^{}|]+)\s*\}\}", r"\1", value)
    value = re.sub(r"\[(?:https?://)[^\s\]]+\s+([^\]]+)\]", r"\1", value)
    value = re.sub(r"\[\[(?:[^\]|]*\|)?([^\]]+)\]\]", r"\1", value)
    value = re.sub(r"\{\{[^{}]*\}\}", "", value)
    value = re.sub(r"<br\s*/?>", " / ", value, flags=re.I)
    value = html.unescape(value)
    # BWIKI 部分条目的常见同音错字（官方术语与其它 30 条均为“如意结”）。
    value = value.replace("如意节", "如意结")
    return re.sub(r"\s+", " ", value).strip(" |")


def parse_fields(wikitext: str) -> dict:
    fields = {}
    for line in wikitext.splitlines():
        m = re.match(r"\s*\|\s*([^=]+?)\s*=\s*(.*)\s*$", line)
        if m:
            fields[m.group(1).strip()] = m.group(2).strip()
    return fields


def request_batch(titles: list[str], retries: int = 3) -> dict:
    payload = urllib.parse.urlencode({
        "action": "query", "prop": "revisions", "rvprop": "content|timestamp", "rvslots": "main",
        "titles": "|".join(titles), "format": "json", "formatversion": "2", "redirects": "1",
    }).encode("utf-8")
    last = None
    for attempt in range(retries):
        try:
            req = urllib.request.Request(API, data=payload, headers={"User-Agent": UA})
            return json.loads(urllib.request.urlopen(req, timeout=45).read().decode("utf-8"))
        except Exception as exc:  # noqa: BLE001
            last = exc
            time.sleep(1.5 * (attempt + 1))
    raise RuntimeError(f"BWIKI request failed: {last}")


def classify(text: str) -> list[str]:
    return [label for needle, label in CHANNELS if needle in text]


def fetch_acquisitions(generals: list[dict], fetched_at: str | None = None) -> dict:
    fetched_at = fetched_at or dt.date.today().isoformat()
    wanted = []
    for g in generals:
        title = wiki_title(g)
        if not title:
            continue
        wanted.append((g, title))
    items, missing, fallback_count = {}, [], 0
    for start in range(0, len(wanted), 40):
        batch = wanted[start:start + 40]
        data = request_batch([t for _, t in batch])
        pages = data.get("query", {}).get("pages", [])
        # API 可能 normalize / redirect；用 title 回查请求名（别名只影响卧龙诸葛）。
        pages_by_title = {p.get("title"): p for p in pages}
        for g, requested_title in batch:
            p = pages_by_title.get(requested_title)
            if p is None:
                for q in data.get("query", {}).get("normalized", []) + data.get("query", {}).get("redirects", []):
                    if q.get("from") == requested_title:
                        p = pages_by_title.get(q.get("to"))
            if p is None:
                # 请求本身可能被 normalize（例如繁简/空格）；没有找到就继续，最后记 missing。
                for r in data.get("query", {}).get("normalized", []):
                    if r.get("from") == requested_title:
                        p = pages_by_title.get(r.get("to"))
            if p is None or p.get("missing") is not None or not p.get("revisions"):
                missing.append({"id": g["id"], "name": g["name"], "title": requested_title, "reason": "BWIKI 无此页面"})
                continue
            wt = p["revisions"][0].get("slots", {}).get("main", {}).get("content", "")
            fields = parse_fields(wt)
            actual_title = p.get("title")
            expected = TITLE_ALIASES.get(g["name"], g["name"])
            # 页面重定向到别的武将时不能把它人的“获取方式”当成自己的。
            if actual_title != expected and actual_title != requested_title:
                missing.append({"id": g["id"], "name": g["name"], "title": actual_title, "reason": f"重定向到 {actual_title}，不是同名版本"})
                continue
            value, field = "", ""
            for candidate in ("经典获取方式", "国战获取方式"):
                value = clean_value(fields.get(candidate, ""))
                if value:
                    field = candidate
                    break
            if not value:
                missing.append({"id": g["id"], "name": g["name"], "title": requested_title, "reason": "页面无经典 / 国战获取方式字段"})
                continue
            if field == "国战获取方式":
                fallback_count += 1
            items[g["id"]] = {
                "raw": value, "field": field, "wikiTitle": actual_title,
                "pageUpdatedAt": p["revisions"][0].get("timestamp") or "",
            }
    for gid, why in EXPECTED_MISMATCH_SKIP.items():
        if gid not in items and not any(m.get("id") == gid for m in missing):
            missing.append({"id": gid, "name": next((x["name"] for x in generals if x["id"] == gid), gid), "reason": why})
    return {
        "meta": {
            "source": "三国杀OL BWIKI 武将页（MediaWiki API）",
            "api": API, "sourcePage": SOURCE_PAGE, "fetchedAt": fetched_at,
            "totalGenerals": len(generals), "withAcquisition": len(items), "withAcquisitionWiki": len(items), "missingCount": len(missing),
            "fallbackGuozhanCount": fallback_count,
            "note": "基础层取 BWIKI wikitext 的“经典获取方式”；纯国战 / 无经典字段时退回“国战获取方式”。另叠加 data-src/acquisition-current.json 的当期活动价目（带 validFrom / validTo / sourceId）；它用于补齐或校正 BWIKI 的滞后或错字，过期后自动不显示。带“祈愿台概率获得”的条目没有统一固定保底数，请查看当期祈愿台公示；带“开启N个礼盒 / N积分兑换”的是原文写明的数量。最终以游戏内 / 当期官方公告为准。",
            "missing": missing,
            "wikiMissing": missing,
        },
        "generals": items,
    }


def apply_current_offers(data: dict, observed_at: str) -> dict:
    """把人工/公告复核的当期活动价叠加到获取方式上。

    不改写 BWIKI 的 raw（保留原始出处与历史价，便于追溯）；当前价单独放
    generals[gid].currentOffers，带 validFrom / validTo / sourceId。
    前端显示时：同一货币族的 BWIKI 旧价被当期价替代，当期新增则追加。
    """
    meta = data.setdefault("meta", {})
    wiki_missing = meta.get("wikiMissing")
    if wiki_missing is None:
        wiki_missing = list(meta.get("missing", []))
        meta["wikiMissing"] = wiki_missing
    # 当期层可以给“BWIKI 尚无页面”的新武将补充途径；每次重算前先移除旧的
    # overlay-only 行，避免过期活动留下空壳。
    for gid in list(data.get("generals", {})):
        if data["generals"][gid].get("overlayOnly"):
            del data["generals"][gid]
    for row in data.get("generals", {}).values():
        row.pop("currentOffers", None)
        row.pop("hideWikiRaw", None)
    meta["withAcquisitionWiki"] = len(data.get("generals", {}))
    active = []
    if CURRENT_PATH.exists():
        overlay = json.loads(CURRENT_PATH.read_text(encoding="utf-8"))
        sources = overlay.get("meta", {}).get("sources", {})
        for offer in overlay.get("offers", []):
            if not (offer.get("validFrom", "") <= observed_at <= offer.get("validTo", "")):
                continue
            if offer.get("sourceId") not in sources:
                continue
            gid = offer.get("gid")
            if gid not in data.get("generals", {}):
                miss = next((m for m in wiki_missing if m.get("id") == gid), None)
                if miss is None:
                    continue
                # 公告已给出获取途径、但 BWIKI 尚未建页（或页面缺字段）的新武将。
                data["generals"][gid] = {"raw": "", "field": "当期活动公告", "wikiTitle": miss.get("title") or miss.get("name") or gid,
                                         "pageUpdatedAt": "", "overlayOnly": True}
            active.append(offer)
            data["generals"][gid].setdefault("currentOffers", []).append({
                "currency": offer["currency"], "family": offer["family"], "amount": offer["amount"],
                "text": offer["text"], "validFrom": offer["validFrom"], "validTo": offer["validTo"], "sourceId": offer["sourceId"],
            })
        for gid in overlay.get("meta", {}).get("hideWikiRawFor", []):
            row = data.get("generals", {}).get(gid)
            if row and row.get("currentOffers"):
                row["hideWikiRaw"] = True
        data["current"] = {
            "updatedAt": overlay.get("meta", {}).get("updatedAt", ""), "observedAt": observed_at,
            "sources": sources, "offerCount": len(active), "generalsWithOffers": len({x["gid"] for x in active}),
            "note": overlay.get("meta", {}).get("note", ""),
        }
    else:
        data["current"] = {"updatedAt": "", "sources": {}, "offerCount": 0, "generalsWithOffers": 0}
    meta["withAcquisition"] = len(data.get("generals", {}))
    meta["overlayOnlyCount"] = sum(1 for row in data.get("generals", {}).values() if row.get("overlayOnly"))
    meta["missing"] = [m for m in wiki_missing if m.get("id") not in data.get("generals", {})]
    meta["missingCount"] = len(meta["missing"])
    return data


def sync_acquisitions(generals: list[dict] | None = None, offline: bool = False, fetched_at: str | None = None) -> dict:
    if offline:
        if not OUT_PATH.exists():
            raise FileNotFoundError("offline 模式需要已有 data-src/acquisitions.json")
        data = json.loads(OUT_PATH.read_text(encoding="utf-8"))
        if generals is not None:
            known = {g["id"] for g in generals}
            data["generals"] = {k: v for k, v in data.get("generals", {}).items() if k in known}
            missing = [m for m in data.get("meta", {}).get("missing", []) if m.get("id") in known]
            for g in generals:
                if g["id"] not in data["generals"] and not any(m.get("id") == g["id"] for m in missing):
                    missing.append({"id": g["id"], "name": g["name"], "reason": "离线模式未重新抓取（保留旧缓存）"})
            data.setdefault("meta", {})["totalGenerals"] = len(generals)
            data["meta"]["withAcquisition"] = len(data["generals"])
            data["meta"]["missing"] = missing
            data["meta"]["missingCount"] = len(missing)
            apply_current_offers(data, dt.date.today().isoformat())
            OUT_PATH.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        return data
    if generals is None:
        generals = json.loads(GENERALS_PATH.read_text(encoding="utf-8"))["generals"]
    previous = json.loads(OUT_PATH.read_text(encoding="utf-8")) if OUT_PATH.exists() else {}
    try:
        data = fetch_acquisitions(generals, fetched_at=fetched_at)
    except Exception:
        if previous.get("generals"):
            print("⚠ 获取方式抓取失败，保留现有 data-src/acquisitions.json", file=sys.stderr)
            raise
        raise
    # 某天个别页面临时失败时，不丢掉上次已确认的值；只清掉不再在名册中的旧 id。
    prev_items = previous.get("generals", {}) if previous else {}
    for gid, old in prev_items.items():
        if gid not in data["generals"] and not any(m.get("id") == gid for m in data["meta"]["missing"]):
            continue
    if prev_items:
        for gid, old in prev_items.items():
            if gid not in data["generals"] and any(x.get("id") == gid for x in generals):
                # 仅对“本次临时技术失败”保留旧值；页面明确重定向到他人时不保留。
                if any(m.get("id") == gid and "重定向" not in m.get("reason", "") for m in data["meta"]["missing"]):
                    data["generals"][gid] = {**old, "carriedOver": True}
        data["meta"]["withAcquisition"] = len(data["generals"])
        data["meta"]["missingCount"] = len(data["meta"]["missing"])
    apply_current_offers(data, fetched_at or dt.date.today().isoformat())
    OUT_PATH.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return data


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description="从三国杀OL BWIKI 同步武将获取方式")
    ap.add_argument("--offline", action="store_true", help="不访问网络，保留现有 acquisitions.json")
    args = ap.parse_args(argv)
    data = sync_acquisitions(offline=args.offline)
    m = data["meta"]
    print(f"✓ 获取方式：{m['withAcquisition']} / {m['totalGenerals']} 位（国战字段回退 {m['fallbackGuozhanCount']} 位，缺 {m['missingCount']} 位）· {m['fetchedAt']}")
    current = data.get("current", {})
    print(f"✓ 当期活动补充：{current.get('generalsWithOffers', 0)} 位 / {current.get('offerCount', 0)} 条当期价（有效期覆盖 {current.get('observedAt', '')}）")
    for k in ("g767", "g158", "g587"):
        if k in data["generals"]:
            print(f"  {k}：{data['generals'][k]['raw']}")
    if m["missing"]:
        print("  未取到：" + "、".join(x["name"] for x in m["missing"][:20]))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
