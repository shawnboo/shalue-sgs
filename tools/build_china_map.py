#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""生成「裴秀十六州」在中国现代轮廓上的示意位置数据（v5 精细重绘）。

输入：%TEMP%/shalue-upgrade/china-full.json（阿里云 DataV.GeoAtlas 公开中国省级边界 GeoJSON，
      下载地址 https://geo.datav.aliyun.com/areas_v3/bound/100000_full.json）
输出：data-src/china-map.json

v5 相比 v4：
- 保留更多边界细节（RDP 阈值 0.32px，v4 为 0.9px），并使用接近真实比例的正形投影；
- 主图只取中国本部 + 海南 / 台湾（17°N–54.1°N），画幅更饱满；
- 右下角增加「南海诸岛」小插图（取自同一份数据的 100000_JD 九段线 / 岛礁要素）；
- 输出主图与插图两套路径，供前端以新的暖金 / 青绿收藏地图样式呈现。

说明：轮廓只作位置示意，简化后不用于测绘 / 行政界线判断；十六州的点位是汉晋州域的
      大致历史中心，现代参照城市仅帮助定位。地图上“十六州”名称沿用游戏 PXcell 数据。
"""
from __future__ import annotations

import json
import math
import os
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
CACHE = pathlib.Path(os.environ.get("SHAL_CACHE", pathlib.Path(os.environ.get("TEMP", ".")) / "shalue-upgrade"))

# 主图：中国本部与海南、台湾；南海诸岛在右下角插图中展示。
W, H = 900, 642
LON_MIN, LON_MAX = 72.3, 136.2
LAT_MIN, LAT_MAX = 17.0, 54.1
COS_MID = math.cos(math.radians(35.5))
MAIN_EPS = 0.32

# 南海插图。采用同一份 DataV 要素（含 100000_JD 九段线 / 岛礁）。
IW, IH = 170, 214
ILON_MIN, ILON_MAX = 106.0, 124.9
ILAT_MIN, ILAT_MAX = 2.6, 25.4
ICOS_MID = math.cos(math.radians(13.5))
INSET_EPS = 0.22

STATE_GEO = [
    (1, "司州", "河洛 · 今河南洛阳一带", "河洛中心：今河南洛阳、郑州一带；汉魏洛阳故城是这一带最直观的参照。", 112.45, 34.62),
    (2, "兖州", "今山东西南部 · 菏泽 / 济宁一带", "古兖州大致在今山东西南部与河南东部，可取菏泽—济宁一带作参照。", 115.85, 35.35),
    (3, "青州", "今山东淄博 · 临淄一带", "古青州以今山东中北部、莱州湾到泰山以东为中心，临淄是醒目的参照。", 118.18, 36.85),
    (4, "冀州", "今河北中南部 · 衡水 / 邢台一带", "古冀州大致为今河北中南部并涉山东西北部，可取衡水—邢台一带作参照。", 115.50, 37.62),
    (5, "豫州", "今河南东南部 · 周口 / 安徽北缘", "古豫州大致为今河南东南部、安徽北部，可取周口—阜阳一带作参照。", 114.72, 33.35),
    (6, "徐州", "今江苏徐州一带", "古徐州大约跨今苏北、鲁南、皖东北，徐州是核心参照点。", 117.25, 34.23),
    (7, "荆州", "今湖北荆州 · 江汉平原", "古荆州大致为今湖北、湖南大部，江陵（今荆州）是代表性地名。", 112.24, 30.32),
    (8, "扬州", "今江苏南京 · 长江下游", "古扬州跨今苏南、浙江、福建、江西东部与皖南，南京（建业）可作参照。", 118.82, 32.05),
    (9, "秦州", "今甘肃天水一带", "古秦州大致为今甘肃东南部（陇西、天水、武都一带），可取天水作参照。", 105.72, 34.58),
    (10, "益州", "今四川成都 · 四川盆地", "古益州以今四川盆地为核心并及滇黔北部，成都是代表性地名。", 104.07, 30.65),
    (11, "梁州", "今陕西汉中 · 汉中盆地", "古梁州大致含陕南、川北与渝北，可取汉中（南郑）作参照。", 107.02, 33.07),
    (12, "雍州", "今陕西西安 · 关中", "古雍州以关中平原、陕北南部与陇东为主，西安（长安）可作参照。", 108.94, 34.26),
    (13, "幽州", "今北京 · 华北北缘", "古幽州大致含今北京、天津、河北北部与辽宁西部，蓟（今北京）可作参照。", 116.38, 39.95),
    (14, "并州", "今山西太原 · 晋阳", "古并州以今山西中北部、内蒙古中南部一带为主，太原（晋阳）可作参照。", 112.54, 37.86),
    (15, "凉州", "今甘肃武威 · 河西走廊", "古凉州以河西走廊（姑臧，今武威）为重要中心，并及宁夏、青海东部一带。", 102.64, 37.92),
    (16, "宁州", "今云南曲靖 · 滇东", "古宁州大致为今云南、贵州西部一带；取曲靖（味县 / 滇东）作参照。", 103.79, 25.49),
]


def project(lon: float, lat: float) -> tuple[float, float]:
    x = (lon - LON_MIN) / (LON_MAX - LON_MIN) * W
    y = (LAT_MAX - lat) / (LAT_MAX - LAT_MIN) * H
    return round(x, 2), round(y, 2)


def _ring_bounds(ring):
    xs = [p[0] for p in ring]; ys = [p[1] for p in ring]
    return min(xs), max(xs), min(ys), max(ys)


def _iter_rings(feat):
    """遍历一个要素的所有外环（MultiPolygon / Polygon 统一处理）。"""
    geom = feat.get("geometry") or {}
    polys = geom.get("coordinates", [])
    if geom.get("type") == "Polygon":
        polys = [polys]
    for poly in polys:
        if poly:
            yield poly[0]


def _raw_rings(feat, box, eps):
    """按给定地理范围筛选外环，投影、简化后返回 SVG path 片段。"""
    lon0, lon1, lat0, lat1 = box
    paths = []
    for ring in _iter_rings(feat):
        minx, maxx, miny, maxy = _ring_bounds(ring)
        if maxx < lon0 or minx > lon1 or maxy < lat0 or miny > lat1:
            continue
        pts = [(float(x), float(y)) for x, y in ring]
        if len(pts) > 1 and pts[0] == pts[-1]:
            pts = pts[:-1]
        if len(pts) < 3:
            continue
        # 选两个最远点，把环拆成两段各自做 RDP，比整环单向简化更保形。
        i1 = min(range(len(pts)), key=lambda i: (pts[i][0] - minx) ** 2 + (pts[i][1] - miny) ** 2)
        i2 = max(range(len(pts)), key=lambda i: (pts[i][0] - pts[i1][0]) ** 2 + (pts[i][1] - pts[i1][1]) ** 2)
        if i1 > i2:
            i1, i2 = i2, i1
        if i1 == i2:
            continue
        s1 = _rdp(pts[i1:i2 + 1], eps, project)
        s2 = _rdp(pts[i2:] + pts[:i1 + 1], eps, project)
        merged = s1[:-1] + s2[:-1]
        if len(merged) < 3:
            continue
        paths.append("M" + " L".join(f"{x:.1f} {y:.1f}" for x, y in merged) + "Z")
    return "".join(paths)


def _rdp_geo(points, eps):
    """在地理坐标上做 RDP；返回原始经纬度点（用于后续投影）。"""
    if len(points) < 3:
        return points
    a, b = points[0], points[-1]
    # 为了保持形状，按经纬度空间的距离近似（中纬度经度会偏长，但作为简化误差可接受）。
    max_d, idx = -1.0, 0
    ax, ay = a; bx, by = b
    denom = (bx - ax) ** 2 + (by - ay) ** 2
    for i in range(1, len(points) - 1):
        px, py = points[i]
        if denom == 0:
            d = math.hypot(px - ax, py - ay)
        else:
            t = max(0.0, min(1.0, ((px - ax) * (bx - ax) + (py - ay) * (by - ay)) / denom))
            d = math.hypot(px - (ax + t * (bx - ax)), py - (ay + t * (by - ay)))
        if d > max_d:
            max_d, idx = d, i
    if max_d > eps:
        return _rdp_geo(points[: idx + 1], eps) + _rdp_geo(points[idx:], eps)[1:]
    return [a, b]


def _rdp(points, eps, proj):
    """RDP 简化：eps 以输出像素为单位（先投影再比较像素距离）。"""
    if len(points) < 3:
        return [proj(*p) for p in points]
    pp = [proj(*p) for p in points]
    a, b = pp[0], pp[-1]
    ax, ay = a; bx, by = b
    denom = (bx - ax) ** 2 + (by - ay) ** 2
    max_d, idx = -1.0, 0
    for i in range(1, len(pp) - 1):
        px, py = pp[i]
        if denom == 0:
            d = math.hypot(px - ax, py - ay)
        else:
            t = max(0.0, min(1.0, ((px - ax) * (bx - ax) + (py - ay) * (by - ay)) / denom))
            d = math.hypot(px - (ax + t * (bx - ax)), py - (ay + t * (by - ay)))
        if d > max_d:
            max_d, idx = d, i
    if max_d > eps:
        left = _rdp(points[: idx + 1], eps, proj)
        right = _rdp(points[idx:], eps, proj)
        return left[:-1] + right
    return [a, b]


def _inset_project(lon: float, lat: float) -> tuple[float, float]:
    x = (lon - ILON_MIN) / (ILON_MAX - ILON_MIN) * IW
    y = (ILAT_MAX - lat) / (ILAT_MAX - ILAT_MIN) * IH
    return round(x, 2), round(y, 2)


def _inset_paths(feat):
    paths = []
    for ring in _iter_rings(feat):
        pts = [(float(x), float(y)) for x, y in ring]
        if len(pts) > 1 and pts[0] == pts[-1]:
            pts = pts[:-1]
        if len(pts) < 3:
            continue
        minx, maxx, miny, maxy = _ring_bounds(pts)
        if maxx < ILON_MIN or minx > ILON_MAX or maxy < ILAT_MIN or miny > ILAT_MAX:
            continue
        i1 = min(range(len(pts)), key=lambda i: (pts[i][0] - minx) ** 2 + (pts[i][1] - miny) ** 2)
        i2 = max(range(len(pts)), key=lambda i: (pts[i][0] - pts[i1][0]) ** 2 + (pts[i][1] - pts[i1][1]) ** 2)
        if i1 > i2:
            i1, i2 = i2, i1
        if i1 == i2:
            continue
        s1 = _rdp(pts[i1:i2 + 1], INSET_EPS, _inset_project)
        s2 = _rdp(pts[i2:] + pts[:i1 + 1], INSET_EPS, _inset_project)
        merged = s1[:-1] + s2[:-1]
        if len(merged) < 3:
            continue
        paths.append("M" + " L".join(f"{x:.1f} {y:.1f}" for x, y in merged) + "Z")
    return "".join(paths)


def main() -> int:
    geo_path = CACHE / "china-full.json"
    if not geo_path.exists():
        print(f"缺少底图缓存：{geo_path}\n请下载 https://geo.datav.aliyun.com/areas_v3/bound/100000_full.json 保存为该文件名。")
        return 1
    geo = json.loads(geo_path.read_text(encoding="utf-8"))
    features = geo["features"]
    main_box = (LON_MIN, LON_MAX, LAT_MIN, LAT_MAX)

    provinces = []
    for feat in features:
        props = feat.get("properties", {})
        name = props.get("name") or "南海诸岛"
        # 主图不含九段线 / 南海诸岛（放在右下角插图）；其余省级要素全部保留。
        if not props.get("name"):
            continue
        d = _raw_rings(feat, main_box, MAIN_EPS)
        if d:
            provinces.append({"name": name, "d": d})

    inset_paths = []
    for feat in features:
        props = feat.get("properties", {})
        name = props.get("name") or "南海诸岛"
        d = _inset_paths(feat)
        if d:
            inset_paths.append({"name": name, "d": d, "kind": "boundary" if not props.get("name") else "province"})

    states = []
    for cell, name, modern, desc, lon, lat in STATE_GEO:
        x, y = project(lon, lat)
        states.append({"cellID": cell, "name": name, "modern": modern, "desc": desc, "lon": lon, "lat": lat, "x": x, "y": y, "xp": round(x / W * 100, 2), "yp": round(y / H * 100, 2)})

    out = {
        "meta": {
            "title": "十六州 · 今日方位示意",
            "source": "https://geo.datav.aliyun.com/areas_v3/bound/100000_full.json",
            "sourceLabel": "阿里云 DataV.GeoAtlas 中国省级边界 GeoJSON",
            "updatedAt": "2026-12-20",
            "revision": "v5 · 精细轮廓 / 正形投影 / 南海诸岛插图",
            "note": "底图为公开中国省级轮廓数据的高细节简化示意，仅用于辨认方位，不作为行政区划或历史疆界依据。十六州点位取汉晋州域的大致中心，现代参照城市用于定位；历史州界历代有变迁，图上不是精确历史地图。南海诸岛以右下角小插图展示。",
            "projection": f"等距圆柱正形近似投影：主图 {W}×{H}（{LON_MIN}–{LON_MAX}°E、{LAT_MIN}–{LAT_MAX}°N，cos(35.5°) 修正）；南海插图 {IW}×{IH}；简化阈值 {MAIN_EPS}px / {INSET_EPS}px。",
        },
        "viewBox": f"0 0 {W} {H}",
        "inset": {"viewBox": f"0 0 {IW} {IH}", "label": "南海诸岛", "paths": inset_paths},
        "provinces": provinces,
        "states": states,
    }
    dst = ROOT / "data-src" / "china-map.json"
    dst.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    total_points = sum(p["d"].count("L") + 1 for p in provinces) + sum(p["d"].count("L") + 1 for p in inset_paths)
    print(f"✓ 中国轮廓（v5）：主图 {len(provinces)} 个省级要素 / 插图 {len(inset_paths)} 个要素 / 约 {total_points} 个路径点；十六州点位 {len(states)} 个 → {dst.relative_to(ROOT)}（{dst.stat().st_size / 1024:.1f} KB）")
    return 0


if __name__ == "__main__":
    sys.exit(main())
