#!/usr/bin/env python3
"""杀略自托管 Docker 版的轻量访客记录服务（仅标准库）。

- POST /record：由前端页面加载时调用；Nginx 用 X-Real-IP 传入真实远端地址，记录时间、IP、路径、UA、来源。
- GET  /list：需要管理员口令（环境变量 VISIT_ADMIN_TOKEN，请求头 X-Visitor-Token）；
  返回汇总 + 最近记录。口令为空则关闭查看接口。
- 数据放 /data/visits.sqlite3，由 compose 命名卷 visits_data 持久化。
静态 GitHub Pages 没有本服务，前端通过 Nginx 注入的 meta 才启用记录，不会向 Pages 发请求。
"""
import hmac
import ipaddress
import json
import os
import sqlite3
import sys
from datetime import datetime, time as dtime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse
from zoneinfo import ZoneInfo

DB = os.environ.get("VISIT_DB_PATH", "/data/visits.sqlite3")
TOKEN = os.environ.get("VISIT_ADMIN_TOKEN", "").strip()
PORT = int(os.environ.get("VISIT_PORT", "8630"))
SHANGHAI = ZoneInfo("Asia/Shanghai")


def connect():
    os.makedirs(os.path.dirname(DB) or ".", exist_ok=True)
    con = sqlite3.connect(DB, timeout=15)
    con.row_factory = sqlite3.Row
    return con


def init_db():
    with connect() as con:
        con.execute("""
            CREATE TABLE IF NOT EXISTS visits (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                visited_at TEXT NOT NULL,
                ip TEXT NOT NULL,
                path TEXT NOT NULL DEFAULT '',
                user_agent TEXT NOT NULL DEFAULT '',
                referrer TEXT NOT NULL DEFAULT ''
            )
        """)
        con.execute("CREATE INDEX IF NOT EXISTS idx_visits_time ON visits(visited_at)")
        con.execute("CREATE INDEX IF NOT EXISTS idx_visits_ip ON visits(ip)")


def normalize_ip(raw):
    text = str(raw or "").split(",")[0].strip()
    try:
        return ipaddress.ip_address(text).compressed
    except ValueError:
        return text[:64] or "unknown"


def now_iso():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def today_bounds_utc():
    now = datetime.now(SHANGHAI)
    start = datetime.combine(now.date(), dtime.min, tzinfo=SHANGHAI).astimezone(timezone.utc).isoformat(timespec="seconds")
    return start


class VisitorHandler(BaseHTTPRequestHandler):
    server_version = "ShalueVisits/1.0"

    def log_message(self, fmt, *args):
        sys.stdout.write("[visitor] " + (fmt % args) + "\n")
        sys.stdout.flush()

    def send_json(self, status, payload):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        self.wfile.write(body)

    def client_ip(self):
        # Nginx sets X-Real-IP / X-Forwarded-For to $remote_addr (not client-supplied values).
        return normalize_ip(self.headers.get("X-Real-IP") or self.headers.get("X-Forwarded-For") or self.client_address[0])

    def do_GET(self):
        parsed = urlparse(self.path)
        if parsed.path in ("/healthz", "/api/visits/healthz"):
            self.send_json(200, {"ok": True})
            return
        if parsed.path != "/list":
            self.send_json(404, {"ok": False, "error": "not found"})
            return
        token = self.headers.get("X-Visitor-Token", "")
        if not TOKEN:
            self.send_json(503, {"ok": False, "error": "admin token not configured"})
            return
        if not hmac.compare_digest(token, TOKEN):
            self.send_json(401, {"ok": False, "error": "invalid token"})
            return
        try:
            query = parse_qs(parsed.query)
            limit = max(1, min(500, int((query.get("limit") or ["200"])[0])))
        except ValueError:
            self.send_json(400, {"ok": False, "error": "bad limit"})
            return
        with connect() as con:
            total = con.execute("SELECT COUNT(*) FROM visits").fetchone()[0]
            unique_ips = con.execute("SELECT COUNT(DISTINCT ip) FROM visits").fetchone()[0]
            today = con.execute("SELECT COUNT(*) FROM visits WHERE visited_at >= ?", (today_bounds_utc(),)).fetchone()[0]
            latest = con.execute("SELECT MAX(visited_at) FROM visits").fetchone()[0]
            rows = con.execute(
                "SELECT id, visited_at, ip, path, user_agent, referrer FROM visits ORDER BY id DESC LIMIT ?", (limit,)
            ).fetchall()
        self.send_json(200, {
            "ok": True,
            "generatedAt": now_iso(),
            "timezone": "Asia/Shanghai",
            "total": total,
            "uniqueIps": unique_ips,
            "today": today,
            "latest": latest,
            "records": [{
                "id": r["id"], "visitedAt": r["visited_at"], "ip": r["ip"], "path": r["path"],
                "userAgent": r["user_agent"], "referrer": r["referrer"]
            } for r in rows]
        })

    def do_POST(self):
        parsed = urlparse(self.path)
        if parsed.path != "/record":
            self.send_json(404, {"ok": False, "error": "not found"})
            return
        try:
            length = int(self.headers.get("Content-Length", "0") or 0)
        except ValueError:
            length = 0
        if length > 8192:
            self.send_json(413, {"ok": False, "error": "payload too large"})
            return
        raw = self.rfile.read(length) if length > 0 else b"{}"
        try:
            data = json.loads(raw.decode("utf-8"))
            if not isinstance(data, dict):
                raise ValueError("object required")
        except Exception:
            self.send_json(400, {"ok": False, "error": "invalid json"})
            return
        page = str(data.get("path") or "")[:200]
        ua = str(self.headers.get("User-Agent") or "")[:300]
        referrer = str(self.headers.get("Referer") or "")[:500]
        with connect() as con:
            cur = con.execute(
                "INSERT INTO visits(visited_at, ip, path, user_agent, referrer) VALUES(?,?,?,?,?)",
                (now_iso(), self.client_ip(), page, ua, referrer)
            )
            visit_id = cur.lastrowid
        self.send_json(200, {"ok": True, "id": visit_id})


def main():
    init_db()
    server = ThreadingHTTPServer(("0.0.0.0", PORT), VisitorHandler)
    print(f"[visitor] listening on 0.0.0.0:{PORT} db={DB} admin={'enabled' if TOKEN else 'disabled'}", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
