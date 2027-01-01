// 端到端回归：通过 Chrome DevTools Protocol 驱动本机 Edge（无第三方依赖）。
// 运行：node tools/e2e.mjs
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const shotsDir = path.join(root, 'docs', 'shots');
fs.mkdirSync(shotsDir, { recursive: true });
fs.rmSync(path.join(shotsDir, 'failure-state.png'), { force: true }); // 上一轮失败留图不代表本轮结果
const edgePath = process.env.EDGE_PATH || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const port = Number(process.env.CDP_PORT || 9333);
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'shalue-e2e-'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
let cdp;
let child;
let failure = null;
const consoleErrors = [];
const pageErrors = [];

function check(condition, message, detail = '') {
  if (condition) results.push(`  ✓ ${message}`);
  else {
    results.push(`  ✗ ${message}${detail ? ` — ${detail}` : ''}`);
    throw new Error(`${message}${detail ? ` — ${detail}` : ''}`);
  }
}

class CDP {
  constructor(ws) {
    this.ws = ws; this.nextId = 1; this.pending = new Map(); this.listeners = new Map();
    ws.addEventListener('message', (event) => {
      let msg; try { msg = JSON.parse(event.data); } catch { return; }
      if (msg.id) {
        const p = this.pending.get(msg.id); if (!p) return; this.pending.delete(msg.id);
        if (msg.error) p.reject(new Error(`${p.method}: ${msg.error.message}`)); else p.resolve(msg.result);
      } else if (msg.method) (this.listeners.get(msg.method) || []).forEach((fn) => fn(msg.params));
    });
    ws.addEventListener('close', () => { for (const p of this.pending.values()) p.reject(new Error('CDP socket closed')); this.pending.clear(); });
  }
  on(method, fn) { if (!this.listeners.has(method)) this.listeners.set(method, []); this.listeners.get(method).push(fn); }
  send(method, params = {}) {
    return new Promise((resolve, reject) => { const id = this.nextId++; this.pending.set(id, { resolve, reject, method }); this.ws.send(JSON.stringify({ id, method, params })); });
  }
}
async function waitForHttp(url, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) { try { const r = await fetch(url); if (r.ok) return r; } catch { /* wait */ } await sleep(150); }
  throw new Error(`等待本地调试端口超时：${url}`);
}
async function evaluate(expression) {
  const res = await cdp.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (res.exceptionDetails) {
    const desc = res.exceptionDetails.exception && res.exceptionDetails.exception.description;
    throw new Error(`页面脚本异常：${desc || res.exceptionDetails.text}（表达式：${expression.slice(0, 140)}）`);
  }
  return res.result.value;
}
async function waitFor(expression, timeoutMs = 6000, label = '') {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) { try { if (await evaluate(expression)) return; } catch { /* mid-navigation */ } await sleep(70); }
  await shot('failure-state.png').catch(() => {});
  throw new Error(`等待条件超时${label ? `：${label}` : ''} — ${expression}`);
}
async function setViewport(width, height, mobile = false) { await cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile }); await sleep(120); }
async function go(hash, waitSelector = '#main') {
  const before = await evaluate('location.hash');
  if (before !== hash) { await evaluate(`location.hash = ${JSON.stringify(hash)}`); await sleep(90); }
  await waitFor(`!!document.querySelector(${JSON.stringify(waitSelector)})`, 6000, `${hash} 渲染`);
  await sleep(90);
}
async function click(selector) {
  const found = await evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return false; el.click(); return true; })()`);
  if (!found) throw new Error(`找不到可点击元素：${selector}`);
  await sleep(110);
}
async function shot(filename, { full = false } = {}) {
  const params = { format: 'png', fromSurface: true, captureBeyondViewport: full };
  if (full) { const m = await cdp.send('Page.getLayoutMetrics'); const size = m.cssContentSize || m.contentSize; params.clip = { x: 0, y: 0, width: Math.ceil(size.width), height: Math.ceil(size.height), scale: 1 }; }
  const res = await cdp.send('Page.captureScreenshot', params);
  fs.writeFileSync(path.join(shotsDir, filename), Buffer.from(res.data, 'base64'));
}
async function readStudy() { const raw = await evaluate('localStorage.getItem("shalue.sgs.study.v1")'); return raw ? JSON.parse(raw) : null; }
async function assertNoOverflow(label) {
  const info = await evaluate('({ sw: document.documentElement.scrollWidth, iw: window.innerWidth, bw: document.body.scrollWidth })');
  check(info.sw <= info.iw + 1, `${label} 无页面级横向溢出`, JSON.stringify(info));
}
async function setInput(selector, value, eventName = 'input') {
  const ok = await evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return false; el.value = ${JSON.stringify(value)}; el.dispatchEvent(new Event(${JSON.stringify(eventName)}, { bubbles: true })); return true; })()`);
  if (!ok) throw new Error(`找不到输入框：${selector}`);
  await sleep(130);
}
async function waitImages(selector) {
  await waitFor(`Array.from(document.querySelectorAll(${JSON.stringify(selector)})).every(img => img.complete && img.naturalWidth > 0)`, 6000, `图片加载 ${selector}`);
}
async function jumpTo(selector, offset = 84) {
  const ok = await evaluate(`(() => { const el=document.querySelector(${JSON.stringify(selector)}); if(!el) return false; const h=document.documentElement; const prev=h.style.scrollBehavior; h.style.scrollBehavior='auto'; window.scrollTo(0, Math.max(0, el.getBoundingClientRect().top + window.scrollY - ${offset})); h.style.scrollBehavior=prev; return true; })()`);
  if (!ok) throw new Error(`找不到要滚动到的区块：${selector}`);
  await sleep(220);
}

async function main() {
  console.log('[1/9] 启动无头 Edge 并连接 CDP …');
  child = spawn(edgePath, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--hide-scrollbars', '--mute-audio', `--remote-debugging-port=${port}`, '--remote-allow-origins=*', `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore' });
  const listRes = await waitForHttp(`http://127.0.0.1:${port}/json/list`);
  const pageTarget = (await listRes.json()).find((t) => t.type === 'page');
  if (!pageTarget) throw new Error('没有找到可用页面目标');
  const ws = new WebSocket(pageTarget.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.addEventListener('open', resolve, { once: true }); ws.addEventListener('error', reject, { once: true }); });
  cdp = new CDP(ws);
  cdp.on('Runtime.exceptionThrown', (p) => pageErrors.push(p.exceptionDetails && (p.exceptionDetails.exception?.description || p.exceptionDetails.text)));
  cdp.on('Runtime.consoleAPICalled', (p) => { if (p.type === 'error') consoleErrors.push(p.args.map((a) => a.value ?? a.description).join(' ')); });
  cdp.on('Log.entryAdded', (p) => { if (p.entry && p.entry.level === 'error') consoleErrors.push(p.entry.text); });
  await cdp.send('Page.enable'); await cdp.send('Runtime.enable'); await cdp.send('Log.enable');
  await setViewport(1440, 1100, false);
  const indexUrl = pathToFileURL(path.join(root, 'index.html')).href;
  await cdp.send('Page.navigate', { url: indexUrl });
  await waitFor('document.readyState === "complete" && !!document.querySelector(".hero")', 10000, '首次首页加载');
  await evaluate('localStorage.clear(); location.hash = "#/home"');
  await cdp.send('Page.reload', { ignoreCache: true });
  await sleep(350);
  await waitFor('document.readyState === "complete" && !!document.querySelector(".hero")', 10000, '清空状态后的首页');
  await sleep(400);

  console.log('[2/9] 首页、牌堆图谱与主题绘卷牌面 …');
  check((await evaluate('document.title')).includes('杀略'), '首页标题正确');
  check((await evaluate('document.querySelectorAll(".desk-card").length')) === 3, '首页三张桌案入口存在');
  check((await evaluate('document.querySelector(".hero-lead").textContent')).includes('616') && (await evaluate('document.querySelector(".hero-lead").textContent')).includes('1252'), 'Hero 展示 616 位全量武将 / 1252 技能词条');
  await waitImages('.hero-mini-card img');
  check(await evaluate('document.querySelector(".hero-mini-card.one img").getAttribute("src").includes("assets/cards/") && document.querySelector(".hero-portrait img").getAttribute("src").includes("g711")'), '首页使用主题绘卷牌面与魔孙权立绘');
  check(await evaluate('!!document.querySelector(".home-tool-promo a[href=\\"#/tools\\"]") && document.querySelector(".home-tool-promo").textContent.includes("十六州")'), '首页提供离线工具入口并提及裴秀十六州');
  await assertNoOverflow('首页 @1440');
  await shot('desktop-home.png', { full: true }); await shot('desktop-home-viewport.png');

  await click('[data-action="home-cta"]');
  await waitFor('location.hash === "#/cards" && document.querySelectorAll(".matrix-row").length === 13', 6000, '主 CTA 打开牌阵');
  const matrixInfo = await evaluate(`({ rows: document.querySelectorAll('.matrix-row').length, top: document.querySelectorAll('.matrix-toprow').length, heads: document.querySelectorAll('.matrix-suit-head').length, chips: Array.from(document.querySelectorAll('.matrix-chip')).reduce((s,a)=>{const m=a.textContent.match(/×(\\d+)/);return s+(m?Number(m[1]):1)},0) })`);
  check(matrixInfo.rows === 13 && matrixInfo.top === 1 && matrixInfo.heads === 4 && matrixInfo.chips === 160, '牌阵 13×4 仍代表 160 张实体牌', JSON.stringify(matrixInfo));
  const matrixModeAudit = await evaluate(`(() => { const btns=[...document.querySelectorAll('.matrix-mode-btn')]; return {count:btns.length, labels:btns.map((b)=>b.textContent), active:document.querySelector('.matrix-mode-btn.is-active')?.dataset.value||''}; })()`);
  check(matrixModeAudit.count === 2 && matrixModeAudit.labels.includes('按位置看牌') && matrixModeAudit.labels.includes('按牌名看花色点数') && matrixModeAudit.active === 'board', '牌阵提供两种视角：按位置看牌 / 按牌名看花色点数', JSON.stringify(matrixModeAudit));
  await click('[data-action="set-matrix-mode"][data-value="by-card"]');
  await waitFor('document.querySelectorAll(".card-shape-card").length === 43', 4000, '按牌名看花色点数渲染');
  const shapeAudit = await evaluate(`(() => { const all=[...document.querySelectorAll('.card-shape-card')]; const sha=document.querySelector('.card-shape-card[data-shape-card="杀"]'); const wx=document.querySelector('.card-shape-card[data-shape-card="无懈可击"]'); if(!sha||!wx) return {ok:false, why:'missing cards'}; const lines=[...sha.querySelectorAll('.shape-suit-line')]; const bySuit=Object.fromEntries(lines.map((l)=>[l.dataset.suit,l.textContent.replace(/\\s+/g,'')])); const total=all.reduce((n,e)=>n+Number(e.querySelector('.shape-card-count b')?.textContent||0),0); const multi=sha.querySelectorAll('.shape-rank.is-multi').length; return {ok: all.length===43 && total===160 && lines.length===4 && bySuit.heart.includes('10×2') && bySuit.club.includes('8×2') && bySuit.club.includes('J×2') && bySuit.spade.includes('8×2') && wx.querySelectorAll('.shape-suit-line').length===4 && multi===8, total, multi, suits:Object.keys(bySuit)}; })()`);
  check(shapeAudit.ok, '按牌名看：43 种牌共 160 张；杀的 4 个花色与重复点数正确（红桃10×2、梅花8×2/J×2、黑桃8×2，共 8 个重复格），无懈可击覆盖 4 花色', JSON.stringify(shapeAudit));
  await shot('desktop-matrix-by-card.png', { full: true });
  await click('[data-action="set-matrix-mode"][data-value="board"]');
  await waitFor('document.querySelectorAll(".matrix-row").length === 13', 4000, '切回按位置看牌');
  check((await readStudy()).daily.matrix === true, '浏览牌阵完成今日牌阵任务');
  await assertNoOverflow('牌阵 @1440'); await shot('desktop-matrix.png', { full: true });
  await setInput('#cardSearch', '酒');
  await waitFor('document.querySelectorAll(".matrix-chip.is-match").length === 5', 3000, '牌阵搜索高亮 5 张酒');
  await click('[data-action="set-matrix-mode"][data-value="by-card"]');
  await waitFor('document.querySelectorAll(".card-shape-card.is-match").length === 1 && document.querySelectorAll(".card-shape-card.is-dim").length === 42', 3000, '按牌名视角同步搜索高亮');
  check(await evaluate('document.querySelector(".card-shape-card.is-match")?.dataset.shapeCard === "酒" && document.querySelector(".card-shape-card.is-match").textContent.includes("5张")'), '按牌名视角沿用牌名搜索：搜“酒”高亮酒并压暗其余 42 种');
  await click('[data-action="set-matrix-mode"][data-value="board"]');
  await waitFor('document.querySelectorAll(".matrix-chip.is-match").length === 5', 3000, '切回牌阵定位酒');
  await click('[data-action="set-card-view"][data-view="grid"]');
  await waitFor('document.querySelectorAll(".card-tile").length === 1 && document.querySelector(".tile-name").textContent === "酒"', 4000, '搜索酒时图鉴只显示酒');
  await waitImages('.tile-art-img');
  await click('[data-action="clear-card-search"]');
  await waitFor('document.querySelectorAll(".card-tile").length === 43', 4000, '清空搜索回到 43 种牌名');
  await setInput('#cardSearch', 'tao');
  await waitFor('document.querySelectorAll(".card-tile").length === 2 && Array.from(document.querySelectorAll(".tile-name")).map((e) => e.textContent).sort().join("|") === "桃|桃园结义"', 4000, '牌名拼音 tao 命中桃 / 桃园结义');
  check((await evaluate('Array.from(document.querySelectorAll(".tile-name")).map((e) => e.textContent).sort().join("|")')) === '桃|桃园结义', '卡牌搜索支持全拼（tao → 桃 / 桃园结义）');
  await click('[data-action="clear-card-search"]');
  await waitFor('document.querySelectorAll(".card-tile").length === 43', 4000, '清空牌名拼音搜索');
  await waitImages('.tile-art-img');
  check(await evaluate('Array.from(document.querySelectorAll(".tile-art-img")).every(img => img.getAttribute("src").startsWith("assets/cards/")) && document.querySelectorAll(".tile-art-img").length === 43 && Array.from(document.querySelectorAll(".tile-art-img")).every(img => img.naturalWidth === 540 && img.naturalHeight === 756)'), '43 种牌名全部展示 540×756 主题绘卷牌面');
  check((await evaluate('document.querySelector(".card-art-note").textContent')).includes('并非游戏内原版牌面') && (await evaluate('document.querySelector(".card-art-note").textContent')).includes('主题绘卷'), '牌堆图谱明确标注主题绘卷为基于官方武将 / 皮肤原画的重制牌面');
  await shot('desktop-cards-grid.png', { full: true }); await shot('desktop-cards-grid-viewport.png');
  await click('[data-action="set-card-category"][data-value="trick"]');
  await waitFor('document.querySelectorAll(".card-tile").length === 15', 4000, '锦囊筛选 15 种');
  await click('[data-action="set-card-group"][data-value="delayed"]');
  await waitFor('document.querySelectorAll(".card-tile").length === 3', 4000, '延时锦囊筛选 3 种');
  await click('[data-action="reset-card-filters"]');
  await waitFor('document.querySelectorAll(".card-tile").length === 43', 4000, '重置卡牌筛选');
  await click('[data-action="set-card-view"][data-view="stats"]');
  await waitFor('!!document.querySelector(".donut") && document.querySelectorAll(".rank-col").length === 13', 4000, '统计页渲染');
  const statsOverlapAudit = await evaluate(`(() => { const headings=[...document.querySelectorAll('.shape-grid .mini-heading')]; const right=headings.find((h)=>h.textContent.includes('点数分布')); const chart=document.querySelector('.rank-chart'); const cols=[...document.querySelectorAll('.rank-chart .rank-col')]; const nums=[...document.querySelectorAll('.rank-num')]; const bars=[...document.querySelectorAll('.rank-bar')]; if(!right||!chart||cols.length!==13) return {ok:false, why:'missing rank chart'}; const h=right.getBoundingClientRect(); const c=chart.getBoundingClientRect(); const minNumTop=Math.min(...nums.map((n)=>n.getBoundingClientRect().top)); const maxBarBottom=Math.max(...bars.map((b)=>b.getBoundingClientRect().bottom)); const perCol=cols.map((col)=>{ const n=col.querySelector('.rank-num').getBoundingClientRect(); const b=col.querySelector('.rank-bar').getBoundingClientRect(); return {gap:Math.round(b.top-n.bottom), fits:b.bottom<=c.bottom+2}; }); const maxBarHeight=Math.max(...bars.map((b)=>Math.round(b.getBoundingClientRect().height))); return {ok:minNumTop - h.bottom >= 6 && perCol.every((x)=>x.gap>=0 && x.fits) && maxBarBottom <= c.bottom + 2 && maxBarHeight <= 132, headingGap:Math.round(minNumTop-h.bottom), worstBarGap:Math.min(...perCol.map((x)=>x.gap)), allBarsFit:perCol.every((x)=>x.fits), chartInner:Math.round(c.height), maxBarHeight}; })()`);
  check(statsOverlapAudit.ok, '统计页“点数分布”标题与柱顶数字不再重叠，14 张的高柱不再溢出图表容器（标题间距≥6px，柱顶数字与柱体不重叠）', JSON.stringify(statsOverlapAudit));
  await shot('desktop-stats.png', { full: true });
  await click('[data-action="set-card-view"][data-view="grid"]');
  await waitFor('document.querySelectorAll(".card-tile").length === 43', 4000, '返回图鉴');

  console.log('[3/9] 卡牌详情、武将列表与筛选 …');
  await click('a.card-tile[href="#/card/sha"]');
  await waitFor('location.hash === "#/card/sha" && document.querySelector(".card-detail-content h1")?.textContent === "杀"', 5000, '卡牌详情：杀');
  await waitImages('.card-tile-large .tile-art-img');
  const cardArtGeo = await evaluate(`(() => { const img=document.querySelector('.card-tile-large .tile-art-img').getBoundingClientRect(); const box=document.querySelector('.card-tile-large .tile-art').getBoundingClientRect(); const name=document.querySelector('.card-tile-large .tile-name').getBoundingClientRect(); return {ib:img.bottom,bb:box.bottom,nt:name.top,ok:img.bottom<=box.bottom+4 && img.top>=box.top-4 && box.bottom+4<=name.top+1}; })()`);
  check(cardArtGeo.ok, '卡牌详情的大图落在牌面展示区，不压住牌名', JSON.stringify(cardArtGeo));
  check((await evaluate('document.querySelectorAll(".dist-row").length')) === 4, '【杀】在四个花色中都有分布');
  check((await readStudy()).viewedCards.includes('sha'), '打开卡牌详情会计入已阅');
  await shot('desktop-card-detail.png', { full: true });
  await click('[data-action="toggle-mastered-card"]');
  check((await readStudy()).masteredCards.includes('sha'), '已熟记写入 localStorage');
  await click('[data-action="toggle-mastered-card"]');
  await click('[data-action="toggle-card-bookmark"]');
  const cardBookmarked = await evaluate(`(() => { const btn=document.querySelector('[data-action="toggle-card-bookmark"]'); const st=JSON.parse(localStorage.getItem('shalue.sgs.study.v1')); return {active:btn.classList.contains('is-bookmarked'), label:btn.querySelector('.bookmark-label')?.textContent||'', saved:(st.bookmarks||[]).some((b)=>b.key==='card:sha'&&b.type==='牌名'&&b.title==='杀')}; })()`);
  check(cardBookmarked.active && cardBookmarked.label.includes('已收藏') && cardBookmarked.saved, '牌名详情可收藏：【杀】进入书签并保存牌名类型与详情路由', JSON.stringify(cardBookmarked));
  const reverseCards = await evaluate(`(() => { const box=document.querySelector('.reverse-skill-block'); if(!box) return {ok:false}; const items=[...box.querySelectorAll('.reverse-skill-item')]; const total=Number((box.querySelector('h2 small')?.textContent||'').match(/\\d+/)?.[0]||0); return {ok: box.textContent.includes('技能里提到「杀」') && total > 0 && items.length === 12 && box.querySelectorAll('.reverse-skill-item a[href^="#/general/"]').length >= 1, total, shown:items.length, first:items[0]?.querySelector('.skill-ref-name')?.textContent||''}; })()`);
  check(reverseCards.ok, '卡牌详情新增反向关联“技能里提到『杀』”：共 N 个技能名、展示前 12 个技能及已链接的武将', JSON.stringify(reverseCards));
  await click('.reverse-skill-block .reverse-skill-more');
  await waitFor(`location.hash === '#/tools' && document.querySelector('#skillSearch')?.value === '杀' && document.querySelectorAll('#skillAtlasResults .skill-atlas-card').length >= 1`, 6000, '从卡牌反向关联打开技能图谱搜索');
  check(await evaluate(`location.hash === '#/tools' && document.querySelector('#skillSearch')?.value === '杀' && document.querySelector('#skillAtlasResults .skill-atlas-card')`), '点击“在技能图谱中搜索所有含杀的技能”：从卡牌详情跨模块跳到工具页，带入技能搜索“杀”');
  await click('#skillSearchClear'); await sleep(120);

  await go('#/generals', '.general-grid');
  await waitFor('document.querySelectorAll(".general-tile").length === 24', 5000, '武将列表初始加载 24 位');
  check((await evaluate('document.querySelector(".results-meta").textContent')).includes('616') && (await evaluate('document.querySelector(".results-meta").textContent')).includes('1252'), '列表显示 616 位武将 / 1252 个技能词条');
  check((await evaluate('document.querySelector(".library-strip").textContent')).includes('857') && (await evaluate('document.querySelector(".library-strip").textContent')).includes('2017') && (await evaluate('document.querySelector(".library-strip").textContent')).includes('2026') && (await evaluate('document.querySelector(".library-strip").textContent')).includes('经典旧将'), '概览条展示全量年份（含经典旧将）与 857 张额外皮肤');
  check((await evaluate('document.querySelector(".general-tile .year-badge").textContent')) === '2027', '武将列表按首发时间由新到旧排列，首屏从 2027 元旦新将开始');
  await assertNoOverflow('武将列表 @1440');
  await shot('desktop-generals-viewport.png'); await shot('desktop-generals.png', { full: true });
  await click('[data-action="load-more-generals"]');
  await waitFor('document.querySelectorAll(".general-tile").length === 48', 4000, '加载更多到 48 位');
  await click('[data-action="set-general-faction"][data-value="shen"]');
  await waitFor('document.querySelectorAll(".general-tile").length === 16', 4000, '神势力 16 位');
  check(await evaluate('Array.from(document.querySelectorAll(".gt-name")).map(e => e.textContent).includes("神黄忠")'), '神势力筛选中包含神黄忠');
  await click('[data-action="reset-general-filters"]');
  await waitFor('document.querySelectorAll(".general-tile").length === 24', 4000, '重置筛选');
  await click('[data-action="set-general-year"][data-value="2025"]');
  await waitFor('document.querySelector(".results-meta").textContent.includes("59 位武将")', 4000, '2025 年 59 位');
  await click('[data-action="reset-general-filters"]');
  await waitFor('document.querySelectorAll(".general-tile").length === 24', 4000, '再重置筛选');
  await click('[data-action="set-general-year"][data-value="2017"]');
  await waitFor('document.querySelector(".results-meta").textContent.includes("14 位武将")', 4000, '2017 年 14 位');
  await click('[data-action="reset-general-filters"]');
  await waitFor('document.querySelectorAll(".general-tile").length === 24', 4000, '重置 2017 筛选');
  await click('[data-action="set-general-faction"][data-value="jin"]');
  await waitFor('document.querySelector(".results-meta").textContent.includes("26 位武将")', 4000, '晋势力 26 位');
  await setInput('#generalSearch', '晋司马懿');
  await waitFor('document.querySelectorAll(".general-tile").length === 1 && document.querySelector(".gt-name").textContent === "晋司马懿"', 4000, '晋势力搜索命中晋司马懿');
  await click('[data-action="clear-general-search"]');
  await waitFor('document.querySelector(".results-meta").textContent.includes("26 位武将")', 4000, '清空晋势力内搜索');
  await click('[data-action="reset-general-filters"]');
  await waitFor('document.querySelectorAll(".general-tile").length === 24', 4000, '重置晋势力筛选');
  await evaluate(`(() => { const s=document.querySelector('#generalRole'); s.value='控制'; s.dispatchEvent(new Event('change',{bubbles:true})); })()`);
  await waitFor('document.querySelector(".results-meta").textContent.includes("214 位武将")', 4000, '经典定位“控制”共 214 位');
  await shot('desktop-generals-role.png', { full: true });
  await click('[data-action="reset-general-filters"]');
  await waitFor('document.querySelectorAll(".general-tile").length === 24', 4000, '重置定位筛选');
  await evaluate(`(() => { const s=document.querySelector('#generalFamily'); s.value='魔'; s.dispatchEvent(new Event('change',{bubbles:true})); })()`);
  await waitFor('document.querySelectorAll(".general-tile").length === 7 && document.querySelector(".results-meta").textContent.includes("7 位武将")', 4000, '魔系列 7 位');
  check(await evaluate('Array.from(document.querySelectorAll(".gt-name")).map(e => e.textContent).includes("魔孙权")'), '魔系列中包含魔孙权');
  await shot('desktop-generals-magic.png', { full: true });
  await click('[data-action="reset-general-filters"]');
  await waitFor('document.querySelectorAll(".general-tile").length === 24', 4000, '重置系列筛选');
  await setInput('#generalSearch', '权御');
  await waitFor('document.querySelectorAll(".general-tile").length === 1 && document.querySelector(".gt-name").textContent === "魔孙权"', 4000, '搜索权御命中魔孙权');
  await click('[data-action="clear-general-search"]');
  await waitFor('document.querySelectorAll(".general-tile").length === 24', 4000, '清空武将搜索');

  // v5.5：经典旧将分组 + 拼音首字母 / 全拼模糊搜索
  await click('[data-action="set-general-year"][data-value="0"]');
  await waitFor('document.querySelector(".results-meta").textContent.includes("134 位武将")', 5000, '经典旧将（year=0）共 134 位');
  check(await evaluate('document.querySelectorAll(".general-tile").length === 24 && document.querySelector(".year-badge").textContent === "经典"'), '经典旧将分组首屏展示“经典”徽标（134 位，每批 24）');
  await click('[data-action="reset-general-filters"]');
  await waitFor('document.querySelectorAll(".general-tile").length === 24', 4000, '重置经典旧将筛选');
  await setInput('#generalSearch', 'jwlzgl');
  await waitFor('document.querySelectorAll(".general-tile").length === 1 && document.querySelector(".gt-name").textContent === "界卧龙诸葛亮"', 4000, '拼音首字母 jwlzgl 命中界卧龙诸葛亮');
  check((await evaluate('document.querySelectorAll(".general-tile").length')) === 1 && (await evaluate('document.querySelector(".gt-name").textContent')) === '界卧龙诸葛亮', '武将搜索支持拼音首字母（jwlzgl → 界卧龙诸葛亮）');
  await setInput('#generalSearch', 'wolongzhugeliang');
  await waitFor('document.querySelectorAll(".general-tile").length === 2 && Array.from(document.querySelectorAll(".gt-name")).some((e) => e.textContent === "卧龙诸葛亮") && Array.from(document.querySelectorAll(".gt-name")).some((e) => e.textContent === "界卧龙诸葛亮")', 4000, '全拼 wolongzhugeliang 命中卧龙诸葛亮 / 界卧龙诸葛亮');
  check((await evaluate('Array.from(document.querySelectorAll(".gt-name")).map((e) => e.textContent).sort().join("|")')) === '卧龙诸葛亮|界卧龙诸葛亮', '武将搜索支持全拼（wolongzhugeliang → 卧龙诸葛亮 / 界卧龙诸葛亮）');
  // v5.6：全名 / 名字中的字 / 拼音首字母精确回归 + 分层搜索避免技能等拼音噪音
  await setInput('#generalSearch', 'sly');
  await waitFor('document.querySelectorAll(".general-tile").length === 1 && document.querySelector(".gt-name").textContent === "孙鲁育" && document.querySelector(".results-meta").textContent.includes("名称匹配")', 4000, '拼音首字母 sly 命中孙鲁育');
  check((await evaluate('document.querySelector(".gt-name").textContent')) === '孙鲁育' && (await evaluate('document.querySelector(".results-meta").textContent')).includes('名称匹配'), '首字母 sly → 孙鲁育（只显示名称匹配，不带出技能 / 称号等无关拼音命中）');
  await setInput('#generalSearch', '鲁育');
  await waitFor('document.querySelectorAll(".general-tile").length === 1 && document.querySelector(".gt-name").textContent === "孙鲁育"', 4000, '名字中的字“鲁育”命中孙鲁育');
  check((await evaluate('document.querySelectorAll(".general-tile").length')) === 1 && (await evaluate('document.querySelector(".gt-name").textContent')) === '孙鲁育', '名字中的字搜索：鲁育 → 孙鲁育（不再混入正文提到该名字的其他武将）');
  await setInput('#generalSearch', '育');
  await waitFor('document.querySelectorAll(".general-tile").length === 1 && document.querySelector(".gt-name").textContent === "孙鲁育"', 4000, '名字中的单字“育”命中孙鲁育');
  check((await evaluate('document.querySelector(".gt-name").textContent')) === '孙鲁育', '单字搜索：育 → 孙鲁育');
  await setInput('#generalSearch', 'lb');
  await waitFor('document.querySelectorAll(".general-tile").length === 6', 4000, '首字母 lb 只命中刘备、吕布等名称匹配');
  check(await evaluate('(() => { const n=Array.from(document.querySelectorAll(".gt-name")).map((e)=>e.textContent); return n.includes("刘备") && n.includes("吕布") && !n.includes("孙鲁班"); })()'), '首字母 lb 不再把“孙鲁班”这类后半段包含 lb 的名字当命中');
  await setInput('#generalSearch', '连营');
  await waitFor('document.querySelectorAll(".general-tile").length === 2 && document.querySelector(".results-meta").textContent.includes("技能名匹配")', 4000, '技能名“连营”命中界陆逊 / 陆逊');
  check((await evaluate('Array.from(document.querySelectorAll(".gt-name")).map((e) => e.textContent).sort().join("|")')) === '界陆逊|陆逊', '技能名搜索：连营 → 界陆逊 / 陆逊（高于全文匹配）');
  await setInput('#generalSearch', 'lianying');
  await waitFor('document.querySelectorAll(".general-tile").length === 2 && document.querySelector(".results-meta").textContent.includes("技能名匹配")', 4000, '技能名拼音 lianying 命中界陆逊 / 陆逊');
  check((await evaluate('Array.from(document.querySelectorAll(".gt-name")).map((e) => e.textContent).sort().join("|")')) === '界陆逊|陆逊', '技能名拼音搜索：lianying → 界陆逊 / 陆逊');
  await setInput('#generalSearch', 'tao');
  await waitFor('document.querySelectorAll(".general-tile").length === 1 && document.querySelector(".gt-name").textContent === "陶谦"', 4000, '拼音 tao 只命中名称陶谦而不是技能 / 称号噪音');
  check((await evaluate('document.querySelector(".gt-name").textContent')) === '陶谦' && (await evaluate('document.querySelector(".results-meta").textContent')).includes('名称匹配'), '拼音 tao → 陶谦（此前被技能 / 称号等拼音噪声淹没的问题修复）');
  await setInput('#generalSearch', '');
  await waitFor('document.querySelectorAll(".general-tile").length === 24', 4000, '清空拼音搜索');

  console.log('[4/9] 新武将详情：原文、机制词典、皮肤、个人笔记 …');
  await go('#/general/g711', '.general-hero');
  await waitFor('document.querySelector(".general-hero h1").textContent === "魔孙权"', 4000, '进入魔孙权详情');
  check((await evaluate('document.querySelectorAll(".skill-card").length')) === 3, '魔孙权有 3 个技能卡（权御 / 天恩 / 乾纲）');
  check((await evaluate('document.querySelectorAll(".guide-list li").length')) >= 3, '上手速览至少有 3 条线索');
  check((await evaluate('document.querySelectorAll(".skin-card").length')) === 2, '皮肤区包含经典原画 + 1 张额外皮肤');
  check((await evaluate('document.querySelector(".gh-tagline").textContent')).includes('血铸六剑') && !(await evaluate('!!document.querySelector(".gh-summary")')), 'Hero 标签正确且不重复展示同一段官方评语');
  const bioAudit = await evaluate(`(() => { const g=window.SGS_DATA.generals.find((x) => x.id === 'g711'); const preview=document.querySelector('.profile-bio-preview').textContent; const d=document.querySelector('.profile-bio-more'); if(!d) return {ok:false}; const rest=d.querySelector('p').textContent; const core=preview.replace(/…$/, ''); return {ok: preview.length>50 && rest.length>0 && rest.length<g.bio.length && !rest.includes(core.slice(0,60)), previewLen:preview.length, restLen:rest.length}; })()`);
  check(bioAudit.ok, '展开完整小传只追加预览后的剩余片段，不再重复已显示的预览文字', JSON.stringify(bioAudit));
  const evalAudit = await evaluate(`(() => { const sec=document.querySelector('#battleEval'); if(!sec) return {ok:false, why:'no battleEval'}; const svg=sec.querySelector('svg.battle-radar'); const legend=Array.from(sec.querySelectorAll('.battle-radar-legend li')).map((x)=>({label:x.querySelector('span').textContent, rating:x.querySelector('.battle-rating').textContent})); const dots=Array.from(sec.querySelectorAll('svg.battle-radar circle[data-mode]')); const need=['地主','农民','排位先手','排位后手','单骑无双先手','单骑无双后手','山河图','主公','忠臣','内奸','反贼']; const verdict=sec.querySelector('.battle-verdict').textContent; return {ok: !!svg && legend.length===11 && need.every((n)=>legend.some((m)=>m.label===n)) && legend.every((m)=>['推荐','适合','看阵容','慎选'].includes(m.rating)) && dots.length===11 && dots.every((d)=>need.includes(d.dataset.mode) && d.dataset.rating===legend.find((m)=>m.label===d.dataset.mode).rating) && svg.querySelector('.radar-shape').getAttribute('points').trim().split(' ').length===11 && !sec.querySelector('.battle-mode-grid') && sec.querySelectorAll('.battle-combo').length>=1 && sec.querySelectorAll('.battle-partners a').length>=1 && sec.querySelectorAll('.battle-tip-list li').length>=3 && sec.querySelectorAll('.battle-skill-row').length===document.querySelectorAll('.skill-card').length && verdict.includes('技能画像') && !verdict.includes('经典定位') && !!document.querySelector('.battle-index-row'), modeCount:legend.length, dots:dots.length, combos:sec.querySelectorAll('.battle-combo').length, partners:sec.querySelectorAll('.battle-partners a').length, tips:sec.querySelectorAll('.battle-tip-list li').length, skillRows:sec.querySelectorAll('.battle-skill-row').length}; })()`);
  check(evalAudit.ok, '每位武将的“武将评价及技巧”用 11 轴雷达图展示 11 项模式适配（新增单骑无双先手/后手、山河图），并含优势/注意、配合搭档、用牌技巧与逐技能技巧（无定位时标明技能画像）', JSON.stringify(evalAudit));
  await jumpTo('.battle-radar-wrap', 125); await sleep(220); await shot('desktop-battle-radar-11.png');
  const detailOrder = await evaluate(`(() => { const s=document.querySelector('#skillsSection'), e=document.querySelector('#battleEval'), h=document.querySelector('#heritageNotes'); if(!s||!e) return false; return !!(s.compareDocumentPosition(e)&Node.DOCUMENT_POSITION_FOLLOWING) && s.querySelectorAll('.skill-card').length>=2 && (!h || !!(e.compareDocumentPosition(h)&Node.DOCUMENT_POSITION_FOLLOWING)); })()`);
  check(detailOrder, '详情页先展示“技能原文与我的理解”，再展示“武将评价及技巧”，文史坐标在其后');
  check((await readStudy()).viewedGenerals.includes('g711'), '浏览新武将计入已读武将');
  await evaluate('Array.from(document.querySelectorAll(".mechanic-box")).find(d => d.textContent.includes("入魔"))?.querySelector("summary")?.click()');
  await sleep(150);
  check(await evaluate('!!document.querySelector(".mechanic-box[open]") && document.querySelector(".mechanic-box[open] dd").textContent.includes("入魔")'), '机制词典可展开并解释“入魔”');
  // 加载皮肤懒图、检查大图查看器与键盘切换
  await jumpTo('#skinsSection', 88);
  await sleep(300);
  await waitImages('.skin-card img');
  await shot('desktop-skins-viewport.png');
  await click('.skin-card');
  await waitFor('!!document.querySelector(".lightbox-card")', 3000, '皮肤大图打开');
  check((await evaluate('document.querySelector(".lightbox-stage img").getAttribute("src")')).endsWith('g711.webp'), '大图首张是经典原画');
  await click('[data-action="skin-next"]');
  await waitFor('document.querySelector(".lightbox-foot h3").textContent.includes("秉钧持衡")', 3000, '切到下一张皮肤');
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'ArrowLeft', code: 'ArrowLeft', windowsVirtualKeyCode: 37 });
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'ArrowLeft', code: 'ArrowLeft', windowsVirtualKeyCode: 37 });
  await sleep(180);
  check((await evaluate('document.querySelector(".lightbox-foot h3").textContent')).includes('经典原画'), '方向键可切回上一张原画');
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await sleep(180);
  check(!(await evaluate('!!document.querySelector(".lightbox-card")')), 'Esc 关闭皮肤大图');
  // 总体心得 + 技能理解
  const generalNoteText = '我的连招：先观察权御，再决定是否入魔。\n第二行：没有把握时别急着送牌。';
  await setInput('#generalNote', generalNoteText);
  check((await readStudy()).notes['g:g711'] === generalNoteText, '总体心得自动写入 localStorage');
  check((await evaluate('document.querySelector("#generalNoteCount").textContent')) === String(generalNoteText.length), '总体心得字数即时更新');
  const skillNoteText = '我的理解：权御先看全场选什么，再决定自己的效果与入魔时机。';
  await setInput('textarea[data-note-skill="g711"][data-skill-index="0"]', skillNoteText);
  check((await readStudy()).notes['s:g711::权御'] === skillNoteText, '单个技能的理解单独保存');
  check((await evaluate('document.querySelector("#noteSaveStatus").textContent')).includes('已保存') || (await evaluate('document.querySelector("#noteSaveStatus").textContent')).includes('自动保存'), '保存状态提示正常');
  check((await evaluate('document.querySelector("[data-note-count]").textContent')) === '2', '侧栏即时更新已记录 2 条个人笔记');
  check(await evaluate('!!document.querySelector(".skill-index-mark em")'), '输入技能笔记后“有笔记”标记即时出现');
  await evaluate('window.scrollTo(0, 0)');
  await sleep(250);
  await shot('desktop-general-detail.png', { full: true });
  await click('[data-action="toggle-mastered-general"]');
  check((await readStudy()).masteredGenerals.includes('g711'), '已掌握写入 localStorage');
  await go('#/general/g587', '.general-hero');
  await waitFor('document.querySelector(".general-hero h1").textContent === "界徐盛"', 4000, '进入界徐盛详情检查突破对照');
  const btInline = await evaluate(`(() => { const sec=document.querySelector('.bt-inline'); const det=sec?.querySelector('.bt-inline-details'); if(det && !det.open) det.querySelector('summary').click(); const mod=sec?.querySelector('.bt-skill.is-modified[data-bt-skill="破军"]'); return {exists:!!sec, heading:sec?.querySelector('h2')?.textContent||'', other:sec?.querySelector('a[href="#/general/g158"]')?.textContent||'', names:[...(sec?.querySelectorAll('.bt-summary .bt-name')||[])].map((x)=>x.textContent), category:sec?.querySelector('.bt-category')?.textContent||'', open:!!det?.open, modified:!!mod, ins:[...(mod?.querySelectorAll('ins')||[])].map((x)=>x.textContent).join(''), attr:mod?.querySelector('.bt-attr-change')?.textContent||'', openTool:sec?.querySelector('[data-action="open-breakthrough-tool"]')?.dataset.pair||''}; })()`);
  check(btInline.exists && btInline.heading.includes('标准版：徐盛') && btInline.other.includes('徐盛') && btInline.names.join('|') === '徐盛|界徐盛' && btInline.category === '原技能突破' && btInline.open && btInline.modified && btInline.ins.includes('你使用的【杀】对手牌区与装备区内牌数皆小于等于你的角色造成的伤害+1') && btInline.attr.includes('主动技 → 触发技') && btInline.openTool === 'g158|g587', '武将档案内嵌界限突破对照：界徐盛详情链接标准版徐盛，可展开破军逐字差异、类型变化，并有“工具中打开完整对照”按钮', JSON.stringify(btInline));
  const acqXusheng = await evaluate(`(() => { const p=document.querySelector('.general-detail .acq-panel'); const offers=[...(p?.querySelectorAll('.acq-offer')||[])].map((x)=>x.childNodes[0].textContent.trim()); return {exists:!!p, offers, live:p?.querySelectorAll('.acq-offer.is-live').length||0, text:p?.textContent||'', source:p?.querySelector('.acq-source')?.getAttribute('href')||'', calc:!!p?.querySelector('[data-action="open-cost-calculator"]'), missing:p?.classList.contains('acq-missing')||false}; })()`);
  check(acqXusheng.exists && acqXusheng.offers.join('|') === '开启1000个元旦武将礼盒获得|20传世玉玺兑换|祈愿台概率获得' && acqXusheng.live === 1 && acqXusheng.text.includes('抓取 2027-01-01') && acqXusheng.text.includes('页面更新 2026-12-03') && acqXusheng.text.includes('当期活动价') && acqXusheng.text.includes('三国杀OL官网') && !acqXusheng.text.includes('100同心结兑换') && acqXusheng.source.includes('wiki.biligame.com') && acqXusheng.calc && !acqXusheng.missing, '界徐盛获取途径切换到2027元旦当期层：1000元旦礼盒/20传世玉玺（带当期标）/祈愿台，100同心结已随旧活动下线，页面不残留', JSON.stringify(acqXusheng));
  await jumpTo('.general-detail .acq-panel', 155); await sleep(220); await shot('desktop-acquisition-current.png');

  // v6.15：元旦新武将族诸葛果、谋孟获、界辛宪英的档案、技能与当期获取途径。
  await go('#/general/g772', '.general-hero');
  await waitFor('document.querySelector(".general-hero h1").textContent === "族诸葛果"', 4000, '进入族诸葛果详情');
  const acqZhu = await evaluate(`(() => { const p=document.querySelector('.general-detail .acq-panel'); return {title:document.querySelector('.general-hero h1')?.textContent||'', skills:[...document.querySelectorAll('#skillsSection .skill-card h3')].map((x)=>x.textContent), offers:[...(p?.querySelectorAll('.acq-offer')||[])].map((x)=>x.childNodes[0].textContent.trim()), live:p?.querySelectorAll('.acq-offer.is-live').length||0, text:p?.textContent||'', source:p?.querySelector('.acq-source')?.getAttribute('href')||'', missing:p?.classList.contains('acq-missing')||false}; })()`);
  check(acqZhu.title === '族诸葛果' && acqZhu.skills.join('|') === '扶摇|纷势' && acqZhu.offers.join('|') === '350如意结兑换|70传世玉玺兑换|元旦祈福：累计抽取600次可领宝箱，随机开出（非必得）' && acqZhu.live === 3 && acqZhu.text.includes('当期官方公告补充') && acqZhu.text.includes('三国杀OL官网') && acqZhu.text.includes('元旦祈福') && acqZhu.source === '' && !acqZhu.missing, 'v6.15新武将族诸葛果详情：技能扶摇/纷势；当期获取350如意结、70传世玉玺、元旦祈福随机宝箱（明确非必得）三路，公告补充无缺失', JSON.stringify(acqZhu));
  await shot('desktop-general-newyear.png');
  await go('#/general/g781', '.general-hero');
  await waitFor('document.querySelector(".general-hero h1").textContent === "谋孟获"', 4000, '进入谋孟获详情');
  const acqMeng = await evaluate(`(() => { const p=document.querySelector('.general-detail .acq-panel'); return {title:document.querySelector('.general-hero h1')?.textContent||'', skills:[...document.querySelectorAll('#skillsSection .skill-card h3')].map((x)=>x.textContent), offers:[...(p?.querySelectorAll('.acq-offer')||[])].map((x)=>x.childNodes[0].textContent.trim()), live:p?.querySelectorAll('.acq-offer.is-live').length||0, text:p?.textContent||'', hidden:p?.querySelectorAll('.acq-offer:not(.is-live)').length||0, missing:p?.classList.contains('acq-missing')||false}; })()`);
  check(acqMeng.title === '谋孟获' && acqMeng.skills.join('|') === '击虚|再砺' && acqMeng.offers.join('|') === '200如意结兑换|40传世玉玺兑换|元旦祈福：累计抽取600次可领宝箱，随机开出（非必得）' && acqMeng.live === 3 && acqMeng.hidden === 0 && acqMeng.text.includes('当期官方公告补充') && acqMeng.text.includes('元旦祈福') && !acqMeng.missing, 'v6.15新武将谋孟获详情：技能击虚/再砺；当期获取200如意结、40传世玉玺、元旦祈福随机宝箱（非必得）三路，不再显示缺页', JSON.stringify(acqMeng));
  await go('#/general/g747', '.general-hero');
  await waitFor('document.querySelector(".general-hero h1").textContent === "界辛宪英"', 4000, '进入界辛宪英详情');
  const acqXin = await evaluate(`(() => { const p=document.querySelector('.general-detail .acq-panel'); return {title:document.querySelector('.general-hero h1')?.textContent||'', skills:[...document.querySelectorAll('#skillsSection .skill-card h3')].map((x)=>x.textContent), offers:[...(p?.querySelectorAll('.acq-offer')||[])].map((x)=>x.childNodes[0].textContent.trim()), live:p?.querySelectorAll('.acq-offer.is-live').length||0, text:p?.textContent||'', hidden:p?.querySelectorAll('.acq-offer:not(.is-live)').length||0, source:p?.querySelector('.acq-source')?.getAttribute('href')||'', missing:p?.classList.contains('acq-missing')||false}; })()`);
  check(acqXin.title === '界辛宪英' && acqXin.skills.join('|') === '才识|忠鉴' && acqXin.offers.join('|') === '15传世玉玺兑换|寻宝阁抽取（本期大奖；概率/保底见当期公示）' && acqXin.live === 2 && acqXin.hidden === 0 && acqXin.text.includes('BWIKI 原记录：即将上线（测试中）') && acqXin.text.includes('当期官方公告补充') && acqXin.source.includes('wiki.biligame.com') && !acqXin.missing, 'v6.15新武将界辛宪英详情：技能才识/忠鉴；当期获取15传世玉玺、寻宝阁抽取（注明概率/保底见公示），旧的“即将上线（测试中）”只留BWIKI原记录不冒充当期', JSON.stringify(acqXin));
  await go('#/general/g767', '.general-hero');
  await waitFor('document.querySelector(".general-hero h1").textContent === "界曹休"', 4000, '进入界曹休详情检查获取途径');
  const acqCaoxiu = await evaluate(`(() => { const p=document.querySelector('.general-detail .acq-panel'); return {offers:[...(p?.querySelectorAll('.acq-offer')||[])].map((x)=>x.childNodes[0].textContent.trim()), live:p?.querySelectorAll('.acq-offer.is-live').length||0, text:p?.textContent||'', field:p?.querySelector('.acq-updated')?.textContent||''}; })()`);
  check(acqCaoxiu.offers.join('|') === '16800元宝|8传世玉玺兑换' && acqCaoxiu.live === 1 && acqCaoxiu.text.includes('当期活动价') && acqCaoxiu.text.includes('页面更新 2026-12-20') && acqCaoxiu.field.includes('抓取 2027-01-01'), '界曹休详情显示对应获取途径：16800元宝 / 8传世玉玺兑换（当期价带“当期”标），来自 BWIKI 2026-12-20 页面、2027-01-01 抓取', JSON.stringify(acqCaoxiu));
  const acqCoverage = await evaluate('({with:window.SGS_DATA.acquisitions.meta.withAcquisition,total:window.SGS_DATA.acquisitions.meta.totalGenerals,missing:window.SGS_DATA.acquisitions.meta.missing.map((m)=>m.name),fallback:window.SGS_DATA.acquisitions.meta.fallbackGuozhanCount,currentOffers:window.SGS_DATA.acquisitions.current.offerCount,currentGenerals:window.SGS_DATA.acquisitions.current.generalsWithOffers})');
  check(acqCoverage.with === 615 && acqCoverage.total === 616 && acqCoverage.missing.length === 1 && acqCoverage.missing[0] === '李典' && acqCoverage.fallback === 15 && acqCoverage.currentOffers === 84 && acqCoverage.currentGenerals === 76, '获取途径最终覆盖615/616（15位国战回退，2位新武将用当期官方公告补充；仅李典无独立数据不猜测）；当期活动层76位/84条（如意结+玉玺+新武将活动途径）', JSON.stringify(acqCoverage));
  const acqAudit = await evaluate(`(() => { const a=window.SGS_DATA.acquisitions; const row=(id)=>a.generals[id]; const texts=(id)=>(row(id).currentOffers||[]).map((o)=>o.text); return {wiki:row('g772').raw===''&&!!row('g772').overlayOnly&&!!row('g781').overlayOnly,g772:texts('g772'),g781:texts('g781'),g747:[row('g747').raw,!!row('g747').hideWikiRaw,...texts('g747')],g587:texts('g587'),badTypo:Object.values(a.generals).filter((r)=>r.raw.includes('如意节')).length}; })()`);
  check(acqAudit.wiki && acqAudit.g772.join('|')==='350如意结兑换|70传世玉玺兑换|元旦祈福：累计抽取600次可领宝箱，随机开出（非必得）' && acqAudit.g781.join('|')==='200如意结兑换|40传世玉玺兑换|元旦祈福：累计抽取600次可领宝箱，随机开出（非必得）' && acqAudit.g747.join('|')==='即将上线（测试中）|true|15传世玉玺兑换|寻宝阁抽取（本期大奖；概率/保底见当期公示）' && acqAudit.g587.join('|')==='20传世玉玺兑换' && acqAudit.badTypo===0, '获取途径数据自检：族诸葛果/谋孟获为公告补充并在当期层，界辛宪英隐藏过期的BWIKI测试占位；旧界徐盛100同心结随旧活动下线只保留20玉玺，如意节错字0', JSON.stringify(acqAudit));
  await click('.acq-panel [data-action="open-cost-calculator"]');
  await waitFor(`location.hash==='#/tools' && !!document.querySelector('#costCalculator')`, 6000, '从获取途径面板打开道具价格计算器');
  check(await evaluate(`location.hash==='#/tools' && !!document.querySelector('#costCalculator') && !!document.querySelector('#planResults')`), '武将获取途径面板的“去道具价格计算器折算”可跨模块进入工具页计算器');
  await go('#/general/g158', '.general-hero');
  await waitFor('document.querySelector(".general-hero h1").textContent === "徐盛"', 4000, '进入标准版徐盛详情检查反向对照');
  const btInlineBase = await evaluate(`(() => { const sec=document.querySelector('.bt-inline'); return {heading:sec?.querySelector('h2')?.textContent||'', other:sec?.querySelector('a[href="#/general/g587"]')?.textContent||'', names:[...(sec?.querySelectorAll('.bt-summary .bt-name')||[])].map((x)=>x.textContent), hasOther:document.querySelectorAll('.bt-inline').length===1}; })()`);
  check(btInlineBase.heading.includes('界限突破：界徐盛') && btInlineBase.other.includes('界徐盛') && btInlineBase.names.join('|') === '徐盛|界徐盛' && btInlineBase.hasOther, '标准版徐盛详情反向链接界限突破界徐盛，并展示同一组突破要点', JSON.stringify(btInlineBase));
  await click('.bt-inline [data-action="open-breakthrough-tool"]');
  await waitFor(`location.hash==='#/tools' && !!document.querySelector('#breakthroughTool') && document.querySelector('#breakthroughCompare')?.dataset.pair==='g158|g587'`, 6000, '武将档案打开完整突破对照工具');
  check(await evaluate(`location.hash==='#/tools' && !!document.querySelector('#breakthroughTool') && document.querySelector('#breakthroughCompare')?.dataset.pair==='g158|g587'`), '点武将档案的“在工具中打开完整对照”：跨模块进入工具页界限突破对比并选中徐盛↔界徐盛');
  // 社区元数据与外部直达：族荀彧的称号 / 经典定位 / 阵亡台词；晋司马懿的晋势力映射。
  await go('#/general/g712', '.general-hero');
  await waitFor('document.querySelector(".general-hero h1").textContent === "族荀彧"', 4000, '进入族荀彧详情');
  check((await evaluate('document.querySelector(".gh-honor")?.textContent || ""')).includes('宏汉公衡'), '详情展示 BWIKI 称号“宏汉公衡”');
  check((await evaluate('document.querySelector(".gh-roles")?.textContent || ""')).includes('卖血'), '详情展示 BWIKI 经典定位（含“卖血”）');
  check((await evaluate('document.querySelector(".gh-quote")?.textContent || ""')).includes('生无救时'), '详情展示清洗后的经典阵亡台词');
  check(await evaluate('!!document.querySelector(".external-links a[href*=\\"wiki.biligame.com\\"]") && document.querySelectorAll(".external-links a").length === 1 && !document.querySelector(".external-links a[href*=\\"olwiki\\"]")'), '内置武将详情仅保留实际采用的 BWIKI 直达链接，未采用的 OLWIKI 链接已移除');
  await shot('desktop-general-g712.png');
  await go('#/general/g7003', '.general-hero');
  await waitFor('document.querySelector(".general-hero h1").textContent === "晋司马懿"', 4000, '进入晋司马懿详情');
  check((await evaluate('document.querySelector(".gh-faction").textContent')).includes('晋') && (await evaluate('document.querySelectorAll(".skill-card").length')) === 4, '晋势力版本正确映射（晋司马懿 · 4 个技能）');
  check((await evaluate('document.querySelector(".gh-honor")?.textContent || ""')).includes('通权达变'), '晋司马懿展示称号“通权达变”');
  await shot('desktop-general-jin.png');
  // v5.1：技能原文中的运行时占位符修复 + “技能里提到的技能”引用解释。
  await go('#/general/g422', '.general-hero');
  await waitFor('document.querySelector(".general-hero h1").textContent === "唐咨"', 4000, '进入唐咨详情检查技能引用');
  check(await evaluate('document.querySelectorAll(".skill-card").length === 1 && document.querySelector(".skill-refs")?.closest(".skill-card") === document.querySelector(".skill-card") && document.querySelectorAll(".skill-ref-item").length === 1'), '唐咨·兴棹下出现独立的技能引用解释区');
  check((await evaluate('document.querySelector(".skill-refs").textContent')).includes('技能中提到的技能') && (await evaluate('document.querySelector(".skill-refs").textContent')).includes('恂恂') && (await evaluate('document.querySelector(".skill-refs").textContent')).includes('观看牌堆顶的四张牌') && (await evaluate('document.querySelector(".skill-refs").textContent')).includes('李典'), '兴棹引用的“恂恂”附有官方原文解释并归属到旧将李典');
  check((await evaluate('window.SGS_DATA.generals.reduce((n,g)=>n+g.skills.reduce((k,s)=>k+(s.references||[]).length,0),0)')) === 199 && (await evaluate('window.SGS_DATA.generals.reduce((n,g)=>n+g.skills.filter(s=>(s.references||[]).length>0).length,0)')) === 137, '技能引用共 199 条、覆盖 137 个技能（来自官方 href/m、引号技能名与同将正文补充）');
  await shot('desktop-general-skill-ref.png');
  await go('#/general/g769', '.general-hero');
  await waitFor('document.querySelector(".general-hero h1").textContent === "谢灵毓"', 4000, '进入谢灵毓详情检查元嫡原文');
  check((await evaluate('document.querySelector(".skill-rule").textContent')).includes('当每回合首次有杀、闪、桃为一组的牌名均进入过弃牌堆后') && !(await evaluate('document.body.textContent.includes("{0}")')), '谢灵毓·元嫡的 {0} 已修复为“杀、闪、桃”，正文无占位符残留');
  await go('#/general/g646', '.general-hero');
  await waitFor('document.querySelector(".general-hero h1").textContent === "谋袁术"', 4000, '进入谋袁术详情检查矜名原文');
  check((await evaluate('document.querySelector(".skill-rule").textContent')).includes('1.回复过1点体力；2.弃置过两张牌；3.使用过三种类别的牌；4.造成过4点伤害') && (await evaluate('document.querySelector(".skill-refs").textContent')).includes('矜名') && (await evaluate('document.querySelector(".skill-refs").textContent')).includes('同将技能'), '谋袁术·矜名的条件列表已补全，枭噬引用的“矜名”也给出修复后的同将解释');
  await go('#/general/g653', '.general-hero');
  await waitFor('document.querySelector(".general-hero h1").textContent === "薛灵芸"', 4000, '进入薛灵芸详情检查思泣原文');
  check((await evaluate('document.querySelector(".skill-rule").textContent')).includes('至多3张连续的红色牌') && (await evaluate('document.querySelector(".skill-rule").textContent')).includes('【无中生有】'), '薛灵芸·思泣的 {0} 已修复为“至多3张连续的红色牌”');
  await go('#/general/g622', '.general-hero');
  await waitFor('document.querySelector(".general-hero h1").textContent === "谋黄月英"', 4000, '进入谋黄月英详情检查理贤原文');
  check((await evaluate('document.querySelector(".skill-rule").textContent')).includes('当你受到伤害后，你可将一张牌当【无中生有】使用。') && !(await evaluate('document.body.textContent.includes("{0}")')) && !(await evaluate('document.body.textContent.includes("{1}")')) && (await evaluate('document.querySelector(".skill-refs").textContent')).includes('理贤'), '谋黄月英·理贤的 {0}/{1} 已清除，并才下的“理贤”解释同步为修复后文本');
  await go('#/general/g495', '.general-hero');
  await waitFor('document.querySelector(".general-hero h1").textContent === "陈登"', 4000, '进入陈登详情检查同将技能引用');
  check((await evaluate('document.querySelector(".skill-refs").textContent')).includes('丰积') && (await evaluate('document.querySelector(".skill-refs").textContent')).includes('同将技能') && (await evaluate('document.querySelector(".skill-refs").textContent')).includes('摸牌阶段摸牌数'), '陈登·旋回未加引号提到的同将“丰积”也补上了解释');
  const cleanupAudit = await evaluate(`(() => { const all=window.SGS_DATA.generals; const get=(gid,n)=>{const g=all.find(x=>x.id===gid);return g.skills.find(s=>s.name===n)}; return { liu:get('g507','鬻爵').rule.includes('获得“执笏”。'), mo:get('g742','天启').rule.includes('获得“震寰”。'), guo:get('g662','内训').rule.includes('以“椒遇”声明'), zuo:get('g354','诏颂').rule.includes('锦囊牌（“诔”）'), sun:get('g774','玄白').rule.includes('武器—荡魔；防具—济惠；宝物—霞举。'), brackets:get('g648','保京').rule.includes('（最多减为1）') && get('g756','镇军').rule.includes('至少为1）') && get('g755','泽光').rule.includes('全部重铸）'), noAscii:all.every(g=>g.skills.every(s=>!s.rule.includes('"')&&!s.rule.includes('{')&&!s.rule.includes('<font'))), refsClean:all.every(g=>g.skills.every(s=>(s.references||[]).every(r=>!r.rule.includes('{')&&!r.rule.includes('<font')))) }; })()`);
  check(Object.values(cleanupAudit).every(Boolean), 'v5.2 排版自审：补回丢失引号、统一中英文引号与括号、清理空格并覆盖引用解释', JSON.stringify(cleanupAudit));
  // v5.3：技能被修改后的描述（官方 ap/aq/ar + 余威/纳降派生）。
  const variantAudit = await evaluate(`(() => { const all=window.SGS_DATA.generals; const get=(gid,n)=>{const g=all.find(x=>x.id===gid);return g.skills.find(s=>s.name===n)}; const vs=all.flatMap(g=>g.skills.flatMap(s=>s.variants||[])); return {count:vs.length, skills:all.reduce((n,g)=>n+g.skills.filter(s=>(s.variants||[]).length).length,0), fields:vs.every(v=>v.key&&v.label&&v.condition&&v.sourceId&&v.sourceName&&v.rule&&!v.rule.includes('<font')&&!v.rule.includes('{')), jiyu:get('g742','济宇').variants[0].rule.includes('防止此伤害，进行一次【闪电】判定。'), jizhao:get('g726','矫诏').variants.length===2, bixin:get('g516','笔心').variants.length===3, shiyuan:get('g487','诗怨').variants[0].rule.startsWith('每回合每项限两次'), caiwang:get('g7011','才望').variants[0].rule.includes('你可以获得其一张牌'), modifies:get('g742','天启').references.some(r=>r.name==='震寰'&&r.modifies?.some(m=>m.name==='济宇')) }; })()`);
  check(variantAudit.count === 20 && variantAudit.skills === 15 && variantAudit.fields && variantAudit.jiyu && variantAudit.jizhao && variantAudit.bixin && variantAudit.shiyuan && variantAudit.caiwang && variantAudit.modifies, '技能修改后描述共 20 条 / 覆盖 15 个技能：济宇、矫诏、笔心、诗怨、才望、困奋、兴学、旧矫诏等均有修改后文本', JSON.stringify(variantAudit));
  await go('#/general/g742', '.general-hero');
  await waitFor('document.querySelector(".general-hero h1").textContent === "魔张角"', 4000, '进入魔张角详情检查修改后描述');
  check(await evaluate('document.querySelectorAll(".skill-variants .skill-variant").length === 1 && document.querySelector(".skill-variants").textContent.includes("技能修改后的描述") && document.querySelector(".skill-variants").textContent.includes("震寰 · 修改后") && document.querySelector(".skill-variants").textContent.includes("防止此伤害，进行一次【闪电】判定。") && document.querySelector(".skill-ref-link")?.dataset.scrollTarget === "skill-variant-7178-1"'), '魔张角·济宇在原文下展示“震寰修改后”的实际描述，震寰引用可跳到该版本');
  await shot('desktop-general-skill-variants.png');
  const tianqiAudit = await evaluate(`(() => { const items=[...document.querySelectorAll('.skill-grants .skill-grant-item')]; const text=items.map(x=>x.textContent).join(' '); const checks={ count:items.length===5, title:document.querySelector('.skill-grants').textContent.includes('属性伤害牌对应的技能'), fireSlash:text.includes('火【杀】')&&text.includes('疠火')&&text.includes('你使用的非火【杀】可以改为火【杀】使用'), thunderSlash:text.includes('雷【杀】')&&text.includes('佐练'), fireAttack:text.includes('【火攻】')&&text.includes('火计'), lightning:text.includes('【闪电】')&&text.includes('雷击'), iceSlash:text.includes('冰【杀】')&&text.includes('清冷')&&text.includes('每名角色的结束阶段'), source:!!document.querySelector('.skill-grants a[href*="news.17173.com"]'), owner:document.querySelector('.skill-grant-owner')?.getAttribute('href')?.includes('/general/') }; return {...checks, text:text.slice(0,500)}; })()`);
  check(Object.entries(tianqiAudit).every(([k,v]) => k === 'text' || v), '魔张角·天启列出火/雷/冰杀、火攻、闪电与 5 个对应技能的详细原文和归属武将', JSON.stringify(tianqiAudit));
  await go('#/general/g516', '.general-hero');
  await waitFor('document.querySelector(".general-hero h1").textContent === "张芝"', 4000, '进入张芝详情检查三次修改后描述');
  check(await evaluate('document.querySelectorAll(".skill-variants .skill-variant").length === 3 && document.querySelector(".skill-variants").textContent.includes("洗墨 · 第 3 次修改后") && document.querySelectorAll(".skill-variant")[2].textContent.includes("每种类型限3次") && document.querySelectorAll(".skill-variant")[2].textContent.includes("并摸1张牌")'), '张芝·笔心按洗墨顺序列出三个修改后版本，第三次显示数字交换后的描述');
  await go('#/general/g757', '.general-hero');
  await waitFor('document.querySelector(".general-hero h1").textContent === "许劭"', 4000, '进入许劭详情检查评鉴技能池');
  check(await evaluate('document.querySelectorAll(".skill-grants").length === 2 && document.querySelectorAll(".skill-grant-item").length === 124 && document.querySelectorAll("details.skill-grant-group").length === 2 && [...document.querySelectorAll("details.skill-grant-group")].every((d) => !d.open) && document.querySelector(".skill-grants").textContent.includes("“评鉴”技能池") && document.querySelector(".skill-grants").textContent.includes("制衡") && document.querySelector(".skill-grants").textContent.includes("散谣") && document.querySelector(".skill-grants").textContent.includes("据守") && document.querySelector(".skill-grants").textContent.includes("反馈")'), '许劭·世论与濯名共享可展开的 62 个“评鉴”技能池，列出名单、触发时机与详细原文');
  check(await evaluate('window.SGS_DATA.generals.reduce((n,g)=>n+g.skills.reduce((k,s)=>k+(s.grantGroups||[]).reduce((a,x)=>a+x.items.length,0),0),0)') === 129 && (await evaluate('window.SGS_DATA.generals.reduce((n,g)=>n+g.skills.filter(s=>(s.grantGroups||[]).length>0).length,0)')) === 3, '未点名可获得技能共 129 项 / 覆盖 3 个技能（天启 5 + 世论与濯名各 62）');
  await go('#/generals', '.general-grid');
  await click('[data-action="set-general-scope"][data-value="note"]');
  await waitFor('document.querySelectorAll(".general-tile").length === 1 && document.querySelector(".gt-name").textContent === "魔孙权"', 4000, '有笔记范围只显示魔孙权');
  check(await evaluate('!!document.querySelector(".note-flag")'), '武将卡片显示笔记数量标记');
  await click('[data-action="set-general-scope"][data-value="mastered"]');
  await waitFor('document.querySelectorAll(".general-tile").length === 1', 4000, '已掌握范围显示 1 位');
  await click('[data-action="reset-general-filters"]');
  await waitFor('document.querySelectorAll(".general-tile").length === 24', 4000, '重置到全部');
  await setInput('#generalSearch', '我的连招');
  await waitFor('document.querySelectorAll(".general-tile").length === 1 && document.querySelector(".gt-name").textContent === "魔孙权"', 4000, '搜索自己的笔记能找到对应武将');
  await click('[data-action="clear-general-search"]');
  await waitFor('document.querySelectorAll(".general-tile").length === 24', 4000, '清空笔记搜索');

  console.log('[5/9] 武将工坊：JSON 导入、手动编辑、原画/皮肤上传、备份、删除 …');
  await click('[data-action="open-workshop"][data-mode="import"]');
  await waitFor('!!document.querySelector(".workshop-card")', 3000, '打开武将工坊');
  await shot('desktop-workshop-import.png');
  await click('[data-action="fill-import-template"]');
  await waitFor('document.querySelector("#importText").value.includes("试作·云间客")', 2000, '填入 JSON 示例模板');
  await click('[data-action="run-import"]');
  await waitFor('!document.querySelector(".workshop-card")', 5000, '导入完成关闭弹窗');
  let study = await readStudy();
  check(study.customGenerals.length === 1 && study.customGenerals[0].id === 'my-example-general', 'JSON 模板导入为 1 位自建武将');
  check(study.notes['g:my-example-general']?.includes('这是通过 JSON 导入的示例条目'), '模板里的 notes 成为总体心得');
  check((await evaluate('document.querySelector(".library-strip").textContent')).includes('我的自建 1') || (await evaluate('document.querySelector(".library-strip").textContent')).includes('1 位'), '列表概览更新自建数量');
  await go('#/general/my-example-general', '.general-hero');
  await waitFor('document.querySelector(".general-hero h1").textContent === "试作·云间客"', 4000, '打开导入的自建武将');
  check((await evaluate('document.querySelectorAll(".skill-card").length')) === 1 && (await evaluate('document.querySelector(".gh-art img").getAttribute("src")')).startsWith('data:image/svg+xml'), '自建武将显示技能与自动文字占位原画');
  check((await evaluate('document.querySelector("#generalNote").value')).includes('这是通过 JSON 导入的示例条目'), '导入时的心得显示在总体心得框');
  await click('[data-action="open-workshop"][data-mode="edit"]');
  await waitFor('!!document.querySelector("#manualGeneralForm") && document.querySelector("#manualName").value === "试作·云间客"', 3000, '编辑表单带出原数据');
  await shot('desktop-workshop-manual.png');
  await setInput('#manualName', '试作·云间客·改');
  await click('[data-action="add-skill-row"]');
  await waitFor('document.querySelectorAll("#skillRows .skill-edit-row").length === 2', 2000, '新增第二行技能');
  await evaluate(`(() => { const row=document.querySelectorAll('#skillRows .skill-edit-row')[1]; const put=(k,v)=>{ const el=row.querySelector('[data-skill-field="'+k+'"]'); el.value=v; el.dispatchEvent(new Event('input',{bubbles:true})); }; put('name','回风'); put('timing','出牌阶段限一次'); put('tags','过牌、转化'); put('rule','出牌阶段限一次，你可以弃置一张牌，然后摸一张牌。'); })()`);
  // 用 Canvas 生成一张测试原画并通过文件 input 触发压缩上传
  await evaluate(`(async () => { const c=document.createElement('canvas'); c.width=120; c.height=150; const x=c.getContext('2d'); x.fillStyle='#335a63'; x.fillRect(0,0,120,150); x.fillStyle='#ecd29a'; x.fillRect(30,26,60,60); x.fillStyle='#18231f'; x.fillRect(18,112,84,12); const blob=await new Promise(r=>c.toBlob(r,'image/png')); const dt=new DataTransfer(); dt.items.add(new File([blob],'云间客原画.png',{type:'image/png'})); const inp=document.getElementById('manualPortrait'); inp.files=dt.files; inp.dispatchEvent(new Event('change',{bubbles:true})); return true; })()`);
  await waitFor('(() => { const i=document.querySelector("#manualPortraitPreview"); return i && !i.hidden && i.src.startsWith("data:image/webp"); })()', 5000, '原画压缩预览');
  await evaluate(`(async () => { const c=document.createElement('canvas'); c.width=100; c.height=130; const x=c.getContext('2d'); x.fillStyle='#643c55'; x.fillRect(0,0,100,130); x.fillStyle='#f2d9a6'; x.fillRect(24,26,52,52); const blob=await new Promise(r=>c.toBlob(r,'image/png')); const dt=new DataTransfer(); dt.items.add(new File([blob],'听雨.png',{type:'image/png'})); const inp=document.getElementById('manualSkins'); inp.files=dt.files; inp.dispatchEvent(new Event('change',{bubbles:true})); return true; })()`);
  await waitFor('document.querySelectorAll("#manualSkinsPreview .draft-skin").length === 1', 5000, '皮肤草稿上传预览');
  check((await evaluate('document.querySelector("#manualSkinsPreview .draft-skin").textContent')).includes('听雨'), '皮肤名取用上传文件文件名');
  await evaluate('document.querySelector("#manualGeneralForm").requestSubmit()');
  await waitFor('!document.querySelector(".workshop-card") && document.querySelector(".general-hero h1")?.textContent === "试作·云间客·改"', 5000, '保存手动编辑');
  study = await readStudy();
  const custom = study.customGenerals[0];
  check(custom.name === '试作·云间客·改' && custom.skills.length === 2 && custom.skills[1].name === '回风', '手动编辑保存新名称与第二个技能');
  check(custom.art.startsWith('data:image/webp') && custom.skins.length === 1 && custom.skins[0].name === '听雨', '压缩后的原画与皮肤写入本地自建数据');
  check((await evaluate('document.querySelectorAll(".skill-card").length')) === 2 && (await evaluate('document.querySelectorAll(".skin-card").length')) === 2, '保存后详情立即显示 2 个技能 / 原画 + 皮肤');
  check((await evaluate('document.querySelector("#generalNote").value')).includes('这是通过 JSON 导入的示例条目'), '编辑技能后总体心得仍保留');
  // 刷新验证自建内容与图片留在本机
  await cdp.send('Page.reload', { ignoreCache: true });
  await sleep(350);
  await waitFor('!!document.querySelector(".general-hero h1") && document.querySelector(".general-hero h1").textContent === "试作·云间客·改"', 9000, '刷新后自建详情仍在');
  check((await evaluate('document.querySelectorAll(".skill-card").length')) === 2 && (await evaluate('document.querySelector(".gh-art img").getAttribute("src")')).startsWith('data:image/webp'), '刷新后自建技能与原画仍然保留');
  check((await evaluate('document.querySelector("#generalNote").value')).includes('这是通过 JSON 导入的示例条目'), '刷新后自建武将自己的心得仍在');
  // 导出备份与删除
  await go('#/generals', '.general-grid');
  await click('[data-action="open-workshop"][data-mode="import"]');
  await waitFor('!!document.querySelector(".workshop-card")', 3000, '再次打开工坊');
  await click('[data-action="download-backup"]');
  await sleep(200);
  check((await evaluate('document.querySelector("#toast").textContent')).includes('已导出备份'), '导出备份给出反馈');
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await sleep(180);
  check(!(await evaluate('!!document.querySelector(".workshop-card")')), 'Esc 关闭工坊');
  await go('#/general/my-example-general', '.general-hero');
  await evaluate('window.confirm = () => true');
  await click('[data-action="delete-custom-general"]');
  await waitFor('location.hash === "#/generals" && document.querySelector(".general-grid")', 5000, '删除自建武将后回到列表');
  study = await readStudy();
  check(study.customGenerals.length === 0 && !Object.keys(study.notes).some((k) => k.includes('my-example-general')), '删除自建武将同时清理它的笔记');
  check((await evaluate('document.querySelectorAll(".general-tile").length')) === 24, '删除后列表恢复 24 张首屏卡片');
  check((await evaluate('document.querySelector(".library-strip").textContent')).includes('我的自建 0') || (await evaluate('document.querySelector(".library-strip").textContent')).includes('0 位'), '概览条自建数量回到 0');
  // 空 customGenerals、只有 notes 的备份仍可只恢复笔记
  await click('[data-action="open-workshop"][data-mode="import"]');
  await waitFor('!!document.querySelector(".workshop-card")', 3000, '打开笔记备份导入');
  await setInput('#importText', JSON.stringify({ customGenerals: [], notes: { 'g:g712': '仅笔记恢复测试：族荀彧的定安要留意同名牌第二次使用。' } }));
  await click('[data-action="run-import"]');
  await waitFor('!document.querySelector(".workshop-card")', 5000, '仅笔记备份导入成功');
  study = await readStudy();
  check(study.customGenerals.length === 0 && study.notes['g:g712']?.includes('仅笔记恢复测试'), '空 customGenerals 的备份可以只合并 notes 到内置武将');

  console.log('[6/9] 自测演练：新武将题池、成绩、错题回看与持久化 …');
  await go('#/quiz', '.quiz-modes');
  check((await evaluate('document.querySelectorAll(".mode-card").length')) === 3, '自测起始页有三种模式');
  check((await evaluate('document.querySelector(".quiz-page .page-head p").textContent')).includes('26 道固定'), '自测页展示固定题与动态题说明');
  await shot('desktop-quiz-start.png', { full: true });
  await click('[data-action="start-quiz"][data-mode="mixed"]');
  await waitFor('!!document.querySelector(".quiz-card") && document.querySelectorAll(".quiz-option").length === 4', 5000, '综合演练第 1 题');
  await shot('desktop-quiz-question.png');
  for (let i = 0; i < 8; i += 1) {
    check((await evaluate('document.querySelectorAll(".quiz-option").length')) === 4, `第 ${i + 1} 题有 4 个选项`);
    await click('.quiz-option[data-choice="0"]');
    await waitFor('!!document.querySelector(".quiz-feedback") && !!document.querySelector("[data-action=\\"next-quiz\\"]")', 4000, `第 ${i + 1} 题反馈`);
    if (i === 0) await shot('desktop-quiz-feedback.png');
    await click('[data-action="next-quiz"]');
    if (i < 7) await waitFor('!!document.querySelector(".quiz-card") && !!document.querySelector(".quiz-option")', 4000, `进入第 ${i + 2} 题`);
    else await waitFor('!!document.querySelector(".result-hero")', 5000, '第 8 题后进入结果页');
  }
  await shot('desktop-quiz-results.png', { full: true });
  study = await readStudy();
  const ringText = await evaluate('document.querySelector(".result-ring-inner b").textContent');
  const ringScore = Number(ringText.match(/^\d+/)[0]);
  check(study.quizStats.mixed.sessions === 1 && study.quizStats.mixed.answered === 8 && study.quizStats.mixed.best === ringScore, '完成一轮写入统计、最佳成绩');
  check((await readStudy()).daily.quiz === true && study.quizStats.mixed.correct === ringScore, '综合自测完成今日任务');
  const wrongCards = await evaluate('document.querySelectorAll(".review-card").length');
  check(wrongCards === 8 - ringScore, '错题回看数量 = 8 − 得分', `${wrongCards} vs ${8 - ringScore}`);
  study = await readStudy();
  const storedMistakes = Object.values(study.mistakeBook || {});
  check(storedMistakes.length === wrongCards && storedMistakes.every((m) => m.wrongCount === 1 && m.id && Array.isArray(m.options) && Number.isInteger(m.answer)), '答错自动收入持久错题本，保存题目快照与错次', `${storedMistakes.length} vs ${wrongCards}`);
  await click('[data-action="leave-quiz"]');
  await waitFor('!!document.querySelector(".quiz-modes")', 4000, '返回自测模式选择');
  check(await evaluate('!!document.querySelector(".mistake-book-card") && document.querySelector(".mistake-book-main h2").textContent.includes(String(Object.keys(JSON.parse(localStorage.getItem("shalue.sgs.study.v1")).mistakeBook || {}).length)) || document.querySelector(".mistake-book-main h2").textContent.includes("错题本还是空的")'), '自测起始页显示持久错题本数量与说明');
  if (wrongCards > 0) {
    await click('[data-action="start-quiz"][data-mode="mistakes"]');
    await waitFor('!!document.querySelector(".quiz-card") && document.querySelector(".quiz-progress-label").textContent.includes("错题重练")', 4000, '从错题本进入错题重练');
    const firstMistake = await evaluate(`(() => { const st=JSON.parse(localStorage.getItem("shalue.sgs.study.v1")); const vals=Object.values(st.mistakeBook || {}).sort((a,b)=>(b.wrongCount||0)-(a.wrongCount||0)||String(a.lastWrongAt||"").localeCompare(String(b.lastWrongAt||""))); const r=vals[0]; return r ? { id:r.id, correct:r.options[r.answer], wrongCount:r.wrongCount } : null; })()`);
    const chosen = await evaluate(`(() => { const target=${JSON.stringify(firstMistake.correct)}.replace(/\\s+/g, " ").trim(); const opts=Array.from(document.querySelectorAll(".quiz-option")); const el=opts.find((o)=>o.querySelector(".quiz-option-text").textContent.replace(/\\s+/g, " ").trim()===target); if(!el)return false; el.click(); return true; })()`);
    check(chosen, '错题重练展示原题，并按保存的正确答案完成订正');
    await waitFor('!!document.querySelector(".quiz-feedback.is-correct") && !!document.querySelector(".qf-mistake.is-cleared")', 4000, '错题答对后提示从错题本移出');
    study = await readStudy();
    check(!study.mistakeBook[firstMistake.id] && study.mistakeCleared === 1 && (await evaluate('document.querySelector(".qf-mistake.is-cleared").textContent')).includes('已从错题本移出'), '重练答对即从错题本移出并累计已订正数');
    await click('[data-action="leave-quiz"]');
    await waitFor('!!document.querySelector(".quiz-modes")', 4000, '退出错题重练返回自测入口');
    check(Object.keys((await readStudy()).mistakeBook || {}).length === wrongCards - 1 && (await evaluate('document.querySelector(".mistake-book-main h2").textContent')).includes('待巩固'), '错题本剩余数量即时减少');
  }
  // v6.6：间隔复习调度——每答一题入队，答错今天到期，答对按 1/3/7/15/30/60 天进阶。
  const reviewAfterMixed = await readStudy();
  check(Object.keys(reviewAfterMixed.reviewBook || {}).length === 8 && Object.values(reviewAfterMixed.reviewBook || {}).every((r) => r.prompt && Array.isArray(r.options) && typeof r.due === 'string'), '一轮 8 题全部排入间隔复习，保存题目快照、当前阶段与到期日');
  const reviewDueBefore = Number(await evaluate(`(() => { const st=JSON.parse(localStorage.getItem("shalue.sgs.study.v1")); const d=new Date(); const today=d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0"); return Object.values(st.reviewBook||{}).filter((r)=>!r.due||r.due<=today).length; })()`));
  check(reviewDueBefore === Math.max(0, wrongCards - 1), '间隔复习到期数 = 原错题数减去刚订正的一题（错题今日到期，答对题次日到期）', JSON.stringify({ reviewDueBefore, wrongCards }));
  if (reviewDueBefore === 0) {
    await evaluate(`(() => { const k="shalue.sgs.study.v1"; const st=JSON.parse(localStorage.getItem(k)); const first=Object.values(st.reviewBook||{})[0]; if(first){ first.due="2000-01-01"; localStorage.setItem(k,JSON.stringify(st)); } return !!first; })()`);
    await cdp.send('Page.reload', { ignoreCache: true }); await sleep(350);
    await waitFor('document.readyState === "complete" && !!document.querySelector(".quiz-modes")', 9000, '强制到期后重载自测页');
  }
  check(await evaluate('!!document.querySelector(".spaced-review-card") && document.querySelector("#quizReview .spaced-review-meta").textContent.includes("已排期")'), '自测起始页展示间隔复习卡：到期数、已排期数、下一批日期与 1→60 天阶梯');
  await click('[data-action="start-quiz"][data-mode="review"]');
  await waitFor('!!document.querySelector(".quiz-card") && document.querySelector(".quiz-progress-label").textContent.includes("间隔复习")', 4000, '开始今日间隔复习');
  const reviewQuestion = await evaluate(`(() => { const st=JSON.parse(localStorage.getItem("shalue.sgs.study.v1")); const domText=document.querySelector(".quiz-prompt").textContent.replace(/\\s+/g,""); const rec=Object.values(st.reviewBook||{}).find((r)=>(r.prompt||"").replace(/\\s+/g,"")===domText); return rec ? {id:rec.id, correct:rec.options[rec.answer]} : null; })()`);
  check(!!reviewQuestion, '间隔复习展示的是到期题目，且能对 localStorage 中的题目快照还原当前题');
  if (reviewQuestion) {
    const reviewChoice = await evaluate(`(() => { const target=${JSON.stringify(reviewQuestion.correct)}.replace(/\\s+/g,""); const el=[...document.querySelectorAll(".quiz-option")].find((o)=>o.querySelector(".quiz-option-text").textContent.replace(/\\s+/g,"")===target); if(!el)return false; el.click(); return true; })()`);
    await waitFor('!!document.querySelector(".quiz-feedback.is-correct")', 4000, '间隔复习答对后反馈');
    study = await readStudy();
    const afterReview = study.reviewBook[reviewQuestion.id] || {};
    check(reviewChoice && afterReview.lastResult === 'correct' && afterReview.stage >= 1 && afterReview.interval >= 1 && afterReview.due > new Date().toLocaleDateString('sv-SE'), '间隔复习答对后阶段推进、间隔 ≥1 天，下次到期日推后', JSON.stringify(afterReview));
    await click('[data-action="leave-quiz"]');
    await waitFor('!!document.querySelector(".quiz-modes")', 4000, '退出间隔复习返回自测入口');
  }
  await click('[data-action="start-quiz"][data-mode="cards"]');
  await waitFor('!!document.querySelector(".quiz-card") && document.querySelector(".quiz-progress-label").textContent.includes("卡牌识记")', 4000, '卡牌识记模式');
  await click('.quiz-option[data-choice="0"]');
  await waitFor('!!document.querySelector(".quiz-feedback")', 3000, '卡牌题反馈');
  await click('[data-action="leave-quiz"]');
  await waitFor('!!document.querySelector(".quiz-modes")', 4000, '中途退出卡牌模式');
  study = await readStudy();
  check(study.quizStats.cards.answered === 1 && study.quizStats.cards.sessions === 0, '中途作答计入已答，不计完成轮数');
  await click('[data-action="start-quiz"][data-mode="skills"]');
  await waitFor('!!document.querySelector(".quiz-card") && document.querySelector(".q-domain").textContent.includes("武将技能")', 4000, '技能模式题目域');
  check(!(await evaluate('document.querySelector(".quiz-prompt").textContent.includes("以下哪个技能是主公技")')), '技能题池已切换为新武将库，而非旧的经典题');
  await click('[data-action="leave-quiz"]');
  await waitFor('!!document.querySelector(".quiz-modes")', 4000, '退出技能模式');

  console.log('[7/9] 刷新持久化、数据说明 …');
  await go('#/home', '.hero');
  await waitFor('!!document.querySelector(".hero")', 4000, '回到首页');
  check((await evaluate('document.querySelector(".tasks-head b").textContent')).includes('3 / 3'), '完成三项后首页今日任务显示 3 / 3');
  await cdp.send('Page.reload', { ignoreCache: true });
  await sleep(350);
  await waitFor('document.readyState === "complete" && !!document.querySelector(".hero")', 9000, '首页刷新');
  study = await readStudy();
  check(study.notes['g:g711'] === generalNoteText && study.notes['s:g711::权御'] === skillNoteText, '刷新后个人笔记仍在 localStorage');
  check(study.masteredGenerals.includes('g711') && study.quizStats.mixed.sessions === 1, '刷新后掌握状态与自测统计保留');
  check((await evaluate('document.querySelector(".study-card").textContent')).includes('我的研习册') && (await evaluate('document.querySelector(".tasks-head b").textContent')).includes('3 / 3'), '刷新后首页任务状态保留');
  await shot('desktop-home-progress.png', { full: true });
  await click('[data-action="open-about"]');
  await waitFor('!!document.querySelector(".modal-card")', 3000, '打开数据说明');
  const aboutText = await evaluate('document.querySelector(".modal-card").textContent');
  check(aboutText.includes('616') && aboutText.includes('经典旧将') && aboutText.includes('BWIKI') && aboutText.includes('update_library.py') && aboutText.includes('localStorage') && aboutText.includes('主题绘卷') && aboutText.includes('并非游戏内原版牌面') && aboutText.includes('裴秀'), '数据说明涵盖 616 位全量武将（含经典旧将）、更新工具、BWIKI、主题绘卷边界、裴秀与本地存储');
  await shot('desktop-about.png');
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await sleep(180);
  check(!(await evaluate('!!document.querySelector(".card[role=dialog]") || !!document.querySelector(".modal-card")')), 'Esc 关闭数据说明');

  console.log('[8/9] 裴秀十六州离线路线、机制词典与资料索引 …');
  await go('#/tools', '.px-tool');
  check((await evaluate('document.title')).includes('研习工具'), '工具页标题正确');
  check((await evaluate('document.querySelectorAll(".px-state-btn").length')) === 16 && (await evaluate('document.querySelectorAll(".px-board .px-cell").length')) === 25, '裴秀地图含 16 个州按钮与 5×5 棋盘');
  check((await evaluate('document.querySelector(".px-board-head").textContent')).includes('司州') && (await evaluate('document.querySelector(".px-board-head").textContent')).includes('第 13 格') && (await evaluate('document.querySelectorAll(".px-board .px-cell.is-active").length')) === 12, '默认司州地图有 12 个可行走格，起点为 13');
  await waitFor('document.querySelectorAll(".px-steps li").length === 5 && document.querySelector(".px-result .px-metrics").textContent.includes("4 / 4")', 6000, '司州默认最优路线');
  const pxMetrics = await evaluate('document.querySelector(".px-result .px-metrics").textContent');
  check(pxMetrics.includes('5') && pxMetrics.includes('2') && pxMetrics.includes('4 / 4'), '司州最优路线：5 步 / 2 张方片 / 收集 4 个内容格', pxMetrics);
  check((await evaluate('document.querySelectorAll(".px-skill-card").length')) === 4 && (await evaluate('document.querySelector(".px-city-results").textContent')).includes('闻喜'), '路线按顺序列出 4 个城市技能，包含“闻喜”');
  check((await evaluate('document.querySelectorAll(".px-cell-order").length')) === 4, '棋盘上为 4 个目标格标出收集顺序');
  const pxTone = await evaluate(`(() => { const empty = getComputedStyle(document.querySelector('.px-cell.is-empty')); const active = getComputedStyle(document.querySelector('.px-cell.is-active:not(.has-special)')); const special = getComputedStyle(document.querySelector('.px-cell.is-active.has-special')); const nums = empty.backgroundColor.match(/[\\d.]+/g) || []; return { emptyAlpha: nums.length >= 4 ? Number(nums[3]) : 1, activeBg: active.backgroundImage, specialBg: special.backgroundImage }; })()`);
  check(pxTone.emptyAlpha < 0.05 && pxTone.activeBg.includes('gradient') && pxTone.specialBg.includes('gradient') && pxTone.activeBg !== pxTone.specialBg, '棋盘层级：空白格更淡，通路格与内容格使用更深且不同的渐变', JSON.stringify(pxTone));
  const geoInfo = await evaluate(`(() => { const map = document.querySelector('.px-geo-map'); const r = map.getBoundingClientRect(); const list = document.querySelector('.px-geo-list'); return { pins: document.querySelectorAll('.px-geo-pin').length, items: document.querySelectorAll('.px-geo-item').length, provinces: document.querySelectorAll('.px-geo-provinces path').length, inset: document.querySelectorAll('.px-geo-inset path').length, insetLabel: document.querySelector('.px-geo-inset-label')?.textContent || '', ratio: r.width / r.height, width: r.width, viewport: innerWidth, cols: getComputedStyle(list).gridTemplateColumns.split(' ').filter(Boolean).length, compass: getComputedStyle(document.querySelector('.px-geo-compass')).display }; })()`);
  check(geoInfo.pins === 16 && geoInfo.items === 16 && geoInfo.provinces >= 30 && geoInfo.inset >= 10 && geoInfo.insetLabel.includes('南海诸岛'), 'v5 十六州方位图含 16 个点位、16 条说明、30+ 省级轮廓与南海诸岛插图', JSON.stringify(geoInfo));
  check(Math.abs(geoInfo.ratio - 900 / 642) < 0.04 && geoInfo.width > geoInfo.viewport * 0.55 && geoInfo.cols === 4 && geoInfo.compass !== 'none', '方位图为全宽正形比例收藏地图，四列说明布局并带罗盘', JSON.stringify(geoInfo));
  check((await evaluate('document.querySelector(".px-geo-item").textContent')).includes('司州') && (await evaluate('document.querySelector(".px-geo-item").textContent')).includes('洛阳') && (await evaluate('document.querySelector(".px-geo-pin.is-active")?.dataset.map')) === '1', '方位图首个高亮为司州 · 今河南洛阳一带');
  await jumpTo('#pxGeo', 86); await sleep(220); await shot('desktop-tools-geo.png');
  await click('.px-geo-pin[data-map="13"]');
  await waitFor('document.querySelector(".px-board-head b").textContent === "幽州" && document.querySelector(".px-geo-pin.is-active")?.dataset.map === "13"', 5000, '点击方位图幽州切换州地图');
  check((await evaluate('document.querySelector(".px-geo-item.is-active").textContent')).includes('北京'), '方位图列表同步高亮幽州与今北京参照城市');
  await click('[data-action="peixiu-state"][data-map="1"]');
  await waitFor('document.querySelector(".px-board-head b").textContent === "司州"', 5000, '切回司州继续内容格测试');
  await evaluate('window.scrollTo(0,0)'); await sleep(220);
  await shot('desktop-tools.png', { full: true }); await shot('desktop-tools-viewport.png');
  // 点击内容格 17：成为起点并取走该格
  await click('[data-action="peixiu-cell"][data-cell="17"]');
  await waitFor('document.querySelector(".px-board-head").textContent.includes("第 17 格") && document.querySelector(".px-result .px-metrics").textContent.includes("3 / 3")', 5000, '取走 17 格后重算路线');
  check(await evaluate('!!document.querySelector(".px-cell.is-start[data-cell=\\"17\\"]") && document.querySelector(".px-skill-card")?.textContent.includes("闻喜") !== true'), '点击内容格 17 同时设为起点并取走其内容与技能奖励');
  await click('[data-action="peixiu-reset"]');
  await waitFor('document.querySelector(".px-board-head").textContent.includes("第 13 格") && document.querySelector(".px-result .px-metrics").textContent.includes("4 / 4")', 5000, '重置地图恢复 13 格起点与 4 个内容');
  await click('[data-action="peixiu-state"][data-map="14"]');
  await waitFor('document.querySelector(".px-board-head b").textContent === "并州" && document.querySelector(".px-state-btn.is-active b").textContent === "并州"', 5000, '切换到并州地图');
  check((await evaluate('document.querySelectorAll(".px-board .px-cell.is-active").length')) > 5 && !(await evaluate('document.querySelector(".px-result").textContent.includes("undefined")')), '并州重新计算且结果不含 undefined');
  // 裴秀详情直达工具
  await go('#/general/g606', '.general-hero');
  await waitFor('document.querySelector(".general-hero h1").textContent === "裴秀"', 4000, '打开裴秀详情');
  check(await evaluate('!!document.querySelector(".gh-actions a[href=\\"#/tools\\"]")'), '裴秀详情页提供十六州路线工具直达按钮');
  await go('#/tools', '.px-tool');
  check((await evaluate('document.querySelectorAll(".glossary-card").length')) === 31, '离线机制词典展示 31 条');
  await setInput('#glossarySearch', '入魔');
  await waitFor('Array.from(document.querySelectorAll(".glossary-card")).some(c => c.textContent.includes("入魔")) && document.querySelectorAll(".glossary-card").length < 31', 3000, '机制词典搜索“入魔”');
  check((await evaluate('document.querySelector("#glossaryList").textContent')).includes('入魔'), '机制词典可按关键词过滤');
  await setInput('#glossarySearch', '');
  await waitFor('document.querySelectorAll(".glossary-card").length === 31', 3000, '清空机制词典搜索');
  await jumpTo('#glossary', 86); await sleep(220); await shot('desktop-tools-glossary.png');
  // 数值百科：16 条核心数值、武器表、武将数值分布
  check((await evaluate('document.querySelectorAll(".num-item").length')) === 16, '数值百科展示 16 条核心数值');
  check((await evaluate('document.querySelector("#knowledge").textContent')).includes('手牌上限') && (await evaluate('document.querySelector("#knowledge").textContent')).includes('= 当前体力值') && (await evaluate('document.querySelector("#knowledge").textContent')).includes('濒死求桃'), '数值百科覆盖手牌上限、濒死等核心数值');
  check((await evaluate('document.querySelectorAll(".weapon-table tbody tr").length')) === 5 && (await evaluate('document.querySelector(".weapon-table").textContent')).includes('诸葛连弩') && (await evaluate('document.querySelector(".weapon-table").textContent')).includes('麒麟弓'), '武器攻击范围表覆盖 1–5 并列出军争武器');
  check((await evaluate('document.querySelector(".gstat-top").textContent')).includes('616') && (await evaluate('document.querySelector(".gstat-top").textContent')).includes('319') && (await evaluate('document.querySelectorAll(".gstat-bar").length')) === 11, '当前武将库的体力 / 技能分布与皮肤覆盖实时统计');
  check((await evaluate('document.querySelectorAll(".concept-card").length')) === 49 && (await evaluate('document.querySelectorAll(".concept-groups .chip").length')) === 5, 'BWIKI 概念百科展示 49 条 / 4 类（含“全部”）');
  await jumpTo('#knowledge', 86); await sleep(220); await shot('desktop-tools-knowledge.png');
  await setInput('#conceptSearch', '议事');
  await waitFor('document.querySelectorAll(".concept-card").length === 1 && document.querySelector(".concept-card h4").textContent === "议事"', 3000, '概念百科搜索“议事”');
  check((await evaluate('document.querySelector(".concept-card").textContent')).includes('红色') && (await evaluate('document.querySelector(".concept-card").textContent')).includes('黑色'), '概念“议事”释义包含红黑意见比较');
  await setInput('#conceptSearch', '');
  await waitFor('document.querySelectorAll(".concept-card").length === 49', 3000, '清空概念百科搜索');
  await click('[data-action="set-concept-group"][data-value="国战专属术语"]');
  await waitFor('document.querySelectorAll(".concept-card").length === 8', 3000, '国战专属术语 8 条');
  check((await evaluate('document.querySelector("#conceptList").textContent')).includes('珠联璧合') || (await evaluate('document.querySelector("#conceptList").textContent')).includes('围攻'), '国战专属术语包含围攻 / 队列等概念');
  await jumpTo('#concepts', 86); await sleep(220); await shot('desktop-tools-concepts.png');
  await click('[data-action="set-concept-group"][data-value="all"]');
  await waitFor('document.querySelectorAll(".concept-card").length === 49', 3000, '概念百科回到全部分组');
  // 游戏模式规则：8 个标签页与关键现行规则
  await jumpTo('#modes', 86); await sleep(220); await shot('desktop-tools-modes.png');
  check((await evaluate('document.querySelectorAll(".mode-tab-btn").length')) === 8 && (await evaluate('document.querySelector("#modePanel h3").textContent')) === '军八 · 身份场', '模式规则速查含 8 个标签页，默认显示军八身份场');
  check((await evaluate('document.querySelector("#modePanel").textContent')).includes('忠臣 2') && (await evaluate('document.querySelector("#modePanel").textContent')).includes('反贼 4') && (await evaluate('document.querySelector("#modePanel").textContent')).includes('摸 3 张牌'), '军八身份场展示八人配置与击杀奖励');
  await click('[data-action="set-mode-tab"][data-mode="doudizhu"]');
  await waitFor('document.querySelector("#modePanel h3").textContent === "斗地主" && document.querySelector("#modePanel").textContent.includes("自动摸 1 张牌")', 4000, '斗地主现行规则面板');
  check((await evaluate('document.querySelector("#modePanel").textContent')).includes('跋扈') && (await evaluate('document.querySelector("#modePanel").textContent')).includes('飞扬') && (await evaluate('document.querySelector("#modePanel").textContent')).includes('体力上限 +1'), '斗地主面板含跋扈 / 飞扬 / 地主体力上限 +1');
  await click('[data-action="set-mode-tab"][data-mode="danqi"]');
  await waitFor('document.querySelector("#modePanel h3").textContent === "单骑无双" && document.querySelector("#modePanel").textContent.includes("虎符") && document.querySelector("#modePanel").textContent.includes("15 分钟")', 4000, '单骑无双规则面板');
  check((await evaluate('document.querySelector("#modePanel").textContent')).includes('竞价') && (await evaluate('document.querySelector("#modePanel").textContent')).includes('额外技能上限 2'), '单骑无双面板含竞价、虎符商店与额外技能上限');
  await click('[data-action="set-mode-tab"][data-mode="guozhan"]');
  await waitFor('document.querySelector("#modePanel h3").textContent === "国战" && document.querySelector("#modePanel").textContent.includes("鏖战") && document.querySelector("#modePanel").textContent.includes("珠联璧合")', 4000, '国战规则面板');
  await click('[data-action="set-mode-tab"][data-mode="ranked"]');
  await waitFor('document.querySelector("#modePanel h3").textContent === "2v2 排位赛" && document.querySelector("#modePanel").textContent.includes("1 号位和 4 号位")', 4000, '2v2 排位赛规则面板');
  check((await evaluate('document.querySelector(".mode-source-index").textContent')).includes('2025-09-22') && (await evaluate('document.querySelector(".mode-source-index").textContent')).includes('2024-07-29'), '模式面板附官方公告日期与出处');
  // 资料索引：不出现未实际采用的 OLWIKI，新增规则来源与地图底图说明
  const resourcesText = await evaluate('document.querySelector(".resources-section").textContent');
  check((await evaluate('document.querySelectorAll(".resource-card").length')) === 5 && resourcesText.includes('官方模式介绍') && resourcesText.includes('DataV.GeoAtlas') && resourcesText.includes('使用手册') && resourcesText.includes('olziyuan.hmty.top') && resourcesText.includes('update_library.py') && !/olwiki/i.test(resourcesText) && (await evaluate('document.querySelectorAll(".resources-section a[href*=\\"olwiki\\"]").length')) === 0, '资料索引 5 张卡：已移除 OLWIKI，新增资源站/更新工具手册入口，并保留规则出处与方位底图来源');

  console.log('[9/9] 手机端 390 × 844 与多断点巡检 …');
  await setViewport(390, 844, true);
  await go('#/home', '.hero');
  await evaluate('window.scrollTo(0,0)');
  await assertNoOverflow('首页 @390');
  await shot('mobile-home.png', { full: true }); await shot('mobile-home-viewport.png');
  await go('#/tools', '.px-tool');
  await waitFor('document.querySelectorAll(".px-board .px-cell.is-active").length === 12', 4000, '手机裴秀工具');
  await assertNoOverflow('裴秀工具 @390');
  await shot('mobile-tools.png', { full: true }); await shot('mobile-tools-viewport.png');
  await go('#/cards', '.card-tile');
  await waitFor('document.querySelectorAll(".card-tile").length === 43', 4000, '手机图鉴');
  await waitImages('.tile-art-img');
  await assertNoOverflow('图鉴 @390');
  await shot('mobile-cards.png', { full: true }); await shot('mobile-cards-viewport.png');
  await go('#/card/huogong', '.card-detail-content');
  await waitImages('.card-tile-large .tile-art-img');
  const mobileCardGeo = await evaluate(`(() => { const img=document.querySelector('.card-tile-large .tile-art-img').getBoundingClientRect(); const box=document.querySelector('.card-tile-large .tile-art').getBoundingClientRect(); const name=document.querySelector('.card-tile-large .tile-name').getBoundingClientRect(); return {ib:img.bottom,bb:box.bottom,nt:name.top,ok:img.bottom<=box.bottom+4 && box.bottom+4<=name.top+1}; })()`);
  check(mobileCardGeo.ok, '手机卡牌详情原画不压住牌名');
  await assertNoOverflow('卡牌详情 @390');
  await shot('mobile-card-detail.png', { full: true });
  await go('#/cards', '.card-tile');
  await click('[data-action="set-card-view"][data-view="matrix"]');
  await waitFor('!!document.querySelector(".matrix-card") && document.querySelectorAll(".matrix-row").length === 13', 4000, '手机牌阵');
  await assertNoOverflow('牌阵 @390');
  check(await evaluate('document.querySelector(".matrix-scroll").scrollWidth > document.querySelector(".matrix-scroll").clientWidth'), '手机牌阵仅在自身容器内横向滚动');
  await shot('mobile-matrix.png', { full: true });
  await go('#/generals', '.general-grid');
  await waitFor('document.querySelectorAll(".general-tile").length === 24', 4000, '手机武将列表');
  await assertNoOverflow('武将列表 @390');
  await shot('mobile-generals.png', { full: true }); await shot('mobile-generals-viewport.png');
  await click('[data-action="open-workshop"][data-mode="import"]');
  await waitFor('!!document.querySelector(".workshop-card")', 3000, '手机导入弹窗');
  await assertNoOverflow('导入弹窗 @390');
  await shot('mobile-workshop-import.png');
  await click('[data-action="workshop-tab"][data-mode="manual"]');
  await waitFor('!!document.querySelector("#manualGeneralForm")', 3000, '手机手动新建表单');
  await assertNoOverflow('手动新建 @390');
  await shot('mobile-workshop-manual.png');
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await sleep(180);
  await go('#/general/g712', '.general-hero');
  await waitFor('document.querySelector(".general-hero h1").textContent === "族荀彧"', 4000, '手机打开族荀彧详情');
  await assertNoOverflow('武将详情 @390');
  await jumpTo('#skinsSection', 88);
  await sleep(300);
  await waitImages('.skin-card img');
  await shot('mobile-skins-viewport.png');
  await click('.skin-card');
  await waitFor('!!document.querySelector(".lightbox-card")', 3000, '手机皮肤大图');
  await assertNoOverflow('皮肤大图 @390');
  await shot('mobile-lightbox.png');
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await sleep(180);
  await evaluate('window.scrollTo(0,0)'); await sleep(160);
  await shot('mobile-general-detail.png', { full: true });
  await go('#/general/g742', '.general-hero');
  await waitFor('document.querySelector(".general-hero h1").textContent === "魔张角"', 4000, '手机打开魔张角详情检查修改后描述');
  await assertNoOverflow('武将详情（修改后描述）@390');
  await go('#/quiz', '.quiz-modes');
  await assertNoOverflow('自测起始页 @390');
  await click('[data-action="start-quiz"][data-mode="skills"]');
  await waitFor('!!document.querySelector(".quiz-card")', 4000, '手机技能题');
  await assertNoOverflow('答题页 @390');
  await evaluate('window.scrollTo(0,0)');
  await shot('mobile-quiz-question.png', { full: true });
  await click('[data-action="leave-quiz"]');
  await waitFor('!!document.querySelector(".quiz-modes")', 4000, '手机退出自测');

  // 多断点横向溢出巡检
  for (const width of [1280, 1024, 900, 680, 480, 360]) {
    await setViewport(width, 900, false);
    await go('#/home', '.hero'); await assertNoOverflow(`首页 @${width}`);
    if ([1024, 680, 360].includes(width)) await shot(`audit-home-${width}.png`);
    if (width === 360) {
      const fit = await evaluate(`({ nav: Array.from(document.querySelectorAll('.nav-link')).map(el => { const r=el.getBoundingClientRect(); return r.left>=-0.5 && r.right<=window.innerWidth+0.5; }), progress: (() => { const r=document.querySelector('.progress-pill').getBoundingClientRect(); return r.left>=0 && r.right<=window.innerWidth+0.5; })() })`);
      check(fit.nav.every(Boolean) && fit.progress, '360 宽度下六项导航与进度胶囊都完整可见', JSON.stringify(fit));
    }
    await go('#/cards', '#cardResults');
    if (!(await evaluate('!!document.querySelector(".card-tile")'))) await click('[data-action="set-card-view"][data-view="grid"]');
    await waitFor('document.querySelectorAll(".card-tile").length === 43', 4000, `图鉴 @${width}`);
    await assertNoOverflow(`图鉴 @${width}`);
    await click('[data-action="set-card-view"][data-view="matrix"]'); await waitFor('!!document.querySelector(".matrix-card")', 3000, `牌阵 @${width}`); await assertNoOverflow(`牌阵 @${width}`);
    await click('[data-action="set-card-view"][data-view="stats"]'); await waitFor('!!document.querySelector(".donut")', 3000, `统计 @${width}`); await assertNoOverflow(`统计 @${width}`);
    await go('#/generals', '.general-grid'); await assertNoOverflow(`武将列表 @${width}`);
    await go('#/general/g712', '.general-hero'); await assertNoOverflow(`武将详情 @${width}`);
    await go('#/card/sha', '.card-detail-content'); await assertNoOverflow(`卡牌详情 @${width}`);
    await go('#/quiz', '.quiz-modes, .quiz-shell'); await assertNoOverflow(`答题页 @${width}`);
    await go('#/tools', '.px-tool'); await assertNoOverflow(`裴秀工具 @${width}`);
  }

  // 最终桌面首页截图
  await setViewport(1440, 1100, false);
  await go('#/home', '.hero');
  await sleep(200);
  await shot('desktop-home-final.png', { full: true });

  // v5.8：导出的备份包含学习进度与错题本；只有 progress 的备份也能恢复进度、保留笔记。
  await go('#/generals', '.general-grid');
  await click('[data-action="open-workshop"][data-mode="import"]');
  await waitFor('!!document.querySelector(".workshop-card")', 3000, '打开进度备份测试工坊');
  const exportedBackup = await evaluate(`new Promise((resolve) => { const original=URL.createObjectURL; let captured=null; URL.createObjectURL=(blob)=>{ captured=blob; return original.call(URL, blob); }; document.querySelector('[data-action="download-backup"]').click(); setTimeout(async()=>{ URL.createObjectURL=original; resolve(captured ? await captured.text() : ''); }, 250); })`);
  let backupJson = null; try { backupJson = JSON.parse(exportedBackup); } catch { /* check reports */ }
  check(!!(backupJson && backupJson.version === 3 && backupJson.progress && Array.isArray(backupJson.progress.viewedGenerals) && backupJson.progress.mistakeBook && backupJson.progress.quizStats && typeof backupJson.progress.mistakeCleared === 'number'), '导出的 v3 备份包含已阅 / 已掌握 / 自测统计 / 错题本 / 已订正数');
  const beforeRestore = await readStudy();
  const restoreProgressValue = { ...backupJson.progress, mistakeCleared: (beforeRestore.mistakeCleared || 0) + 5, mistakeBook: {} };
  await setInput('#importText', JSON.stringify({ format: 'shalue-sgs-backup', version: 3, notes: {}, customGenerals: [], progress: restoreProgressValue }));
  await click('[data-action="run-import"]');
  await waitFor('!document.querySelector(".workshop-card")', 5000, 'progress-only 备份导入后关闭工坊');
  const restoredStudy = await readStudy();
  check(restoredStudy.mistakeCleared === restoreProgressValue.mistakeCleared && Object.keys(restoredStudy.mistakeBook || {}).length === 0 && restoredStudy.quizStats.mixed.sessions === beforeRestore.quizStats.mixed.sessions && restoredStudy.masteredGenerals.includes('g711') && restoredStudy.notes['g:g711'] === beforeRestore.notes['g:g711'] && (await evaluate('document.querySelector("#toast").textContent')).includes('已恢复学习进度与错题本'), '带 progress 的备份可恢复学习进度与错题本，并保留原有个性笔记');

  // v6.0：从游戏研习台扩展为“三国百科全书”：文史卷 + 游戏数据透视。
  await go('#/encyclopedia', '.encyclopedia-page');
  check((await evaluate('document.title')) === '文史百科 · 杀略', '文史百科页面与文档标题正确');
  const encInfo = await evaluate(`({timeline:document.querySelectorAll('.culture-time-item').length,themes:document.querySelectorAll('.culture-theme').length,idioms:document.querySelectorAll('.culture-idiom-card').length,terms:document.querySelectorAll('.culture-term-card').length,profiles:document.querySelectorAll('.culture-person-card:not(.culture-person-mini)').length,authors:document.querySelectorAll('.culture-author-card').length,books:document.querySelectorAll('.culture-book-card').length,modern:document.querySelectorAll('.culture-modern-card').length,mini:document.querySelectorAll('#cultureAllPeopleGrid [data-figure-card]').length,covered:document.querySelector('#encyclopediaAllPeople')?.dataset.covered,total:document.querySelector('#encyclopediaAllPeople')?.dataset.total,groups:document.querySelector('#encyclopediaAllPeople')?.dataset.groups,game:document.querySelectorAll('.culture-game-card').length,nav:document.querySelectorAll('.nav-link').length,links:document.querySelectorAll('.culture-book-card a').length})`);
  check(encInfo.timeline === 20 && encInfo.themes === 9 && encInfo.idioms === 42 && encInfo.terms === 8 && encInfo.profiles === 25 && encInfo.authors === 8 && encInfo.books === 7 && encInfo.modern === 12 && encInfo.mini === 410 && encInfo.covered === '616' && encInfo.total === '616' && encInfo.groups === '435' && encInfo.game === 4 && encInfo.nav === 6 && encInfo.links >= 7, '文史百科含 20 时间节点 / 9 专题 / 42 典故 / 8 制度 / 25 深度名片 + 410 组全量人物志（616 / 616 覆盖）/ 12 当代重述 / 8 作者 / 7 史料 / 4 游戏知识卡与六项主导航', JSON.stringify(encInfo));
  const dailyBefore = await evaluate('document.querySelector(".culture-daily h2").textContent');
  await click('[data-action="next-culture-idiom"]');
  await sleep(180);
  check(dailyBefore !== (await evaluate('document.querySelector(".culture-daily h2").textContent')) && (await evaluate('document.querySelector(".culture-daily .culture-compare").textContent')).includes('史书 / 史料里'), '“换一则”可以轮换每日文史卡，并并列显示史书 / 演义两种视角');
  await evaluate('document.querySelector(".culture-theme > summary").click()');
  await sleep(100);
  check(await evaluate('document.querySelector(".culture-theme").open && document.querySelector(".culture-theme .culture-theme-body p").textContent.includes("三国志") && document.querySelectorAll(".culture-idiom-card .ci-label.is-historical").length>0 && document.querySelectorAll(".culture-idiom-card .ci-label.is-literary").length>0 && document.querySelector("#encyclopediaIdioms").textContent.includes("草船借箭")'), '深度专题可展开阅读；典故卡片以色彩区分史传有据与演义虚构（如草船借箭）');
  check(await evaluate('document.querySelector("#encyclopediaIdioms").textContent.includes("司马昭之心") && document.querySelector("#encyclopediaIdioms").textContent.includes("周郎顾曲") && document.querySelector("#encyclopediaIdioms").textContent.includes("长坂坡救主") && document.querySelector("#encyclopediaIdioms").textContent.includes("曹冲称象") && document.querySelector("#encyclopediaIdioms").textContent.includes("白帝城托孤") && document.querySelector("#encyclopediaIdioms").textContent.includes("蒋干盗书")'), '典故 / 演义辨析已扩至 42 则，新增司马昭之心、周郎顾曲、曹冲称象、白帝城托孤等');
  check(await evaluate('document.querySelector("#encyclopediaModern").textContent.includes("风起陇西") && document.querySelector("#encyclopediaModern").textContent.includes("马伯庸") && document.querySelector("#encyclopediaModern").textContent.includes("三国机密") && document.querySelector("#encyclopediaModern").textContent.includes("秘本三国志") && document.querySelector("#encyclopediaModern").textContent.includes("横山光辉") && document.querySelector("#encyclopediaModern").textContent.includes("真·三国无双")'), '出处区新增 12 项当代重述 / 跨媒介书目：马伯庸《风起陇西》《三国机密》《三国配角演义》、日本小说、漫画、影视、游戏等');
  check(await evaluate('document.querySelector("#encyclopediaGame").textContent.includes("马术") && document.querySelector("#encyclopediaGame").textContent.includes("蛮王") && document.querySelector("#encyclopediaGame").textContent.includes("最长的一条技能原文")'), '游戏百科显示同名技能 / 机制热词 / 最长技能原文等数据透视');
  await shot('desktop-encyclopedia.png', { full: true });
  await evaluate('document.querySelector("#encyclopediaAllPeople > summary").click()'); await sleep(180);
  check(await evaluate('document.querySelector("#encyclopediaAllPeople").open && document.querySelectorAll("#cultureAllPeopleGrid [data-figure-card]").length===410 && document.querySelector("#culturePersonCount").textContent.includes("410")'), '全量人物志可展开：410 组简明人物小传（与 25 张深度名片合计覆盖 616 / 616 位已发布武将）');
  await evaluate(`(() => { const i=document.getElementById('culturePersonFilter'); i.value='族王明山'; i.dispatchEvent(new Event('input', {bubbles:true})); return true; })()`); await sleep(120);
  check(await evaluate('Array.from(document.querySelectorAll("#cultureAllPeopleGrid [data-figure-card]")).filter((x)=>!x.hidden).length===1 && document.querySelector("#culturePersonCount").textContent.includes("显示 1 / 410") && Array.from(document.querySelectorAll("#cultureAllPeopleGrid [data-figure-card]")).find((x)=>!x.hidden).textContent.includes("王凌少子")'), '全量人物志即时检索：搜“族王明山”只留下对应人物组（支持版本名）');
  await click('[data-action="search-skill-from-encyclopedia"]');
  await waitFor('location.hash === "#/generals" && document.querySelector(".results-meta").textContent.includes("技能名匹配")', 5000, '从游戏百科最长技能跳到武将搜索');
  check((await evaluate('document.querySelector(".results-meta").textContent.includes("蛮王") && document.querySelector(".gt-name").textContent.includes("孟获")')), '“到武将档案搜这条技能”按钮能把最长技能直接带入搜索并命中 SP孟获');
  await go('#/general/g1', '.general-hero');
  check(await evaluate('!!document.querySelector("#heritageNotes") && document.querySelector(".heritage-facts").textContent.includes("玄德") && document.querySelector("#heritageNotes").textContent.includes("三顾茅庐") && document.querySelector("#heritageNotes").textContent.includes("桃园结义") && !!document.querySelector("#heritageNotes a[href=\\"#/encyclopedia\\"]")'), '刘备等有专门文史资料的武将详情页显示“文史里的TA”及史传/演义对读、相关典故与百科入口');
  await go('#/general/g299', '.general-hero');
  check(await evaluate('!!document.querySelector("#heritageNotes") && document.querySelector("#heritageNotes h2").textContent.includes("刘备") && document.querySelector("#heritageNotes").textContent.includes("玄德") && document.querySelector("#heritageNotes").textContent.includes("三顾茅庐")'), '界刘备等版本武将继承同名历史人物的“文史里的 TA”');
  await go('#/cards', '.cards-page');
  check(await evaluate('!!document.querySelector("#cardRhymes") && document.querySelector("#cardRhymes").textContent.includes("牌堆记忆顺口溜") && document.querySelector("#cardRhymes").textContent.includes("军争牌堆一百六") && !document.querySelector("#cardRhymes").open'), '牌堆图谱加入可展开的“牌堆记忆顺口溜”入口与首句预览');
  await evaluate('document.querySelector("#cardRhymes > summary").click()'); await sleep(150);
  check(await evaluate('document.querySelector("#cardRhymes").open && document.querySelectorAll("#cardRhymes .rhyme-block").length===5 && document.querySelector("#cardRhymes").textContent.includes("雷杀九张火杀五") && document.querySelector("#cardRhymes").textContent.includes("连弩两张余皆一") && document.querySelector("#cardRhymes").textContent.includes("大宛青龙绝影五")'), '牌堆顺口溜可展开：总览 / 基本 / 锦囊 / 装备 / 花色规律 5 组，含花色与坐骑补充');
  await shot('desktop-card-rhyme.png');
  await go('#/tools', '.px-rhyme-panel');
  await jumpTo('#peixiuMnemonic', 70);
  await waitImages('.px-rhyme-figure img');
  check(await evaluate('document.querySelector("#peixiuMnemonic").textContent.includes("羊上蚁下") && document.querySelector("#peixiuMnemonic").textContent.includes("青眼拥着她向东看齐") && document.querySelectorAll(".px-rhyme-mapping span").length===9 && document.querySelector(".px-rhyme-figure img").naturalWidth===1480 && document.querySelector(".px-rhyme-figure img").naturalHeight===1060 && document.querySelector(".px-rhyme-figure a").getAttribute("href")==="assets/peixiu/peixiu-map-mnemonic.webp"'), '裴秀工具新增口诀、9 个州名谐音对照与优化后的助记图（1480×1060，可点开大图）');
  await shot('desktop-peixiu-mnemonic.png');
  await go('#/encyclopedia', '.encyclopedia-page');
  for (const width of [680,480,360]) { await setViewport(width, 900); await sleep(150); await assertNoOverflow(`文史百科 @${width}`); }
  await evaluate('document.querySelector("#encyclopediaAllPeople > summary").click()'); await sleep(300);
  await assertNoOverflow('全量人物志展开 @360');
  await setViewport(1440, 900);

  // v6.2：每个大模块的吸顶浮动目录与页面内检索。
  const tocRoutes = [
    ['#/home', '.page-toc', 6, '首页'],
    ['#/cards', '.page-toc', 4, '牌堆图谱'],
    ['#/generals', '.page-toc', 4, '武将档案'],
    ['#/tools', '.page-toc', 11, '工具页'],
    ['#/quiz', '.page-toc', 4, '自测演练'],
    ['#/encyclopedia', '.page-toc', 10, '文史百科']
  ];
  for (const [hash, waitSel, count, label] of tocRoutes) {
    await go(hash, waitSel);
    const audit = await evaluate(`(() => { const toc=document.querySelector('.page-toc'); if(!toc) return {ok:false, why:'no toc'}; const links=[...toc.querySelectorAll('[data-toc-target]')]; const missing=links.filter(a=>!document.getElementById(a.dataset.tocTarget)).map(a=>a.dataset.tocTarget); return {ok:links.length===${count} && missing.length===0 && getComputedStyle(toc).position==='sticky', count:links.length, missing, position:getComputedStyle(toc).position}; })()`);
    check(audit.ok, `${label}有吸顶浮动目录（${count} 项），所有锚点都存在`, JSON.stringify(audit));
  }

  await go('#/encyclopedia', '.page-toc');
  await evaluate('window.scrollTo({top:1600,behavior:"instant"})'); await sleep(300);
  const stickyAudit = await evaluate(`(() => { const toc=document.querySelector('.page-toc'), topbar=document.querySelector('.topbar'); return {top:Math.round(toc.getBoundingClientRect().top), expected:Math.round(topbar.getBoundingClientRect().bottom+8), active:toc.querySelector('a.is-active')?.dataset.tocTarget||''}; })()`);
  check(stickyAudit.top === stickyAudit.expected && !!stickyAudit.active, '浮动目录滚动后吸附在顶栏下，scroll-spy 会高亮当前章节', JSON.stringify(stickyAudit));

  await go('#/cards', '.page-toc');
  await click('.page-toc [data-toc-target="cardRhymes"]'); await sleep(850);
  const tocRhymeAudit = await evaluate(`(() => { const el=document.getElementById('cardRhymes'), topbar=document.querySelector('.topbar'), toc=document.querySelector('.page-toc'); const wanted=topbar.getBoundingClientRect().height+toc.getBoundingClientRect().height+24; return {open:el.open, active:document.querySelector('.page-toc a.is-active')?.dataset.tocTarget||'', top:Math.round(el.getBoundingClientRect().top), wanted:Math.round(wanted)}; })()`);
  check(tocRhymeAudit.open && tocRhymeAudit.active === 'cardRhymes' && Math.abs(tocRhymeAudit.top - tocRhymeAudit.wanted) <= 3, '点目录“记忆顺口溜”会自动展开折叠卡片、定位到吸顶目录下方并高亮该项', JSON.stringify(tocRhymeAudit));

  await go('#/encyclopedia', '.culture-search');
  await setInput('#cultureSearch', '草船借箭'); await sleep(160);
  const cultureHit = await evaluate(`(() => { const box=document.querySelector('#cultureSearchResults'); const first=box.querySelector('.search-result-item'); return {hidden:box.hidden, count:box.querySelectorAll('.search-result-item').length, kind:first?.querySelector('.search-result-kind')?.textContent||'', title:first?.querySelector('b')?.textContent||''}; })()`);
  check(!cultureHit.hidden && cultureHit.count >= 1 && cultureHit.kind === '典故辨析' && cultureHit.title === '草船借箭', '文史全页搜索“草船借箭”命中典故辨析，并显示类型 / 摘要 / 定位结果', JSON.stringify(cultureHit));
  await shot('desktop-culture-search.png');
  await click('#cultureSearchResults .search-result-item');
  await waitFor(`(() => { const el=document.getElementById('idiom-caochuan'), topbar=document.querySelector('.topbar'), toc=document.querySelector('.page-toc'); return el.open && Math.abs(el.getBoundingClientRect().top - (topbar.getBoundingClientRect().height + toc.getBoundingClientRect().height + 24)) <= 4; })()`, 5000, '文史搜索定位到草船借箭');
  const cultureJump = await evaluate(`(() => { const el=document.getElementById('idiom-caochuan'), topbar=document.querySelector('.topbar'), toc=document.querySelector('.page-toc'); const wanted=topbar.getBoundingClientRect().height+toc.getBoundingClientRect().height+24; return {open:el.open, top:Math.round(el.getBoundingClientRect().top), wanted:Math.round(wanted), hash:location.hash}; })()`);
  check(cultureJump.open && cultureJump.hash === '#/encyclopedia' && Math.abs(cultureJump.top - cultureJump.wanted) <= 4, '点击文史搜索结果会自动展开对应典故，保留当前路由并定位到目录下方', JSON.stringify(cultureJump));
  await setInput('#cultureSearch', '马伯庸'); await sleep(160);
  check(await evaluate('!document.querySelector("#cultureSearchResults").hidden && document.querySelector("#cultureSearchResults").textContent.includes("风起陇西") && document.querySelector("#cultureSearchResults").textContent.includes("三国机密") && Array.from(document.querySelectorAll("#cultureSearchResults .search-result-kind")).filter(x=>x.textContent==="当代重述").length>=3'), '文史搜索“马伯庸”能跨到当代重述书架，命中《风起陇西》《三国机密》《三国配角演义》');
  await setInput('#cultureSearch', '族王明山'); await sleep(160);
  const figureHit = await evaluate(`(() => { const first=document.querySelector('#cultureSearchResults .search-result-item'); return {kind:first?.querySelector('.search-result-kind')?.textContent||'', title:first?.querySelector('b')?.textContent||'', target:first?.dataset.cultureJump||''}; })()`);
  check(figureHit.kind === '全量人物' && figureHit.title === '王明山' && !!figureHit.target, '文史全页搜索也能按版本名“族王明山”命中全量人物志的简明小传', JSON.stringify(figureHit));
  await click('#cultureSearchResults .search-result-item'); await sleep(500);
  check(await evaluate(`document.querySelector('#encyclopediaAllPeople').open && document.getElementById(${JSON.stringify(figureHit.target)}).open`), '点击全量人物搜索结果会自动展开外层人物志与对应人物卡');
  await click('#cultureSearchClear'); await sleep(100);
  check(await evaluate('document.querySelector("#cultureSearch").value==="" && document.querySelector("#cultureSearchResults").hidden'), '文史搜索清空按钮会同时清空搜索词并收起结果');

  await go('#/tools', '#toolsQuickSearch');
  await setInput('#toolsQuickSearch', '入魔'); await sleep(180);
  const toolHit = await evaluate(`(() => { const first=document.querySelector('#toolsSearchResults .search-result-item'); return {kind:first?.querySelector('.search-result-kind')?.textContent||'', title:first?.querySelector('b')?.textContent||''}; })()`);
  check(toolHit.kind === '机制' && toolHit.title.includes('入魔'), '工具页全页搜索“入魔”命中官方机制词典条目', JSON.stringify(toolHit));
  await shot('desktop-tools-search.png');
  await click('#toolsSearchResults .search-result-item');
  await waitFor(`(() => { const el=document.getElementById('glossary'), topbar=document.querySelector('.topbar'), toc=document.querySelector('.page-toc'); return document.querySelector('#glossarySearch')?.value==='入魔' && Math.abs(el.getBoundingClientRect().top - (topbar.getBoundingClientRect().height + toc.getBoundingClientRect().height + 24)) <= 4; })()`, 5000, '工具搜索定位到官方机制词典');
  const toolMechanic = await evaluate(`(() => { const input=document.querySelector('#glossarySearch'), list=document.querySelector('#glossaryList'), el=document.getElementById('glossary'), topbar=document.querySelector('.topbar'), toc=document.querySelector('.page-toc'); const wanted=topbar.getBoundingClientRect().height+toc.getBoundingClientRect().height+24; return {hash:location.hash, query:input?.value||'', cards:list?.querySelectorAll('.glossary-card').length||0, has:list?.textContent.includes('入魔')||false, top:Math.round(el.getBoundingClientRect().top), wanted:Math.round(wanted)}; })()`);
  check(toolMechanic.hash === '#/tools' && toolMechanic.query === '入魔' && toolMechanic.cards >= 1 && toolMechanic.has && Math.abs(toolMechanic.top - toolMechanic.wanted) <= 4, '点击工具搜索结果会自动带入机制词典筛选，并定位到“官方机制词典”对应词条', JSON.stringify(toolMechanic));
  await setInput('#toolsQuickSearch', '斗地主'); await sleep(180);
  const modeHit = await evaluate(`(() => { const first=document.querySelector('#toolsSearchResults .search-result-item'); return {kind:first?.querySelector('.search-result-kind')?.textContent||'', title:first?.querySelector('b')?.textContent||''}; })()`);
  check(modeHit.kind === '模式' && modeHit.title.includes('斗地主'), '工具全页搜索“斗地主”命中模式规则条目', JSON.stringify(modeHit));
  await click('#toolsSearchResults .search-result-item');
  await waitFor('document.querySelector(".mode-tab-btn.is-active")?.textContent.includes("斗地主") && document.querySelector("#modePanel").textContent.includes("地主")', 5000, '工具搜索定位到斗地主模式');
  check(await evaluate('document.querySelector(".mode-tab-btn.is-active")?.textContent.includes("斗地主") && document.querySelector("#modePanel").textContent.includes("地主")'), '点击模式搜索结果会切换到对应模式标签并定位到模式规则区');

  // v6.3：工具页新增“技能图谱”，以技能名为主角；优劣 / 类似 / 配合 / 链接武将。
  await click('#toolsQuickSearchClear'); await sleep(120);
  await go('#/tools', '#skillAtlas');
  const healthAudit = await evaluate(`(() => { const sec=document.getElementById('dataHealth'); const meters=[...sec.querySelectorAll('.health-meter')]; return {meters:meters.length, values:meters.map((m)=>m.querySelector('.health-meter-head b')?.textContent||''), releases:sec.querySelectorAll('.release-log-list li').length, firstVer:sec.querySelector('.release-log-list .release-ver')?.textContent||'', snapshot:sec.querySelector('.health-snapshot')?.textContent||'', report:sec.querySelector('.health-report')?.textContent||'', fallback:!!sec.querySelector('.health-report-empty'), toc:document.querySelectorAll('.page-toc [data-toc-target]').length}; })()`);
  check(healthAudit.meters === 5 && healthAudit.values[0] === '616 / 616' && healthAudit.values[1] === '552 / 616' && healthAudit.values[2] === '588 / 616' && healthAudit.values[3] === '582 / 616' && healthAudit.values[4] === '494 / 1252' && healthAudit.releases === 15 && healthAudit.firstVer === 'v6.15' && healthAudit.snapshot.includes('2027-01-01') && healthAudit.snapshot.includes('1252') && healthAudit.report.includes('最近一次更新差异') && healthAudit.report.includes('2027-01-01') && healthAudit.report.includes('有变化') && healthAudit.report.includes('613 → 616') && healthAudit.report.includes('新增 族诸葛果、界辛宪英、谋孟获') && healthAudit.report.includes('技能新增 0 / 移除 0 / 修改 0') && !healthAudit.fallback && healthAudit.toc === 11, '工具页数据体检：5 项完整度（616/616、552/616、588/616、582/616、494/1252）、15 条版本日志首条 v6.15；快照2027-01-01，真实更新差异报告显示 613→616 并明确新增族诸葛果、界辛宪英、谋孟获', JSON.stringify(healthAudit));
  await jumpTo('#dataHealth', 102); await sleep(200); await shot('desktop-data-health.png');
  const btDefault = await evaluate(`(() => { const sec=document.getElementById('breakthroughTool'); const sel=document.querySelector('#breakthroughPairSelect'); const box=document.querySelector('#breakthroughCompare'); const mod=box?.querySelector('.bt-skill.is-modified[data-bt-skill="破军"]'); return {exists:!!sec, options:sel?.options.length||0, value:sel?.value||'', title:sec?.querySelector('h2')?.textContent||'', names:[...sec.querySelectorAll('.bt-summary .bt-name')].map((x)=>x.textContent), category:box?.querySelector('.bt-category')?.textContent||'', attr:mod?.querySelector('.bt-attr-change')?.textContent||'', ins:[...(mod?.querySelectorAll('ins')||[])].map((x)=>x.textContent).join(''), hasRemark:mod?.textContent.includes('+')||false, toc:document.querySelectorAll('.page-toc [data-toc-target]').length}; })()`);
  check(btDefault.exists && btDefault.options === 91 && btDefault.value === 'g158|g587' && btDefault.title.includes('91 组') && btDefault.names.join('|') === '徐盛|界徐盛' && btDefault.category === '原技能突破' && btDefault.attr.includes('主动技 → 触发技') && btDefault.ins.includes('你使用的【杀】对手牌区与装备区内牌数皆小于等于你的角色造成的伤害+1') && btDefault.toc === 11, '工具页新增“界限突破对照”：91 组下拉，默认 徐盛↔界徐盛；识别破军类型 主动技→触发技 与新增增伤句（<ins>）', JSON.stringify(btDefault));
  await jumpTo('#breakthroughTool', 150); await sleep(200); await shot('desktop-breakthrough.png');
  await click('[data-action="set-breakthrough-pair"][data-pair="g22|g318"]'); await sleep(150);
  const btHuatuo = await evaluate(`(() => { const box=document.querySelector('#breakthroughCompare'); return {names:[...box.querySelectorAll('.bt-summary .bt-name')].map((x)=>x.textContent), category:box.querySelector('.bt-category')?.textContent||'', added:[...box.querySelectorAll('.bt-skill.is-added')].map((x)=>x.dataset.btSkill), removed:[...box.querySelectorAll('.bt-skill.is-removed')].map((x)=>x.dataset.btSkill), modified:box.querySelectorAll('.bt-skill.is-modified').length, value:document.querySelector('#breakthroughPairSelect').value}; })()`);
  check(btHuatuo.names.join('|') === '华佗|界华佗' && btHuatuo.category === '删旧增新' && btHuatuo.added.join('|') === '除疠' && btHuatuo.removed.join('|') === '青囊' && btHuatuo.modified === 0 && btHuatuo.value === 'g22|g318', '突破对照能识别“删旧增新”：华佗青囊被移除、新增除疠，归类“删旧增新”，下拉值同步', JSON.stringify(btHuatuo));
  await click('[data-action="set-breakthrough-pair"][data-pair="g3|g301"]'); await sleep(150);
  const btZhangfei = await evaluate(`(() => { const box=document.querySelector('#breakthroughCompare'); return {category:box.querySelector('.bt-category')?.textContent||'', modified:[...box.querySelectorAll('.bt-skill.is-modified')].map((x)=>x.dataset.btSkill), added:[...box.querySelectorAll('.bt-skill.is-added')].map((x)=>x.dataset.btSkill)}; })()`);
  check(btZhangfei.category === '新增 + 修改' && btZhangfei.modified.join('|') === '咆哮' && btZhangfei.added.join('|') === '替身', '突破对照能识别“修改 + 新增”：界张飞咆哮被修改并新增替身', JSON.stringify(btZhangfei));
  await click('[data-action="set-breakthrough-pair"][data-pair="g158|g587"]'); await sleep(120);
  await jumpTo('#skillAtlas', 82);
  const skillBaseAudit = await evaluate(`(() => { const cards=document.querySelectorAll('#skillAtlasResults .skill-atlas-card'); const status=document.querySelector('.skill-atlas-status')?.textContent||''; return {cards:cards.length, statusHasNames:status.includes('1052'), statusHasEntries:status.includes('1252'), kindOpts:document.querySelectorAll('#skillKindFilter option').length, tagOpts:document.querySelectorAll('#skillTagFilter option').length}; })()`);
  check(skillBaseAudit.cards === 12 && skillBaseAudit.statusHasNames && skillBaseAudit.statusHasEntries && skillBaseAudit.kindOpts >= 11 && skillBaseAudit.tagOpts >= 14, '工具页新增“技能图谱”：1052 个技能名 / 1252 条词条，默认 12 张技能卡，带类型与标签筛选', JSON.stringify(skillBaseAudit));
  await setInput('#skillSearch', '权御'); await sleep(180);
  const skillSearchAudit = await evaluate(`(() => { const cards=[...document.querySelectorAll('#skillAtlasResults .skill-atlas-card')].map((x)=>x.dataset.skillCard); return {cards, status:document.querySelector('.skill-atlas-status')?.textContent||''}; })()`);
  check(skillSearchAudit.cards[0] === '权御' && skillSearchAudit.cards.includes('乾纲') && skillSearchAudit.cards.includes('天恩') && skillSearchAudit.status.includes('匹配'), '技能图谱按技能名 / 原文检索：搜“权御”把同名技能排最前，也找出原文提到它的同将技能', JSON.stringify(skillSearchAudit));
  await evaluate('document.querySelector(`#skillAtlasResults .skill-atlas-card[data-skill-card="权御"] summary`).click()'); await sleep(220);
  const skillOpen = await evaluate(`(() => { const c=document.querySelector('#skillAtlasResults .skill-atlas-card[data-skill-card="权御"]'); const rel=[...c.querySelectorAll('.skill-atlas-related > section')]; const names=(s)=>[...s.querySelectorAll('.skill-ref-name')].map((x)=>x.textContent); return {open:c.open, pros:c.querySelector('.skill-atlas-analysis:not(.is-caution)')?.textContent.includes('过牌 / 补牌')||false, cons:c.textContent.includes('锁定效果不能关闭'), same:names(rel[0]), similar:names(rel[1]), synergy:names(rel[2]), ownerHref:c.querySelector('.skill-variant-owners a')?.getAttribute('href')||'', relatedOwnerLinks:c.querySelectorAll('.skill-atlas-related .skill-ref-owner a[href^="#/general/"]').length}; })()`);
  check(skillOpen.open && skillOpen.pros && skillOpen.cons && skillOpen.same.includes('天恩') && skillOpen.same.includes('乾纲') && skillOpen.similar.length >= 1 && skillOpen.synergy.length >= 1 && skillOpen.ownerHref === '#/general/g711' && skillOpen.relatedOwnerLinks >= 2, '展开技能“权御”：原文、可取之处、注意代价、同将技能 / 类似技能 / 标签互补技能齐全，并都链接到武将', JSON.stringify(skillOpen));
  const skillTrust = await evaluate(`(() => { const row=document.querySelector('#skillAtlasResults .skill-atlas-card[data-skill-card="权御"] .skill-trust-row'); return {trust:row?.dataset.trust||'', badge:row?.querySelector('.skill-trust-badge')?.textContent||'', evidence:row?.querySelector('.skill-trust-evidence')?.textContent||''}; })()`);
  check(skillTrust.trust === 'auto' && skillTrust.badge.includes('规则推演') && skillTrust.badge.includes('未人工校订') && skillTrust.evidence.includes('类型') && skillTrust.evidence.includes('标签') && skillTrust.evidence.includes('原文关键词'), '技能分析标注可信度：“规则推演 · 未人工校订”，并显示判断依据字段（类型 / 标签 / 机制 / 原文关键词）', JSON.stringify(skillTrust));
  const skillModeAudit = await evaluate(`(() => { const box=document.querySelector('#skillAtlasResults .skill-atlas-card[data-skill-card="权御"] .skill-mode-hints'); return {exists:!!box, title:box?.querySelector('h4')?.textContent||'', count:box?.querySelectorAll('li').length||0}; })()`);
  check(skillModeAudit.exists && skillModeAudit.title.includes('模式适配提示') && skillModeAudit.title.includes('非强度评级') && skillModeAudit.count >= 1, '技能卡新增“模式适配提示”：按类型 / 标签给出斗地主、身份、国战等思考角度，并标注非强度评级', JSON.stringify(skillModeAudit));
  const curatedAudit = await evaluate(`(() => { const box=document.querySelector('#skillAtlasResults .skill-atlas-card[data-skill-card="权御"] .skill-curated-combos'); const combos=[...(box?.querySelectorAll('.curated-combo')||[])]; return {count:combos.length, titles:combos.map((c)=>c.querySelector('.curated-combo-head b')?.textContent||''), verdicts:combos.map((c)=>c.querySelector('.curated-combo-head span')?.textContent||''), hasConditions:combos.every((c)=>c.querySelector('dd')?.textContent.length>10), linkedOther:combos.some((c)=>!!c.querySelector('[data-skill-query]'))}; })()`);
  check(curatedAudit.count === 2 && curatedAudit.titles.some((x)=>x.includes('权御 → 天恩')) && curatedAudit.titles.some((x)=>x.includes('乾纲会失去天恩')) && curatedAudit.verdicts.includes('配合') && curatedAudit.verdicts.includes('冲突提醒') && curatedAudit.hasConditions && curatedAudit.linkedOther, '校订搭配示例：权御卡显示“权御→天恩”配合与“乾纲会失去天恩”冲突提醒，含前提 / 注意 / 反例及其他技能链接', JSON.stringify(curatedAudit));
  await click('#skillAtlasResults .skill-atlas-card[data-skill-card="权御"] .skill-bookmark-btn');
  const skillBookmarked = await evaluate(`(() => { const btn=document.querySelector('#skillAtlasResults .skill-atlas-card[data-skill-card="权御"] .skill-bookmark-btn'); const st=JSON.parse(localStorage.getItem('shalue.sgs.study.v1')); return {active:btn.classList.contains('is-bookmarked'), pressed:btn.getAttribute('aria-pressed'), label:btn.querySelector('.bookmark-label')?.textContent||'', saved:(st.bookmarks||[]).some((b)=>b.key==='skill:权御'&&b.type==='技能')}; })()`);
  check(skillBookmarked.active && skillBookmarked.pressed === 'true' && skillBookmarked.label.includes('已收藏') && skillBookmarked.saved, '技能卡可收藏：权御进入本地书签，按钮状态即时变为“已收藏技能”并写入备份进度', JSON.stringify(skillBookmarked));
  await jumpTo('#skillAtlasResults .skill-atlas-card[data-skill-card="权御"]', 168); await sleep(200);
  await shot('desktop-skill-atlas.png');
  const similarName = skillOpen.similar[0];
  await click('#skillAtlasResults .skill-atlas-card[data-skill-card="权御"] .skill-atlas-related > section:nth-of-type(2) .skill-ref-name');
  await waitFor(`document.querySelector('#skillSearch')?.value===${JSON.stringify(similarName)} && document.querySelector('#skillAtlasResults .skill-atlas-card')?.dataset.skillCard===${JSON.stringify(similarName)}`, 5000, '点击类似技能回查技能图谱');
  check(await evaluate(`document.querySelector('#skillSearch').value===${JSON.stringify(similarName)} && document.querySelector('#skillAtlasResults .skill-atlas-card').dataset.skillCard===${JSON.stringify(similarName)}`), '点“类似技能”的技能名会把技能搜索切到该技能并回到图谱顶部，实现技能之间互查');
  await click('#skillSearchClear'); await sleep(160);
  await click('[data-action="load-more-skills"]'); await sleep(160);
  check(await evaluate('document.querySelectorAll("#skillAtlasResults .skill-atlas-card").length===24'), '技能图谱“加载更多技能”按每批 12 个展开，当前从 12 增至 24 张卡');
  await evaluate('(() => { const s=document.querySelector("#skillKindFilter"); s.value="锁定技"; s.dispatchEvent(new Event("change",{bubbles:true})); return true; })()'); await sleep(180);
  const lockAudit = await evaluate(`({cards:document.querySelectorAll('#skillAtlasResults .skill-atlas-card').length,status:document.querySelector('.skill-atlas-status')?.textContent||'',allLocked:[...document.querySelectorAll('#skillAtlasResults .skill-atlas-kinds')].every((e)=>e.textContent.includes('锁定技'))})`);
  check(lockAudit.cards === 12 && lockAudit.status.includes('匹配') && lockAudit.allLocked, '技能图谱可按类型筛选：选择“锁定技”后 12 张可见技能卡都带该类型，计数更新为匹配结果', JSON.stringify(lockAudit));
  await click('[data-action="reset-skill-filters"]'); await sleep(160);
  check(await evaluate('document.querySelector("#skillKindFilter").value==="all" && document.querySelector("#skillTagFilter").value==="all" && document.querySelector("#skillSearch").value==="" && document.querySelectorAll("#skillAtlasResults .skill-atlas-card").length===12 && document.querySelector(".skill-atlas-status").textContent.includes("1052")'), '技能图谱“清空筛选”恢复全部 1052 个技能名与默认 12 条展示');
  await setInput('#toolsQuickSearch', '权御'); await sleep(180);
  const skillToolHit = await evaluate(`(() => { const first=document.querySelector('#toolsSearchResults .search-result-item'); return {kind:first?.querySelector('.search-result-kind')?.textContent||'', title:first?.querySelector('b')?.textContent||''}; })()`);
  check(skillToolHit.kind === '技能' && skillToolHit.title === '权御', '工具页全页搜索也会命中“技能图谱”条目（搜“权御”首条为技能）', JSON.stringify(skillToolHit));
  await click('#toolsSearchResults .search-result-item');
  await waitFor(`(() => { const el=document.getElementById('skillAtlas'), topbar=document.querySelector('.topbar'), toc=document.querySelector('.page-toc'); return document.querySelector('#skillSearch')?.value==='权御' && document.querySelector('#skillAtlasResults .skill-atlas-card')?.dataset.skillCard==='权御' && Math.abs(el.getBoundingClientRect().top - (topbar.getBoundingClientRect().height + toc.getBoundingClientRect().height + 24)) <= 6; })()`, 5000, '工具全页搜索跳到技能图谱');
  const skillJump = await evaluate(`(() => { const el=document.getElementById('skillAtlas'), topbar=document.querySelector('.topbar'), toc=document.querySelector('.page-toc'); const wanted=topbar.getBoundingClientRect().height+toc.getBoundingClientRect().height+24; return {hash:location.hash, search:document.querySelector('#skillSearch')?.value||'', first:document.querySelector('#skillAtlasResults .skill-atlas-card')?.dataset.skillCard||'', top:Math.round(el.getBoundingClientRect().top), wanted:Math.round(wanted)}; })()`);
  check(skillJump.hash === '#/tools' && skillJump.search === '权御' && skillJump.first === '权御' && Math.abs(skillJump.top - skillJump.wanted) <= 6, '从工具全页搜索点技能结果，会自动带入技能搜索并定位到技能图谱', JSON.stringify(skillJump));

  // v6.5：技能卡摘要的武将名直接链接到档案；“技阵”看类型 × 标签分布。
  const ownerLinkAudit = await evaluate(`(() => { const card=document.querySelector('#skillAtlasResults .skill-atlas-card[data-skill-card="权御"]'); const links=[...card.querySelectorAll('.skill-atlas-owners a')]; return {count:links.length, text:links[0]?.textContent||'', href:links[0]?.getAttribute('href')||'', inSummary:!!links[0]?.closest('summary')}; })()`);
  check(ownerLinkAudit.count === 1 && ownerLinkAudit.text === '魔孙权' && ownerLinkAudit.href === '#/general/g711' && ownerLinkAudit.inSummary, '技能卡摘要旁的相关武将名已链接到武将档案（权御 → 魔孙权 #/general/g711）', JSON.stringify(ownerLinkAudit));
  await click('#skillAtlasResults .skill-atlas-card[data-skill-card="权御"] .skill-atlas-owners a');
  await waitFor('location.hash === "#/general/g711" && document.querySelector(".general-hero h1")?.textContent === "魔孙权"', 5000, '技能卡摘要武将名进入武将档案');
  check(await evaluate('location.hash === "#/general/g711" && document.querySelector(".general-hero h1")?.textContent === "魔孙权" && !!document.querySelector(".skill-card")'), '点击技能卡摘要里的“魔孙权”直接进入对应武将档案，不用先展开技能卡');
  await click('.general-hero [data-action="toggle-general-bookmark"]');
  const generalBookmarked = await evaluate(`(() => { const btn=document.querySelector('.general-hero [data-action="toggle-general-bookmark"]'); const st=JSON.parse(localStorage.getItem('shalue.sgs.study.v1')); return {active:btn.classList.contains('is-bookmarked'), label:btn.querySelector('.bookmark-label')?.textContent||'', saved:(st.bookmarks||[]).some((b)=>b.key==='general:g711'&&b.type==='武将'&&b.title==='魔孙权')}; })()`);
  check(generalBookmarked.active && generalBookmarked.label.includes('已收藏') && generalBookmarked.saved, '武将档案可收藏：魔孙权进入书签并保存“武将”类型与档案路由', JSON.stringify(generalBookmarked));
  await go('#/tools', '#skillAtlas');
  await setInput('#skillSearch', '武圣'); await sleep(180);
  const wushengDiff = await evaluate(`(() => { const c=document.querySelector('#skillAtlasResults .skill-atlas-card[data-skill-card="武圣"]'); if(!c) return {ok:false, why:'no card'}; const sum=c.querySelector('summary'); if(!c.open) sum.click(); const d=c.querySelector('.skill-variant-diff'); const ds=d?.querySelector('summary'); if(d&&!d.open&&ds) ds.click(); return {ok:!!d&&c.querySelectorAll('.skill-variant-block').length===2, versions:c.querySelectorAll('.skill-variant-block').length, summary:ds?.textContent||'', ins:[...c.querySelectorAll('.skill-variant-diff ins')].map((x)=>x.textContent).join(''), panels:c.querySelectorAll('.skill-diff-grid > div').length, dels:c.querySelectorAll('.skill-variant-diff del').length}; })()`);
  check(wushengDiff.ok && wushengDiff.summary.includes('对比第 1 版原文') && wushengDiff.summary.includes('+') && wushengDiff.ins.includes('你使用的方片【杀】无距离限制') && wushengDiff.panels === 2, '同名不同文技能（武圣：关羽 / 界关羽）可展开逐字差异：并排第 1 版与本版，新增句高亮 <ins>，并显示 +/− 字数', JSON.stringify(wushengDiff));
  await setInput('#skillSearch', '天妒'); await sleep(180);
  const antiExample = await evaluate(`(() => { const c=document.querySelector('#skillAtlasResults .skill-atlas-card[data-skill-card="天妒"]'); if(!c) return {ok:false}; c.querySelector('summary').click(); const combo=c.querySelector('.curated-combo'); return {ok:!!combo&&combo.className.includes('is-caution'), title:combo?.querySelector('.curated-combo-head b')?.textContent||'', verdict:combo?.querySelector('.curated-combo-head span')?.textContent||'', text:combo?.textContent.includes('同将不等于触发链')||false, noLoop:combo?.textContent.includes('无伤循环')||false}; })()`);
  check(antiExample.ok && antiExample.title.includes('天妒 × 遗计') && antiExample.verdict === '反例辨析' && antiExample.text && antiExample.noLoop, '校订反例：天妒卡指出“天妒 × 遗计：同将不等于触发链”，避免把同将共存误读成稳定联动', JSON.stringify(antiExample));
  await click('[data-action="set-skill-atlas-view"][data-view="matrix"]');
  await waitFor('document.querySelectorAll(".skill-matrix-cell").length === 130 && !!document.querySelector(".skill-matrix-table")', 5000, '技阵渲染');
  const matrixAudit = await evaluate(`(() => { const cells=[...document.querySelectorAll('.skill-matrix-cell')]; const cell=(k,t)=>document.querySelector('.skill-matrix-cell[data-kind="'+k+'"][data-tag="'+t+'"]'); const txt=(sel)=>document.querySelector(sel)?.textContent.trim()||''; return {rows:document.querySelectorAll('.skill-matrix-table tbody tr').length, cols:document.querySelectorAll('.skill-matrix-table thead .matrix-tag-head').length, cells:cells.length, zero:cells.filter((x)=>x.disabled).length, nonzero:cells.filter((x)=>!x.disabled).length, triggerWine:cell('触发技','过牌')?.textContent.trim()||'', activeWine:cell('主动技','拆牌')?.textContent.trim()||'', triggerTotal:txt('[data-matrix-row-total="触发技"]'), wineTotal:txt('[data-matrix-col-total="过牌"]'), top:document.querySelector('.skill-matrix-summary')?.textContent||'', hasSearch:!!document.querySelector('#skillSearch'), viewActive:document.querySelector('.skill-view-btn.is-active')?.dataset.view||''}; })()`);
  check(matrixAudit.rows === 10 && matrixAudit.cols === 13 && matrixAudit.cells === 130 && matrixAudit.zero === 39 && matrixAudit.nonzero === 91 && matrixAudit.triggerWine === '137' && matrixAudit.activeWine === '136' && matrixAudit.triggerTotal === '363' && matrixAudit.wineTotal === '350' && matrixAudit.top.includes('1052') && matrixAudit.viewActive === 'matrix' && !matrixAudit.hasSearch, '技阵：10 类型 × 13 标签 = 130 格（39 空格 / 91 非空），触发技×过牌 137、主动技×拆牌 136；行合计触发技 363、列合计过牌 350，统计全部 1052 个技能名', JSON.stringify(matrixAudit));
  await assertNoOverflow('技阵 @1440');
  await jumpTo('.skill-matrix-wrap', 125); await sleep(200);
  await shot('desktop-skill-matrix.png');
  await click('.skill-matrix-cell[data-kind="触发技"][data-tag="过牌"]');
  await waitFor(`document.querySelector('#skillKindFilter')?.value==='触发技' && document.querySelector('#skillTagFilter')?.value==='过牌' && (document.querySelector('.skill-atlas-status')?.textContent||'').includes('137')`, 6000, '技阵交叉格跳到筛选后的技能卡');
  const crossAudit = await evaluate(`(() => { const cards=[...document.querySelectorAll('#skillAtlasResults .skill-atlas-card')]; return {kind:document.querySelector('#skillKindFilter')?.value||'', tag:document.querySelector('#skillTagFilter')?.value||'', cards:cards.length, status:document.querySelector('.skill-atlas-status')?.textContent||'', allMatch:cards.every((c)=>c.querySelector('.skill-atlas-kinds')?.textContent.includes('触发技') && c.querySelector('.skill-atlas-tags')?.textContent.includes('过牌'))}; })()`);
  check(crossAudit.kind === '触发技' && crossAudit.tag === '过牌' && crossAudit.cards === 12 && crossAudit.status.includes('137') && crossAudit.allMatch, '点击技阵“触发技 × 过牌 137”会回到技能卡并自动设置类型 + 标签筛选，12 张可见卡都同时带该类型与标签', JSON.stringify(crossAudit));
  await setViewport(390, 844, true); await sleep(150);
  await click('[data-action="set-skill-atlas-view"][data-view="matrix"]');
  await waitFor('!!document.querySelector(".skill-matrix-table")', 4000, '技阵 @390');
  await assertNoOverflow('技阵 @390');
  check(await evaluate('document.querySelector(".skill-matrix-scroll").scrollWidth > document.querySelector(".skill-matrix-scroll").clientWidth'), '技阵窄屏只在自身表格容器内横向滚动，不把页面撑宽');
  await setViewport(1440, 900, false); await sleep(150);

  // v6.12：道具价格计算器与月度攒灯方案模拟；v6.13 充值改为乘法倍率（基础100 × 倍率5 = 500元宝/元）。
  await jumpTo('#costCalculator', 150); await sleep(220); await shot('desktop-cost-calculator.png');
  const costAudit = await evaluate(`(() => { const cards=[...document.querySelectorAll('#costResults .cost-result-card')].map((x)=>x.textContent.replace(/\\s+/g,' ').trim()); const clean=(s)=>(s||'').replace(/\\s+/g,' ').trim(); return {exists:!!document.getElementById('costCalculator'), cards, chain:clean(document.querySelector('.cost-chain')?.textContent), plan:clean(document.querySelector('#planResults')?.textContent), planMet:!!document.querySelector('.plan-result-headline.is-met')}; })()`);
  check(costAudit.exists && costAudit.cards.length === 5 && costAudit.cards[0].includes('500 元宝') && costAudit.cards[0].includes('基础 100 × 倍率 5') && costAudit.cards[1].includes('300 元宝') && costAudit.cards[1].includes('¥0.6') && costAudit.cards[2].includes('¥0.75') && costAudit.cards[3].includes('¥0.75') && costAudit.cards[4].includes('¥6.75') && costAudit.cards[4].includes('3,375') && costAudit.chain.includes('10 盏祈福灯 ≈ 8 如意结 ≈ 8 同心结 ≈ 0.89 传世玉玺') && costAudit.plan.includes('还差 100 盏') && costAudit.plan.includes('¥60'), '道具价格计算器 v6.14 默认：基础100 × 充值倍率5 → 1元=500元宝；3折灯=300元宝/¥0.6；每灯0.8结→如意结/同心结¥0.75；9:1玉玺=¥6.75≈3375元宝；10灯≈8结≈0.89玉玺，目标100灯默认差100', JSON.stringify(costAudit));
  await setInput('[data-cost="rechargeMultiplier"]', '10'); await sleep(100);
  const costTen = await evaluate(`[...document.querySelectorAll('#costResults .cost-result-card')].map((x)=>x.textContent.replace(/\\s+/g,' ').trim())`);
  check(costTen[0].includes('1,000 元宝') && costTen[1].includes('¥0.3') && costTen[4].includes('¥3.38'), '充值倍率改10即时重算：基础100×10→1元=1000元宝、1灯300元宝=¥0.3、1玉玺=¥3.38（不用重新加载）', JSON.stringify(costTen));
  await click('[data-action="reset-cost-calc"]'); await sleep(150);
  check(await evaluate(`document.querySelector('[data-cost="rechargeMultiplier"]').value==='5' && document.querySelectorAll('#costResults .cost-result-card')[0].textContent.includes('500 元宝')`), '恢复默认示例可还原倍率5、基础100及全部结果');
  const planDefaults = await evaluate(`(() => { const v=(k)=>document.querySelector('[data-cost="'+k+'"]').value; const t=document.querySelector('.plan-fields').textContent; return {weeklyYuanbao:v('weeklyYuanbao'),weeklyMultiplier:v('weeklyMultiplier'),monthlyPrice:v('monthlyPrice'),monthlyYuanbao:v('monthlyYuanbao'),monthlyMultiplier:v('monthlyMultiplier'),treeYuanbaoPerDay:v('treeYuanbaoPerDay'),beanLampCap:v('beanLampCap'),tierMultipliers:[0,1,2,3,4,5].map((i)=>v('tierMult'+i)),labels:t.includes('招财树平均每天元宝数')&&t.includes('本月地主豆兑换上限灯数')}; })()`);
  check(planDefaults.weeklyYuanbao==='1200' && planDefaults.weeklyMultiplier==='5' && planDefaults.monthlyPrice==='30' && planDefaults.monthlyYuanbao==='3000' && planDefaults.monthlyMultiplier==='6' && planDefaults.treeYuanbaoPerDay==='120' && planDefaults.beanLampCap==='30' && planDefaults.tierMultipliers.join('|')==='1|1|1|1|1|1' && planDefaults.labels, 'v6.14 月度输入默认：周卡1200×倍率5；月卡30元/3000元宝×倍率6；招财树120元宝/天；6档位倍数均1；地主豆上限灯数30；标签已更新', JSON.stringify(planDefaults));
  await setInput('[data-cost="customTotalCny"]', '30'); await setInput('[data-cost="customQty"]', '12'); await sleep(100);
  const customAudit = await evaluate(`document.querySelector('.cost-custom-result').textContent.replace(/\\s+/g,' ').trim()`);
  check(customAudit.includes('¥2.5') && customAudit.includes('1,250 元宝'), '其他道具自定义换算：总价¥30 / 12个 → ¥2.5/个 ≈ 1250元宝/个（按当前1元=500元宝）', customAudit);
  await click('[data-action="reset-cost-calc"]'); await sleep(120);
  for (const [key, val] of [['weeklyCount','2'],['tier1','1'],['landlordBeans','7500'],['treeDays','30'],['otherLamps','1'],['targetLamps','150']]) await setInput(`[data-cost="${key}"]`, val);
  await click('[data-cost="monthlyCard"]'); await sleep(180);
  const planAudit = await evaluate(`(() => { const clean=(s)=>(s||'').replace(/\\s+/g,' ').trim(); return {text:clean(document.querySelector('#planResults')?.textContent), checked:document.querySelector('[data-cost="monthlyCard"]').checked, met:!!document.querySelector('.plan-result-headline.is-met')}; })()`);
  check(planAudit.checked && planAudit.text.includes('126 盏祈福灯') && planAudit.text.includes('¥84') && planAudit.text.includes('还差 24 盏') && planAudit.text.includes('¥14.4') && planAudit.text.includes('周卡 2 张') && planAudit.text.includes('1,200×5=6,000元宝') && planAudit.text.includes('3,000×6=18,000元宝') && planAudit.text.includes('30元档×1次×1倍 = 3,000元宝') && planAudit.text.includes('33,000元宝') && planAudit.text.includes('招财树：30 天 × 120 元宝/天 = 3,600元宝') && planAudit.text.includes('36,600元宝') && planAudit.text.includes('122') && planAudit.text.includes('126') && !planAudit.met, '月度方案 v6.14：2周卡×1200×5=12000 + 月卡3000×6=18000 + 30元档×1次×1倍=3000 → 充值33000元宝；招财树30天×120=3600并入灯池 → 36600÷300=122灯，另豆3灯+其他1灯=126灯，实付¥84、目标150差24≈再¥14.4', JSON.stringify(planAudit));
  await jumpTo('.plan-block', 150); await sleep(220); await shot('desktop-cost-plan.png');
  await setInput('[data-cost="tierMult1"]', '2'); await sleep(150);
  const planTierMult = await evaluate(`(() => { const clean=(s)=>(s||'').replace(/\s+/g,' ').trim(); return {text:clean(document.querySelector('#planResults')?.textContent),met:!!document.querySelector('.plan-result-headline.is-met')}; })()`);
  check(planTierMult.text.includes('136 盏祈福灯') && planTierMult.text.includes('还差 14 盏') && planTierMult.text.includes('¥8.4') && planTierMult.text.includes('39,600元宝') && planTierMult.text.includes('30元档×1次×2倍 = 6,000元宝') && !planTierMult.met, '充值档位倍数参与计算：30元档倍数1→2，其元宝3000→6000，总元宝36600→39600，合计灯126→136，差150目标24→14盏，追加约¥14.4→¥8.4', JSON.stringify(planTierMult));
  await setInput('[data-cost="targetLamps"]', '130'); await sleep(140);
  const planMet = await evaluate(`({met:!!document.querySelector('.plan-result-headline.is-met'),text:document.querySelector('.plan-result-headline')?.textContent.replace(/\s+/g,' ').trim()||''})`);
  check(planMet.met && planMet.text.includes('已达标，超出 6 盏'), '把目标改成130盏：方案结果即时切为已达标并显示超出6盏', JSON.stringify(planMet));
  await click('[data-action="reset-cost-calc"]'); await sleep(150);

  // v6.6：全局搜索（Ctrl+K）与间隔复习之外，检查统一索引、筛选和跨模块跳转。
  check(await evaluate('!!document.querySelector(".topbar-search") && document.querySelector(".topbar-search").getAttribute("aria-label").includes("Ctrl+K")'), '顶栏提供全局搜索入口并标注 Ctrl+K 快捷键');
  await evaluate('document.dispatchEvent(new KeyboardEvent("keydown",{key:"k",ctrlKey:true,bubbles:true}))');
  await waitFor('!!document.querySelector("#globalSearch") && !!document.querySelector(".global-search-dialog")', 3000, 'Ctrl+K 打开全局搜索');
  const globalBase = await evaluate(`(() => { const scope=document.querySelector(".global-scope")?.textContent||""; return {types:document.querySelectorAll("#globalSearchType option").length, scope, suggest:document.querySelectorAll("[data-action=global-suggest]").length, bodyLocked:document.body.classList.contains("modal-open")}; })()`);
  check(globalBase.scope.includes('牌名 43') && globalBase.scope.includes('武将 616') && globalBase.scope.includes('技能 1052') && globalBase.scope.includes('文史 544') && globalBase.types === 9 && globalBase.suggest >= 5 && globalBase.bodyLocked, '全局搜索索引覆盖牌名43 / 武将616 / 技能1052 / 文史544与机制、概念、模式、数值，共8类范围', JSON.stringify(globalBase));
  await setInput('#globalSearch', '权御'); await sleep(200);
  const globalSkill = await evaluate(`(() => { const first=document.querySelector("#globalSearchResults .global-result"); return {type:first?.querySelector(".global-result-type")?.textContent||"", title:first?.querySelector("b")?.textContent||"", count:document.querySelectorAll(".global-result").length}; })()`);
  check(globalSkill.type === '技能' && globalSkill.title === '权御' && globalSkill.count >= 1, '全局搜索“权御”：技能结果置顶，显示类型与摘要', JSON.stringify(globalSkill));
  await shot('desktop-global-search.png');
  await click('#globalSearchResults .global-result');
  await waitFor(`location.hash==='#/tools' && document.querySelector('#skillSearch')?.value==='权御' && document.querySelector('#skillAtlasResults .skill-atlas-card')?.dataset.skillCard==='权御' && !document.querySelector('#globalSearch')`, 5000, '全局搜索打开技能卡');
  check(await evaluate(`location.hash==='#/tools' && document.querySelector('#skillSearch')?.value==='权御' && document.querySelector('#skillAtlasResults .skill-atlas-card')?.dataset.skillCard==='权御' && !document.querySelector('.global-search-dialog')`), '全局搜索点技能结果：关闭弹层、回到工具并自动带入技能搜索，首卡为权御');
  await click('.topbar-search'); await waitFor('!!document.querySelector("#globalSearch")', 3000, '再次打开全局搜索');
  await evaluate('(() => { const s=document.querySelector("#globalSearchType"); s.value="牌名"; s.dispatchEvent(new Event("change",{bubbles:true})); return true; })()');
  await setInput('#globalSearch', '杀'); await sleep(200);
  const globalFilter = await evaluate(`(() => { const rows=[...document.querySelectorAll(".global-result")]; return {count:rows.length, allCards:rows.every((r)=>r.querySelector(".global-result-type")?.textContent==='牌名'), hasKill:rows.some((r)=>r.querySelector("b")?.textContent==='杀')}; })()`);
  check(globalFilter.count >= 1 && globalFilter.allCards && globalFilter.hasKill, '全局搜索可按类型筛选：选“牌名”搜“杀”只留下牌名结果，并包含杀', JSON.stringify(globalFilter));
  await evaluate('(() => { const s=document.querySelector("#globalSearchType"); s.value="all"; s.dispatchEvent(new Event("change",{bubbles:true})); return true; })()');
  await setInput('#globalSearch', '草船借箭'); await sleep(200);
  const globalCulture = await evaluate(`(() => { const first=document.querySelector("#globalSearchResults .global-result"); return {type:first?.querySelector(".global-result-type")?.textContent||"", title:first?.querySelector("b")?.textContent||""}; })()`);
  check(globalCulture.type === '典故辨析' && globalCulture.title.includes('草船借箭'), '全局搜索跨到文史：搜“草船借箭”命中典故辨析', JSON.stringify(globalCulture));
  await click('#globalSearchResults .global-result');
  await waitFor('location.hash === "#/encyclopedia" && !!document.querySelector(".encyclopedia-page") && !document.querySelector(".global-search-dialog")', 5000, '全局搜索跳到文史百科');
  check(await evaluate('location.hash === "#/encyclopedia" && !!document.querySelector(".encyclopedia-page") && !document.querySelector(".global-search-dialog") && !document.body.classList.contains("modal-open")'), '全局搜索点文史结果：关闭弹层并进入文史百科对应条目定位流程');
  await click('.topbar-search'); await waitFor('!!document.querySelector("#globalSearch")', 3000, '最近访问：打开全局搜索');
  await setInput('#globalSearch', ''); await sleep(150);
  const globalRecent = await evaluate(`({ hasTitle:!!document.querySelector(".global-recent-title"), text:document.querySelector(".global-search-results")?.textContent||"" })`);
  check(globalRecent.hasTitle && globalRecent.text.includes('权御') && globalRecent.text.includes('草船借箭'), '全局搜索清空关键词后显示最近访问，保存最近点开的技能与文史条目', JSON.stringify({ hasTitle: globalRecent.hasTitle, hasSkill: globalRecent.text.includes('权御'), hasCulture: globalRecent.text.includes('草船借箭') }));
  await click('.global-search-dialog .modal-close'); await sleep(150);
  check(await evaluate('!document.querySelector(".global-search-dialog") && !document.body.classList.contains("modal-open")'), '全局搜索可通过关闭按钮退出并解除弹层焦点锁');

  // v6.8：技能 / 武将 / 牌名书签、首页学习清单、Markdown / 打印版导出与 PWA 元数据。
  await go('#/home', '#homeBookmarks');
  await sleep(200);
  const bookmarkHome = await evaluate(`(() => { const sec=document.getElementById('homeBookmarks'); const items=[...sec.querySelectorAll('.bookmark-item')]; const text=sec.textContent; return {items:items.length, hasSkill:text.includes('权御'), hasGeneral:text.includes('魔孙权'), hasCard:text.includes('杀'), buttons:sec.querySelectorAll('[data-action^="export-study-"]').length, toc:document.querySelectorAll('.page-toc [data-toc-target]').length}; })()`);
  check(bookmarkHome.items >= 3 && bookmarkHome.hasSkill && bookmarkHome.hasGeneral && bookmarkHome.hasCard && bookmarkHome.buttons === 2 && bookmarkHome.toc === 6, '首页“我的书签与学习单”：权御（技能）、魔孙权（武将）、杀（牌名）三个收藏与两个导出按钮；首页目录 6 项', JSON.stringify(bookmarkHome));
  await jumpTo('#homeBookmarks', 98); await sleep(200); await shot('desktop-home-bookmarks.png');
  await click('[data-action="export-study-markdown"]'); await sleep(140);
  check((await evaluate('document.getElementById("toast").textContent')).includes('Markdown 学习笔记'), '首页导出 Markdown：生成包含书签与个人笔记的学习文件并提示成功');
  await click('[data-action="export-study-sheet"]'); await sleep(140);
  check((await evaluate('document.getElementById("toast").textContent')).includes('打印版复习单'), '首页导出打印版复习单：生成可打印 HTML 并提示打开后打印');
  const beforeRemove = await evaluate('document.querySelectorAll("#homeBookmarks .bookmark-item").length');
  await click('#homeBookmarks [data-action="remove-bookmark"][data-key="card:sha"]'); await sleep(180);
  const afterRemove = await evaluate('document.querySelectorAll("#homeBookmarks .bookmark-item").length');
  const removedFromStorage = await evaluate(`!JSON.parse(localStorage.getItem("shalue.sgs.study.v1")).bookmarks.some((b)=>b.key==='card:sha')`);
  check(afterRemove === beforeRemove - 1 && removedFromStorage, '书签可移除：首页删除“杀”后列表即时减少且 localStorage 同步', JSON.stringify({ beforeRemove, afterRemove, removedFromStorage }));
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.webmanifest'), 'utf8'));
  const swSource = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
  const indexSource = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const icon192 = fs.existsSync(path.join(root, 'assets', 'pwa', 'icon-192.png'));
  const icon512 = fs.existsSync(path.join(root, 'assets', 'pwa', 'icon-512.png'));
  check(manifest.name.includes('杀略') && manifest.display === 'standalone' && manifest.icons.length === 2 && icon192 && icon512 && indexSource.includes('manifest.webmanifest') && indexSource.includes("register('./sw.js')") && swSource.includes("shalue-sgs-v6.15.0") && swSource.includes('caches.match(request)'), 'PWA：manifest 含 192/512 图标、standalone，index 注册 sw.js；Service Worker 缓存壳并支持离线回退 / 资源缓存');

  await go('#/visitors', '.visitors-page');
  const visitorStatic = await evaluate(`(() => { const page=document.querySelector('.visitors-page'); const unavailable=page?.querySelector('.visitors-unavailable'); return {route:location.hash, title:document.title, meta:!!document.querySelector('meta[name="shalue-visitor-log"]'), unavailable:!!unavailable, text:unavailable?.textContent||'', login:!!document.querySelector('#visitorToken'), footer:!!document.querySelector('.site-footer a[href="#/visitors"]')}; })()`);
  check(visitorStatic.route === '#/visitors' && visitorStatic.title.includes('访客记录') && !visitorStatic.meta && !visitorStatic.login && visitorStatic.unavailable && visitorStatic.text.includes('静态站') && visitorStatic.text.includes('不会采集任何访客 IP') && visitorStatic.footer, '静态 GitHub Pages / file:// 版：访客页明确提示没有后端、不采集 IP、不发请求；不显示管理员登录框；页脚有“访客记录”入口', JSON.stringify(visitorStatic));

  const relevantConsoleErrors = consoleErrors.filter((t) => !/favicon|ERR_ABORTED|Failed to load resource.*ERR_FILE_NOT_FOUND/i.test(t));
  check(pageErrors.length === 0, '页面无未捕获异常', pageErrors.join(' | '));
  check(relevantConsoleErrors.length === 0, '控制台无报错', relevantConsoleErrors.join(' | '));
  return { checks: results.length };
}

try {
  const info = await main();
  console.log(results.join('\n'));
  console.log(`\n全部端到端检查通过 ✓  共 ${info.checks} 条断言；截图目录：docs/shots（共 ${fs.readdirSync(shotsDir).filter((f) => f.endsWith('.png')).length} 个 PNG）`);
} catch (err) {
  failure = err;
  console.error('\n端到端测试失败：', err && err.stack ? err.stack : err);
  if (results.length) console.error(results.join('\n'));
  if (consoleErrors.length) console.error('控制台错误：\n' + consoleErrors.join('\n'));
  if (pageErrors.length) console.error('页面异常：\n' + pageErrors.join('\n'));
} finally {
  try { if (cdp) await cdp.send('Browser.close'); } catch { /* ignore */ }
  try { if (child) child.kill(); } catch { /* ignore */ }
  await sleep(400);
  try { fs.rmSync(profile, { recursive: true, force: true }); } catch { /* Edge 可能仍占用 */ }
}
if (failure) process.exit(1);
