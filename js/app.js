/* 杀略 · 三国杀OL研习台 — 离线单页应用（原生 JavaScript，无外部依赖） */
(() => {
  'use strict';

  const DATA = window.SGS_DATA;
  const app = document.getElementById('app');
  const modalRoot = document.getElementById('modal-root');
  const toastEl = document.getElementById('toast');
  if (!DATA || !app) {
    if (app) app.innerHTML = '<main class="fatal-state"><h1>数据没有加载成功</h1><p>请确认 js/data.js 与 index.html 位于同一应用目录下。</p></main>';
    return;
  }

  const { cards, deck, groups, factions, generals, questions, meta, mechanics } = DATA;
  const STORAGE_KEY = 'shalue.sgs.study.v1';
  const MODES = ['cards', 'skills', 'mixed'];
  const MODE_META = {
    cards: { label: '卡牌识记', short: '只练牌堆', icon: 'cards', desc: '牌堆结构、花色点数与卡牌规则，8 题一轮。' },
    skills: { label: '技能理解', short: '只练技能', icon: 'generals', desc: '从界限突破到魔系列，技能归属、原文识别与关键词，8 题一轮。' },
    mixed: { label: '综合演练', short: '卡牌 + 技能', icon: 'target', desc: '卡牌 4 题 + 技能 4 题，检验综合记忆。' },
    mistakes: { label: '错题重练', short: '只练错题', icon: 'book', desc: '从错题本中按错次与时间抽题，答对即移出，最多 8 题。' },
    review: { label: '间隔复习', short: '到期复习', icon: 'rotate', desc: '到期复习：答对后按 1→3→7→15→30→60 天逐步拉开，答错回到今天。' }
  };

  // ───────────────────────────── 基础常量、图标 ─────────────────────────────

  const ICONS = {
    home: '<path d="M3 10.8 12 3l9 7.8"/><path d="M5 9.5V21h14V9.5"/><path d="M9.5 21v-6h5v6"/>',
    cards: '<rect x="7" y="3" width="12" height="16" rx="2"/><path d="M4 7v12a2 2 0 0 0 2 2h10"/>',
    generals: '<circle cx="12" cy="8" r="4"/><path d="M4 21c.8-4 3.6-6 8-6s7.2 2 8 6"/>',
    quiz: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="m8.5 12 2.4 2.4 4.8-5"/>',
    arrowRight: '<path d="M5 12h14"/><path d="m13 6 6 6-6 6"/>',
    arrowLeft: '<path d="M19 12H5"/><path d="m11 18-6-6 6-6"/>',
    chevronLeft: '<path d="m15 18-6-6 6-6"/>',
    chevronRight: '<path d="m9 18 6-6-6-6"/>',
    arrowUpRight: '<path d="M7 17 17 7"/><path d="M8 7h9v9"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
    close: '<path d="m6 6 12 12M18 6 6 18"/>',
    check: '<path d="m5 12.5 4.2 4.2L19 6.5"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><path d="M12 7.5h.01"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    layers: '<path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 12 9 5 9-5"/><path d="m3 16 9 5 9-5"/>',
    grid: '<rect x="3" y="3" width="7" height="7" rx="1.3"/><rect x="14" y="3" width="7" height="7" rx="1.3"/><rect x="3" y="14" width="7" height="7" rx="1.3"/><rect x="14" y="14" width="7" height="7" rx="1.3"/>',
    stats: '<path d="M20 20H4"/><path d="M6 20v-7"/><path d="M12 20V6"/><path d="M18 20V10"/>',
    rotate: '<path d="M20 7v5h-5"/><path d="M19 12a7.5 7.5 0 1 0-2.2 6"/>',
    trophy: '<path d="M8 21h8"/><path d="M12 17v4"/><path d="M7 4h10v5a5 5 0 0 1-10 0V4Z"/><path d="M7 6H4v1a3 3 0 0 0 3 3"/><path d="M17 6h3v1a3 3 0 0 1-3 3"/>',
    book: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5v-16Z"/><path d="M4 19a2 2 0 0 1 2-2h14"/>',
    spark: '<path d="m12 3 1.6 5.4L19 10l-5.4 1.6L12 17l-1.6-5.4L5 10l5.4-1.6L12 3Z"/><path d="m19 16 .8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8L19 16Z"/>',
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none"/>',
    eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="3"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    upload: '<path d="M12 16V4"/><path d="m7 9 5-5 5 5"/><path d="M4 17v3h16v-3"/>',
    download: '<path d="M12 4v12"/><path d="m7 11 5 5 5-5"/><path d="M4 20h16"/>',
    edit: '<path d="M4 20h4l11-11-4-4L4 16v4Z"/><path d="m13.5 6.5 4 4"/>',
    trash: '<path d="M4 7h16"/><path d="M9 7V4h6v3"/><path d="M6 7l1 13h10l1-13"/><path d="M10 11v6M14 11v6"/>',
    note: '<path d="M5 4h14v13H9l-4 4V4Z"/><path d="M9 9h6M9 13h4"/>',
    image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="m21 15-5-5L5 20"/>',
    filter: '<path d="M4 6h16M7 12h10M10 18h4"/>',
    compass: '<circle cx="12" cy="12" r="9"/><path d="m16 8-2.3 5.7L8 16l2.3-5.7L16 8Z"/>',
    map: '<path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3V6Z"/><path d="M9 3v15M15 6v15"/>'
  };

  function icon(name, size = 18, stroke = 1.8) {
    return `<svg class="icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ''}</svg>`;
  }

  const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const pad2 = (n) => String(n).padStart(2, '0');
  const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
  const PINYIN_MAP = DATA.pinyinMap || {};
  function pinyinSearchText(text) {
    const full = [], initials = [];
    for (const ch of String(text || '')) {
      const lower = ch.toLowerCase();
      if (PINYIN_MAP[ch]) {
        full.push(PINYIN_MAP[ch]);
        initials.push(PINYIN_MAP[ch][0]);
      } else if (/[a-z0-9]/.test(lower)) {
        full.push(lower);
        initials.push(lower);
      }
    }
    return { full: full.join(''), initials: initials.join('') };
  }
  function fuzzyTextMatch(text, term) {
    if (!term) return true;
    const hay = String(text || '').toLowerCase();
    const parts = term.split(/\s+/).filter(Boolean);
    return parts.every((part) => hay.includes(part));
  }
  function pinyinTargetMatch(targets, term) {
    const compact = String(term || '').replace(/\s+/g, '').toLowerCase();
    if (!compact || !/[a-z]/.test(compact)) return false;
    return targets.some((target) => {
      const py = pinyinSearchText(target);
      return py.full.includes(compact) || py.initials.includes(compact);
    });
  }
  // 武将搜索用的拼音音节：每个汉字一个音节，连续拉丁字母/数字（如 SP）合成一个音节。
  // 支持“全拼 / 全首字母 / 首字母与全拼混输”，并只从姓名开头匹配缩写（避免 lb 命中孙鲁班）。
  function pinyinSyllables(text) {
    const parts = [];
    let ascii = '';
    const flush = () => { if (ascii) { parts.push(ascii); ascii = ''; } };
    for (const ch of String(text || '').toLowerCase()) {
      if (PINYIN_MAP[ch]) { flush(); parts.push(PINYIN_MAP[ch]); }
      else if (/[a-z0-9]/.test(ch)) ascii += ch;
      else flush();
    }
    flush();
    return parts;
  }
  function pinyinSegmentsMatch(parts, q) {
    let positions = new Set([0]);
    for (const syllable of parts) {
      const next = new Set();
      for (const at of positions) {
        if (q.startsWith(syllable, at)) next.add(at + syllable.length);
        if (q[at] === syllable[0]) next.add(at + 1);
      }
      if (next.has(q.length)) return true;
      if (!next.size) return false;
      positions = next;
    }
    return positions.has(q.length);
  }
  function pinyinNameScore(text, q) {
    if (!q || !/^[a-z0-9]+$/.test(q)) return 0;
    const parts = pinyinSyllables(text);
    if (!parts.length) return 0;
    const full = parts.join('');
    const initials = parts.map((part) => part[0]).join('');
    if (initials === q) return 1000;
    if (full === q) return 990;
    if (initials.startsWith(q)) return 940;
    if (full.startsWith(q)) return 930;
    if (pinyinSegmentsMatch(parts, q)) return 900;
    // 完整的长全拼可以匹配去掉“界 / 神 / SP / 族 / 谋”等前缀后的名字；短缩写只从开头匹配。
    if (q.length >= 4) {
      for (let start = 1; start < parts.length; start += 1) {
        if (pinyinSegmentsMatch(parts.slice(start), q)) return 850;
      }
    }
    return 0;
  }
  function nameTextScore(name, q) {
    const n = String(name || '').toLowerCase();
    if (!q) return 0;
    if (n === q) return 1010;
    if (n.startsWith(q)) return 960;
    if (n.includes(q)) return 900;
    return 0;
  }
  function generalNameScore(g, q) {
    return Math.max(nameTextScore(g.name, q), pinyinNameScore(g.name, q));
  }
  function generalHonorScore(g, q) {
    const h = String(g.honor || '').toLowerCase();
    if (!h) return 0;
    return Math.max(nameTextScore(h, q), pinyinNameScore(h, q));
  }
  function generalSkillScore(g, q) {
    let best = 0;
    for (const s of g.skills) best = Math.max(best, nameTextScore(s.name, q), pinyinNameScore(s.name, q));
    return best;
  }
  const SUIT_ORDER = ['heart', 'diamond', 'club', 'spade'];
  const SUIT_META = {
    heart: { glyph: '♥', label: '红桃', color: 'red' },
    diamond: { glyph: '♦', label: '方片', color: 'red' },
    club: { glyph: '♣', label: '梅花', color: 'black' },
    spade: { glyph: '♠', label: '黑桃', color: 'black' }
  };
  const CATEGORY_META = {
    basic: { label: '基本牌', color: '#b1493a', soft: '#f3d7c9' },
    trick: { label: '锦囊牌', color: '#3a8174', soft: '#d9eae2' },
    equip: { label: '装备牌', color: '#a17a45', soft: '#efe1c9' }
  };
  const CATEGORY_FILTERS = [
    { key: 'all', label: '全部' },
    { key: 'basic', label: '基本牌' },
    { key: 'trick', label: '锦囊牌' },
    { key: 'equip', label: '装备牌' }
  ];
  const SUB_FILTERS = {
    trick: [
      { key: 'all', label: '全部锦囊' },
      { key: 'ordinary', label: '普通锦囊' },
      { key: 'delayed', label: '延时锦囊' }
    ],
    equip: [
      { key: 'all', label: '全部装备' },
      { key: 'weapon', label: '武器' },
      { key: 'armor', label: '防具' },
      { key: 'horse', label: '坐骑' }
    ]
  };

  const CARD_BY_ID = new Map(cards.map((c) => [c.id, c]));
  const CARD_BY_NAME = new Map(cards.map((c) => [c.name, c]));
  function yearLabel(year) { return Number(year) === 0 ? '经典旧将' : String(year); }
  const BUILTIN_GENERALS = generals.map((g) => ({ ...g, builtin: true })).sort((a, b) => (b.year - a.year) || String(b.releaseDate || '').localeCompare(String(a.releaseDate || '')) || a.name.localeCompare(b.name, 'zh-Hans-CN'));
  // 武将库 = 内置全量已上线武将（含经典旧将）+ 用户自建武将；导入/编辑后会随时重建。
  let GENERALS = [];
  let GENERAL_BY_ID = new Map();
  let GENERAL_VIEW = GENERAL_BY_ID;
  let ALL_SKILLS = [];
  let DYNAMIC_BANK = { cards: [], skills: [] };
  let QUESTION_BANK = { cards: [], skills: [] };

  // ───────────────────────────── 预计算统计 ─────────────────────────────

  const DECK_STATS = {
    total: deck.length,
    byCategory: { basic: 0, trick: 0, equip: 0 },
    byGroup: {},
    bySuit: { heart: 0, diamond: 0, club: 0, spade: 0 },
    byRank: Object.fromEntries(RANKS.map((r) => [r, 0])),
    suitCategory: Object.fromEntries(SUIT_ORDER.map((s) => [s, { basic: 0, trick: 0, equip: 0 }])),
    names: new Map()
  };
  const CARD_STATS = new Map();
  for (const card of cards) {
    CARD_STATS.set(card.id, {
      suits: { heart: 0, diamond: 0, club: 0, spade: 0 },
      bySuit: { heart: [], diamond: [], club: [], spade: [] },
      positions: []
    });
  }
  for (const item of deck) {
    const card = CARD_BY_ID.get(item.cardId);
    DECK_STATS.byCategory[card.category] += 1;
    DECK_STATS.byGroup[card.group] = (DECK_STATS.byGroup[card.group] || 0) + 1;
    DECK_STATS.bySuit[item.suit] += 1;
    DECK_STATS.byRank[item.rank] += 1;
    DECK_STATS.suitCategory[item.suit][card.category] += 1;
    DECK_STATS.names.set(card.name, (DECK_STATS.names.get(card.name) || 0) + 1);
    const st = CARD_STATS.get(card.id);
    st.suits[item.suit] += 1;
    st.bySuit[item.suit].push(item.rank);
    st.positions.push({ suit: item.suit, rank: item.rank });
  }
  // A guard so a data edit that breaks totals is loud in the console without taking the page down.
  if (DECK_STATS.total !== 160) console.warn('牌堆数据不是 160 张，请运行 tools/build-data.mjs 校验。');

  const GROUP_FILTER_COUNTS = (() => {
    const out = {
      trick: { all: { names: 0, total: 0 }, ordinary: { names: 0, total: 0 }, delayed: { names: 0, total: 0 } },
      equip: { all: { names: 0, total: 0 }, weapon: { names: 0, total: 0 }, armor: { names: 0, total: 0 }, horse: { names: 0, total: 0 } }
    };
    cards.forEach((c) => {
      const total = DECK_STATS.names.get(c.name) || 0;
      if (c.category === 'trick') {
        out.trick.all.names += 1; out.trick.all.total += total;
        out.trick[c.group].names += 1; out.trick[c.group].total += total;
      }
      if (c.category === 'equip') {
        out.equip.all.names += 1; out.equip.all.total += total;
        const key = c.group.startsWith('horse') ? 'horse' : c.group;
        out.equip[key].names += 1; out.equip[key].total += total;
      }
    });
    return out;
  })();

  // ───────────────────────────── 学习状态（localStorage） ─────────────────────────────

  function todayKey() {
    const d = new Date();
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  }
  function dateKeyAfter(days) {
    const d = new Date();
    d.setDate(d.getDate() + Math.max(0, Math.floor(Number(days) || 0)));
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  }
  function freshStats() { return { answered: 0, correct: 0, sessions: 0, best: 0 }; }
  function defaultDaily() { return { date: todayKey(), matrix: false, general: false, quiz: false }; }
  function defaultStudy() {
    return {
      viewedCards: [], masteredCards: [], viewedGenerals: [], masteredGenerals: [],
      inlineAnswers: {}, quizStats: { cards: freshStats(), skills: freshStats(), mixed: freshStats(), mistakes: freshStats(), review: freshStats() },
      lastVisited: null, daily: defaultDaily(), anchorIndex: 0,
      customGenerals: [], notes: {}, mistakeBook: {}, mistakeCleared: 0,
      reviewBook: {}, recentOpens: [], bookmarks: []
    };
  }
  function loadStudy() {
    const base = defaultStudy();
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return base;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return base;
      const s = { ...base, ...parsed };
      for (const key of ['viewedCards', 'masteredCards', 'viewedGenerals', 'masteredGenerals']) {
        s[key] = Array.from(new Set(Array.isArray(parsed[key]) ? parsed[key] : []));
      }
      s.inlineAnswers = parsed.inlineAnswers && typeof parsed.inlineAnswers === 'object' ? parsed.inlineAnswers : {};
      s.customGenerals = Array.isArray(parsed.customGenerals) ? parsed.customGenerals : [];
      s.notes = parsed.notes && typeof parsed.notes === 'object' && !Array.isArray(parsed.notes) ? parsed.notes : {};
      s.mistakeBook = parsed.mistakeBook && typeof parsed.mistakeBook === 'object' && !Array.isArray(parsed.mistakeBook) ? parsed.mistakeBook : {};
      s.mistakeCleared = Math.max(0, Math.floor(Number(parsed.mistakeCleared) || 0));
      s.reviewBook = parsed.reviewBook && typeof parsed.reviewBook === 'object' && !Array.isArray(parsed.reviewBook) ? parsed.reviewBook : {};
      s.recentOpens = Array.isArray(parsed.recentOpens) ? parsed.recentOpens.filter((k) => typeof k === 'string').slice(0, 12) : [];
      s.bookmarks = Array.isArray(parsed.bookmarks) ? parsed.bookmarks.filter((b) => b && typeof b.key === 'string' && typeof b.title === 'string').slice(0, 200) : [];
      for (const mode of Object.keys(MODE_META)) s.quizStats[mode] = { ...freshStats(), ...(parsed.quizStats && parsed.quizStats[mode] ? parsed.quizStats[mode] : {}) };
      s.lastVisited = parsed.lastVisited && typeof parsed.lastVisited === 'object' ? parsed.lastVisited : null;
      s.anchorIndex = Number.isInteger(parsed.anchorIndex) ? parsed.anchorIndex : 0;
      s.daily = parsed.daily && typeof parsed.daily === 'object' ? parsed.daily : defaultDaily();
      return s;
    } catch (err) {
      return base;
    }
  }
  let lastSaveError = '';
  function saveStudy() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(study));
      lastSaveError = '';
      return true;
    } catch (err) {
      // 私密模式、空间已满或存储不可用时，本次会话仍可继续，但要让用户知道没有落盘。
      lastSaveError = err && err.name === 'QuotaExceededError' ? '浏览器本地空间不足，请导出备份并精简自定义图片或笔记。' : '浏览器禁止了本地存储，本次修改可能无法在刷新后保留。';
      return false;
    }
  }
  let study = loadStudy();
  function ensureDaily() {
    if (!study.daily || study.daily.date !== todayKey()) {
      study.daily = defaultDaily();
      saveStudy();
    }
  }
  function markDaily(key) {
    ensureDaily();
    if (!study.daily[key]) { study.daily[key] = true; saveStudy(); }
  }
  const has = (list, id) => Array.isArray(list) && list.includes(id);
  function addUnique(list, id) { if (!list.includes(id)) { list.push(id); return true; } return false; }
  function toggleInList(list, id) {
    const i = list.indexOf(id);
    if (i >= 0) { list.splice(i, 1); return false; }
    list.push(id); return true;
  }
  function isBookmarked(key) { return (study.bookmarks || []).some((b) => b.key === key); }
  function toggleBookmark(entry) {
    if (!Array.isArray(study.bookmarks)) study.bookmarks = [];
    const at = study.bookmarks.findIndex((b) => b.key === entry.key);
    if (at >= 0) { study.bookmarks.splice(at, 1); saveStudy(); return false; }
    study.bookmarks.push({ ...entry, at: new Date().toISOString() });
    saveStudy();
    return true;
  }
  function updateBookmarkButton(el, added, onLabel, offLabel) {
    if (!el) return;
    el.classList.toggle('is-bookmarked', added);
    el.setAttribute('aria-pressed', String(added));
    const label = el.querySelector('.bookmark-label');
    if (label) label.textContent = added ? onLabel : offLabel;
  }
  function dayNumber() {
    const now = new Date();
    const start = new Date(now.getFullYear(), 0, 0);
    return Math.floor((now - start) / 86400000);
  }
  function todayGeneral() {
    const i = ((dayNumber() % GENERALS.length) + GENERALS.length) % GENERALS.length;
    return GENERALS[i];
  }
  function overallStats() {
    let answered = 0, correct = 0, sessions = 0;
    for (const mode of Object.keys(study.quizStats)) {
      answered += study.quizStats[mode].answered || 0;
      correct += study.quizStats[mode].correct || 0;
      sessions += study.quizStats[mode].sessions || 0;
    }
    return { answered, correct, sessions, accuracy: answered ? Math.round((correct / answered) * 100) : null };
  }

  // ───────────────────────────── 路由与应用状态 ─────────────────────────────

  const state = {
    cardView: 'grid',
    cardMatrixMode: 'board',
    cardCategory: 'all',
    cardGroup: 'all',
    cardSearch: '',
    generalFaction: 'all',
    generalYear: 'all',
    generalFamily: 'all',
    generalRole: 'all',
    generalScope: 'all',
    generalSearch: '',
    generalLimit: 24,
    glossarySearch: '',
    conceptSearch: '',
    conceptGroup: 'all',
    modeTab: 'identity',
    peixiu: { mapId: null, start: null, removed: [] },
    quizSession: null,
    cultureSearch: '',
    toolsSearch: '',
    skillSearch: '',
    skillKind: 'all',
    skillTag: 'all',
    skillAtlasLimit: 12,
    skillAtlasView: 'cards',
    globalSearch: '',
    globalType: 'all',
    visitorToken: '', visitorData: null, visitorError: '', visitorLoading: false,
    breakthroughPair: 'g158|g587',
    costCalc: {
      baseYuanbaoPerRmb: 100, rechargeMultiplier: 5, lampFace: 1000, lampDiscount: 3,
      ruyiPerLamp: 0.8, ruyiToTong: 1, tongToYuxi: 9,
      weeklyCount: 0, weeklyPrice: 12, weeklyYuanbao: 1200, weeklyMultiplier: 5,
      monthlyCard: false, monthlyPrice: 30, monthlyYuanbao: 3000, monthlyMultiplier: 6,
      tierCounts: [0, 0, 0, 0, 0, 0], tierMultipliers: [1, 1, 1, 1, 1, 1], extraYuanbao: 0,
      landlordBeans: 0, beansPerLamp: 2500, beanLampCap: 30,
      treeDays: 0, treeYuanbaoPerDay: 120, otherLamps: 0, targetLamps: 100,
      customName: '自定义道具', customTotalCny: 0, customQty: 0
    }
  };
  let encyclopediaSearchRecords = [];
  let toolsSearchRecords = [];

  function parseRoute() {
    const raw = location.hash.replace(/^#\/?/, '');
    const [pathPart] = raw.split('?');
    const segments = pathPart.split('/').filter(Boolean).map((s) => { try { return decodeURIComponent(s); } catch (err) { return s; } });
    const first = segments[0] || 'home';
    if (first === 'home') return { name: 'home' };
    if (first === 'cards') return { name: 'cards' };
    if (first === 'card' && segments[1]) return { name: 'card', id: segments[1] };
    if (first === 'generals') return { name: 'generals' };
    if (first === 'general' && segments[1]) return { name: 'general', id: segments[1] };
    if (first === 'encyclopedia') return { name: 'encyclopedia' };
    if (first === 'tools') return { name: 'tools' };
    if (first === 'quiz') return { name: 'quiz' };
    if (first === 'visitors') return { name: 'visitors' };
    return { name: 'notfound' };
  }
  function navigate(hash) {
    if (location.hash === hash) renderApp({ scrollTop: true });
    else location.hash = hash;
  }
  function currentRoute() { return parseRoute(); }

  // ───────────────────────────── 小题库（静态 + 运行时动态） ─────────────────────────────

  function makeRng(seed) {
    let t = seed >>> 0;
    return () => {
      t += 0x6D2B79F5;
      let r = Math.imul(t ^ (t >>> 15), 1 | t);
      r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
      return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
  }
  function seededShuffle(list, rng) {
    const a = [...list];
    for (let i = a.length - 1; i > 0; i -= 1) {
      const j = Math.floor(rng() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  function shuffle(list) {
    const a = [...list];
    for (let i = a.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  function sample(list, n) { return shuffle(list).slice(0, n); }

  // ───────────────────────────── 武将库：内置 + 自建/导入 ─────────────────────────────

  const FACTION_ALIASES = {
    wei: 'wei', 魏: 'wei', 曹魏: 'wei', shu: 'shu', 蜀: 'shu', 蜀汉: 'shu',
    wu: 'wu', 吴: 'wu', 东吴: 'wu', qun: 'qun', 群: 'qun', 群雄: 'qun', shen: 'shen', 神: 'shen', 神将: 'shen'
  };
  function normalizeImageRef(value) {
    const v = String(value || '').trim();
    if (!v) return '';
    if (/^data:image\/(?:png|jpe?g|webp|gif);base64,/i.test(v) || /^https?:\/\//i.test(v) || v.startsWith('assets/')) return v;
    return '';
  }
  function placeholderPortrait(name, factionKey) {
    const f = factions[factionKey] || factions.qun;
    const ch = Array.from(String(name || '将').trim())[0] || '将';
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 760"><defs><radialGradient id="g" cx="50%" cy="32%" r="80%"><stop offset="0" stop-color="${f.color}"/><stop offset="1" stop-color="#18221e"/></radialGradient></defs><rect width="600" height="760" fill="url(#g)"/><circle cx="300" cy="305" r="186" fill="none" stroke="#f3d9a3" stroke-opacity=".35" stroke-width="2"/><circle cx="300" cy="305" r="150" fill="#0d1714" fill-opacity=".26"/><text x="300" y="411" text-anchor="middle" font-family="KaiTi,STKaiti,serif" font-size="212" font-weight="700" fill="#f6e6c5">${esc(ch)}</text><text x="300" y="624" text-anchor="middle" font-family="Noto Serif SC,SimSun,serif" font-size="44" font-weight="700" fill="#f6e6c5">${esc(f.label)} · ${esc(name)}</text><text x="300" y="676" text-anchor="middle" font-family="Microsoft YaHei,sans-serif" font-size="21" letter-spacing="4" fill="#d7c29c" fill-opacity=".75">我 的 武 将 库</text></svg>`;
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }
  function newCustomId(taken = []) {
    let id = '';
    do { id = `my-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`; } while (taken.includes(id) || GENERAL_BY_ID.has(id) || BUILTIN_GENERALS.some((g) => g.id === id));
    return id;
  }
  function customGuideFromSkills(skills) {
    const guides = [];
    const timings = [];
    const kinds = new Map();
    const mechs = [];
    for (const s of skills || []) {
      if (s.timing && !['按技能原文', '常驻生效'].includes(s.timing)) {
        for (const t of s.timing.split(' · ')) if (!timings.includes(t)) timings.push(t);
      }
      for (const k of s.kind.split(' · ')) kinds.set(k, (kinds.get(k) || 0) + 1);
      for (const m of s.mechanics || []) if (!mechs.includes(m)) mechs.push(m);
    }
    if (timings.length) guides.push(`发动窗口：${timings.slice(0, 4).join('；')}${timings.length > 4 ? '…' : ''}。`);
    if (kinds.size) guides.push('技能结构：' + [...kinds.entries()].map(([k, n]) => `${n} 个${k}`).join('、') + '。');
    if (mechs.length) guides.push(`关键词：${mechs.slice(0, 7).join('、')}。`);
    if (!guides.length) guides.push('还没有技能，可在编辑面板补充技能名称与原文。');
    return guides;
  }
  function normalizeCustomGeneral(raw) {
    if (!raw || typeof raw !== 'object') throw new Error('不是有效的武将对象');
    const name = String(raw.name ?? '').trim().slice(0, 40);
    if (!name) throw new Error('缺少武将名');
    const fkey = FACTION_ALIASES[String(raw.faction || '').trim().toLowerCase()] || FACTION_ALIASES[String(raw.faction || '').trim()];
    if (!fkey) throw new Error(`势力无效：${raw.faction || '（空）'}（支持 wei/shu/wu/qun/shen 或 魏/蜀/吴/群/神）`);
    const hp = Number(raw.hp);
    if (!Number.isInteger(hp) || hp < 1 || hp > 30) throw new Error('体力上限应为 1–30 的整数');
    const gender = ['男', '女', '—'].includes(raw.gender) ? raw.gender : '男';
    const rawSkills = Array.isArray(raw.skills) ? raw.skills : [];
    if (rawSkills.length > 16) throw new Error('技能数量过多（最多 16 个）');
    const skills = rawSkills.map((s, idx) => {
      if (!s || typeof s !== 'object') throw new Error(`第 ${idx + 1} 个技能无效`);
      const sname = String(s.name ?? '').trim().slice(0, 30);
      const rule = String(s.rule ?? '').trim().slice(0, 4000);
      if (!sname) throw new Error(`第 ${idx + 1} 个技能缺少名称`);
      if (!rule) throw new Error(`技能「${sname}」缺少技能原文`);
      const tagsRaw = Array.isArray(s.tags) ? s.tags : String(s.tags || '').split(/[，,、;；\s]+/);
      const tags = Array.from(new Set(tagsRaw.map((x) => String(x).trim()).filter(Boolean))).slice(0, 8);
      return {
        id: `user-skill-${idx + 1}`, name: sname, kind: String(s.kind || '主动技').trim().slice(0, 30) || '主动技',
        timing: String(s.timing || '按技能原文').trim().slice(0, 80) || '按技能原文',
        tags: tags.length ? tags : ['自建'], rule, strategy: String(s.strategy || '').trim().slice(0, 1200),
        mechanics: mechanics.filter((m) => m.name.length <= 18 && rule.includes(m.name)).map((m) => m.name).slice(0, 8)
      };
    });
    if (!skills.length) throw new Error(`「${name}」至少需要 1 个技能（含名称与技能原文）`);
    const rawSkins = Array.isArray(raw.skins) ? raw.skins : [];
    if (rawSkins.length > 24) throw new Error('皮肤图片过多（最多 24 张）');
    const skins = [];
    rawSkins.forEach((s, idx) => {
      const src = typeof s === 'string' ? s : (s && (s.image || s.url || s.file || s.src));
      const image = normalizeImageRef(src);
      if (!image) return;
      skins.push({ id: `user-skin-${idx + 1}`, name: String((s && s.name) || `皮肤 ${idx + 1}`).trim().slice(0, 40) || `皮肤 ${idx + 1}`, form: 1, file: image, custom: true });
    });
    const art = normalizeImageRef(raw.art || raw.portrait || raw.image) || placeholderPortrait(name, fkey);
    const rawDate = String(raw.releaseDate || '').trim();
    const releaseDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : todayKey();
    const year = Number(releaseDate.slice(0, 4));
    const tagline = String(raw.tagline || raw.summary || '我的自建武将').trim().slice(0, 100) || '我的自建武将';
    const summary = String(raw.summary || raw.tagline || '由我导入 / 新建的武将，欢迎补充技能原文、皮肤与心得。').trim().slice(0, 300) || '我的自建武将';
    const bio = String(raw.bio || '暂无小传，可在编辑面板补充。').trim().slice(0, 800) || '暂无小传。';
    const rawId = String(raw.id || '').trim();
    const id = /^[a-zA-Z0-9_-]{2,48}$/.test(rawId) ? rawId : '';
    return {
      id, custom: true, builtin: false, name, faction: fkey, hp, gender,
      quality: String(raw.quality || '自建').trim().slice(0, 16) || '自建',
      releaseDate, year: Number.isFinite(year) ? year : new Date().getFullYear(),
      pack: String(raw.pack || raw.series || '我的自建').trim().slice(0, 40) || '我的自建',
      family: '我的自建', series: String(raw.series || raw.pack || '我的自建').trim().slice(0, 60) || '我的自建',
      tagline, summary, bio, artist: String(raw.artist || '用户导入').trim().slice(0, 40) || '用户导入',
      skills, skins, art, guide: Array.isArray(raw.guide) && raw.guide.length ? raw.guide.map(String).slice(0, 6) : customGuideFromSkills(skills),
      sourceNote: '', userAdded: true
    };
  }
  function customIds() { return (study.customGenerals || []).map((g) => g.id); }
  function rebuildLibrary() {
    const customs = (study.customGenerals || []).map((g) => ({
      ...g, builtin: false, custom: true, family: '我的自建',
      art: g.art || placeholderPortrait(g.name, g.faction), guide: g.guide || customGuideFromSkills(g.skills)
    }));
    GENERALS = [...BUILTIN_GENERALS, ...customs].map((g, index) => ({ ...g, index }));
    GENERAL_BY_ID = new Map(GENERALS.map((g) => [g.id, g]));
    GENERAL_VIEW = GENERAL_BY_ID;
    ALL_SKILLS = GENERALS.flatMap((g) => g.skills.map((s, i) => ({ ...s, generalId: g.id, generalName: g.name, faction: g.faction, skillIndex: i })));
    DYNAMIC_BANK = buildDynamicBank();
    QUESTION_BANK = {
      cards: [...questions.filter((q) => q.domain === 'cards'), ...DYNAMIC_BANK.cards],
      skills: [...questions.filter((q) => q.domain === 'skills'), ...DYNAMIC_BANK.skills]
    };
    study.viewedCards = study.viewedCards.filter((id) => CARD_BY_ID.has(id));
    study.masteredCards = study.masteredCards.filter((id) => CARD_BY_ID.has(id));
    study.viewedGenerals = study.viewedGenerals.filter((id) => GENERAL_BY_ID.has(id));
    study.masteredGenerals = study.masteredGenerals.filter((id) => GENERAL_BY_ID.has(id));
    if (study.lastVisited) {
      if (study.lastVisited.type === 'general' && !GENERAL_BY_ID.has(study.lastVisited.id)) study.lastVisited = null;
      if (study.lastVisited.type === 'card' && !CARD_BY_ID.has(study.lastVisited.id)) study.lastVisited = null;
    }
  }

  // ───────────────────────────── 小题库（运行时动态生成） ─────────────────────────────

  function buildDynamicBank() {
    const rng = makeRng(20261220);
    const out = { cards: [], skills: [] };
    const push = (domain, id, topic, prompt, correct, wrongs, explain) => {
      const options = seededShuffle([correct, ...wrongs], rng);
      out[domain].push({ id, domain, topic, prompt, options, answer: options.indexOf(correct), explain, dynamic: true });
    };
    // 归属与原文题：只在名称/原文没有歧义时出题（共享技能如马术、宗族技不会产生多解）
    const nameOwners = new Map();
    const ruleOwners = new Map();
    for (const s of ALL_SKILLS) {
      if (!nameOwners.has(s.name)) nameOwners.set(s.name, new Set());
      nameOwners.get(s.name).add(s.generalId);
      if (!ruleOwners.has(s.rule)) ruleOwners.set(s.rule, new Set());
      ruleOwners.get(s.rule).add(s.generalId);
    }
    const uniqueSkillNames = [...new Set(ALL_SKILLS.map((s) => s.name))];
    for (const g of GENERALS) {
      for (const skill of g.skills) {
        if (nameOwners.get(skill.name).size === 1) {
          const wrong = seededShuffle(GENERALS.filter((x) => x.id !== g.id), rng).slice(0, 3).map((x) => x.name);
          if (wrong.length === 3) push('skills', `dyn-owner-${g.id}-${skill.name}`, '技能归属', `技能「${skill.name}」属于下列哪位武将？`, g.name, wrong, `「${skill.name}」是${factions[g.faction].full}${g.name}的技能。可在「${g.name}」的武将档案查看技能原文与关键词。`);
        }
        if (ruleOwners.get(skill.rule).size === 1) {
          const wrongNames = seededShuffle(uniqueSkillNames.filter((x) => x !== skill.name), rng).slice(0, 3);
          if (wrongNames.length === 3) push('skills', `dyn-rule-${g.id}-${skill.name}`, '读原文认技能', `下面这段技能描述，对应哪个技能？\n「${skill.rule}」`, `【${skill.name}】`, wrongNames.map((x) => `【${x}】`), `这是${factions[g.faction].full}${g.name}的「${skill.name}」。关键词：${skill.tags.join('、')}。`);
        }
      }
    }
    // 数量题
    const byCount = new Map();
    cards.forEach((c) => { if (!byCount.has(c.count)) byCount.set(c.count, []); byCount.get(c.count).push(c); });
    [...byCount.keys()].sort((a, b) => a - b).forEach((count) => {
      const target = seededShuffle(byCount.get(count), rng)[0];
      const wrong = seededShuffle(cards.filter((c) => c.count !== count), rng).slice(0, 3);
      push('cards', `dyn-count-${count}`, '牌名数量', `经典军争牌堆中，下列哪张牌恰好有 ${count} 张？`, `【${target.name}】`, wrong.map((c) => `【${c.name}】`), `【${target.name}】有 ${count} 张。其他选项：${wrong.map((c) => `【${c.name}】${c.count} 张`).join('、')}。`);
    });
    // 花色点数位置题
    const slots = [];
    for (const rank of RANKS) {
      for (const suit of SUIT_ORDER) {
        const inSlot = deck.filter((d) => d.suit === suit && d.rank === rank);
        const nameCounts = new Map();
        inSlot.forEach((d) => nameCounts.set(d.name, (nameCounts.get(d.name) || 0) + 1));
        slots.push({ rank, suit, names: [...nameCounts.keys()], nameCounts, total: inSlot.length });
      }
    }
    for (const slot of seededShuffle(slots, rng).slice(0, 26)) {
      const correctName = seededShuffle(slot.names, rng)[0];
      const wrong = seededShuffle(cards.filter((c) => !slot.names.includes(c.name)), rng).slice(0, 3).map((c) => `【${c.name}】`);
      push('cards', `dyn-slot-${slot.suit}-${slot.rank}`, '花色点数', `经典军争牌堆中，${SUIT_META[slot.suit].label}${slot.rank} 这个位置包含以下哪张牌？`, `【${correctName}】`, wrong, `${SUIT_META[slot.suit].label}${slot.rank} 共 ${slot.total} 张：${slot.names.map((n) => `【${n}】${slot.nameCounts.get(n) > 1 ? `×${slot.nameCounts.get(n)}` : ''}`).join('、')}。`);
    }
    return out;
  }
  function prepareQuizQuestion(q) {
    const options = shuffle(q.options.map((text, i) => ({ text, correct: i === q.answer })));
    return { ...q, options: options.map((o) => o.text), answer: options.findIndex((o) => o.correct) };
  }
  function validStoredQuestion(rec) {
    return !!(rec && typeof rec.id === 'string' && typeof rec.prompt === 'string' && Array.isArray(rec.options) && rec.options.length >= 2 && Number.isInteger(rec.answer) && rec.answer >= 0 && rec.answer < rec.options.length);
  }
  function mistakeEntries() { return Object.values(study.mistakeBook || {}).filter(validStoredQuestion); }
  function mistakeCount() { return mistakeEntries().length; }
  const REVIEW_STEPS = [1, 3, 7, 15, 30, 60];
  function reviewEntries() { return Object.values(study.reviewBook || {}).filter(validStoredQuestion); }
  function reviewDueEntries() { return reviewEntries().filter((r) => !r.due || r.due <= todayKey()); }
  function reviewNextDue() {
    const dates = reviewEntries().map((r) => r.due).filter((d) => d && d > todayKey()).sort();
    return dates[0] || '';
  }
  function scheduleReview(q, correct) {
    if (!study.reviewBook) study.reviewBook = {};
    const old = study.reviewBook[q.id] || {};
    const oldStage = Number.isInteger(old.stage) ? old.stage : 0;
    const stage = correct ? Math.min(REVIEW_STEPS.length, oldStage + 1) : 0;
    const interval = correct ? REVIEW_STEPS[Math.max(0, stage - 1)] : 0;
    study.reviewBook[q.id] = {
      id: q.id, domain: q.domain, topic: q.topic, prompt: q.prompt,
      options: q.options.slice(), answer: q.answer, explain: q.explain,
      stage, interval, due: correct ? dateKeyAfter(interval) : todayKey(),
      reps: (old.reps || 0) + (correct ? 1 : 0), lapses: (old.lapses || 0) + (correct ? 0 : 1),
      lastReviewedAt: new Date().toISOString(), lastResult: correct ? 'correct' : 'wrong'
    };
  }
  function startReviewQuiz() {
    const bank = new Map([...QUESTION_BANK.cards, ...QUESTION_BANK.skills].map((q) => [q.id, q]));
    const entries = reviewDueEntries().sort((a, b) => String(a.due || '').localeCompare(String(b.due || '')) || (b.lapses || 0) - (a.lapses || 0) || String(a.lastReviewedAt || '').localeCompare(String(b.lastReviewedAt || '')));
    if (!entries.length) {
      state.quizSession = null;
      if (currentRoute().name === 'quiz') renderApp({ scrollTop: true });
      const next = reviewNextDue();
      showToast(next ? `今日到期已清空，下一批 ${next} 到期。` : '还没有排期题目；先做一轮自测，答题记录会自动进入间隔复习。');
      return;
    }
    const picked = entries.slice(0, 8).map((rec) => bank.get(rec.id) || rec);
    state.quizSession = {
      mode: 'review', questions: picked.map(prepareQuizQuestion), index: 0,
      answers: Array.from({ length: picked.length }, () => null), completed: false, score: 0
    };
    if (currentRoute().name === 'quiz') renderApp({ scrollTop: true });
    else location.hash = '#/quiz';
  }
  function recordMistake(q, choice, mode) {
    if (!study.mistakeBook) study.mistakeBook = {};
    const old = study.mistakeBook[q.id] || {};
    study.mistakeBook[q.id] = {
      id: q.id, domain: q.domain, topic: q.topic, prompt: q.prompt,
      options: q.options.slice(), answer: q.answer, explain: q.explain,
      wrongCount: (old.wrongCount || 0) + 1,
      lastChoiceText: q.options[choice],
      lastWrongAt: new Date().toISOString(),
      lastMode: mode
    };
  }
  function startMistakeQuiz() {
    const bank = new Map([...QUESTION_BANK.cards, ...QUESTION_BANK.skills].map((q) => [q.id, q]));
    const entries = mistakeEntries().sort((a, b) => (b.wrongCount || 0) - (a.wrongCount || 0) || String(a.lastWrongAt || '').localeCompare(String(b.lastWrongAt || '')));
    if (!entries.length) {
      state.quizSession = null;
      if (currentRoute().name === 'quiz') renderApp({ scrollTop: true });
      showToast('错题本还是空的，先做一轮普通自测。');
      return;
    }
    const picked = entries.slice(0, 8).map((rec) => bank.get(rec.id) || rec);
    state.quizSession = {
      mode: 'mistakes', questions: picked.map(prepareQuizQuestion), index: 0,
      answers: Array.from({ length: picked.length }, () => null), completed: false, score: 0
    };
    if (currentRoute().name === 'quiz') renderApp({ scrollTop: true });
    else location.hash = '#/quiz';
  }
  function startQuiz(mode) {
    if (mode === 'mistakes') { startMistakeQuiz(); return; }
    if (mode === 'review') { startReviewQuiz(); return; }
    if (!MODES.includes(mode)) mode = 'mixed';
    let picked;
    if (mode === 'mixed') picked = shuffle([...sample(QUESTION_BANK.cards, 4), ...sample(QUESTION_BANK.skills, 4)]);
    else picked = sample(QUESTION_BANK[mode], 8);
    state.quizSession = {
      mode, questions: picked.map(prepareQuizQuestion), index: 0,
      answers: Array.from({ length: picked.length }, () => null), completed: false, score: 0
    };
    if (currentRoute().name === 'quiz') renderApp({ scrollTop: true });
    else location.hash = '#/quiz';
  }
  function answerQuiz(choice) {
    const s = state.quizSession;
    if (!s || s.completed) return;
    if (s.answers[s.index]) return;
    const q = s.questions[s.index];
    const correct = choice === q.answer;
    const wasMistake = !!(study.mistakeBook && study.mistakeBook[q.id]);
    if (correct) {
      if (wasMistake) {
        delete study.mistakeBook[q.id];
        study.mistakeCleared = (study.mistakeCleared || 0) + 1;
      }
    } else {
      recordMistake(q, choice, s.mode);
    }
    scheduleReview(q, correct);
    s.answers[s.index] = { choice, correct, clearedMistake: correct && wasMistake, recordedMistake: !correct };
    const st = study.quizStats[s.mode];
    st.answered += 1;
    if (correct) st.correct += 1;
    saveStudy();
    renderApp({ preserveScroll: true });
  }
  function nextQuiz() {
    const s = state.quizSession;
    if (!s || s.completed || !s.answers[s.index]) return;
    if (s.index < s.questions.length - 1) {
      s.index += 1;
      renderApp({ scrollTop: true });
    } else {
      finishQuiz();
    }
  }
  function finishQuiz() {
    const s = state.quizSession;
    if (!s || s.completed) return;
    s.score = s.answers.filter((a) => a && a.correct).length;
    s.completed = true;
    const st = study.quizStats[s.mode];
    st.sessions += 1;
    st.best = Math.max(st.best || 0, s.score);
    markDaily('quiz');
    saveStudy();
    renderApp({ scrollTop: true });
  }

  // ───────────────────────────── 记忆锚点 / 今日任务 ─────────────────────────────

  const ANCHORS = [
    {
      key: 'shan', search: '闪', category: 'basic', group: 'all',
      title: '二十四张【闪】，<em>张张是红牌。</em>',
      text: '黑色牌堆里找不到一张【闪】：红桃 7 张，方片 17 张。记住“全红”，就排除了半个牌堆。',
      visual: `<div class="anchor-bars">
        <div class="ab-row"><span class="ab-label red"><i>♥</i>红桃</span><span class="ab-track"><i style="width:41.2%"></i></span><b>7</b></div>
        <div class="ab-row"><span class="ab-label red"><i>♦</i>方片</span><span class="ab-track"><i style="width:100%"></i></span><b>17</b></div>
        <div class="ab-zero"><span>♣ 梅花 0</span><span>♠ 黑桃 0</span></div>
      </div>`
    },
    {
      key: 'tricks', search: '', category: 'trick', group: 'all',
      title: '锦囊虽多，<em>黑色占六成。</em>',
      text: '50 张锦囊里，红色 20 张、黑色 30 张。别忘了【铁索连环】6 张全是黑色。',
      visual: `<div class="anchor-bars">
        <div class="ab-row"><span class="ab-label red"><i>●</i>红色锦囊</span><span class="ab-track ab-red"><i style="width:66.7%"></i></span><b>20</b></div>
        <div class="ab-row"><span class="ab-label black"><i>●</i>黑色锦囊</span><span class="ab-track ab-black"><i style="width:100%"></i></span><b>30</b></div>
        <div class="ab-caption">50 张 = 普通锦囊 43 张 + 延时锦囊 7 张</div>
      </div>`
    },
    {
      key: 'sha', search: '杀', category: 'basic', group: 'all',
      title: '四十四张【杀】，<em>藏着三种伤害。</em>',
      text: '普通【杀】30 张、火【杀】5 张、雷【杀】9 张。火杀全红，雷杀全黑。',
      visual: `<div class="anchor-bars">
        <div class="ab-row"><span class="ab-label ink"><i>杀</i>普通</span><span class="ab-track"><i style="width:100%"></i></span><b>30</b></div>
        <div class="ab-row"><span class="ab-label fire"><i>火</i>火杀</span><span class="ab-track ab-fire"><i style="width:16.7%"></i></span><b>5</b></div>
        <div class="ab-row"><span class="ab-label thunder"><i>雷</i>雷杀</span><span class="ab-track ab-thunder"><i style="width:30%"></i></span><b>9</b></div>
      </div>`
    },
    {
      key: 'jiu', search: '酒', category: 'basic', group: 'all',
      title: '【酒】的点数，<em>非 3 即 9。</em>',
      text: '黑桃 3、9，梅花 3、9，方片 9。整副牌里，找不到一张红桃【酒】。',
      visual: `<div class="jiu-pips">
        <span><i class="black">♠</i><b>3</b><small>酒</small></span><span><i class="black">♠</i><b>9</b><small>酒</small></span>
        <span><i class="black">♣</i><b>3</b><small>酒</small></span><span><i class="black">♣</i><b>9</b><small>酒</small></span>
        <span><i class="red">♦</i><b>9</b><small>酒</small></span>
        <div class="jiu-zero"><i>♥</i> 没有红桃酒</div>
      </div>`
    },
    {
      key: 'horses', search: '', category: 'equip', group: 'horse',
      title: '七匹马，<em>点数只看 5 和 K。</em>',
      text: '+1 防御马 4 匹，-1 进攻马 3 匹。只有【爪黄飞电】是红桃，唯一一张。',
      visual: `<div class="horse-grid">
        <div><h4>+1 防御马</h4><p><span><i class="black">♣</i>5 绝影</span><span><i class="black">♣</i>5 的卢</span><span><i class="red">♥</i>K 爪黄飞电</span><span><i class="red">♦</i>K 骅骝</span></p></div>
        <div><h4>-1 进攻马</h4><p><span><i class="red">♥</i>5 赤兔</span><span><i class="black">♠</i>K 大宛</span><span><i class="red">♦</i>K 紫骍</span></p></div>
      </div>`
    }
  ];

  function nextHomeAction() {
    ensureDaily();
    if (!study.daily.matrix) return { type: 'matrix', label: '开始今日研习' };
    if (!study.daily.general) return { type: 'general', label: '认识今日武将' };
    if (!study.daily.quiz) return { type: 'quiz', label: '完成今日自测' };
    return { type: 'review', label: '继续自由研习' };
  }
  function doHomeAction(action) {
    ensureDaily();
    if (action === 'matrix') {
      state.cardView = 'matrix'; state.cardCategory = 'all'; state.cardGroup = 'all'; state.cardSearch = '';
      navigate('#/cards');
    } else if (action === 'general') {
      navigate(`#/general/${todayGeneral().id}`);
    } else if (action === 'quiz') {
      startQuiz('mixed');
    } else {
      const last = study.lastVisited;
      if (last && last.type === 'card' && CARD_BY_ID.has(last.id)) navigate(`#/card/${last.id}`);
      else if (last && last.type === 'general' && GENERAL_BY_ID.has(last.id)) navigate(`#/general/${last.id}`);
      else navigate('#/cards');
    }
  }

  // ───────────────────────────── 顶部栏、底部栏、弹窗 ─────────────────────────────

  function renderHeader(r) {
    const seen = study.viewedCards.length + study.viewedGenerals.length;
    const pct = Math.min(100, Math.round((seen / (cards.length + GENERALS.length)) * 100));
    const inCards = r.name === 'cards' || r.name === 'card';
    const inGenerals = r.name === 'generals' || r.name === 'general';
    const nav = [
      { key: 'home', href: '#/home', label: '首页', icon: 'home', active: r.name === 'home' },
      { key: 'cards', href: '#/cards', label: '牌堆图谱', icon: 'cards', active: inCards },
      { key: 'generals', href: '#/generals', label: '武将档案', icon: 'generals', active: inGenerals },
      { key: 'encyclopedia', href: '#/encyclopedia', label: '文史', icon: 'book', active: r.name === 'encyclopedia' },
      { key: 'tools', href: '#/tools', label: '工具', icon: 'compass', active: r.name === 'tools' },
      { key: 'quiz', href: '#/quiz', label: '自测演练', icon: 'quiz', active: r.name === 'quiz' }
    ];
    return `<header class="topbar">
      <div class="topbar-inner">
        <a class="brand" href="#/home" aria-label="杀略 · 返回首页">
          <span class="brand-seal" aria-hidden="true">杀</span>
          <span class="brand-text"><b>杀略</b><small>三国杀OL · 文史百科</small></span>
        </a>
        <nav class="main-nav" aria-label="主导航">
          ${nav.map((n) => `<a class="nav-link ${n.active ? 'is-active' : ''}" href="${n.href}" ${n.active ? 'aria-current="page"' : ''}>${icon(n.icon, 17)}<span>${n.label}</span></a>`).join('')}
        </nav>
        <div class="topbar-actions">
          <button type="button" class="topbar-search" data-action="open-global-search" aria-label="打开全局搜索（Ctrl+K）">${icon('search', 17)}<span>全局搜索</span><kbd>Ctrl K</kbd></button>
          <button type="button" class="topbar-about" data-action="open-about" aria-label="打开数据与范围说明">${icon('info', 18)}<span>数据说明</span></button>
          <a class="progress-pill" href="#/home" aria-label="研习进度：已读 ${pct}%">
            <span class="progress-ring" style="--p:${pct * 3.6}deg" aria-hidden="true"></span>
            <span>已读 <b>${pct}%</b></span>
          </a>
        </div>
      </div>
    </header>`;
  }

  function renderFooter() {
    return `<footer class="site-footer">
      <div class="footer-inner">
        <div class="footer-brand"><b>杀略</b><span>识牌 · 读将 · 练技</span></div>
        <p class="footer-note">范围：经典军争八人牌堆 160 张（含 43 张主题绘卷牌面）· ${meta.generalCount} 位全量已上线武将（含经典旧将；${meta.skillCount} 个技能词条、${meta.skinImageCount} 张皮肤）· 裴秀十六州离线路线工具 · 文史百科 20 个历史节点 / 9 篇深度专题 / 42 个典故辨析 / 全量人物志覆盖 613 位武将。支持导入自建武将与个人心得。资料核对 ${esc(meta.updatedAt)}，游戏素材与设定版权归权利人所有，仅供个人学习交流。</p>
        <button type="button" class="footer-btn" data-action="open-about">数据与范围说明 ${icon('arrowUpRight', 14)}</button>
        <a class="footer-btn" href="#/visitors">访客记录 ${icon('arrowUpRight', 14)}</a>
        <a class="footer-btn" href="docs/使用手册.html" target="_blank" rel="noopener noreferrer">更新与使用手册 ${icon('arrowUpRight', 14)}</a>
      </div>
    </footer>`;
  }

  // ───────────────────────────── 全局搜索（Ctrl+K） ─────────────────────────────

  let globalSearchRecords = [];
  const GLOBAL_TYPE_ORDER = ['技能', '武将', '牌名', '机制', '概念', '模式', '数值', '文史'];
  function buildGlobalSearchRecords() {
    const records = [];
    const add = (type, title, detail, route, opts = {}) => {
      const value = opts.value || '';
      const target = opts.target || '';
      const subtype = opts.subtype || '';
      const record = {
        type, subtype, title, detail, route, value, target,
        kind: opts.kind || '', key: opts.key || `${type}|${route}|${value || target || title}`,
        hay: [type, subtype, title, detail, opts.extra || ''].join(' ').toLowerCase()
      };
      record.index = records.length;
      records.push(record);
    };
    for (const c of cards) add('牌名', c.name, `${groupLabelOf(c)} · ${c.count} 张 · ${c.tags.join(' / ')} · ${c.desc}`, `#/card/${c.id}`, { extra: `${c.memory} ${c.keyPoints.join(' ')}` });
    for (const g of GENERALS) add('武将', g.name, `${factions[g.faction]?.label || g.faction} · ${g.pack || ''} · ${g.skills.map((s) => s.name).join(' / ')} · ${g.tagline || ''}`, `#/general/${g.id}`, { extra: `${g.honor || ''} ${g.roles ? '' : ''} ${g.bio || ''}` });
    for (const f of getSkillFamilies()) add('技能', f.name, `${f.ownerNames.join(' / ')} · ${f.kindTokens.join(' / ')} · ${f.tags.join(' / ') || '技能'} · ${f.variants[0] ? f.variants[0].rule : ''}`, '#/tools', { kind: 'skill', value: f.name, target: 'skillAtlas', extra: `${f.mechanics.join(' ')} ${f.ruleText}` });
    for (const m of mechanics) add('机制', m.name, m.explain, '#/tools', { kind: 'mechanic', value: m.name, target: 'glossary' });
    for (const c of (DATA.concepts && DATA.concepts.concepts) || []) add('概念', c.name, c.explain, '#/tools', { kind: 'concept', value: c.name, target: 'concepts', extra: c.group });
    for (const m of (DATA.rules && DATA.rules.modes) || []) add('模式', m.name, `${m.subtitle || ''} · ${m.intro || ''}`, '#/tools', { kind: 'mode', value: m.id, target: 'modes', extra: `${m.badge || ''} ${Array.isArray(m.rules) ? m.rules.join(' ') : ''}` });
    for (const group of (DATA.rules && DATA.rules.values) || []) for (const item of group.items || []) add('数值', item.label, `${item.value} · ${item.note}`, '#/tools', { kind: 'section', target: 'knowledge', extra: group.group });
    if (!encyclopediaSearchRecords.length && DATA.culture) {
      try { renderEncyclopediaPage(); } catch (err) { /* 文史索引构建失败不影响其他类型检索。 */ }
    }
    for (const r of encyclopediaSearchRecords) add('文史', r.title, r.detail, '#/encyclopedia', { kind: 'culture', value: r.title, target: r.target, subtype: r.type, key: `文史|${r.target}|${r.title}` });
    return records;
  }
  function scoreGlobalRecord(record, query) {
    const tokens = query.split(/\s+/).filter(Boolean);
    if (!tokens.length || !tokens.every((t) => record.hay.includes(t))) return 0;
    const title = record.title.toLowerCase();
    let score = 24;
    if (title === query) score += 120;
    else if (title.startsWith(query)) score += 72;
    else if (title.includes(query)) score += 46;
    if (`${record.type} ${record.subtype}`.toLowerCase().includes(query)) score += 15;
    const at = record.hay.indexOf(query);
    if (at >= 0) score += Math.max(0, 12 - at / 30);
    return score;
  }
  function globalTypeOptions() {
    const present = [...new Set(globalSearchRecords.map((r) => r.type))];
    return [...GLOBAL_TYPE_ORDER.filter((t) => present.includes(t)), ...present.filter((t) => !GLOBAL_TYPE_ORDER.includes(t)).sort((a, b) => a.localeCompare(b, 'zh-Hans-CN'))];
  }
  function globalResultHtml(record, score) {
    const label = record.type === '文史' && record.subtype ? record.subtype : record.type;
    return `<button type="button" class="global-result" data-action="global-pick" data-index="${record.index}"><span class="global-result-type">${esc(label)}</span><span class="global-result-copy"><b>${esc(record.title)}</b><small>${esc(record.detail)}</small></span><span class="global-result-go">${icon('arrowRight', 15)}</span></button>`;
  }
  function renderGlobalSearchResults() {
    const query = state.globalSearch.trim().toLowerCase();
    const type = state.globalType;
    const scoped = globalSearchRecords.filter((r) => type === 'all' || r.type === type);
    if (!query) {
      const recent = (study.recentOpens || []).map((key) => globalSearchRecords.find((r) => r.key === key)).filter(Boolean).slice(0, 8);
      const typeCounts = globalTypeOptions().map((t) => `${esc(t)} ${globalSearchRecords.filter((r) => r.type === t).length}`).join(' · ');
      return `<div class="global-search-empty"><p class="global-search-lead">在牌名、武将、技能、机制、模式与文史条目之间一起找。输入关键词，或试试：</p><div class="global-suggestions">${['权御', '过牌', '入魔', '草船借箭', '马伯庸', '杀'].map((q) => `<button type="button" data-action="global-suggest" data-query="${esc(q)}">${esc(q)}</button>`).join('')}</div>${recent.length ? `<h3 class="global-recent-title">最近访问</h3><div class="global-result-list">${recent.map((r) => globalResultHtml(r, 0)).join('')}</div>` : ''}<p class="global-scope">当前索引 ${globalSearchRecords.length} 条：${typeCounts}</p></div>`;
    }
    const hits = scoped.map((r) => ({ record: r, score: scoreGlobalRecord(r, query) })).filter((x) => x.score > 0).sort((a, b) => b.score - a.score || a.record.title.length - b.record.title.length || a.record.title.localeCompare(b.record.title, 'zh-Hans-CN'));
    const shown = hits.slice(0, 36);
    return `<div class="global-search-meta"><span>找到 <b>${hits.length}</b> 条${type === 'all' ? '' : `「${esc(type)}」`}结果</span><span>${query ? `关键词“${esc(state.globalSearch.trim())}”` : ''}</span></div>${shown.length ? `<div class="global-result-list">${shown.map((x) => globalResultHtml(x.record, x.score)).join('')}</div>${hits.length > shown.length ? `<p class="global-more">仅显示相关性最高的 ${shown.length} 条；再输入几个字可缩小范围。</p>` : ''}` : `<div class="global-no-result"><b>没有找到“${esc(state.globalSearch.trim())}”</b><p>少输几个字、清空“范围”限制，或换一个同义词试试。</p></div>`}`;
  }
  function updateGlobalSearchResultsDom() {
    const box = document.getElementById('globalSearchResults');
    if (box) box.innerHTML = renderGlobalSearchResults();
  }
  function openGlobalSearch() {
    if (!modalRoot.innerHTML) lastModalTrigger = document.activeElement;
    globalSearchRecords = buildGlobalSearchRecords();
    const types = globalTypeOptions();
    if (state.globalType !== 'all' && !types.includes(state.globalType)) state.globalType = 'all';
    modalRoot.innerHTML = `<div class="modal-backdrop"><div class="global-search-dialog" role="dialog" aria-modal="true" aria-labelledby="globalSearchTitle" tabindex="-1">
      <div class="global-search-head"><div><span class="kicker">GLOBAL SEARCH · 全书检索</span><h2 id="globalSearchTitle">全局搜索</h2></div><button type="button" class="modal-close" data-action="close-modal" aria-label="关闭全局搜索">${icon('close', 20)}</button></div>
      <div class="global-search-row">${icon('search', 19)}<input id="globalSearch" type="search" value="${esc(state.globalSearch)}" placeholder="搜牌名 / 武将 / 技能 / 机制 / 模式 / 文史… 如：权御、入魔、草船借箭" autocomplete="off" aria-label="全局搜索牌名、武将、技能、机制、模式与文史条目"><kbd>Esc</kbd></div>
      <div class="global-search-tools"><label><span>范围</span><select id="globalSearchType"><option value="all">全部类型</option>${types.map((t) => `<option value="${esc(t)}" ${state.globalType === t ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label><span>快捷键 <kbd>Ctrl</kbd> + <kbd>K</kbd> · Enter 打开第一条 · Esc 关闭</span></div>
      <div id="globalSearchResults" class="global-search-results" aria-live="polite">${renderGlobalSearchResults()}</div>
    </div></div>`;
    document.body.classList.add('modal-open');
    const input = document.getElementById('globalSearch');
    if (input) { input.focus(); if (input.value) input.select(); }
  }
  function scheduleGlobalScroll(target) {
    if (!target) return;
    let tries = 0;
    const attempt = () => {
      const el = document.getElementById(target);
      if (el) { scrollToSection(el); return; }
      if (tries++ < 24) window.setTimeout(attempt, 80);
    };
    window.setTimeout(attempt, 80);
  }
  function openGlobalRecord(record) {
    if (!record) return;
    const recents = Array.isArray(study.recentOpens) ? study.recentOpens : [];
    study.recentOpens = [record.key, ...recents.filter((k) => k !== record.key)].slice(0, 10);
    saveStudy();
    closeModal();
    if (record.route === '#/tools') {
      if (record.kind === 'skill') { state.skillSearch = record.value; state.skillKind = 'all'; state.skillTag = 'all'; state.skillAtlasLimit = 12; state.skillAtlasView = 'cards'; }
      else if (record.kind === 'mechanic') state.glossarySearch = record.value;
      else if (record.kind === 'concept') { state.conceptSearch = record.value; state.conceptGroup = 'all'; }
      else if (record.kind === 'mode') state.modeTab = record.value;
      if (location.hash === '#/tools') renderApp({ preserveScroll: true });
      else location.hash = '#/tools';
      scheduleGlobalScroll(record.target);
    } else if (record.route === '#/encyclopedia') {
      if (location.hash === '#/encyclopedia') renderApp({ scrollTop: true });
      else location.hash = '#/encyclopedia';
      scheduleGlobalScroll(record.target);
    } else if (record.route) {
      if (location.hash === record.route) renderApp({ scrollTop: true });
      else location.hash = record.route;
    }
  }

  // ───────────────────────────── 访客记录（仅自托管 Docker 版） ─────────────────────────────
  // GitHub Pages 是纯静态站，没有服务端可写日志。Nginx 只在 Docker 版向 index 注入
  // <meta name="shalue-visitor-log" content="enabled">；没有该 meta 时前端不发任何访客请求。
  function visitorLogEnabled() { return !!document.querySelector('meta[name="shalue-visitor-log"]'); }
  function visitorApiUrl(leaf) {
    return new URL(`api/visits/${leaf}`, location.href.split('#')[0]).toString();
  }
  function recordVisit() {
    if (!visitorLogEnabled()) return;
    try { if (sessionStorage.getItem('shalue.visit.recorded')) return; } catch (err) { /* 私密模式仍可记录一次 */ }
    const page = (location.hash || '#/home').split('?')[0].slice(0, 200);
    fetch(visitorApiUrl('record'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path: page }), keepalive: true })
      .then((res) => { if (res.ok) { try { sessionStorage.setItem('shalue.visit.recorded', '1'); } catch (err) { /* ignore */ } } })
      .catch(() => { /* 自托管后端暂不可用或离线时静默跳过，不影响学习 */ });
  }
  function visitorLocalTime(iso) {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso || '');
    return d.toLocaleString('zh-CN', { hour12: false, timeZone: 'Asia/Shanghai' });
  }
  function visitorUaShort(ua) {
    const text = String(ua || '');
    const browser = /Edg\//.test(text) ? 'Edge' : /Chrome\//.test(text) ? 'Chrome' : /Firefox\//.test(text) ? 'Firefox' : /Safari\//.test(text) ? 'Safari' : /curl|bot|spider|crawler/i.test(text) ? 'Bot' : '浏览器';
    const os = /Windows/.test(text) ? 'Windows' : /Android/.test(text) ? 'Android' : /iPhone|iPad/.test(text) ? 'iOS' : /Mac OS/.test(text) ? 'macOS' : /Linux/.test(text) ? 'Linux' : '';
    return `${browser}${os ? ' · ' + os : ''}`;
  }
  function renderVisitorsPanel() {
    const data = state.visitorData;
    if (!visitorLogEnabled()) return '';
    if (state.visitorLoading) return '<div class="visitors-loading" role="status">正在读取访客记录…</div>';
    if (!data) return `<form class="visitor-login" id="visitorLoginForm"><label for="visitorToken">管理员口令</label><div><input id="visitorToken" type="password" value="${esc(state.visitorToken)}" autocomplete="off" placeholder="输入项目根目录 .env 里的 VISITOR_ADMIN_TOKEN"><button type="button" class="btn btn-primary" data-action="visitor-login">${icon('eye', 16)} 查看访客记录</button></div>${state.visitorError ? `<p class="visitor-error" role="alert">${esc(state.visitorError)}</p>` : '<p class="visitor-hint">口令只用于请求本机 /api/visits/list，保存在当前标签页的 sessionStorage；关闭标签页即清除。查看接口由后端校验，错误口令拿不到任何记录。</p>'}</form>`;
    const records = data.records || [];
    return `<div class="visitor-dashboard"><div class="visitor-stats"><div class="visitor-stat"><span>总访问</span><b>${data.total}</b><small>次页面加载</small></div><div class="visitor-stat"><span>独立 IP</span><b>${data.uniqueIps}</b><small>按服务端记录</small></div><div class="visitor-stat"><span>今日访问</span><b>${data.today}</b><small>${esc(todayKey())} · 北京时间</small></div><div class="visitor-stat"><span>最近访问</span><b class="is-small">${data.latest ? esc(visitorLocalTime(data.latest)) : '—'}</b></div></div>
      <div class="visitor-actions"><button type="button" class="btn btn-outline btn-small" data-action="visitor-refresh">${icon('rotate', 15)} 刷新</button><button type="button" class="btn btn-outline btn-small" data-action="visitor-export-csv">${icon('download', 15)} 导出 CSV</button><button type="button" class="quiet-btn" data-action="visitor-logout">退出查看</button><span>显示最近 ${records.length} 条 · 记录时间 ${esc(visitorLocalTime(data.generatedAt))}</span></div>
      <div class="visitor-table-wrap" tabindex="0" role="region" aria-label="访客记录表格"><table class="visitor-table"><thead><tr><th>#</th><th>时间（北京时间）</th><th>IP 地址</th><th>访问路径</th><th>浏览器 / 系统</th><th>来源</th></tr></thead><tbody>${records.length ? records.map((r) => `<tr><td>${r.id}</td><td><time datetime="${esc(r.visitedAt)}">${esc(visitorLocalTime(r.visitedAt))}</time></td><td><code>${esc(r.ip)}</code></td><td><code>${esc(r.path || '/')}</code></td><td title="${esc(r.userAgent || '')}">${esc(visitorUaShort(r.userAgent))}</td><td>${r.referrer ? `<a href="${esc(r.referrer)}" target="_blank" rel="noopener noreferrer">打开来源</a>` : '—'}</td></tr>`).join('') : '<tr><td colspan="6" class="visitors-none">还没有记录。用另一台设备或另一个浏览器打开本页试试。</td></tr>'}</tbody></table></div>
      <p class="visitor-privacy">${icon('info', 14)} 仅记录服务端看到的 IP、访问时间、路径、浏览器 UA 与来源页；不使用 Cookie / 指纹。IP 属于个人信息，请勿公开分享此口令或导出表。数据保存在本机 Docker 命名卷 <code>visits_data</code>。</p></div>`;
  }
  function updateVisitorsDom() {
    const panel = document.getElementById('visitorsPanel');
    if (panel) panel.innerHTML = renderVisitorsPanel();
  }
  function loadVisitorLog(token) {
    if (!visitorLogEnabled()) return;
    state.visitorToken = String(token || '').trim();
    state.visitorError = '';
    if (!state.visitorToken) { state.visitorData = null; updateVisitorsDom(); return; }
    state.visitorLoading = true; updateVisitorsDom();
    fetch(visitorApiUrl('list?limit=300'), { headers: { 'X-Visitor-Token': state.visitorToken }, cache: 'no-store' })
      .then(async (res) => {
        let data = null; try { data = await res.json(); } catch (err) { /* ignore */ }
        if (!res.ok || !data || !data.ok) throw new Error(res.status === 401 ? '口令不正确。请检查 .env 里的 VISITOR_ADMIN_TOKEN。' : (data && data.error) || `读取失败（HTTP ${res.status}）`);
        state.visitorData = data; state.visitorLoading = false; state.visitorError = '';
        try { sessionStorage.setItem('shalue.visitor.token', state.visitorToken); } catch (err) { /* ignore */ }
        updateVisitorsDom();
      })
      .catch((err) => {
        state.visitorLoading = false; state.visitorData = null; state.visitorError = err.message || '读取访客记录失败';
        updateVisitorsDom();
      });
  }
  function exportVisitorsCsv() {
    const data = state.visitorData;
    if (!data) { showToast('先输入管理员口令查看访客记录'); return; }
    const cell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = [['序号', '访问时间(ISO,UTC)', 'IP', '访问路径', '浏览器UA', '来源页'].map(cell).join(','), ...(data.records || []).map((r) => [r.id, r.visitedAt, r.ip, r.path, r.userAgent, r.referrer].map(cell).join(','))];
    downloadBlob(`杀略-访客记录-${todayKey()}.csv`, '\uFEFF' + lines.join('\n'), 'text/csv');
    showToast(`已导出 ${data.records.length} 条访客记录 CSV`);
  }
  function renderVisitorsPage() {
    const enabled = visitorLogEnabled();
    return `<div class="page container visitors-page">
      <section class="page-head"><div><span class="kicker">VISITORS · 自托管访客记录</span><h1>哪些访客来过这里？</h1><p>这是一个轻量、仅自托管 Docker 版可用的访客记录：页面加载时由服务端记下访问时间、<strong>IP 地址</strong>、路径和浏览器 UA。静态 GitHub Pages 版没有后端，不会记录、也不会把 IP 发去任何地方。记录只保存在本机 Docker 数据卷，只有管理员口令能查看。</p></div><div class="page-head-aside"><div class="page-stamp"><b>${enabled ? 'IP' : '—'}</b><span>${enabled ? '自托管记录' : '静态站不可用'}</span></div></div></section>
      ${enabled ? `<section class="visitors-card" id="visitorsPanel">${renderVisitorsPanel()}</section>` : `<section class="visitors-unavailable" role="status"><h2>当前是纯静态站，无法记录访客</h2><p>你正在打开 GitHub Pages / file:// 版本的网页。这里没有可写入日志的服务端，因此不会采集任何访客 IP。要使用访客记录，请在本机运行项目的 Docker Compose：<code>docker compose up -d --build</code>，然后访问 <code>http://localhost:8520/#/visitors</code>（管理员口令在本地 <code>.env</code> 的 <code>VISITOR_ADMIN_TOKEN</code>）。</p><p class="visitors-unavailable-note">自托管版才通过 Nginx 注入的标记启用记录；GitHub Pages 页面没有该标记，前端连请求都不会发出。</p></section>`}
      <section class="visitors-info"><h2>记录范围与边界</h2><ul><li>每一次完整页面加载记录一条：时间（UTC 存储，页面按北京时间显示）、服务端看到的 IP、当前 hash 路由、浏览器 UA、来源页（若有）。</li><li>同一标签页会话只记一次页面加载，不跟随 SPA 路由切换反复记；不使用 Cookie、不生成设备指纹、不跨站共享数据。</li><li>IP 地址属于个人信息：口令请自行保管；如需公网开放，请自行评估当地隐私告知 / 同意要求与访问控制。查看口令只保存在当前标签页 sessionStorage。</li><li>重建容器不会清掉命名卷；要清理历史可在 Docker Desktop / 命令行删除 <code>visits_data</code> 卷（会永久删除记录）。</li></ul></section>
    </div>`;
  }

  let lastModalTrigger = null;
  function openAbout() {
    lastModalTrigger = document.activeElement;
    modalRoot.innerHTML = `<div class="modal-backdrop">
      <div class="modal-card" role="dialog" aria-modal="true" aria-labelledby="aboutTitle" tabindex="-1">
        <button type="button" class="modal-close" data-action="close-modal" aria-label="关闭数据说明">${icon('close', 20)}</button>
        <span class="kicker">ABOUT THIS EDITION</span>
        <h2 id="aboutTitle">数据与范围说明</h2>
        <p class="modal-lead">把范围说清楚，比假装无所不包更有用。这一版收录全部 ${meta.generalCount} 位已上线主版本武将（含 2017 年前的经典旧将）：认清牌堆与主题绘卷牌面、读懂武将原文、收好皮肤与关键词；还能离线用裴秀十六州路线规划器，把自己的研究和心得写进武将库。另有独立成卷的文史百科：20 个历史节点、9 篇深度专题、42 个典故与史传 / 演义对读、8 条制度与称谓、25 张深度人物名片与覆盖 613 位武将的全量人物志、12 项当代三国重述书目；史料出处可点开核对。</p>
        <div class="about-grid">
          <section>
            <h3>${icon('cards', 18)} 牌堆范围</h3>
            <p>采用玩家常用的<strong>标准版 + 军争篇经典军争八人牌堆</strong>，共 <strong>160 张</strong>，归并为 43 种牌名。逐张录入了花色与点数：四花色各 40 张；2 与 Q 各 14 张，其余点数各 12 张。不混入用间篇等后续扩展，活动场实际牌堆请以游戏内为准。</p>
            <p>每张牌名都配有「杀略 · 主题绘卷」牌面：用本应用已收录的<strong>官方武将 / 皮肤原画</strong>重新设计成 540×756 的收藏卡（深色牌框、金箔题签与朱砂小印），<strong>并非游戏内原版牌面</strong>。牌名、张数、花色点数与规则仍按官方军争牌表；插画版权仍归游卡桌游所有。</p>
            <p class="source-line">牌表参照：三国杀官方社区《军争模式一副牌所有牌数》（tid 4222）及同主题官方静态资料；主题绘卷插画来自本应用 generals / skins 中已收录的官方原画，主题映射与生成脚本见 tools/build_card_faces.py。</p>
          </section>
          <section>
            <h3>${icon('generals', 18)} 武将范围</h3>
            <p>收录 <strong>${meta.generalCount} 位已上线主版本武将（含 2017 年前的经典旧将）</strong>，共 <strong>${meta.skillCount} 个技能词条</strong>（${meta.uniqueSkillCount} 个不重复技能名），覆盖魏、蜀、吴、群、晋、神。技能原文、原画取自三国杀OL公开静态配置 <code>character.sgs</code> / <code>cha_spell.sgs</code> 与官方图片入口（${esc(meta.updatedAt)} 更新，与 olziyuan.hmty.top 资源站同源）；称号、经典定位、经典画师、形象故事与阵亡台词优先沿用 BWIKI 缓存。机制词典取自同配置的 <code>spellnotes</code>。</p>
            <p class="source-line">“上手速览”是从技能文本自动摘录的时机、次数与关键词提示，不是高阶实战结论；真正的使用心得请写在“我的理解”里。另有 ${meta.excludedCount || 21} 位不会上线 / 测试中 / 配置未启用的候选没有纳入；同名模式版本（国战 / 1v1 / 3v3）、6 位剑阁活动英魂与未启用的测试武将也不作为独立名册。更新方法见 <a href="docs/使用手册.html" target="_blank" rel="noopener noreferrer">使用手册</a>；运行 <code>python tools/update_library.py --refresh</code> 可从官方配置重新同步。裴秀十六州路线工具使用官方 <code>cha_spellextend.sgs</code> 的地图数据。</p>
          </section>
          <section>
            <h3>${icon('eye', 18)} 素材与使用</h3>
            <p>武将原画与皮肤来自本地官方静态资源存档，已压缩为 WebP；<strong>${meta.skinImageCount} 张额外皮肤</strong>覆盖 ${meta.withSkins} 位武将，其余以经典原画展示。何进、韩遂、牛金三位使用同角色 1V1 版官方原画的回退，详见数据来源文档。三国杀、武将原画、皮肤及相关设定版权归游卡桌游与原作者所有；本应用为独立制作的免费学习工具，不作商业使用。</p>
          </section>
          <section>
            <h3>${icon('book', 18)} 进度、自建与笔记</h3>
            <p>学习进度、每日任务、笔记、自建武将、导入的皮肤和成绩都只写入<strong>当前浏览器的 localStorage</strong>，不会上传。清除站点数据、换设备或换浏览器后不会自动同步，记得在“导入 / 备份”里导出 JSON 备份。自建图片会占用本地空间；如果你的图片是网络链接，需要联网才能显示。</p>
            <p><strong>访客记录：</strong>仅自托管 Docker 版启用。页面加载时服务端会记录 IP、访问时间、当前路径、浏览器 UA 与来源页（若有），保存于本机 Docker 命名卷 <code>visits_data</code>，只有输入管理员口令才能查看；不使用 Cookie / 指纹。GitHub Pages 纯静态版没有后端，<strong>不会记录访客</strong>。</p>
          </section>
        </div>
        <div class="modal-foot">
          <span>版本 ${esc(meta.updatedAt)} · 离线版</span>
          <button type="button" class="btn btn-primary btn-small" data-action="close-modal">知道了</button>
        </div>
      </div>
    </div>`;
    document.body.classList.add('modal-open');
    const card = modalRoot.querySelector('.modal-card');
    if (card) card.focus({ preventScroll: true });
  }
  function closeModal() {
    if (!modalRoot.innerHTML) return;
    modalRoot.innerHTML = '';
    lightboxState = null;
    document.body.classList.remove('modal-open');
    if (lastModalTrigger && typeof lastModalTrigger.focus === 'function') lastModalTrigger.focus({ preventScroll: true });
    lastModalTrigger = null;
  }
  let toastTimer = null;
  function showToast(message) {
    if (!toastEl) return;
    toastEl.textContent = message;
    toastEl.classList.add('is-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('is-show'), 2200);
  }

  // ───────────────────────────── 通用：浮动目录 / 页面检索 / 滚动定位 ─────────────────────────────

  function renderFloatingToc(items, label = '本页目录') {
    if (!items || !items.length) return '';
    return `<nav class="page-toc" aria-label="${esc(label)}">
      <span class="page-toc-title">${icon('layers', 14)}<span>本页目录</span></span>
      <div class="page-toc-links">${items.map((it) => `<a href="#${esc(it.id)}" data-toc-target="${esc(it.id)}">${esc(it.label)}</a>`).join('')}</div>
      <button type="button" class="page-toc-top" data-action="scroll-top" aria-label="回到本页顶部">↑ 顶部</button>
    </nav>`;
  }
  function measureStickyChrome() {
    const topbar = document.querySelector('.topbar');
    const toc = document.querySelector('.page-toc');
    document.documentElement.style.setProperty('--topbar-live-h', `${topbar ? topbar.getBoundingClientRect().height : 76}px`);
    document.documentElement.style.setProperty('--page-toc-live-h', `${toc ? toc.getBoundingClientRect().height : 0}px`);
  }
  function revealAncestors(el) {
    let node = el;
    while (node) {
      if (node.tagName === 'DETAILS') node.open = true;
      node = node.parentElement;
    }
  }
  function scrollToSection(el) {
    if (!el) return;
    revealAncestors(el);
    // 等 details 展开后的布局落定，再按实际吸顶高度计算偏移
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const topbar = document.querySelector('.topbar');
      const toc = document.querySelector('.page-toc');
      const offset = (topbar ? topbar.getBoundingClientRect().height : 0) + (toc ? toc.getBoundingClientRect().height + 10 : 0) + 14;
      const top = Math.max(0, el.getBoundingClientRect().top + (window.scrollY || window.pageYOffset) - offset);
      window.scrollTo({ top, behavior: 'smooth' });
    }));
  }
  let tocUpdateFrame = 0;
  function updateTocActive() {
    const toc = document.querySelector('.page-toc');
    if (!toc) return;
    const links = [...toc.querySelectorAll('[data-toc-target]')];
    if (!links.length) return;
    const topbar = document.querySelector('.topbar');
    const offset = (topbar ? topbar.getBoundingClientRect().height : 0) + toc.getBoundingClientRect().height + 30;
    let active = links[0];
    let lastTop = -Infinity;
    for (const link of links) {
      const target = document.getElementById(link.dataset.tocTarget);
      if (target) {
        const top = target.getBoundingClientRect().top;
        if (top <= offset && top > lastTop) { active = link; lastTop = top; }
      }
    }
    for (const link of links) {
      const on = link === active;
      link.classList.toggle('is-active', on);
      if (on) link.setAttribute('aria-current', 'location'); else link.removeAttribute('aria-current');
    }
  }
  function queueTocUpdate() {
    if (tocUpdateFrame) return;
    tocUpdateFrame = requestAnimationFrame(() => { tocUpdateFrame = 0; updateTocActive(); });
  }
  function clipText(text, max = 120) {
    const s = String(text || '').replace(/\s+/g, ' ').trim();
    return s.length > max ? `${s.slice(0, max)}…` : s;
  }
  function scoreSearchRecord(record, q) {
    const title = record.title.toLowerCase();
    let score = 0;
    if (title === q) score += 100;
    else if (title.startsWith(q)) score += 55;
    else if (title.includes(q)) score += 35;
    if (record.type === '栏目') score -= 18;
    score += Math.min(18, Math.max(0, record.hay.split(q).length - 1) * 2);
    return score;
  }
  function renderCultureSearchResults(query) {
    const box = document.getElementById('cultureSearchResults');
    if (!box) return;
    const q = String(query || '').trim().toLowerCase();
    if (!q) { box.hidden = true; box.innerHTML = ''; return; }
    const tokens = q.split(/\s+/).filter(Boolean);
    const matched = encyclopediaSearchRecords
      .map((r, i) => (tokens.every((t) => r.hay.includes(t)) ? { r, i, score: scoreSearchRecord(r, q) } : null))
      .filter(Boolean)
      .sort((a, b) => b.score - a.score || a.i - b.i);
    const shown = matched.slice(0, 30);
    box.hidden = false;
    if (!shown.length) {
      box.innerHTML = `<div class="search-panel-head"><span>没有找到“${esc(query.trim())}”</span></div><p class="search-empty">试试典故名、人物、事件、书名或关键词，例如：草船借箭 / 马伯庸 / 诸葛亮 / 官渡。</p>`;
      return;
    }
    box.innerHTML = `<div class="search-panel-head"><span>找到 <b>${matched.length}</b> 条内容${matched.length > shown.length ? ` · 显示前 ${shown.length} 条` : ''}</span><button type="button" class="quiet-btn" data-action="close-culture-search">收起结果</button></div>
      <div class="search-result-list">${shown.map(({ r }) => `<button type="button" class="search-result-item" data-culture-jump="${esc(r.target)}"><span class="search-result-kind">${esc(r.type)}</span><span class="search-result-copy"><b>${esc(r.title)}</b><small>${esc(clipText(r.detail, 130))}</small></span><span class="search-result-go">定位 ${icon('arrowRight', 12)}</span></button>`).join('')}</div>`;
  }
  function renderToolsSearchResults(query) {
    const box = document.getElementById('toolsSearchResults');
    if (!box) return;
    const q = String(query || '').trim().toLowerCase();
    if (!q) { box.hidden = true; box.innerHTML = ''; return; }
    const tokens = q.split(/\s+/).filter(Boolean);
    const matched = toolsSearchRecords
      .map((r, i) => (tokens.every((t) => r.hay.includes(t)) ? { r, i, score: scoreSearchRecord(r, q) } : null))
      .filter(Boolean)
      .sort((a, b) => b.score - a.score || a.i - b.i);
    const shown = matched.slice(0, 30);
    box.hidden = false;
    if (!shown.length) {
      box.innerHTML = `<div class="search-panel-head"><span>没有找到“${esc(query.trim())}”</span></div><p class="search-empty">可搜机制（入魔 / 拼点）、概念（锁定技）、数值（初始手牌）、模式（斗地主 / 单骑）或工具名（裴秀 / 方位图）。</p>`;
      return;
    }
    box.innerHTML = `<div class="search-panel-head"><span>找到 <b>${matched.length}</b> 条工具 / 知识${matched.length > shown.length ? ` · 显示前 ${shown.length} 条` : ''}</span><button type="button" class="quiet-btn" data-action="close-tools-search">收起结果</button></div>
      <div class="search-result-list">${shown.map(({ r }) => `<button type="button" class="search-result-item" data-tools-jump="1" data-tool-kind="${esc(r.kind || 'section')}" data-tool-value="${esc(r.value || '')}" data-tool-target="${esc(r.target)}"><span class="search-result-kind">${esc(r.type)}</span><span class="search-result-copy"><b>${esc(r.title)}</b><small>${esc(clipText(r.detail, 130))}</small></span><span class="search-result-go">定位 ${icon('arrowRight', 12)}</span></button>`).join('')}</div>`;
  }
  function initPageFeatures() {
    measureStickyChrome();
    const cInput = document.getElementById('cultureSearch');
    if (cInput) {
      if (state.cultureSearch) { cInput.value = state.cultureSearch; const clear = document.getElementById('cultureSearchClear'); if (clear) clear.hidden = false; renderCultureSearchResults(state.cultureSearch); }
    }
    const tInput = document.getElementById('toolsQuickSearch');
    if (tInput) {
      if (state.toolsSearch) { tInput.value = state.toolsSearch; const clear = document.getElementById('toolsQuickSearchClear'); if (clear) clear.hidden = false; renderToolsSearchResults(state.toolsSearch); }
    }
    queueTocUpdate();
  }

  // ───────────────────────────── 首页 ─────────────────────────────

  function renderHome() {
    ensureDaily();
    const next = nextHomeAction();
    const doneCount = ['matrix', 'general', 'quiz'].filter((k) => study.daily[k]).length;
    const today = todayGeneral();
    const anchorIndex = ((study.anchorIndex % ANCHORS.length) + ANCHORS.length) % ANCHORS.length;
    const anchor = ANCHORS[anchorIndex];
    const overall = overallStats();
    const visited = study.viewedCards.length + study.viewedGenerals.length;
    const pct = Math.min(100, Math.round((visited / (cards.length + GENERALS.length)) * 100));
    const accuracyText = overall.accuracy === null ? '待自测' : `${overall.accuracy}%`;
    const accuracySub = overall.answered ? `<small>已答 ${overall.answered} 题</small>` : '<small>完成一轮即记录</small>';
    const heroCard = (name, suit, rank) => {
      const card = CARD_BY_NAME.get(name);
      return `<div class="hero-mini-card ${suit === 'spade' ? 'two' : 'one'}" aria-hidden="true"><img src="${card.art}" alt=""></div>`;
    };
    const homeToc = [
      { id: 'homeHero', label: '首屏总览' },
      { id: 'homeDesks', label: '三张桌案' },
      { id: 'homeCulture', label: '文史百科' },
      { id: 'homeTools', label: '离线工具' },
      { id: 'homeStudy', label: '今日一诀 · 研习册' },
      { id: 'homeBookmarks', label: '我的书签 · 导出' }
    ];

    return `<div class="home-page container">
      ${renderFloatingToc(homeToc, '首页目录')}
      <section class="hero" id="homeHero" aria-labelledby="heroTitle">
        <div class="hero-ridges" aria-hidden="true">
          <svg viewBox="0 0 820 600" preserveAspectRatio="none"><path d="M0 470 C120 380 180 430 280 330 C360 250 450 360 540 290 C640 220 720 300 820 190 L820 600 L0 600 Z" fill="rgba(202,176,128,.055)"/><path d="M0 540 C150 470 250 520 370 420 C470 350 560 440 660 370 C730 320 770 350 820 310 L820 600 L0 600 Z" fill="rgba(8,14,12,.26)"/></svg>
        </div>
        <div class="hero-copy">
          <div class="hero-eyebrow">${icon('spark', 14)} 三国杀OL · 三国百科全书研习台</div>
          <h1 id="heroTitle">识牌知将，<br><span class="gold">落子有章。</span></h1>
          <p class="hero-lead">从 160 张带原画的军争牌堆，到全量 ${meta.generalCount} 位已上线武将（含经典旧将）、${meta.skillCount} 个技能词条；再走进文史百科的时间线、典故与史传 / 演义对照。看图鉴、读原文、学文史，再用自测把知识钉牢。</p>
          <div class="hero-actions">
            <button type="button" class="btn btn-primary" data-action="home-cta">${next.label} ${icon('arrowRight', 17)}</button>
            <a class="btn btn-ghost-light" href="#/generals">先看武将档案</a>
          </div>
          <div class="hero-stats" aria-label="内容规模">
            <div class="hero-stat"><b>160</b><span>张军争牌</span></div>
            <div class="hero-stat"><b>43</b><span>种牌名</span></div>
            <div class="hero-stat"><b>${meta.generalCount}</b><span>位全量已上线武将</span></div>
            <div class="hero-stat"><b>${meta.skillCount}</b><span>个技能词条</span></div>
          </div>
        </div>
        <div class="hero-art" aria-hidden="true">
          <div class="hero-arch"></div>
          <div class="hero-arch hero-arch-outer"></div>
          <div class="hero-portrait">
            <img src="assets/generals/g711.webp" alt="">
          </div>
          <span class="hero-caption">魔孙权 · 乾纲独断</span>
          ${heroCard('火杀', 'diamond', '4')}
          ${heroCard('无懈可击', 'spade', 'J')}
        </div>
      </section>

      <section class="home-section" id="homeDesks" aria-labelledby="desksTitle">
        <div class="section-heading-row">
          <div><span class="kicker">THREE DESKS</span><h2 id="desksTitle">三张桌案，循序研习</h2></div>
          <p class="section-side-note">先认清结构，再读懂技能，最后用自测把记忆钉牢。</p>
        </div>
        <div class="desk-grid">
          <a class="desk-card desk-cards" href="#/cards" data-card-view="grid">
            <div class="desk-top"><span class="desk-index">01 / ATLAS</span><span class="desk-icon">${icon('cards', 22)}</span></div>
            <h3>牌堆图谱</h3>
            <p>43 种牌名、160 张实体牌。按花色与点数排成牌阵，把整副牌看得见、对得上。</p>
            <div class="desk-visual" aria-hidden="true">
              <div class="desk-fan">
                <span class="df-card df-1"><i>♥</i><b>闪</b></span>
                <span class="df-card df-2"><i>♦</i><b>杀</b></span>
                <span class="df-card df-3"><i>♣</i><b>拆</b></span>
              </div>
              <span class="desk-visual-caption">160 张 · 4 花色 · 13 点数</span>
            </div>
            <div class="desk-foot"><span><b>160</b> 张牌 · <b>43</b> 种牌名</span><span class="desk-go">打开图鉴 ${icon('arrowRight', 15)}</span></div>
          </a>
          <a class="desk-card desk-generals" href="#/generals">
            <div class="desk-top"><span class="desk-index">02 / ARCHIVE</span><span class="desk-icon">${icon('generals', 22)}</span></div>
            <h3>武将档案</h3>
            <p>从标准、神话再临、界系列到谋定天下、门阀士族与魔系列：全量 ${meta.generalCount} 位已上线武将（含经典旧将），原文、机制词典、皮肤与上手线索都在手边。</p>
            <div class="desk-visual" aria-hidden="true">
              <div class="desk-avatars">
                <span class="da da-1"><img src="assets/generals/g717.webp" alt=""></span>
                <span class="da da-2"><img src="assets/generals/g712.webp" alt=""></span>
                <span class="da da-3"><img src="assets/generals/g230.webp" alt=""></span>
                <span class="da da-4"><img src="assets/generals/g711.webp" alt=""></span>
              </div>
              <span class="desk-visual-caption">魏 · 蜀 · 吴 · 群 · 神</span>
            </div>
            <div class="desk-foot"><span><b>${meta.generalCount}</b> 位武将 · <b>${meta.skillCount}</b> 个技能词条</span><span class="desk-go">翻档案 ${icon('arrowRight', 15)}</span></div>
          </a>
          <a class="desk-card desk-quiz" href="#/quiz">
            <div class="desk-top"><span class="desk-index">03 / DRILL</span><span class="desk-icon">${icon('quiz', 22)}</span></div>
            <h3>自测演练</h3>
            <p>8 题一轮，三套模式。答完立即看解析，把“好像看过”变成“真的答对”。</p>
            <div class="desk-visual" aria-hidden="true">
              <div class="desk-quiz-lines">
                <span class="dql"><i>A</i><b></b></span>
                <span class="dql dql-correct"><i>B</i><b></b><em>${icon('check', 13)}</em></span>
                <span class="dql"><i>C</i><b></b></span>
                <span class="dql"><i>D</i><b></b></span>
              </div>
              <span class="desk-visual-caption">即时解析 · 错题回看</span>
            </div>
            <div class="desk-foot"><span><b>${meta.questionCount}</b> 道固定题 + 动态题</span><span class="desk-go">开始自测 ${icon('arrowRight', 15)}</span></div>
          </a>
        </div>
      </section>

      <section class="home-tool-promo" id="homeTools" aria-labelledby="toolPromoTitle">
        <div class="htp-seal" aria-hidden="true">${icon('compass', 32, 1.5)}</div>
        <div class="htp-copy">
          <span class="kicker">OFFLINE TOOLBOX · 离线工具</span>
          <h2 id="toolPromoTitle">把裴秀的十六州，装进离线工具。</h2>
          <p>${DATA.peixiu ? `${DATA.peixiu.cells.length} 州地图、${DATA.peixiu.rewards.length} 条城市技能已收在本机：选州、改起点、标记已取内容，即刻重算最优路线；还有十六州方位图、规则数值百科、49 条机制概念与 8 种游戏模式规则，网络不稳也能查。` : '离线工具数据尚未打包。'}</p>
        </div>
        <div class="htp-actions"><a class="btn btn-primary" href="#/tools">打开研习工具 ${icon('arrowRight', 17)}</a><small>裴秀十六州 / 规则数值百科 / 游戏模式 / 资料来源</small></div>
      </section>

      ${renderHomeCulturePromo()}

      <section class="home-lower" id="homeStudy" aria-label="每日记忆与研习进度">
        <article class="anchor-card">
          <div class="anchor-top">
            <div class="anchor-tag"><span class="anchor-dot"></span>今日一诀 · 记牌锚点 <b>${pad2(anchorIndex + 1)} / ${pad2(ANCHORS.length)}</b></div>
            <div class="anchor-controls">
              <button type="button" class="circle-btn" data-action="anchor-prev" aria-label="上一个记忆锚点">${icon('chevronLeft', 18)}</button>
              <button type="button" class="circle-btn" data-action="anchor-next" aria-label="下一个记忆锚点">${icon('chevronRight', 18)}</button>
            </div>
          </div>
          <div class="anchor-body">
            <div class="anchor-copy">
              <h2>${anchor.title}</h2>
              <p>${anchor.text}</p>
            </div>
            <div class="anchor-visual">${anchor.visual}</div>
          </div>
          <div class="anchor-foot">
            <div class="anchor-dots" aria-hidden="true">${ANCHORS.map((_, i) => `<span class="anchor-dot ${i === anchorIndex ? 'is-active' : ''}"></span>`).join('')}</div>
            <a class="text-link" href="#/cards" data-card-view="matrix" data-card-category="${anchor.category}" data-card-group="${anchor.group}" data-card-search="${esc(anchor.search)}" data-reset-filters="1">去牌阵里核对 ${icon('arrowRight', 15)}</a>
          </div>
        </article>

        <aside class="study-card" aria-labelledby="studyTitle">
          <div class="study-head">
            <div><span class="kicker">MY STUDIO</span><h3 id="studyTitle">我的研习册</h3></div>
            <div class="progress-orb" style="--p:${pct * 3.6}deg" aria-label="已读进度 ${pct}%"><span><b>${pct}%</b><small>已读过</small></span></div>
          </div>
          <div class="study-metrics">
            <div class="metric"><span>已识牌名</span><b>${study.viewedCards.length}<small>/ ${cards.length}</small></b></div>
            <div class="metric"><span>已读武将</span><b>${study.viewedGenerals.length}<small>/ ${GENERALS.length}</small></b></div>
            <div class="metric"><span>已掌握武将</span><b>${study.masteredGenerals.length}<small>/ ${GENERALS.length}</small></b></div>
            <div class="metric"><span>自测正确率</span><b>${accuracyText}</b>${accuracySub}</div>
          </div>
          <div class="tasks-box">
            <div class="tasks-head"><span>今日研习 · 三件小事</span><b>${doneCount} / 3</b></div>
            <a class="task-row ${study.daily.matrix ? 'is-done' : ''}" href="#/cards" data-card-view="matrix" data-reset-filters="1">
              <span class="task-check">${icon('check', 12, 2.4)}</span><span class="task-label">看一遍花色点数牌阵</span><span class="task-go">${icon('arrowUpRight', 14)}</span>
            </a>
            <a class="task-row ${study.daily.general ? 'is-done' : ''}" href="#/general/${today.id}">
              <span class="task-check">${icon('check', 12, 2.4)}</span><span class="task-label">读一位武将 · ${esc(today.name)}</span><span class="task-go">${icon('arrowUpRight', 14)}</span>
            </a>
            <button type="button" class="task-row ${study.daily.quiz ? 'is-done' : ''}" data-action="home-quiz">
              <span class="task-check">${icon('check', 12, 2.4)}</span><span class="task-label">完成一轮 8 题自测</span><span class="task-go">${icon('arrowUpRight', 14)}</span>
            </button>
          </div>
        </aside>
      </section>
      ${renderHomeBookmarks()}
    </div>`;
  }

  function renderHomeBookmarks() {
    const marks = Array.isArray(study.bookmarks) ? study.bookmarks : [];
    const cardsMarkup = marks.map((b) => {
      const open = b.kind === 'skill'
        ? `<button type="button" class="bookmark-open" data-skill-query="${esc(b.value || b.title)}">${esc(b.title)} ${icon('arrowRight', 13)}</button>`
        : `<a class="bookmark-open" href="${esc(b.route || '#/home')}">${esc(b.title)} ${icon('arrowRight', 13)}</a>`;
      return `<article class="bookmark-item"><span class="bookmark-type">${esc(b.type || '条目')}</span>${open}<button type="button" class="bookmark-remove" data-action="remove-bookmark" data-key="${esc(b.key)}" aria-label="移除书签 ${esc(b.title)}">${icon('close', 13)}</button></article>`;
    }).join('');
    const notesCount = Object.values(study.notes || {}).filter((v) => String(v).trim()).length;
    return `<section class="home-bookmarks" id="homeBookmarks" aria-labelledby="homeBookmarksTitle">
      <div class="home-bookmarks-head"><div><span class="kicker">MY LIST · PERSONAL STUDY</span><h2 id="homeBookmarksTitle">我的书签与学习单 <small>${marks.length} 个收藏</small></h2><p>遇到想再看的技能、牌名或武将，点“收藏”收进这里。到期复习 <b>${reviewDueEntries().length}</b> 题 · 已写笔记 <b>${notesCount}</b> 条 · 可导出 Markdown 或打印版复习单。</p></div><div class="bookmark-actions"><button type="button" class="btn btn-outline btn-small" data-action="export-study-markdown">${icon('download', 15)} 导出 Markdown</button><button type="button" class="btn btn-outline btn-small" data-action="export-study-sheet">${icon('book', 15)} 导出打印版复习单</button></div></div>
      ${marks.length ? `<div class="bookmark-grid">${cardsMarkup}</div>` : '<p class="bookmark-empty">还没有收藏。打开技能卡、牌名详情或武将档案，点“收藏”即可加入自己的学习清单；收藏会随学习进度一起备份。</p>'}
    </section>`;
  }
  function studyNotesMarkdown() {
    const lines = ['# 杀略 · 个人研习笔记', '', `导出日期：${todayKey()}`, '', '## 学习概览', ''];
    lines.push(`- 已识牌名：${study.viewedCards.length} / ${cards.length}`);
    lines.push(`- 已读武将：${study.viewedGenerals.length} / ${GENERALS.length}`);
    lines.push(`- 已掌握武将：${study.masteredGenerals.length}；已熟记牌名：${study.masteredCards.length}`);
    lines.push(`- 间隔复习：今日到期 ${reviewDueEntries().length}；已排期 ${reviewEntries().length}；错题本 ${mistakeCount()}`);
    const marks = Array.isArray(study.bookmarks) ? study.bookmarks : [];
    lines.push('', '## 我的书签', '');
    if (marks.length) for (const b of marks) lines.push(`- 【${b.type}】${b.title}`);
    else lines.push('- （暂无书签）');
    lines.push('', '## 我的笔记', '');
    const notes = Object.entries(study.notes || {}).filter(([, v]) => String(v).trim()).sort(([a], [b]) => a.localeCompare(b));
    if (!notes.length) lines.push('- （暂无笔记）');
    for (const [key, raw] of notes) {
      let heading = key;
      if (key.startsWith('g:')) heading = `武将 · ${(GENERAL_BY_ID.get(key.slice(2)) || {}).name || key.slice(2)}`;
      else if (key.startsWith('s:')) { const parts = key.slice(2).split('::'); heading = `技能 · ${(GENERAL_BY_ID.get(parts[0]) || {}).name || parts[0]} · ${parts[1] || ''}`; }
      lines.push('', `### ${heading}`, '', String(raw).trim());
    }
    lines.push('', '---', '', '由杀略 · 三国杀OL研习台导出；仅供个人学习。');
    return lines.join('\n');
  }
  function printableStudySheetHtml() {
    const notes = Object.entries(study.notes || {}).filter(([, v]) => String(v).trim());
    const marks = Array.isArray(study.bookmarks) ? study.bookmarks : [];
    const noteHtml = notes.map(([key, raw]) => {
      let heading = key;
      if (key.startsWith('g:')) heading = `武将 · ${(GENERAL_BY_ID.get(key.slice(2)) || {}).name || key.slice(2)}`;
      else if (key.startsWith('s:')) { const parts = key.slice(2).split('::'); heading = `技能 · ${(GENERAL_BY_ID.get(parts[0]) || {}).name || parts[0]} · ${parts[1] || ''}`; }
      return `<section><h3>${esc(heading)}</h3><p>${esc(String(raw).trim()).replace(/\n/g, '<br>')}</p></section>`;
    }).join('');
    return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>杀略 · 复习单 ${esc(todayKey())}</title><style>@page{size:A4;margin:16mm}body{margin:0;color:#2a302b;font:14px/1.8 "Microsoft YaHei",sans-serif;background:#fff}h1{font:800 26px/1.4 SimSun,serif;margin:0 0 4px}h2{font:800 18px/1.5 SimSun,serif;border-bottom:1px solid #c9b797;padding-bottom:4px;margin:22px 0 8px}.top{color:#776d5d;font-size:12px}.stats{display:flex;gap:18px;flex-wrap:wrap;margin:8px 0}.stats span{padding:2px 10px;border:1px solid #cfc1a8;border-radius:99px}ul{margin:4px 0;padding-left:1.3em}section{break-inside:avoid;margin-bottom:8px}h3{font:700 14px/1.6 SimSun,serif;margin:8px 0 2px}h3+p{margin:0 0 6px}@media print{.no-print{display:none}}button{position:fixed;right:18px;top:14px;padding:8px 14px;border:0;border-radius:999px;background:#244b3d;color:#fff;cursor:pointer}</style></head><body><button class="no-print" onclick="window.print()">打印复习单</button><h1>杀略 · 复习单</h1><div class="top">${esc(todayKey())} · 杀略 · 三国杀OL研习台 · 仅供个人学习</div><div class="stats"><span>已熟记牌名 ${study.masteredCards.length}</span><span>已掌握武将 ${study.masteredGenerals.length}</span><span>今日到期复习 ${reviewDueEntries().length}</span><span>错题 ${mistakeCount()}</span><span>书签 ${marks.length}</span></div><h2>我的书签</h2>${marks.length ? `<ul>${marks.map((b) => `<li>【${esc(b.type || '条目')}】${esc(b.title)}</li>`).join('')}</ul>` : '<p>暂无书签。</p>'}<h2>我的笔记</h2>${noteHtml || '<p>暂无笔记。</p>'}<h2>今日到期复习</h2>${reviewDueEntries().length ? `<ul>${reviewDueEntries().slice(0, 20).map((r) => `<li>${esc(r.prompt).replace(/\n/g, ' ')}</li>`).join('')}</ul>` : '<p>今天没有到期复习题。</p>'}</body></html>`;
  }
  function exportStudyMarkdown() {
    downloadBlob(`杀略-学习笔记-${todayKey()}.md`, studyNotesMarkdown(), 'text/markdown');
    showToast('已生成 Markdown 学习笔记（含书签与个人笔记）');
  }
  function exportStudySheet() {
    downloadBlob(`杀略-复习单-${todayKey()}.html`, printableStudySheetHtml(), 'text/html');
    showToast('已生成打印版复习单：打开 HTML 后点“打印复习单”');
  }

  // ───────────────────────────── 牌堆图谱：筛选、图鉴、牌阵、统计 ─────────────────────────────

  function groupLabelOf(card) { return groups[card.group].label; }
  function toneOf(card) { return groups[card.group].tone; }
  function cardMatches(card, term) {
    if (!term) return true;
    const hay = [card.name, card.glyph, groupLabelOf(card), card.category === 'basic' ? '基本牌' : card.category === 'trick' ? '锦囊牌' : '装备牌', card.tags.join(' '), card.memory].join(' ');
    return fuzzyTextMatch(hay, term) || pinyinTargetMatch([card.name], term);
  }
  function getFilteredCards({ withSearch = true } = {}) {
    const term = withSearch ? state.cardSearch.trim().toLowerCase() : '';
    return cards.filter((c) => {
      if (state.cardCategory !== 'all' && c.category !== state.cardCategory) return false;
      if (state.cardGroup !== 'all') {
        if (state.cardGroup === 'horse') { if (!c.group.startsWith('horse')) return false; }
        else if (c.group !== state.cardGroup) return false;
      }
      if (term && !cardMatches(c, term)) return false;
      return true;
    });
  }
  function getVisibleDeck() {
    const allowed = new Set(getFilteredCards({ withSearch: false }).map((c) => c.id));
    return deck.filter((d) => allowed.has(d.cardId));
  }
  function suitCountSummary(card) {
    const st = CARD_STATS.get(card.id);
    return SUIT_ORDER.filter((s) => st.suits[s] > 0).map((s) => `<span class="suit-count ${SUIT_META[s].color}" aria-label="${SUIT_META[s].label} ${st.suits[s]} 张"><i>${SUIT_META[s].glyph}</i>${st.suits[s]}</span>`).join('');
  }
  function cardTileInner(card, large = false) {
    const seen = has(study.viewedCards, card.id);
    return `<span class="tile-top"><span class="tile-group">${esc(groupLabelOf(card))}</span><span class="tile-count">×${card.count}</span></span>
      <span class="tile-art" aria-hidden="true"><img class="tile-art-img" src="${card.art}" alt=""></span>
      <span class="tile-main"><span class="tile-name">${esc(card.name)}</span><span class="tile-suits">${suitCountSummary(card)}</span></span>
      <span class="tile-foot"><span class="tile-tags">${card.tags.slice(0, 2).map(esc).join(' · ')}</span>${!large && seen ? '<span class="tile-seen">已阅</span>' : `<span class="tile-arrow">${icon('arrowUpRight', large ? 18 : 15)}</span>`}</span>`;
  }
  function renderCardTile(card) {
    const seen = has(study.viewedCards, card.id);
    return `<a class="card-tile tone-${toneOf(card)} ${seen ? 'is-seen' : ''}" href="#/card/${card.id}" aria-label="${esc(card.name)}，${esc(groupLabelOf(card))}，共 ${card.count} 张">
      ${cardTileInner(card)}
    </a>`;
  }
  function renderCategoryFilters() {
    const chips = CATEGORY_FILTERS.map((f) => {
      const count = f.key === 'all' ? deck.length : DECK_STATS.byCategory[f.key];
      const names = f.key === 'all' ? cards.length : cards.filter((c) => c.category === f.key).length;
      return `<button type="button" class="chip ${state.cardCategory === f.key ? 'is-active' : ''}" data-action="set-card-category" data-value="${f.key}" aria-pressed="${state.cardCategory === f.key}">${f.label}<span class="chip-count">${names}种 / ${count}张</span></button>`;
    }).join('');
    const sub = SUB_FILTERS[state.cardCategory];
    const subHtml = sub ? `<div class="chip-set sub" role="group" aria-label="细分牌类">${sub.map((f) => {
      const c = GROUP_FILTER_COUNTS[state.cardCategory][f.key];
      return `<button type="button" class="chip ${state.cardGroup === f.key ? 'is-active' : ''}" data-action="set-card-group" data-value="${f.key}" aria-pressed="${state.cardGroup === f.key}">${f.label}<span class="chip-count">${c.names}种 / ${c.total}张</span></button>`;
    }).join('')}</div>` : '';
    return `<div class="card-filters"><div class="chip-set" role="group" aria-label="牌类筛选">${chips}</div>${subHtml}</div>`;
  }
  function renderCardResults() {
    if (state.cardView === 'stats') return renderCardStats();
    if (state.cardView === 'matrix') return renderCategoryFilters() + renderCardMatrix();
    return renderCategoryFilters() + renderCardGrid();
  }
  function renderCardGrid() {
    const list = getFilteredCards();
    const total = list.reduce((sum, c) => sum + c.count, 0);
    const filtered = state.cardCategory !== 'all' || state.cardGroup !== 'all' || state.cardSearch.trim();
    const metaHtml = `<div class="results-meta"><p><b>${list.length}</b> 种牌名 <span class="dot-sep">·</span> 共 <b>${total}</b> 张${state.cardSearch.trim() ? ` <span class="search-term">含“${esc(state.cardSearch.trim())}”</span>` : ''}</p>${filtered ? `<button type="button" class="quiet-btn" data-action="reset-card-filters">${icon('rotate', 14)} 清空筛选</button>` : ''}</div>`;
    if (!list.length) return metaHtml + emptyState('没有找到符合条件的牌', '换一个关键词，或者清空筛选看看完整的 160 张牌。', 'reset-card-filters', '清空筛选');
    return metaHtml + `<div class="card-grid">${list.map(renderCardTile).join('')}</div>`;
  }

  function renderMatrixModeSwitch() {
    const byCard = state.cardMatrixMode === 'by-card';
    return `<div class="matrix-mode-row">
      <span class="matrix-mode-label">${icon('layers', 14)} 牌阵视角</span>
      <div class="matrix-mode-switch" role="group" aria-label="牌阵视角">
        <button type="button" class="matrix-mode-btn ${byCard ? '' : 'is-active'}" data-action="set-matrix-mode" data-value="board" aria-pressed="${!byCard}">按位置看牌</button>
        <button type="button" class="matrix-mode-btn ${byCard ? 'is-active' : ''}" data-action="set-matrix-mode" data-value="by-card" aria-pressed="${byCard}">按牌名看花色点数</button>
      </div>
      <span class="matrix-mode-hint">${byCard ? '从牌名出发：列出它出现在哪些花色与点数；×2 / ×3 表示同花色同点数有多张。' : '从牌阵出发：十三点 × 四花色，每格是落在该位置的牌名。'}</span>
    </div>`;
  }
  function renderCardMatrixByCard() {
    const filtered = getFilteredCards({ withSearch: false });
    const visibleIds = new Set(filtered.map((c) => c.id));
    const visibleCards = cards.filter((c) => visibleIds.has(c.id));
    const visibleCount = visibleCards.reduce((n, c) => n + c.count, 0);
    const term = state.cardSearch.trim().toLowerCase();
    const rows = visibleCards.map((card) => {
      const st = CARD_STATS.get(card.id);
      const presentSuits = SUIT_ORDER.filter((suit) => st.suits[suit] > 0);
      const suitRows = presentSuits.map((suit) => {
        const sm = SUIT_META[suit];
        const counts = new Map();
        for (const rank of st.bySuit[suit]) counts.set(rank, (counts.get(rank) || 0) + 1);
        const chips = RANKS.filter((rank) => counts.has(rank)).map((rank) => {
          const n = counts.get(rank);
          return `<span class="shape-rank ${n > 1 ? 'is-multi' : ''}" title="${sm.label} ${rank} · ${n} 张">${rank}${n > 1 ? `<b>×${n}</b>` : ''}</span>`;
        }).join('');
        return `<div class="shape-suit-line ${sm.color}" data-suit="${suit}"><span class="shape-suit-label"><i>${sm.glyph}</i>${sm.label}<small>${st.suits[suit]} 张</small></span><div class="shape-rank-list">${chips}</div></div>`;
      }).join('');
      const match = !term || cardMatches(card, term);
      return `<article class="card-shape-card tone-${toneOf(card)} ${term ? (match ? 'is-match' : 'is-dim') : ''}" data-shape-card="${esc(card.name)}">
        <a class="shape-card-head" href="#/card/${card.id}" aria-label="${esc(card.name)}，${esc(groupLabelOf(card))}，共 ${card.count} 张，查看牌名详情">
          <span class="shape-card-title"><span class="shape-card-category">${esc(groupLabelOf(card))}</span><h4>${esc(card.name)}</h4></span>
          <span class="shape-card-count"><b>${card.count}</b><small>张</small><em>${presentSuits.length} 种花色</em></span>
          <span class="shape-card-go">${icon('arrowUpRight', 15)}</span>
        </a>
        <div class="shape-card-body">${suitRows}</div>
      </article>`;
    }).join('');
    return `<div class="matrix-card matrix-card-by-name">
      ${renderMatrixModeSwitch()}
      <div class="matrix-head">
        <div><h3>按牌名看：花色与点数</h3><p>每种牌名一张卡：先看它出现在哪些花色，再按 A → K 看点数。只列出现的花色；同一行标 ×2 / ×3 表示同花色同点数有多张牌。</p></div>
        <span class="matrix-count">当前显示 <b>${visibleCards.length}</b> 种 / ${visibleCount} 张${term ? ' · 搜索仅高亮' : ''}</span>
      </div>
      ${visibleCards.length ? `<div class="shape-card-grid">${rows}</div>` : emptyState('没有找到符合条件的牌', '换一个关键词，或者清空筛选看看完整的 160 张牌。', 'reset-card-filters', '清空筛选')}
      <div class="matrix-foot">
        <span class="matrix-note">${icon('spark', 14)} 例：杀占四个花色、共 30 张；无懈可击四个花色齐全，但每种花色数量较少。点牌名进入牌名详情。</span>
        <span class="shape-card-tip">同一格 ×2 = 同花色同点数有 2 张</span>
      </div>
    </div>`;
  }
  function renderCardMatrix() {
    if (state.cardMatrixMode === 'by-card') return renderCardMatrixByCard();
    const visible = getVisibleDeck();
    const term = state.cardSearch.trim().toLowerCase();
    const grouped = new Map();
    for (const d of deck) {
      const key = `${d.suit}|${d.rank}`;
      if (!grouped.has(key)) grouped.set(key, new Map());
      const slot = grouped.get(key);
      slot.set(d.name, (slot.get(d.name) || 0) + 1);
    }
    const allowed = new Set(visible.map((d) => d.name));
    const rowTotals = Object.fromEntries(RANKS.map((r) => [r, visible.filter((d) => d.rank === r).length]));
    const suitTotals = Object.fromEntries(SUIT_ORDER.map((s) => [s, visible.filter((d) => d.suit === s).length]));
    const rows = RANKS.map((rank) => {
      const cells = SUIT_ORDER.map((suit) => {
        const slot = grouped.get(`${suit}|${rank}`) || new Map();
        const chips = [...slot.entries()].filter(([name]) => allowed.has(name)).map(([name, count]) => {
          const card = CARD_BY_NAME.get(name);
          const match = !term || cardMatches(card, term);
          return `<a class="matrix-chip tone-${toneOf(card)} ${term ? (match ? 'is-match' : 'is-dim') : ''}" href="#/card/${card.id}" title="${esc(name)} ×${count}">${esc(name)}${count > 1 ? `<em>×${count}</em>` : ''}</a>`;
        }).join('');
        return `<div class="matrix-slot ${chips ? '' : 'is-empty'}" role="cell">${chips}</div>`;
      }).join('');
      return `<div class="matrix-row" role="row"><div class="matrix-rank ${rowTotals[rank] > 12 ? 'is-rich' : ''}" role="rowheader"><b>${rank}</b><span>${rowTotals[rank]} 张</span></div>${cells}</div>`;
    }).join('');
    const headers = SUIT_ORDER.map((s) => {
      const sm = SUIT_META[s];
      return `<div class="matrix-suit-head ${sm.color}" role="columnheader"><i>${sm.glyph}</i>${sm.label}<small>${suitTotals[s]} 张</small></div>`;
    }).join('');
    return `<div class="matrix-card">
      ${renderMatrixModeSwitch()}
      <div class="matrix-head">
        <div><h3>十三点 × 四花色 · 牌阵</h3><p>横着看点数，竖着看花色；行首是这一行在牌堆里的张数。单击任意牌名查看规则。</p></div>
        <span class="matrix-count">当前显示 <b>${visible.length}</b> 张 / 160 张${term ? ' · 搜索仅高亮' : ''}</span>
      </div>
      <div class="matrix-scroll" tabindex="0" aria-label="军争牌堆花色点数牌阵，可横向滚动">
        <div class="matrix-board" role="table" aria-label="经典军争牌堆牌阵">
          <div class="matrix-toprow" role="row"><div class="matrix-corner" role="columnheader">点数</div>${headers}</div>
          ${rows}
        </div>
      </div>
      <div class="matrix-foot">
        <div class="matrix-legend" aria-label="牌类颜色图例">
          <span class="legend-item tone-cinnabar"><i class="legend-dot"></i>基本牌</span>
          <span class="legend-item tone-jade"><i class="legend-dot"></i>普通锦囊</span>
          <span class="legend-item tone-amber"><i class="legend-dot"></i>延时锦囊</span>
          <span class="legend-item tone-bronze"><i class="legend-dot"></i>武器</span>
          <span class="legend-item tone-slate"><i class="legend-dot"></i>防具</span>
          <span class="legend-item tone-sage"><i class="legend-dot"></i>防御坐骑</span>
          <span class="legend-item tone-plum"><i class="legend-dot"></i>进攻坐骑</span>
        </div>
        <span class="matrix-note">${icon('spark', 14)} 先记 2 与 Q 各有 14 张，再记各花色的特殊位置。</span>
      </div>
    </div>`;
  }

  function renderCardStats() {
    const total = deck.length;
    const cats = ['basic', 'trick', 'equip'].map((key) => {
      const names = cards.filter((c) => c.category === key);
      const detail = key === 'basic' ? '杀 44 · 闪 24 · 桃 12 · 酒 5' : key === 'trick' ? `普通锦囊 ${DECK_STATS.byCategory.trick - 7} · 延时锦囊 7` : `武器 12 · 防具 6 · 坐骑 7`;
      return { key, count: DECK_STATS.byCategory[key], pct: (DECK_STATS.byCategory[key] / total) * 100, names: names.length, detail };
    });
    let cumulative = 0;
    const donutStops = cats.map((c) => { const start = cumulative; cumulative += c.pct; return `${CATEGORY_META[c.key].color} ${start.toFixed(3)}% ${cumulative.toFixed(3)}%`; }).join(', ');
    const topNames = cards.map((c) => ({ name: c.name, count: c.count, category: c.category })).sort((a, b) => b.count - a.count).slice(0, 10);
    const maxCount = topNames[0].count;
    const donutLegend = cats.map((c) => `<div class="dl-item" style="--c:${CATEGORY_META[c.key].color}">
      <span class="dl-dot"></span><span class="dl-name"><b>${CATEGORY_META[c.key].label}</b><small>${c.names} 种牌名 · ${c.detail}</small></span><span class="dl-val">${c.count}</span>
      <span class="dl-bar"><i style="width:${c.pct}%"></i></span>
    </div>`).join('');
    const hbars = topNames.map((c) => `<div class="hbar-row" style="--c:${CATEGORY_META[c.category].color}"><span class="hbar-label">${esc(c.name)}</span><span class="hbar-track"><i class="hbar-fill" style="width:${(c.count / maxCount) * 100}%"></i></span><span class="hbar-val">${c.count} 张</span></div>`).join('');
    const suitRows = SUIT_ORDER.map((s) => {
      const sm = SUIT_META[s];
      const sc = DECK_STATS.suitCategory[s];
      return `<div class="suit-row"><span class="suit-badge ${sm.color}"><i>${sm.glyph}</i>${sm.label}</span><span class="suit-stack" aria-label="${sm.label}：基本${sc.basic}、锦囊${sc.trick}、装备${sc.equip}">
        <span style="width:${(sc.basic / 40) * 100}%;background:${CATEGORY_META.basic.color}"></span><span style="width:${(sc.trick / 40) * 100}%;background:${CATEGORY_META.trick.color}"></span><span style="width:${(sc.equip / 40) * 100}%;background:${CATEGORY_META.equip.color}"></span>
      </span><span class="total">${DECK_STATS.bySuit[s]} 张</span></div>`;
    }).join('');
    const maxRank = Math.max(...RANKS.map((r) => DECK_STATS.byRank[r]));
    const rankBars = RANKS.map((r) => {
      const count = DECK_STATS.byRank[r];
      // 柱高用像素而不是容器百分比：点数 14 的柱子若占满 172px 容器，数字和横轴会 overflow 压到上方标题。
      const barHeight = Math.max(8, Math.round((count / maxRank) * 132));
      return `<div class="rank-col ${count > 12 ? 'is-special' : ''}"><span class="rank-num">${count}</span><span class="rank-bar" style="height:${barHeight}px"></span><span class="rank-label">${r}</span></div>`;
    }).join('');
    return `<div class="stats-layout">
      <section class="stat-panel" aria-labelledby="overviewTitle">
        <div class="panel-title"><div><h3 id="overviewTitle">结构总览</h3><p>160 张 = 基本牌 + 锦囊牌 + 装备牌</p></div><span class="panel-tag">17 : 10 : 5</span></div>
        <div class="donut-wrap">
          <div class="donut" style="background:conic-gradient(${donutStops})" role="img" aria-label="基本牌85张，占53.1%；锦囊牌50张，占31.3%；装备牌25张，占15.6%"><div class="donut-hole"><b>${total}</b><span>张军争牌</span></div></div>
          <div class="donut-legend">${donutLegend}</div>
        </div>
      </section>
      <section class="stat-panel" aria-labelledby="topTitle">
        <div class="panel-title"><div><h3 id="topTitle">牌名数量 Top 10</h3><p>条形长度以数量最多的普通【杀】为基准</p></div><span class="panel-tag">${topNames.length} 项</span></div>
        <div class="hbar-list">${hbars}</div>
      </section>
      <section class="stat-panel wide" aria-labelledby="shapeTitle">
        <div class="panel-title"><div><h3 id="shapeTitle">花色与点数，长什么样？</h3><p>四个花色各 40 张；点数不是平均分布，2 和 Q 各有 14 张。</p></div></div>
        <div class="shape-grid">
          <div><h4 class="mini-heading">四花色 = 各 40 张 <small>色条按大类拆分</small></h4><div class="suit-dist">${suitRows}</div>
            <div class="shape-legend"><span><i style="background:${CATEGORY_META.basic.color}"></i>基本牌</span><span><i style="background:${CATEGORY_META.trick.color}"></i>锦囊牌</span><span><i style="background:${CATEGORY_META.equip.color}"></i>装备牌</span></div>
          </div>
          <div><h4 class="mini-heading">点数分布 <small>2 与 Q 是“多出来”的两行</small></h4><div class="rank-chart" role="img" aria-label="点数分布：2和Q各14张，其余点数各12张">${rankBars}</div></div>
        </div>
      </section>
      <section class="stat-panel wide" aria-labelledby="factsTitle">
        <div class="panel-title"><div><h3 id="factsTitle">四个好用的结构锚点</h3><p>先记住这些，再回到牌阵里逐格核对。</p></div></div>
        <div class="quick-facts">
          <div class="fact-tile"><b>40 × 4</b><span>红桃、方片、梅花、黑桃各 40 张；红色与黑色也各 80 张。</span></div>
          <div class="fact-tile"><b>85 / 50 / 25</b><span>基本牌 85 张，锦囊牌 50 张，装备牌 25 张。</span></div>
          <div class="fact-tile"><b>20 / 30</b><span>锦囊牌里红色 20 张、黑色 30 张，黑色占六成。</span></div>
          <div class="fact-tile"><b>12 / 6 / 7</b><span>装备里武器 12 张、防具 6 张、坐骑 7 张（+1 四匹，-1 三匹）。</span></div>
        </div>
      </section>
    </div>`;
  }

  function renderCardsRhyme() {
    const r = DATA.rhymes && DATA.rhymes.cards;
    if (!r || !r.blocks.length) return '';
    const blockHtml = r.blocks.map((b, i) => `<article class="rhyme-block">
      <div class="rhyme-block-head"><span>${pad2(i + 1)}</span><h4>${esc(b.title)}</h4></div>
      <div class="rhyme-lines">${b.lines.map((line) => `<p>${esc(line)}</p>`).join('')}</div>
      ${(b.children || []).map((c) => `<div class="rhyme-child"><h5>${esc(c.title)}</h5>${c.lines.map((line) => `<p>${esc(line)}</p>`).join('')}</div>`).join('')}
    </article>`).join('');
    return `<details class="rhyme-panel card-rhyme-panel" id="cardRhymes">
      <summary>
        <span class="rhyme-seal" aria-hidden="true">诀</span>
        <span class="rhyme-sum"><small>MEMORY RHYME · 牌堆口诀</small><b>${esc(r.title)}</b><em>${esc(r.blocks[0].lines.join(''))}</em></span>
        <span class="rhyme-toggle"><span class="when-closed">展开 ${r.blocks.length} 组口诀</span><span class="when-open">收起口诀</span></span>
      </summary>
      <div class="rhyme-body">
        <p class="rhyme-intro">把数字与花色压成押韵的短句。先读第一遍熟悉数量，再点开每个小标题对照牌阵；最后用顺口溜把整副牌“默背”一遍。</p>
        <div class="rhyme-grid">${blockHtml}</div>
        <p class="rhyme-foot">口诀来自随附的《${esc(r.source)}》，用谐音与数字压缩记忆；牌名、数量与花色仍应与牌阵 / 统计相互校验。</p>
      </div>
    </details>`;
  }

  function renderPeixiuRhyme() {
    const r = DATA.rhymes && DATA.rhymes.peixiu;
    if (!r) return '';
    return `<section class="rhyme-panel px-rhyme-panel" id="peixiuMnemonic" aria-labelledby="pxRhymeTitle">
      <div class="px-rhyme-copy">
        <span class="kicker">MNEMONIC · 先记方位，再走最短路线</span>
        <h3 id="pxRhymeTitle">${esc(r.title)}</h3>
        <blockquote class="px-rhyme-lines">${r.rhymeLines.map((line) => `<span>${esc(line)}</span>`).join('')}</blockquote>
        <div class="px-rhyme-mapping" aria-label="州名谐音对照">${r.mapping.map((m) => `<span title="${esc(m.word)} → ${esc(m.state)}"><b>${esc(m.word)}</b><i>${esc(m.state)}</i></span>`).join('')}</div>
        <details class="px-rhyme-expand"><summary>看完整的州名谐音展开</summary><div>${r.mappingLines.map((line) => `<p>${esc(line)}</p>`).join('')}</div></details>
        <p class="px-rhyme-source">口诀出处：随附《${esc(r.source)}》；助记图已在原图基础上用本应用的纸墨 / 朱砂 / 古金风格重制。</p>
      </div>
      <figure class="px-rhyme-figure">
        <a href="${esc(r.image)}" target="_blank" rel="noopener noreferrer" aria-label="打开裴秀走地图助记图大图"><img src="${esc(r.image)}" alt="${esc(r.imageAlt)}" width="1480" height="1060" loading="lazy"></a>
        <figcaption>${icon('book', 13)} 羊拉车载着徐娘向西，蚂蚁在下方，青眼拥着她向东看……看图记方位，点图可看大图。</figcaption>
      </figure>
    </section>`;
  }

  function renderCardsPage() {
    const view = state.cardView;
    const cardsToc = [
      { id: 'cardsOverview', label: '牌堆概览' },
      { id: 'cardsToolbar', label: '视图与搜索' },
      { id: 'cardRhymes', label: '记忆顺口溜' },
      { id: 'cardResults', label: '当前结果' }
    ];
    const tabs = [
      { key: 'grid', label: '图鉴', icon: 'cards' },
      { key: 'matrix', label: '牌阵', icon: 'grid' },
      { key: 'stats', label: '统计', icon: 'stats' }
    ];
    return `<div class="page container cards-page">
      <section class="page-head">
        <div><span class="kicker">CARD ATLAS · 经典军争</span><h1>牌堆图谱</h1><p>160 张牌，43 种牌名。先用图鉴认牌名与规则，再到牌阵里把花色点数摆清楚，最后用统计把整副牌收进记忆。新牌面采用<strong>「杀略 · 主题绘卷」</strong>：用已收录的官方武将 / 皮肤原画重新设计成收藏卡，牌名、张数与规则不变。</p></div>
        <div class="page-head-aside"><div class="page-stamp"><b>160</b><span>军争牌</span></div></div>
      </section>
      ${renderFloatingToc(cardsToc, '牌堆图谱目录')}
      <section class="overview-bar" id="cardsOverview" aria-label="牌堆概览">
        <div class="overview-main">
          <div class="overview-total"><b>160</b><span>张 · 经典军争</span></div>
          <div class="overview-mix">
            <div class="mix-bar" role="img" aria-label="基本牌85张，锦囊牌50张，装备牌25张"><span class="mix-basic"></span><span class="mix-trick"></span><span class="mix-equip"></span></div>
            <div class="mix-legend"><span><i style="background:${CATEGORY_META.basic.color}"></i>基本牌 <b>85</b></span><span><i style="background:${CATEGORY_META.trick.color}"></i>锦囊牌 <b>50</b></span><span><i style="background:${CATEGORY_META.equip.color}"></i>装备牌 <b>25</b></span></div>
          </div>
        </div>
        <div class="overview-suits">
          ${SUIT_ORDER.map((s) => `<span class="suit-mini ${SUIT_META[s].color}"><i>${SUIT_META[s].glyph}</i>${SUIT_META[s].label}<b>${DECK_STATS.bySuit[s]}</b></span>`).join('')}
        </div>
      </section>
      <div class="cards-toolbar" id="cardsToolbar">
        <div class="segmented" role="tablist" aria-label="牌堆图谱查看方式">
          ${tabs.map((t) => `<button type="button" class="seg-btn ${view === t.key ? 'is-active' : ''}" role="tab" aria-selected="${view === t.key}" data-action="set-card-view" data-view="${t.key}">${icon(t.icon, 17)}${t.label}</button>`).join('')}
        </div>
        <div class="toolbar-right">
          ${view !== 'stats' ? `<div class="search-box">${icon('search', 17)}<input id="cardSearch" type="search" value="${esc(state.cardSearch)}" placeholder="搜牌名、关键词或拼音，如：酒 / 判定 / tao" autocomplete="off" aria-label="搜索卡牌"><button type="button" id="cardSearchClear" class="search-clear" data-action="clear-card-search" aria-label="清空搜索" ${state.cardSearch ? '' : 'hidden'}>${icon('close', 14)}</button></div>` : '<span class="toolbar-note">统计页展示整副牌 · 不受筛选影响</span>'}
        </div>
      </div>
      <p class="card-art-note">${icon('info', 14)}<span>牌面为「杀略 · 主题绘卷」重制设计：插画取自本应用已收录的官方武将 / 皮肤原画，<strong>并非游戏内原版牌面</strong>；牌名、张数、花色点数与规则仍按经典军争 160 张牌表。</span></p>
      ${renderCardsRhyme()}
      <div id="cardResults">${renderCardResults()}</div>
    </div>`;
  }

  function emptyState(title, text, action = '', actionLabel = '') {
    const letter = title.includes('武将') ? '将' : '空';
    return `<div class="empty-state"><div class="empty-seal" aria-hidden="true">${letter}</div><h3>${esc(title)}</h3><p>${esc(text)}</p>${action ? `<button type="button" class="btn btn-outline btn-small" data-action="${action}">${esc(actionLabel || '重新开始')}</button>` : ''}</div>`;
  }

  // ───────────────────────────── 卡牌详情 ─────────────────────────────

  function groupedRankChips(ranks) {
    const counts = {};
    ranks.forEach((r) => { counts[r] = (counts[r] || 0) + 1; });
    return RANKS.filter((r) => counts[r]).map((r) => `<span class="rank-chip">${r}${counts[r] > 1 ? `<em>×${counts[r]}</em>` : ''}</span>`).join('');
  }

  function renderCardDetail(card) {
    const group = groups[card.group];
    const st = CARD_STATS.get(card.id);
    const mastered = has(study.masteredCards, card.id);
    const i = cards.findIndex((c) => c.id === card.id);
    const prev = cards[(i - 1 + cards.length) % cards.length];
    const next = cards[(i + 1) % cards.length];
    const distRows = SUIT_ORDER.filter((s) => st.suits[s] > 0).map((s) => {
      const sm = SUIT_META[s];
      return `<div class="dist-row"><div class="dist-suit ${sm.color}"><span class="suit-glyph">${sm.glyph}</span><b>${sm.label}</b><small>${st.suits[s]} 张</small></div><div class="dist-ranks">${groupedRankChips(st.bySuit[s])}</div></div>`;
    }).join('');
    const mentionSkills = getSkillFamilies().filter((f) => f.name === card.name || f.ruleText.includes(card.name)).sort((a, b) => Number(b.name.includes(card.name)) - Number(a.name.includes(card.name)) || b.owners.length - a.owners.length || a.name.localeCompare(b.name, 'zh-Hans-CN'));
    const mentionShown = mentionSkills.slice(0, 12);
    const extraFact = typeof card.range === 'number' ? `<div class="equip-fact">${icon('target', 16)} 武器攻击范围 <b>${card.range}</b></div>` : card.distance ? `<div class="equip-fact">${icon('rotate', 16)} 距离效果 <b>${card.distance > 0 ? '其他角色计算与你的距离 +1' : '你计算与其他角色的距离 -1'}</b></div>` : '';
    return `<div class="page container detail-page card-detail-page">
      <div class="detail-topline">
        <a class="back-link" href="#/cards">${icon('arrowLeft', 17)} 返回牌堆图谱</a>
        <a class="quiet-btn" href="#/cards" data-card-view="matrix" data-card-category="all" data-card-group="all" data-card-search="${esc(card.name)}" data-reset-filters="1">${icon('grid', 15)} 在牌阵中定位</a>
      </div>
      <div class="card-detail-layout">
        <aside class="card-detail-aside">
          <div class="card-tile card-tile-large tone-${toneOf(card)}" aria-label="${esc(card.name)}的牌名卡片">${cardTileInner(card, true)}</div>
          <div class="detail-actions"><button type="button" class="btn ${mastered ? 'btn-gold is-mastered' : 'btn-primary'}" data-action="toggle-mastered-card" data-id="${card.id}">${icon(mastered ? 'check' : 'book', 17)} ${mastered ? '已熟记 · 点击取消' : '标记为已熟记'}</button><button type="button" class="btn btn-outline skill-bookmark-btn ${isBookmarked(`card:${card.id}`) ? 'is-bookmarked' : ''}" data-action="toggle-card-bookmark" data-id="${card.id}" aria-pressed="${isBookmarked(`card:${card.id}`)}">${icon('book', 15)}<span class="bookmark-label">${isBookmarked(`card:${card.id}`) ? '已收藏牌名' : '收藏牌名'}</span></button></div>
          <p class="aside-note">${mastered ? '这张牌已收入你的熟记清单，首页的已掌握统计会同步更新。' : '看完规则与位置后，点一下标记，帮助自己追踪进度。'}</p>
          <p class="aside-art-note">${icon('spark', 13)} 主题绘卷牌面：插画取自本应用收录的官方武将 / 皮肤原画，并非游戏内原版牌面。</p>
        </aside>
        <section class="card-detail-content">
          <span class="kicker">${esc(group.label)} · 牌名档案 ${pad2(i + 1)} / ${pad2(cards.length)}</span>
          <div class="cd-title-row"><h1>${esc(card.name)}</h1><span class="cd-count">×${card.count}</span></div>
          <div class="tag-row"><span class="tag tag-tone tone-${toneOf(card)}">${esc(group.label)}</span>${card.tags.map((t) => `<span class="tag">${esc(t)}</span>`).join('')}</div>
          <div class="rule-block"><span class="block-label">规则说明</span><p>${esc(card.desc)}</p></div>
          <section class="dist-block" aria-labelledby="distTitle">
            <h2 id="distTitle">${icon('layers', 22)} 牌堆里的位置</h2>
            <div class="dist-list">${distRows}</div>
            ${extraFact}
          </section>
          <section class="keypoint-block" aria-labelledby="keypointsTitle">
            <h2 id="keypointsTitle">${icon('book', 22)} 结算要点</h2>
            <ol class="keypoint-list">${card.keyPoints.map((p) => `<li>${esc(p)}</li>`).join('')}</ol>
          </section>
          <div class="memory-banner"><span class="memory-label">一句记住</span><p>${esc(card.memory)}</p></div>
          <section class="reverse-skill-block" aria-labelledby="reverseSkillTitle">
            <h2 id="reverseSkillTitle">${icon('spark', 22)} 技能里提到「${esc(card.name)}」 <small>${mentionSkills.length} 个技能名</small></h2>
            <p>从牌反查：下列技能的原文或技能名直接提到这张牌。点技能名过去看技能图谱（含原文、优劣、类似与配合）；点武将名进入档案。</p>
            ${mentionShown.length ? `<div class="reverse-skill-list">${mentionShown.map((f) => `<span class="reverse-skill-item"><button type="button" class="skill-ref-name" data-skill-query="${esc(f.name)}">${esc(f.name)}</button><small>${skillOwnerLinks(f.owners.slice(0, 3))}${f.owners.length > 3 ? ' …' : ''}</small></span>`).join('')}</div>` : '<p class="skill-ref-empty">没有技能原文直接提到这张牌。</p>'}
            <button type="button" class="quiet-btn reverse-skill-more" data-skill-query="${esc(card.name)}">在技能图谱中搜索所有含「${esc(card.name)}」的技能 ${icon('arrowRight', 14)}</button>
          </section>
        </section>
      </div>
      <nav class="detail-pager" aria-label="相邻卡牌">
        <a class="pager-link prev" href="#/card/${prev.id}"><small>${icon('arrowLeft', 14)} 上一张牌</small><b>${esc(prev.name)}</b></a>
        <a class="pager-link next" href="#/card/${next.id}"><small>下一张牌 ${icon('arrowRight', 14)}</small><b>${esc(next.name)}</b></a>
      </nav>
    </div>`;
  }

  // ───────────────────────────── 武将档案：列表、筛选、导入个人库 ─────────────────────────────

  const GENERAL_FACTION_FILTERS = [{ key: 'all', label: '全部' }, ...Object.entries(factions).map(([key, f]) => ({ key, label: f.label, full: f.full }))];
  const YEAR_FILTERS = [{ key: 'all', label: '全部上线' }, ...Object.keys(meta.yearCounts).sort().map((year) => ({ key: year, label: yearLabel(year) }))];
  const SCOPE_FILTERS = [{ key: 'all', label: '全部' }, { key: 'note', label: '有笔记' }, { key: 'mastered', label: '已掌握' }, { key: 'custom', label: '我的自建' }];

  function generalNote(generalId) { return study.notes[`g:${generalId}`] || ''; }
  function skillNote(generalId, skillName) { return study.notes[`s:${generalId}::${skillName}`] || ''; }
  function noteCountFor(g) {
    let count = generalNote(g.id).trim() ? 1 : 0;
    for (const s of g.skills) if (skillNote(g.id, s.name).trim()) count += 1;
    return count;
  }
  function totalNotes() { return Object.values(study.notes).filter((v) => String(v).trim()).length; }
  function familyCounts() {
    const counts = new Map();
    GENERALS.forEach((g) => { if (g.family !== '我的自建') counts.set(g.family, (counts.get(g.family) || 0) + 1); });
    return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'zh-Hans-CN'));
  }
  let generalSearchMode = '';
  const GENERAL_SEARCH_MODE_LABEL = { name: '名称匹配', honor: '称号匹配', skill: '技能名匹配', both: '称号 / 技能名匹配', text: '全文匹配' };
  function getFilteredGenerals() {
    const term = state.generalSearch.trim().toLowerCase();
    generalSearchMode = '';
    const base = GENERALS.filter((g) => {
      if (state.generalFaction !== 'all' && g.faction !== state.generalFaction) return false;
      if (state.generalYear !== 'all' && String(g.year) !== state.generalYear) return false;
      if (state.generalFamily !== 'all' && g.family !== state.generalFamily) return false;
      if (state.generalRole !== 'all' && !(g.roles || []).includes(state.generalRole)) return false;
      if (state.generalScope === 'note' && noteCountFor(g) === 0) return false;
      if (state.generalScope === 'mastered' && !has(study.masteredGenerals, g.id)) return false;
      if (state.generalScope === 'custom' && !g.custom) return false;
      return true;
    });
    if (!term) return base;
    const compact = term.replace(/\s+/g, '');
    // 分层检索：名称 → 称号 / 技能名 → 技能原文 / 背景 / 系列定位 / 笔记。
    // 只有上一层完全没有结果才下沉；这样 sly 不会因为技能或称号的拼音而带出无关武将，
    // 而“连营”“回合”等不是武将名的关键词仍能通过技能名 / 全文找到对应武将。
    const nameHits = [];
    for (const g of base) {
      const score = generalNameScore(g, compact);
      if (score) nameHits.push({ g, score });
    }
    if (nameHits.length) {
      generalSearchMode = 'name';
      return nameHits.sort((a, b) => b.score - a.score).map((x) => x.g);
    }
    const honorHits = [];
    for (const g of base) {
      const score = generalHonorScore(g, compact);
      if (score) honorHits.push({ g, score });
    }
    const skillHits = [];
    for (const g of base) {
      const score = generalSkillScore(g, compact);
      if (score) skillHits.push({ g, score });
    }
    // 称号与技能名同层：同一个词可能既是某人的称号、又是另一人的技能名（例如“蛮王”）。
    // 两者都命中的词不能因为先查称号而把技能持有者藏掉。
    if (honorHits.length || skillHits.length) {
      const merged = new Map();
      for (const hit of [...honorHits, ...skillHits]) {
        const old = merged.get(hit.g.id);
        if (!old || hit.score > old.score) merged.set(hit.g.id, hit);
      }
      generalSearchMode = honorHits.length && skillHits.length ? 'both' : honorHits.length ? 'honor' : 'skill';
      return [...merged.values()].sort((a, b) => b.score - a.score).map((x) => x.g);
    }
    const textHits = base.filter((g) => {
      const noteText = [generalNote(g.id), ...g.skills.map((s) => skillNote(g.id, s.name))].join(' ');
      const hay = [g.name, g.honor, g.tagline, g.summary, g.pack, g.family, g.quality, g.year, yearLabel(g.year), (g.roles || []).join(' '), g.bio, g.quote, ...g.skills.flatMap((s) => [s.name, s.kind, s.timing, s.tags.join(' '), s.rule, ...(s.mechanics || [])]), noteText].join(' ').toLowerCase();
      return fuzzyTextMatch(hay, term);
    });
    if (textHits.length) generalSearchMode = 'text';
    return textHits;
  }
  function renderGeneralTile(g) {
    const f = factions[g.faction];
    const mastered = has(study.masteredGenerals, g.id);
    const notes = noteCountFor(g);
    return `<a class="general-tile faction-${g.faction} ${mastered ? 'is-mastered' : ''}" href="#/general/${g.id}" aria-label="${esc(g.name)}，${esc(f.full)}，${g.hp} 点体力，${g.custom ? `${g.year} 年首发` : (g.year ? `${g.year} 年首发` : '经典旧将')}${g.custom ? '，我的自建' : ''}，技能：${g.skills.map((s) => esc(s.name)).join('、')}">
      <img class="gt-art" src="${g.art}" alt="${esc(g.name)}原画">
      <span class="gt-shade" aria-hidden="true"></span>
      <span class="gt-top"><span class="faction-badge">${f.label}</span><span class="gt-top-right"><span class="year-badge">${g.year ? g.year : '经典'}</span>${g.custom ? '<span class="tier-badge tier-custom">自建</span>' : ''}</span></span>
      <span class="gt-flags">${mastered ? `<span class="gt-flag mastered-flag">${icon('check', 11, 2.3)} 已掌握</span>` : ''}${notes ? `<span class="gt-flag note-flag">${icon('note', 11)} ${notes}</span>` : ''}</span>
      <span class="gt-bottom">
        <span class="gt-name-row"><strong class="gt-name">${esc(g.name)}</strong><span class="gt-hp" aria-label="体力上限 ${g.hp}">${'<i></i>'.repeat(Math.min(g.hp, 12))}</span></span>
        <span class="gt-tagline">${esc(g.tagline)}</span>
        <span class="gt-skills">${g.skills.slice(0, 4).map((s) => `<span>${esc(s.name)}</span>`).join('')}${g.skills.length > 4 ? `<span>+${g.skills.length - 4}</span>` : ''}</span>
      </span>
    </a>`;
  }
  function renderGeneralFilters() {
    const factionCounts = { all: GENERALS.length };
    GENERALS.forEach((g) => { factionCounts[g.faction] = (factionCounts[g.faction] || 0) + 1; });
    const yearCounts = { all: GENERALS.length };
    GENERALS.forEach((g) => { yearCounts[g.year] = (yearCounts[g.year] || 0) + 1; });
    const scopeCounts = { all: GENERALS.length, note: GENERALS.filter((g) => noteCountFor(g) > 0).length, mastered: GENERALS.filter((g) => has(study.masteredGenerals, g.id)).length, custom: GENERALS.filter((g) => g.custom).length };
    const famCounts = familyCounts();
    const families = famCounts.map(([name, count]) => `<option value="${esc(name)}" ${state.generalFamily === name ? 'selected' : ''}>${esc(name)}（${count}）</option>`).join('');
    const roleCounts = new Map();
    GENERALS.forEach((g) => (g.roles || []).forEach((r) => roleCounts.set(r, (roleCounts.get(r) || 0) + 1)));
    const roles = [...roleCounts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'zh-Hans-CN')).map(([name, count]) => `<option value="${esc(name)}" ${state.generalRole === name ? 'selected' : ''}>${esc(name)}（${count}）</option>`).join('');
    const customCount = GENERALS.filter((g) => g.custom).length;
    return `<div class="general-filters-new">
      <div class="filter-row"><span class="filter-label">势力</span><div class="chip-set" role="group" aria-label="按势力筛选">${GENERAL_FACTION_FILTERS.map((f) => `<button type="button" class="chip ${state.generalFaction === f.key ? 'is-active' : ''}" data-action="set-general-faction" data-value="${f.key}" aria-pressed="${state.generalFaction === f.key}">${f.label}<span class="chip-count">${factionCounts[f.key] || 0}</span></button>`).join('')}</div></div>
      <div class="filter-row"><span class="filter-label">首发</span><div class="chip-set" role="group" aria-label="按首发年份筛选">${YEAR_FILTERS.map((y) => `<button type="button" class="chip ${state.generalYear === y.key ? 'is-active' : ''}" data-action="set-general-year" data-value="${y.key}" aria-pressed="${state.generalYear === y.key}">${y.label}<span class="chip-count">${yearCounts[y.key] || 0}</span></button>`).join('')}</div></div>
      <div class="filter-row"><span class="filter-label">筛选</span><span class="filter-label filter-label-inline">系列</span><div class="select-wrap">${icon('filter', 14)}<select id="generalFamily" class="select-box" aria-label="按系列筛选"><option value="all">全部系列</option>${families}<option value="我的自建" ${state.generalFamily === '我的自建' ? 'selected' : ''}>我的自建（${customCount}）</option></select></div><span class="filter-label filter-label-inline">定位</span><div class="select-wrap">${icon('filter', 14)}<select id="generalRole" class="select-box" aria-label="按经典定位筛选"><option value="all">全部定位</option>${roles}</select></div></div>
      <div class="filter-row"><span class="filter-label">我的</span><div class="chip-set sub" role="group" aria-label="按学习范围筛选">${SCOPE_FILTERS.map((s) => `<button type="button" class="chip ${state.generalScope === s.key ? 'is-active' : ''}" data-action="set-general-scope" data-value="${s.key}" aria-pressed="${state.generalScope === s.key}">${s.label}<span class="chip-count">${scopeCounts[s.key] || 0}</span></button>`).join('')}</div></div>
    </div>`;
  }
  function renderGeneralResults() {
    const list = getFilteredGenerals();
    const visible = list.slice(0, state.generalLimit);
    const skillCount = list.reduce((sum, g) => sum + g.skills.length, 0);
    const filtered = state.generalFaction !== 'all' || state.generalYear !== 'all' || state.generalFamily !== 'all' || state.generalRole !== 'all' || state.generalScope !== 'all' || state.generalSearch.trim();
    const searchModeLabel = state.generalSearch.trim() ? GENERAL_SEARCH_MODE_LABEL[generalSearchMode] : '';
    const metaHtml = `<div class="results-meta"><p><b>${list.length}</b> 位武将 <span class="dot-sep">·</span> <b>${skillCount}</b> 个技能词条${state.generalSearch.trim() ? ` <span class="search-term">含“${esc(state.generalSearch.trim())}”</span>${searchModeLabel ? ` <span class="search-mode">${searchModeLabel}</span>` : ''}` : ''}${list.length > visible.length ? ` <span class="dot-sep">·</span> 当前显示 ${visible.length}` : ''}</p>${filtered ? `<button type="button" class="quiet-btn" data-action="reset-general-filters">${icon('rotate', 14)} 清空筛选</button>` : ''}</div>`;
    if (!list.length) {
      const text = state.generalScope === 'custom' && !GENERALS.some((g) => g.custom) ? '还没有自建武将。点右上角“新建武将”或“导入 / 备份”，把你的研究加进来。' : '先试完整武将名、名字中的字、拼音全名 / 首字母，或技能名（如“连营”）；也可以搜称号、技能原文、势力、年份、系列、定位或自己的笔记。';
      return metaHtml + emptyState('没有找到符合条件的武将', text, 'reset-general-filters', '清空筛选');
    }
    return metaHtml + `<div class="general-grid">${visible.map(renderGeneralTile).join('')}</div>` + (list.length > visible.length ? `<div class="load-more-wrap"><button type="button" class="btn btn-outline" data-action="load-more-generals">加载更多 <span>还有 ${list.length - visible.length} 位</span></button></div>` : '');
  }
  function renderGeneralsPage() {
    const customCount = GENERALS.filter((g) => g.custom).length;
    const yearSpans = Object.keys(meta.yearCounts).sort().map((year) => `<span><b>${meta.yearCounts[year]}</b> ${yearLabel(year)}</span>`).join('');
    const generalsToc = [
      { id: 'generalsHead', label: '页面说明' },
      { id: 'generalsOverview', label: '武将库概览' },
      { id: 'generalsToolbar', label: '筛选与搜索' },
      { id: 'generalResults', label: '武将列表' }
    ];
    return `<div class="page container generals-page">
      <section class="page-head generals-head" id="generalsHead">
        <div><span class="kicker">GENERAL ARCHIVE · ALL GENERALS</span><h1>武将档案</h1><p>全量 <strong>${meta.generalCount}</strong> 位已上线武将、<strong>${meta.skillCount}</strong> 个技能词条：从标准、神话再临、一将成名、界限突破，到文德武备、璀璨星河、门阀士族、谋、魔、神、SP 与祈福。收录 2017 年前的经典旧将；读原文、查机制词典、看皮肤，再写下你自己的理解与使用心得。</p></div>
        <div class="page-head-aside generals-head-actions"><button type="button" class="btn btn-primary btn-small" data-action="open-workshop" data-mode="manual">${icon('plus', 16)} 新建武将</button><button type="button" class="btn btn-outline btn-small" data-action="open-workshop" data-mode="import">${icon('upload', 16)} 导入 / 备份</button></div>
      </section>
      ${renderFloatingToc(generalsToc, '武将档案目录')}
      <div class="library-strip" id="generalsOverview" aria-label="武将库概览">
        <div class="library-strip-main">${yearSpans}<span><b>${meta.skinImageCount}</b> 张额外皮肤</span></div>
        <div class="library-strip-mine"><span>${icon('note', 14)} 我的笔记 <b>${totalNotes()}</b> 条</span><span>${icon('plus', 14)} 我的自建 <b>${customCount}</b> 位</span></div>
      </div>
      <div class="generals-toolbar" id="generalsToolbar">
        <div id="generalFilters">${renderGeneralFilters()}</div>
        <div class="search-box general-search-box">${icon('search', 17)}<input id="generalSearch" type="search" value="${esc(state.generalSearch)}" placeholder="搜全名 / 名字中的字 / 拼音首字母 / 技能…" autocomplete="off" aria-label="搜索武将全名、名字中的字、拼音全名或首字母、技能名、技能原文或笔记"><button type="button" id="generalSearchClear" class="search-clear" data-action="clear-general-search" aria-label="清空搜索" ${state.generalSearch ? '' : 'hidden'}>${icon('close', 14)}</button></div>
      </div>
      <div id="generalResults">${renderGeneralResults()}</div>
    </div>`;
  }

  // ───────────────────────────── 武将详情：原文、机制词典、皮肤、个人笔记 ─────────────────────────────

  // 武将评价及技巧：完全由已核对的技能原文、经典定位、体力与标签在本地推断。
  // 不是胜率、梯度或官方攻略；模式适配采用透明的定位拟合表，方便自行调整。
  const BATTLE_MODES = [
    { key: 'landlord', label: '地主', hint: '斗地主 · 地主：看回合内爆发、过牌与滚雪球。' },
    { key: 'farmer', label: '农民', hint: '斗地主 · 农民：保核、限制地主、残局配合。' },
    { key: 'first', label: '排位先手', hint: '排位先手：抢节奏、先手压制与打开局面。' },
    { key: 'second', label: '排位后手', hint: '排位后手：抗压、反打、补位与续航。' },
    { key: 'singleFirst', label: '单骑无双先手', hint: '单骑无双 · 先手：1v1肉鸽先手，抢节奏、首轮压制与建立雪球。' },
    { key: 'singleSecond', label: '单骑无双后手', hint: '单骑无双 · 后手：利用后手牌差、抗压反打与战法成长。' },
    { key: 'shanhetu', label: '山河图', hint: '山河图 · PVE：看持续作战、回复、防御、发育与技能组合容错。' },
    { key: 'lord', label: '主公', hint: '身份场 · 主公：抗集火与带着忠臣打节奏。' },
    { key: 'loyal', label: '忠臣', hint: '身份场 · 忠臣：保主、开团、补输出。' },
    { key: 'renegade', label: '内奸', hint: '身份场 · 内奸：自保、蓄力与残局单挑。' },
    { key: 'rebel', label: '反贼', hint: '身份场 · 反贼：集火主忠、爆发与团队收益。' }
  ];
  // 行=经典定位，列=上表 11 个模式位置（地主/农民/排位先手/排位后手/单骑先手/单骑后手/山河图/主公/忠臣/内奸/反贼）。
  // 数字是适配度（0–1），不是胜率；单骑先手更看先手节奏，后手更看抗压牌差，山河图更看 PVE 续航与成长。
  const BATTLE_ROLE_FITS = {
    '攻击': [0.86, 0.58, 0.90, 0.62, 0.88, 0.68, 0.78, 0.50, 0.88, 0.55, 0.92],
    '爆发': [0.96, 0.62, 0.94, 0.55, 0.94, 0.64, 0.78, 0.60, 0.88, 0.70, 0.92],
    '控制': [0.58, 0.84, 0.82, 0.86, 0.74, 0.84, 0.62, 0.75, 0.84, 0.70, 0.86],
    '过牌': [0.62, 0.70, 0.76, 0.75, 0.78, 0.76, 0.82, 0.67, 0.76, 0.72, 0.76],
    '防御': [0.42, 0.84, 0.55, 0.92, 0.54, 0.86, 0.82, 0.90, 0.66, 0.92, 0.55],
    '续航': [0.46, 0.80, 0.50, 0.86, 0.50, 0.82, 0.92, 0.90, 0.62, 0.98, 0.50],
    '辅助': [0.20, 0.94, 0.55, 0.86, 0.42, 0.72, 0.80, 0.80, 0.96, 0.25, 0.70],
    '全能': [0.65, 0.78, 0.72, 0.82, 0.76, 0.80, 0.88, 0.85, 0.82, 0.90, 0.82],
    '卖血': [0.40, 0.70, 0.45, 0.85, 0.58, 0.80, 0.78, 0.72, 0.60, 0.76, 0.55],
    '生存': [0.40, 0.78, 0.55, 0.86, 0.52, 0.84, 0.90, 0.86, 0.58, 0.94, 0.50],
    '单挑': [0.75, 0.35, 0.75, 0.58, 0.88, 0.82, 0.72, 0.55, 0.45, 0.95, 0.62],
    '保护': [0.25, 0.90, 0.45, 0.88, 0.40, 0.78, 0.78, 0.82, 0.84, 0.35, 0.58],
    '发育': [0.60, 0.55, 0.55, 0.62, 0.58, 0.74, 0.90, 0.60, 0.45, 0.82, 0.50],
    '回复': [0.35, 0.82, 0.52, 0.85, 0.54, 0.80, 0.90, 0.86, 0.76, 0.92, 0.60],
    '爆破': [0.90, 0.65, 0.88, 0.68, 0.92, 0.70, 0.80, 0.60, 0.85, 0.55, 0.95],
    '均衡': [0.55, 0.65, 0.60, 0.65, 0.64, 0.72, 0.76, 0.70, 0.72, 0.72, 0.68]
  };
  const BATTLE_ROLE_STRENGTH = {
    '攻击': '输出压制：能把伤害稳定压到关键目标身上。',
    '爆发': '回合爆发：有机会在一个行动窗口集中输出或拉开牌差。',
    '控制': '控制与干扰：能拆牌、限制出牌或压缩对手的操作空间。',
    '过牌': '手牌循环：能补牌 / 过牌，更容易找到需要的牌。',
    '防御': '防守反打：面对集火时有周旋余地，能等对手先露破绽。',
    '续航': '持久作战：有回复或持续过牌，残局耐心更足。',
    '辅助': '团队增益：能补牌、给牌或保护，把队友的核心抬起来。',
    '全能': '功能全面：能按将池切换节奏，补位容错较高。',
    '卖血': '受伤有收益：对手打你也要算代价，但必须管好自己的血线。',
    '生存': '生存能力强：残局和拉锯战里更耐耗。',
    '单挑': '残局单挑：一对一更敢打，适合把局面拖进收尾。',
    '保护': '保护队友：能替队伍核心分担压力。',
    '发育': '成长曲线：越能稳住前期，后续技能的价值越大。',
    '回复': '回复能力：能把体力当资源，反复换取技能收益。',
    '爆破': '破局输出：有高上限的瞬间伤害。',
    '均衡': '没有明显偏科，适合根据将池补位。'
  };
  const BATTLE_TAG_STRENGTH = {
    '过牌': '技能组带过牌：手牌选择多，注意先打会卡手的牌，别让手牌溢出。',
    '伤害': '技能组带伤害：不是纯辅助，关键时刻能补刀或打断对手。',
    '转化': '技能组能转化：冗余牌的利用率高，别急着把同色 / 多余牌弃掉。',
    '回复': '技能组有回复：体力可以当资源用，但别为了贪回复拖慢自己的节奏。',
    '判定': '技能组能利用判定：顺风可以扩大收益，逆风要留备用方案。'
  };

  function battleRoles(g) {
    const explicit = [...new Set((g.roles || []).filter((r) => BATTLE_ROLE_FITS[r]))];
    if (explicit.length) return explicit;
    const tags = new Set((g.skills || []).flatMap((s) => s.tags || []));
    const inferred = [];
    if (tags.has('伤害')) inferred.push('攻击');
    if (tags.has('拆牌') || tags.has('过牌') || tags.has('判定')) inferred.push('控制');
    if (tags.has('回复')) inferred.push('辅助');
    if (tags.has('转化')) inferred.push('爆发');
    return inferred.length ? inferred : ['均衡'];
  }
  function battleModeScores(g, roles) {
    const tags = new Set((g.skills || []).flatMap((s) => s.tags || []));
    const hasLordSkill = (g.skills || []).some((s) => String(s.kind || '').includes('主公技'));
    const defensive = roles.some((r) => ['防御', '续航', '生存', '保护'].includes(r)) || tags.has('回复');
    return BATTLE_MODES.map((mode, i) => {
      let score = 0;
      for (const role of roles) score += BATTLE_ROLE_FITS[role][i];
      score /= roles.length;
      if (hasLordSkill && mode.key === 'lord') score += 0.22;
      if (Number(g.hp) >= 4 && ['lord', 'renegade', 'farmer', 'second'].includes(mode.key)) score += 0.03;
      if (Number(g.hp) <= 3 && ['lord', 'renegade', 'farmer', 'second'].includes(mode.key) && !defensive) score -= 0.04;
      score = Math.max(0, Math.min(1, score));
      const rating = score >= 0.80 ? '推荐' : score >= 0.65 ? '适合' : score >= 0.48 ? '看阵容' : '慎选';
      const level = score >= 0.80 ? 'best' : score >= 0.65 ? 'good' : score >= 0.48 ? 'mid' : 'low';
      return { ...mode, score: Math.round(score * 100) / 100, rating, level };
    });
  }
  function battleCombos(g, roles) {
    const rules = (g.skills || []).map((s) => s.rule || '').join(' ');
    const suggestions = [
      {
        title: '给输出位打辅助', when: roles.some((r) => ['攻击', '爆发', '爆破'].includes(r)),
        roles: ['辅助', '控制', '保护', '续航'],
        why: '你偏输出 / 爆发：搭配能补牌、拆牌或保护的人，帮你过牌、拆防、续航，才更容易把伤害打实。'
      },
      {
        title: '补一个能收尾的队友', when: roles.some((r) => ['辅助', '防御', '续航', '控制', '保护', '卖血', '生存'].includes(r)),
        roles: ['攻击', '爆发', '爆破'],
        why: '你更擅长辅助、控场或稳住局面：配攻击 / 爆发 / 爆破位，才能把拉扯出的优势转成击杀。'
      },
      {
        title: '把受伤变成收益', when: roles.includes('卖血') || /受到.{0,4}伤害/.test(rules),
        roles: ['回复', '辅助', '续航', '保护'],
        why: '你有受伤 / 卖血收益：配回复、辅助或续航位，能更安全地反复触发，不至于被集火带走了。'
      },
      {
        title: '控制后的爆发接应', when: roles.includes('控制'),
        roles: ['爆发', '攻击', '爆破'],
        why: '你有控制 / 拆牌：队友选爆发 / 攻击位，等你拆掉关键牌后集中输出，别让优势只停在场面上。'
      }
    ];
    const used = new Set();
    const combos = [];
    for (const rule of suggestions) {
      if (!rule.when) continue;
      const need = new Set(rule.roles);
      const candidates = [];
      for (const x of GENERALS) {
        if (x.id === g.id || x.custom) continue;
        const xr = battleRoles(x);
        const overlap = xr.filter((r) => need.has(r)).length;
        if (overlap > 0) candidates.push({ x, overlap, same: x.faction === g.faction });
      }
      candidates.sort((a, b) => (Number(b.same) - Number(a.same)) || (b.overlap - a.overlap) || a.x.name.localeCompare(b.x.name, 'zh-Hans-CN'));
      const picked = candidates.filter((c) => !used.has(c.x.id)).slice(0, 3);
      if (picked.length) {
        picked.forEach((p) => used.add(p.x.id));
        combos.push({ title: rule.title, why: rule.why, need: rule.roles.join(' / '), examples: picked.map((p) => p.x) });
      }
      if (combos.length >= 3) break;
    }
    if (!combos.length) {
      const candidates = GENERALS.filter((x) => x.id !== g.id && !x.custom && battleRoles(x).some((r) => ['辅助', '控制', '保护'].includes(r))).sort((a, b) => Number(b.faction === g.faction) - Number(a.faction === g.faction) || a.name.localeCompare(b.name, 'zh-Hans-CN')).slice(0, 3);
      if (candidates.length) combos.push({ title: '通用补位搭档', why: '可优先找能补牌、拆牌或保护的人，让技能收益更容易落地。', need: '辅助 / 控制 / 保护', examples: candidates });
    }
    return combos;
  }
  function battleCautions(g, roles, tags, rules) {
    const out = [];
    const defensive = roles.some((r) => ['防御', '续航', '生存', '保护'].includes(r)) || tags.has('回复');
    if (Number(g.hp) <= 3 && !defensive) out.push('体力上限只有 3，定位里也缺少防御 / 回复，容易被集火；尽量后置，靠队友保护，手里留住【闪】或【桃】。');
    if (roles.includes('辅助')) out.push('辅助收益要看队友：队友被拆牌或阵亡时自己可能接不上输出；给牌 / 保护前先看谁马上能动。');
    if (roles.includes('攻击') || roles.includes('爆发')) out.push('进攻节奏怕被【闪】、控制或拆牌打断：先算好距离和关键牌，不要把资源全压在同一个回合。');
    if (roles.includes('控制')) out.push('控制要把优势兑现：只拆牌不压血线，可能给对手喘息；最好让队友在你之后接输出。');
    if (/失去.{0,5}体力|翻面/.test(rules)) out.push('技能有失去体力 / 翻面的代价：先确认自己承受得起，留好回复或后手，不要为了收益把自己送进斩杀线。');
    if (tags.has('拼点')) out.push('涉及拼点：留大点，同时准备拼输的兜底，不要只按赢来规划。');
    if ((g.skills || []).some((s) => String(s.kind || '').includes('限定技') || String(s.kind || '').includes('觉醒技'))) out.push('含限定技 / 觉醒技：不要为了“亮技能”提前交，等能满足条件且收益确定的回合。');
    if (!out.length) out.push('先按原文准备发动条件：距离、目标、手牌 / 装备区的牌型都要提前留；不需要每回合都发动。');
    return [...new Set(out)].slice(0, 3);
  }
  function battleCardTips(g, roles, tags, rules) {
    const tips = [];
    const add = (text) => { if (text && !tips.includes(text)) tips.push(text); };
    const namesByTag = (tag) => (g.skills || []).filter((s) => (s.tags || []).includes(tag)).map((s) => `「${s.name}」`).slice(0, 3).join('、');
    // 只使用已经由原文提取的标签 / 明确结构，不因“不能使用【杀】”这类负面提及而给出反向建议。
    if (tags.has('转化')) add(`${namesByTag('转化')}的核心是“转化”：平时多留能被转化利用的牌（花色、颜色或点数），别把多余牌先弃光。`);
    if (tags.has('伤害') || roles.some((r) => ['攻击', '爆发', '爆破'].includes(r))) add('输出牌尽量集中到同一目标：先拆能挡住伤害的防具 / 手牌，再考虑压血线。如果技能依赖【杀】，还要预留攻击范围和出杀次数。');
    if (tags.has('拼点')) add('涉及拼点：手里留一张大点牌，先算对手可能用什么来拼；拼输的代价也要能承受。');
    if (tags.has('判定')) add('涉及判定：结果有随机性；有改判或控顶手段时，把能改判的牌留到关键判定再交。');
    if (tags.has('回复')) add(`${namesByTag('回复')}有回复收益：体力本身也是资源，但血量危险时先活下来，别为了贪一次收益把自己送进斩杀线。`);
    if (roles.includes('控制')) add('控制 / 拆牌不要见牌就拆：优先拆关键装备、最后一张手牌或判定区的延时锦囊；拆完记得让队友接输出。');
    if (roles.includes('辅助')) add('给牌 / 保护前先看行动顺序：优先帮马上能行动、或本回合已经亮出爆发的队友，别把关键牌交给会被立刻集火的人。');
    if (roles.includes('爆发')) add('爆发资源尽量留在能击杀或压残核心的回合；先确认对方【闪】、防具和手牌再一次性交牌，不要每个回合都梭哈。');
    if (roles.includes('卖血') || roles.includes('生存')) add('防守 / 卖血时，【闪】和【桃】是启动资源：不要为了省一张牌硬吃伤害，但也要留牌防对手强命或拆牌。');
    if (/装备|武器|防具/.test(rules)) add('和装备区互动的技能：先保自己的关键武器 / 防具；拆对手的攻击范围或防具，往往比单纯掉血更卡节奏。');
    if (/所有其他角色|所有角色/.test(rules)) add('技能会影响全场时，先看队友的手牌与关键装备；群伤 / 全场效果有时会误伤或干扰己方节奏。');
    if (/延时锦囊|乐不思蜀|兵粮寸断|闪电/.test(rules)) add('延时锦囊相关：留意判定区的牌；关键回合的一张【无懈可击】可能比多摸一张更有价值。');
    if (tags.has('过牌')) add('过牌 / 手牌上限是你的资源：先想好怎么把摸到的牌打出去，别因为贪技能把防御牌打空。');
    if (roles.includes('防御') || roles.includes('续航')) add('把防御牌和回复留到对手先交关键牌之后：能活到下一轮，才有机会把手牌优势滚起来。');
    if (!tips.length) add('先按原文准备发动条件，再决定是否交关键牌；有距离或目标要求时，起手就要预留。');
    add(Number(g.hp) <= 3 ? '3 体力最怕集火：至少给自己留一张【闪】或【桃】，别在回合外裸着手牌。' : '每次发动前先算清代价与收益，不要把全部手牌压在同一轮；能留住防御牌，就有下一回合。');
    return tips.slice(0, 5);
  }
  function battleSkillTips(s) {
    const tips = [];
    const add = (text) => { if (text && !tips.includes(text)) tips.push(text); };
    const r = s.rule || '';
    const kind = String(s.kind || '');
    if (s.strategy) add(s.strategy);
    if (/每回合(每项)?限一次|出牌阶段限一次|每项各限一次/.test(r)) add('每回合 / 每阶段次数有限：把机会留给最赚的目标，不要只因为能发动就空放。');
    if (kind.includes('锁定技')) add('锁定技无法关闭：收益和副作用同时生效，留牌、选目标时先算进去。');
    if (kind.includes('限定技')) add('限定技整局通常一次：尽量等能击杀、翻盘或稳住局面的回合再交。');
    if (kind.includes('觉醒技')) add('觉醒技要先满足条件：觉醒前为条件铺路，觉醒后再把资源集中到关键回合。');
    if (kind.includes('主公技')) add('主公技只在主公身份时是稳定收益，其他身份不要按有主公技来估强度。');
    if (kind.includes('转换技')) add('转换技有阴阳状态：注意当前状态，别在错的形态下交出关键牌。');
    if (/其他角色.{0,8}(回合|出牌阶段|阶段)开始时/.test(r)) add('这是其他角色回合也能发动的技能：留意他们的出牌阶段与攻击范围，别错过回合外窗口。');
    if (/不能使用或打出/.test(r)) add('可能附带不能使用或打出的限制：发动前看本回合还要不要出【杀】或使用其他牌。');
    if (/受到.{0,4}伤害/.test(r)) add('这是受伤后收益：不要主动把自己卖进危险血线，先确保有【桃】、回复或队友接应。');
    if (/弃置/.test(r)) add('需要弃置牌：先想好弃什么，优先给可替代的牌，别拆自己的关键装备或最后的防御牌。');
    if (/失去.{0,5}体力/.test(r)) add('会失去体力：先看血线和回复，别让技能代价把你送进对手的斩杀线。');
    if (/翻面/.test(r)) add('会翻面：确认自己能承受空过一回合，尽量在收益已经拿到或残局时再用。');
    if (/造成.{0,6}伤害/.test(r)) add('伤害尽量集中：先压残或集火能击杀、能拆核心的目标，不要平均分摊。');
    if (/判定/.test(r)) add('涉及判定：先处理能改判的牌或牌堆顶；自然判定的收益可控性较低。');
    if (/拼点/.test(r)) add('拼点比点数：留大点，同时准备拼输的兜底。');
    if (/无距离限制|距离限制无效/.test(r)) add('可无视距离限制：出手前仍要确认目标合法、次数与牌型要求。');
    else if (/攻击范围|距离/.test(r)) add('留意距离 / 攻击范围：先保证目标在范围内，再交牌。');
    if (!tips.length) add(kind.includes('主动技') ? '轮到出牌阶段先看收益最大的目标，不要为了亮技能而发动。' : '按原文时机触发；条件不成熟时不要为了贪收益牺牲保命牌。');
    return tips.slice(0, 2);
  }
  function buildBattleProfile(g) {
    const roles = battleRoles(g);
    const rolesInferred = !(g.roles || []).some((r) => BATTLE_ROLE_FITS[r]);
    const tags = new Set((g.skills || []).flatMap((s) => s.tags || []));
    const rules = (g.skills || []).map((s) => s.rule || '').join('\n');
    const modes = battleModeScores(g, roles);
    const strengths = roles.map((r) => BATTLE_ROLE_STRENGTH[r]).filter(Boolean).slice(0, 3);
    for (const tag of ['过牌', '伤害', '回复', '转化', '判定']) {
      if (strengths.length >= 3) break;
      if (tags.has(tag)) strengths.push(BATTLE_TAG_STRENGTH[tag]);
    }
    if (!strengths.length) strengths.push(BATTLE_ROLE_STRENGTH['均衡']);
    const seenSkillTips = new Set();
    const skillTips = (g.skills || []).map((s) => {
      let tips = battleSkillTips(s).filter((tip) => !seenSkillTips.has(tip));
      if (!tips.length) tips = [`「${s.name}」按原文的时机与条件取舍；没把握时先留好防御牌，不要硬凑发动条件。`];
      tips.forEach((tip) => seenSkillTips.add(tip));
      return { name: s.name, timing: s.timing || '按技能原文', tips };
    });
    return {
      roles, rolesInferred, modes, strengths: [...new Set(strengths)],
      cautions: battleCautions(g, roles, tags, rules),
      combos: battleCombos(g, roles),
      cardTips: battleCardTips(g, roles, tags, rules),
      skillTips
    };
  }
  function renderBattleEvaluation(g) {
    const p = buildBattleProfile(g);
    const best = p.modes.filter((m) => m.rating === '推荐').map((m) => m.label);
    const weak = p.modes.filter((m) => m.rating === '慎选').map((m) => m.label);
    const verdict = `以「${p.roles.join(' / ')}」的${p.rolesInferred ? '技能画像' : '经典定位'}看，${best.length ? `推荐场景是 ${best.join('、')}` : '没有特别突出的推荐场景，更适合按将池补位'}${weak.length ? `；${weak.join('、')}需谨慎，等队友或将池补足短板再选` : ''}。`;
    const f = factions[g.faction];
    const radarCx = 360, radarCy = 260, radarR = 150;
    const radarStep = Math.PI * 2 / p.modes.length;
    const radarPoint = (i, value) => {
      const angle = -Math.PI / 2 + i * radarStep;
      return [radarCx + Math.cos(angle) * radarR * value, radarCy + Math.sin(angle) * radarR * value];
    };
    const radarRings = [0.25, 0.5, 0.75, 1].map((value) => p.modes.map((_, i) => radarPoint(i, value).map((v) => v.toFixed(1)).join(',')).join(' '));
    const radarShape = p.modes.map((m, i) => radarPoint(i, Math.max(0, Math.min(1, m.score))).map((v) => v.toFixed(1)).join(',')).join(' ');
    const radarLabels = p.modes.map((m, i) => {
      const angle = -Math.PI / 2 + i * radarStep;
      const sin = Math.sin(angle), cos = Math.cos(angle);
      const x = radarCx + cos * (radarR + 44), y = radarCy + sin * (radarR + 44) + (sin > .35 ? 11 : sin < -.35 ? 0 : 5);
      const anchor = Math.abs(cos) < .2 ? 'middle' : cos > 0 ? 'start' : 'end';
      return `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="${anchor}" class="radar-label"><tspan x="${x.toFixed(1)}">${esc(m.label)}</tspan><tspan x="${x.toFixed(1)}" dy="14" class="radar-rating-text is-${m.level}">${esc(m.rating)}</tspan></text>`;
    }).join('');
    const radarAria = p.modes.map((m) => `${m.label}：${m.rating}`).join('；');
    return `<section class="battle-eval" id="battleEval" aria-labelledby="battleEvalTitle">
      <div class="section-head battle-eval-head">
        <span class="kicker">BATTLE NOTES · TOOL-GENERATED</span>
        <h2 id="battleEvalTitle">武将评价及技巧</h2>
        <p>这一栏是本工具按<strong>技能原文、经典定位、体力与标签</strong>自动归纳的“先怎么想、再怎么打”：模式适配、配合思路、用牌与发动时机。它不是官方攻略、胜率、将池梯度或高分段共识；将池、队友、座位和对手不同，结论都要重新判断。</p>
      </div>
      <div class="battle-overview">
        <div class="battle-verdict"><h3>工具评价</h3><p>${esc(verdict)}</p><p class="battle-basis">依据：${p.rolesInferred ? '由技能标签推断的画像' : '经典定位'}「${esc(p.roles.join(' / '))}」 · 体力 ${g.hp} · 技能标签 ${esc([...new Set(g.skills.flatMap((s) => s.tags || []))].join(' / ') || '无')}。没有使用胜率或玩家战绩。</p></div>
        <div class="battle-mini"><h3>优势</h3><ul>${p.strengths.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>
        <div class="battle-mini battle-caution"><h3>注意</h3><ul>${p.cautions.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>
      </div>
      <div class="battle-subsection">
        <h3>模式适配参考 <small>${p.modes.length} 项模式 · 按定位与技能机制拟合 · 非胜率</small></h3>
        <div class="battle-radar-wrap">
          <svg class="battle-radar" viewBox="0 0 720 520" role="img" aria-label="模式适配雷达图：${esc(radarAria)}">
            <g class="radar-grid">${radarRings.map((pts, i) => `<polygon points="${pts}" class="${i === radarRings.length - 1 ? 'is-outer' : ''}" />`).join('')}</g>
            <g class="radar-axes">${p.modes.map((_, i) => { const [x, y] = radarPoint(i, 1); return `<line x1="${radarCx}" y1="${radarCy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" />`; }).join('')}</g>
            <polygon class="radar-shape" points="${radarShape}" fill="${esc(f.color)}" fill-opacity=".22" stroke="${esc(f.color)}" />
            ${p.modes.map((m, i) => { const [x, y] = radarPoint(i, Math.max(0, Math.min(1, m.score))); return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.4" fill="${esc(f.color)}" data-mode="${esc(m.label)}" data-key="${esc(m.key)}" data-rating="${esc(m.rating)}" data-score="${m.score}" />`; }).join('')}
            <g class="radar-labels">${radarLabels}</g>
          </svg>
          <ul class="battle-radar-legend" aria-label="模式适配评级">${p.modes.map((m) => `<li><span>${esc(m.label)}</span><b class="battle-rating is-${m.level}">${esc(m.rating)}</b></li>`).join('')}</ul>
        </div>
        <p class="battle-note">适配度是定位与技能机制的匹配程度，不等于模式胜率，也不包含具体版本环境、将池与对手水平。拿不准时，先看技能原文，再结合自己的笔记判断。</p>
      </div>
      <div class="battle-two-col">
        <div class="battle-subsection">
          <h3>配合思路 <small>按互补定位自动找搭档</small></h3>
          <div class="battle-combos">${p.combos.map((c) => `<div class="battle-combo"><b>${esc(c.title)}</b><p>${esc(c.why)}</p><div class="battle-partners"><span>可优先考虑</span>${c.examples.map((x) => `<a href="#/general/${x.id}">${esc(x.name)}</a>`).join('')}</div><small>需要的定位：${esc(c.need)}</small></div>`).join('')}</div>
          <p class="battle-note">搭档示例是从本库中按定位标签筛选并让同势力优先，不代表固定最强组合或真实的克制关系。</p>
        </div>
        <div class="battle-subsection">
          <h3>用牌技巧</h3>
          <ul class="battle-tip-list">${p.cardTips.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
        </div>
      </div>
      <div class="battle-subsection battle-skill-tips">
        <h3>技能发动时机 / 技巧</h3>
        <div class="battle-skill-list">${p.skillTips.map((s) => `<div class="battle-skill-row"><div class="battle-skill-head"><b>${esc(s.name)}</b><span>${esc(s.timing)}</span></div><ul>${s.tips.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>`).join('')}</div>
      </div>
      <p class="battle-disclaimer">以上全部为工具规则生成：${g.custom ? '基于你输入的技能原文与字段。' : '技能原文与定位来自应用内固定快照。'}没有官方策略字段时不会编造来源；若要修正或补充，请写进下方“我的理解”并自行验证。</p>
    </section>`;
  }

  function renderSkillVariants(g, skill) {
    const variants = Array.isArray(skill.variants) ? skill.variants : [];
    if (!variants.length) return '';
    const items = variants.map((variant, index) => {
      const anchor = `skill-variant-${skill.id}-${index + 1}`;
      const sourceIndex = g.skills.findIndex((s) => s.id === variant.sourceId);
      const source = sourceIndex >= 0
        ? `<a class="skill-variant-source" href="#skill-${sourceIndex + 1}" data-scroll-target="skill-${sourceIndex + 1}">${icon('arrowUpRight', 11)} ${esc(variant.sourceName)}</a>`
        : `<span class="skill-variant-source">${esc(variant.sourceName)}</span>`;
      return `<article class="skill-variant" id="${anchor}"><div class="skill-variant-head"><span class="skill-variant-no">修改后 ${index + 1}</span><h4>${esc(variant.label)}</h4>${source}</div><p class="skill-variant-when">${esc(variant.condition)}</p><p class="skill-variant-rule">${esc(variant.rule)}</p></article>`;
    }).join('');
    return `<section class="skill-variants" aria-label="技能修改后的描述"><div class="skill-variants-head">${icon('spark', 14)}<strong>技能修改后的描述</strong><span class="skill-variants-count">${variants.length} 个版本</span><small>由技能效果触发，按修改顺序排列</small></div><div class="skill-variants-list">${items}</div></section>`;
  }

  function renderSkillGrants(skill) {
    const groups = Array.isArray(skill.grantGroups) ? skill.grantGroups : [];
    if (!groups.length) return '';
    const renderItems = (items) => `<div class="skill-grant-list">${items.map((item) => {
      const origin = item.ownerId
        ? `<a class="skill-grant-owner" href="#/general/${esc(item.ownerId)}">${icon('generals', 12)} ${esc(item.ownerName)}</a>`
        : '';
      return `<article class="skill-grant-item"><div class="skill-grant-line"><span class="skill-grant-trigger">${esc(item.trigger)}</span><span class="skill-grant-arrow">${icon('arrowRight', 12)}</span><b>${esc(item.name)}</b>${origin}</div><p class="skill-grant-rule">${esc(item.rule)}</p></article>`;
    }).join('')}</div>`;
    const renderBody = (group) => `<p class="skill-grant-summary">${esc(group.summary)}</p>${renderItems(group.items)}<p class="skill-grant-source">${esc(group.source)}${group.sourceUrl ? ` <a href="${esc(group.sourceUrl)}" target="_blank" rel="noopener noreferrer">查看来源 ${icon('arrowUpRight', 10)}</a>` : ''}</p>`;
    const parts = groups.map((group) => {
      const head = `${icon('layers', 14)}<strong>${esc(group.title)}</strong><span class="skill-grants-count">${group.items.length} 个</span>`;
      if (group.collapsible) return `<details class="skill-grant-group is-collapsible"><summary>${head}<small>点击展开名单与原文</small></summary>${renderBody(group)}</details>`;
      return `<section class="skill-grant-group"><div class="skill-grant-group-head">${head}</div>${renderBody(group)}</section>`;
    }).join('');
    return `<section class="skill-grants" aria-label="技能里未点名的可获得技能"><div class="skill-grants-title">${icon('book', 14)}<span>技能里未点名的可获得技能</span><small>按公告 / 技能池整理，释义取官方配置</small></div>${parts}</section>`;
  }

  function renderSkillReferences(g, references) {
    if (!Array.isArray(references) || !references.length) return '';
    const items = references.map((ref) => {
      const sameGeneral = ref.ownerId && ref.ownerId === g.id;
      const origin = ref.ownerId
        ? (sameGeneral ? `<span class="skill-ref-origin is-same">${icon('generals', 12)} 同将技能</span>` : `<a class="skill-ref-owner" href="#/general/${esc(ref.ownerId)}">${icon('generals', 12)} 见 ${esc(ref.ownerName)}</a>`)
        : `<span class="skill-ref-origin">${icon('book', 12)} 经典技能 · 官方配置</span>`;
      const links = [];
      const seenLinkTargets = new Set();
      const addVariantLink = (targetId, targetName, prefix) => {
        const target = g.skills.find((s) => s.id === targetId);
        if (!target || !Array.isArray(target.variants) || !target.variants.length || seenLinkTargets.has(targetId)) return;
        seenLinkTargets.add(targetId);
        links.push(`<a class="skill-ref-link" href="#skill-variant-${targetId}-1" data-scroll-target="skill-variant-${targetId}-1">${prefix}${esc(targetName)} → 查看修改后描述</a>`);
      };
      addVariantLink(ref.id, ref.name, '');
      for (const modified of ref.modifies || []) addVariantLink(modified.id, modified.name, '本技能会修改 ');
      return `<div class="skill-ref-item"><div class="skill-ref-head"><b>${esc(ref.name)}</b>${origin}</div><p>${esc(ref.rule)}</p>${links.length ? `<div class="skill-ref-links">${links.join('')}</div>` : ''}</div>`;
    }).join('');
    return `<section class="skill-refs" aria-label="技能中提到的技能"><div class="skill-refs-head">${icon('layers', 14)}<strong>技能中提到的技能</strong><span class="skill-refs-count">${references.length} 个</span><small>官方配置原文，随技能一并速查</small></div><div class="skill-refs-list">${items}</div></section>`;
  }

  function renderSkillCard(g, skill, index) {
    const note = skillNote(g.id, skill.name);
    const mechItems = (skill.mechanics || []).map((name) => mechanics.find((m) => m.name === name)).filter(Boolean);
    const mechBox = mechItems.length ? `<details class="mechanic-box"><summary>${icon('book', 15)} 关键词小词典 <span>${mechItems.length} 个</span><small>点击展开</small></summary><dl>${mechItems.map((m) => `<div><dt>${esc(m.name)}</dt><dd>${esc(m.explain)}</dd></div>`).join('')}</dl></details>` : '';
    const strategyBox = skill.strategy ? `<div class="skill-strategy"><span>${g.custom ? '我的策略提示（自建）' : '官方策略提示'}</span><p>${esc(skill.strategy)}</p></div>` : '';
    const refsBox = renderSkillReferences(g, skill.references);
    const variantsBox = renderSkillVariants(g, skill);
    const grantsBox = renderSkillGrants(skill);
    const textareaId = `skillNote-${g.id}-${index + 1}`;
    return `<article class="skill-card" id="skill-${index + 1}">
      <div class="skill-head">
        <span class="skill-number">${pad2(index + 1)}</span>
        <div class="skill-title-wrap">
          <div class="skill-title-line"><h3>${esc(skill.name)}</h3><span class="kind-badge">${esc(skill.kind)}</span></div>
          <div class="skill-sub"><span class="skill-timing">${icon('clock', 14)} ${esc(skill.timing)}</span>${skill.tags.map((t) => `<span class="tag">${esc(t)}</span>`).join('')}</div>
        </div>
      </div>
      <div class="skill-rule"><span class="rule-label">技能原文</span><p>${esc(skill.rule)}</p></div>
      ${variantsBox}
      ${grantsBox}
      ${refsBox}
      ${strategyBox}
      ${mechBox}
      <div class="skill-note-block">
        <label for="${textareaId}" class="note-label"><span>${icon('note', 14)} 我的理解</span><small>写下发动时机、代价、配合或踩过的坑</small></label>
        <textarea id="${textareaId}" class="note-textarea skill-note-input" data-note-skill="${g.id}" data-skill-index="${index}" rows="2" placeholder="例：我什么时候会发动【${esc(skill.name)}】？它最怕什么？和哪些牌 / 技能配合最好？">${esc(note)}</textarea>
      </div>
    </article>`;
  }

  function galleryFor(g) {
    return [{ name: '经典原画', file: g.art, isDefault: true }, ...g.skins.map((s) => ({ name: s.name, file: s.file, isDefault: false }))];
  }
  function renderSkinGallery(g) {
    const items = galleryFor(g);
    return `<section class="skins-section" id="skinsSection" aria-labelledby="skinsTitle">
      <div class="section-head section-head-row"><div><span class="kicker">SKINS & ORIGINAL ART</span><h2 id="skinsTitle">皮肤与原画 <small>${items.length} 张</small></h2><p>${g.skins.length ? `经典原画 + ${g.skins.length} 张本地皮肤图。点击任意一张可放大查看。` : '这位武将目前以经典原画展示，暂无已收录的额外皮肤；自定义武将可在编辑面板补充皮肤。'}</p></div>${g.custom ? `<button type="button" class="btn btn-outline btn-small" data-action="open-workshop" data-mode="edit" data-id="${g.id}">${icon('image', 15)} 补充图片 / 编辑</button>` : ''}</div>
      <div class="skin-grid">${items.map((item, i) => `<button type="button" class="skin-card ${item.isDefault ? 'is-default' : ''}" data-action="open-skin" data-general="${g.id}" data-index="${i}" aria-label="放大查看 ${esc(item.name)}"><span class="skin-img-wrap"><img src="${esc(item.file)}" alt="${esc(g.name)} · ${esc(item.name)}" loading="lazy"></span><span class="skin-caption"><b>${esc(item.name)}</b><small>${item.isDefault ? '经典原画' : '皮肤'}</small></span></button>`).join('')}</div>
    </section>`;
  }

  function renderGeneralDetail(g) {
    const f = factions[g.faction];
    const mastered = has(study.masteredGenerals, g.id);
    const prev = GENERALS[(g.index - 1 + GENERALS.length) % GENERALS.length];
    const next = GENERALS[(g.index + 1) % GENERALS.length];
    const noteCount = noteCountFor(g);
    const mechNames = [...new Set(g.skills.flatMap((s) => s.mechanics || []))].slice(0, 6);
    const summaryText = g.summary || g.tagline;
    const bioHasMore = g.bio.length > 95;
    const bioShort = bioHasMore ? g.bio.slice(0, 95).replace(/[，。；、“”‘’\s]+$/, '') + '…' : g.bio;
    // 展开后只追加预览之后的剩余小传，避免把预览段落再重复一遍。
    const bioRest = bioHasMore ? g.bio.slice(95).replace(/^[，。；、“”‘’\s]+/, '').trim() : '';
    const quoteText = String(g.quote || '').trim();
    const hasQuote = /[\u4e00-\u9fffA-Za-z0-9]/.test(quoteText);
    return `<div class="page container detail-page general-detail ${g.custom ? 'is-custom' : ''}">
      <div class="detail-topline">
        <a class="back-link" href="#/generals">${icon('arrowLeft', 17)} 返回武将档案</a>
        <span class="detail-counter">${pad2(g.index + 1)} / ${pad2(GENERALS.length)} · ${g.custom ? '我的自建' : esc(g.pack)}</span>
      </div>
      <section class="general-hero" style="--faction-color:${f.color}" aria-labelledby="generalTitle">
        <div class="gh-art"><img src="${esc(g.art)}" alt="${esc(g.name)}${g.custom ? '自建' : '官方'}原画"></div>
        <div class="gh-body">
          <div class="gh-badges"><span class="gh-faction"><i>${f.label}</i>${f.full}</span><span class="gh-series">${esc(g.pack)}</span><span class="gh-tier">${esc(g.quality)}</span>${g.custom ? '<span class="gh-series gh-custom">我的自建</span>' : `<span class="gh-series">${g.year ? `${g.year} 首发` : '经典旧将'}</span>`}</div>
          <h1 id="generalTitle">${esc(g.name)}</h1>
          ${g.honor ? `<span class="gh-honor">称号 · ${esc(g.honor)}</span>` : ''}
          <p class="gh-tagline">${esc(g.tagline)}</p>
          <div class="gh-facts"><span>体力上限 <b>${g.hp}</b></span><span>${esc(g.gender)}</span><span>${g.custom ? '自建武将' : (g.releaseDate ? `${esc(g.releaseDate)} 上线` : '经典旧将')}</span></div>
          ${(g.roles || []).length ? `<div class="gh-roles"><span>经典定位</span>${g.roles.map((r) => `<b>${esc(r)}</b>`).join('')}</div>` : ''}
          ${summaryText && summaryText !== g.tagline ? `<p class="gh-summary">${esc(summaryText)}</p>` : ''}
          <div class="gh-keywords"><span class="gh-keyword-main">${g.skills.map((s) => esc(s.name)).join(' · ')}</span>${mechNames.map((m) => `<span># ${esc(m)}</span>`).join('')}</div>
          <div class="gh-actions">
            <button type="button" class="btn ${mastered ? 'btn-gold is-mastered' : 'btn-gold'}" data-action="toggle-mastered-general" data-id="${g.id}">${icon(mastered ? 'check' : 'book', 17)} ${mastered ? `已掌握 ${esc(g.name)}` : '标记为已掌握'}</button>
            <button type="button" class="btn btn-ghost-light skill-bookmark-btn ${isBookmarked(`general:${g.id}`) ? 'is-bookmarked' : ''}" data-action="toggle-general-bookmark" data-id="${g.id}" aria-pressed="${isBookmarked(`general:${g.id}`)}">${icon('book', 16)}<span class="bookmark-label">${isBookmarked(`general:${g.id}`) ? '已收藏武将' : '收藏武将'}</span></button>
            <a class="btn btn-ghost-light" href="#notesSection" data-scroll-target="notesSection">写我的心得 ${icon('arrowRight', 16)}</a>
            ${g.sourceId === 606 ? `<a class="btn btn-ghost-light" href="#/tools">${icon('map', 16)} 十六州路线工具</a>` : ''}
            ${g.custom ? `<button type="button" class="btn btn-ghost-light" data-action="open-workshop" data-mode="edit" data-id="${g.id}">${icon('edit', 15)} 编辑</button><button type="button" class="btn btn-ghost-light btn-danger-ghost" data-action="delete-custom-general" data-id="${g.id}">${icon('trash', 15)} 删除</button>` : ''}
          </div>
        </div>
        <span class="gh-watermark" aria-hidden="true">${f.label}</span>
      </section>

      ${renderAcquisitionPanel(g)}
      ${renderBreakthroughInline(g)}
      <div class="general-detail-grid">
        <div class="general-main">
          <section class="guide-panel" aria-labelledby="guideTitle">
            <div class="guide-head"><span class="kicker">${g.custom ? 'MY STUDY GUIDE' : 'START HERE'}</span><h2 id="guideTitle">先看这里：上手速览</h2></div>
            ${summaryText !== g.tagline ? `<div class="guide-official"><span>${g.custom ? '我的定位' : '官方定位 / 评语'}</span><p>${esc(summaryText)}</p></div>` : ''}
            <ul class="guide-list">${(g.guide || []).map((line) => `<li>${icon('check', 14, 2.2)}<span>${esc(line)}</span></li>`).join('')}</ul>
            <p class="guide-disclaimer">${g.custom ? '这是按你提供的技能原文整理的自建武将。' : '速览由技能原文自动摘录，只帮你定位“何时、几次、哪些关键词”，不是高阶实战结论。真正的取舍与配合，请读原文后写在“我的理解”里。'}</p>
          </section>

          <section class="skills-section" id="skillsSection" aria-labelledby="skillsTitle">
            <div class="section-head"><span class="kicker">SKILL TEXT & MY NOTES</span><h2 id="skillsTitle">技能原文与我的理解</h2><p>每个技能都保留官方原文；关键词可以点开查解释，原文里提到的其他技能会在下方附上对应原文（如“兴棹”提到的“恂恂”）。会被其他技能修改的技能，还列出修改后的描述与触发条件（如“震寰”修改后的“济宇”）；“获得对应技能”这类没点名的，也按官方对应表 / 技能池列出名单与原文（如“天启”的 5 种属性牌对应技能）。下方文本框是只属于你的笔记，自动保存在本机。</p></div>
            ${g.skills.map((s, i) => renderSkillCard(g, s, i)).join('')}
          </section>

          <section class="my-notes-panel" id="notesSection" aria-labelledby="notesTitle">
            <div class="section-head"><span class="kicker">MY UNDERSTANDING</span><h2 id="notesTitle">我的理解与使用心得</h2><p>写下你怎么用这位武将：适合什么位置、核心连招、克制关系、什么时候不该选……</p></div>
            <textarea id="generalNote" class="note-textarea general-note-input" data-note-general="${g.id}" rows="6" placeholder="例：\n• 什么时候选他 / 她最合适？\n• 我最常用的连招或开局思路是什么？\n• 被哪些牌 / 武将克制？我怕什么？\n• 有哪些容易犯的错？">${esc(generalNote(g.id))}</textarea>
            <div class="note-meta"><span id="noteSaveStatus" class="note-save-status">${icon('check', 13)} 自动保存到本机</span><span class="note-count"><b>${g.skills.length}</b> 段技能理解 · <span id="generalNoteCount">${generalNote(g.id).length}</span> 字总体心得</span></div>
          </section>

          ${renderBattleEvaluation(g)}
          ${renderHeritageNotes(g)}
        </div>

        <aside class="general-aside">
          <div class="side-panel">
            <span class="kicker">PROFILE</span><h3>档案与出处</h3><p class="profile-bio-preview">${esc(bioShort)}</p>${bioRest ? `<details class="profile-bio-more"><summary>展开完整小传</summary><p>${esc(bioRest)}</p></details>` : ''}
            ${hasQuote ? `<blockquote class="gh-quote">“${esc(quoteText)}”<small>经典阵亡台词</small></blockquote>` : ''}
            <dl>
              <div><dt>扩展 / 系列</dt><dd>${esc(g.pack)}</dd></div>
              <div><dt>上线日期</dt><dd>${g.custom ? '自建记录 · ' + esc(g.releaseDate) : (g.releaseDate ? esc(g.releaseDate) : '经典旧将（具体日期待考）')}</dd></div>
              <div><dt>品质</dt><dd>${esc(g.quality)}</dd></div>
              <div><dt>体力 / 性别</dt><dd>${g.hp} / ${esc(g.gender)}</dd></div>
              <div><dt>原画署名</dt><dd>${esc(g.artist)}</dd></div>
              <div><dt>来源</dt><dd>${g.custom ? '我的自建武将' : '全量已上线武将库'}</dd></div>
            </dl>
            ${g.custom ? '' : `<div class="external-links"><span>在线延伸阅读（需联网）</span><a href="https://wiki.biligame.com/sgsol/${encodeURIComponent(g.wikiTitle || g.name)}" target="_blank" rel="noopener noreferrer">BWIKI 武将页 ${icon('arrowUpRight', 13)}</a></div><p class="art-source-link">${icon('image', 13)} 更多原画形态 / 头像 / 信息图 / 皮肤：<a href="https://olziyuan.hmty.top/" target="_blank" rel="noopener noreferrer">在辉弥天野资源站搜「${esc(g.name)}」 ${icon('arrowUpRight', 11)}</a></p>`}
          </div>
          <div class="side-panel skill-index-panel">
            <span class="kicker">ON THIS PAGE</span><h3>技能速查</h3>
            ${g.skills.map((s, i) => `<a class="skill-index-row" href="#skill-${i + 1}" data-scroll-target="skill-${i + 1}"><span><b>${esc(s.name)}</b><small>${esc(s.timing)}</small></span><span class="skill-index-mark" data-skill-mark="${i}">${skillNote(g.id, s.name).trim() ? `<em>${icon('note', 12)} 有笔记</em>` : icon('arrowRight', 14)}</span></a>`).join('')}
            <a class="skill-index-row battle-index-row" href="#battleEval" data-scroll-target="battleEval"><span><b>评价与技巧</b><small>模式 · 配合 · 用牌</small></span><span class="skill-index-mark">${icon('arrowRight', 14)}</span></a>
            <div class="skill-index-foot">${icon('note', 14)} 已记录 <b data-note-count="${g.id}">${noteCount}</b> 条个人笔记</div>
          </div>
        </aside>
      </div>

      ${renderSkinGallery(g)}

      <nav class="detail-pager" aria-label="相邻武将">
        <a class="pager-link prev" href="#/general/${prev.id}"><small>${icon('arrowLeft', 14)} 上一位 · ${factions[prev.faction].label}</small><b>${esc(prev.name)} <span>· ${esc(prev.tagline)}</span></b></a>
        <a class="pager-link next" href="#/general/${next.id}"><small>下一位 · ${factions[next.faction].label} ${icon('arrowRight', 14)}</small><b>${esc(next.name)} <span>· ${esc(next.tagline)}</span></b></a>
      </nav>
    </div>`;
  }

  // ───────────────────────────── 自测演练 ─────────────────────────────

  function renderQuizLanding() {
    const modeIcons = { cards: 'cards', skills: 'spark', mixed: 'target' };
    const overall = overallStats();
    const mistakes = mistakeEntries();
    const mistakeCards = mistakes.filter((m) => m.domain === 'cards').length;
    const mistakeSkills = mistakes.length - mistakeCards;
    const repeatedMistakes = mistakes.filter((m) => (m.wrongCount || 0) >= 2).length;
    const dueReviews = reviewDueEntries();
    const totalReviews = reviewEntries().length;
    const nextReviewDue = reviewNextDue();
    const quizToc = [
      { id: 'quizModes', label: '选择模式' },
      { id: 'quizReview', label: '今日复习' },
      { id: 'quizMistakes', label: '错题本' },
      { id: 'quizGuide', label: '自测记录与说明' }
    ];
    const modeCards = MODES.map((mode) => {
      const st = study.quizStats[mode];
      const acc = st.answered ? `${Math.round((st.correct / st.answered) * 100)}%` : '—';
      return `<article class="mode-card mode-${mode} ${mode === 'mixed' ? 'is-recommended' : ''}">
        <div class="mode-top"><span class="mode-icon">${icon(modeIcons[mode], 24)}</span>${mode === 'mixed' ? '<span class="mode-badge">推荐先做</span>' : ''}</div>
        <h3>${MODE_META[mode].label}</h3>
        <p>${MODE_META[mode].desc}</p>
        <div class="mode-chips"><span>8 题</span><span>约 4 分钟</span><span>即时解析</span></div>
        <div class="mode-history"><span>正确率 <b>${acc}</b></span><span>最佳 <b>${st.best ? `${st.best}/8` : '—'}</b></span><span>已答 <b>${st.answered}</b></span></div>
        <button type="button" class="btn ${mode === 'mixed' ? 'btn-primary' : 'btn-outline'}" data-action="start-quiz" data-mode="${mode}">开始${MODE_META[mode].label} ${icon('arrowRight', 16)}</button>
      </article>`;
    }).join('');
    return `<div class="page container quiz-page">
      <section class="page-head">
        <div><span class="kicker">QUIZ & DRILL · 自测演练</span><h1>把看过的，变成答得出的。</h1><p>每轮 8 题，答完立即看解析。题库由 ${meta.questionCount} 道固定牌堆题 + 按当前 ${GENERALS.length} 位武将库实时生成的技能归属 / 原文识别题组成；你自建并导入技能的武将也会进入题池。</p></div>
        <div class="page-head-aside"><div class="page-stamp"><b>8</b><span>题一轮</span></div></div>
      </section>
      ${renderFloatingToc(quizToc, '自测演练目录')}
      <div class="quiz-modes" id="quizModes">${modeCards}</div>
      <section class="spaced-review-card" id="quizReview" aria-labelledby="spacedReviewTitle">
        <div class="spaced-review-main">
          <span class="kicker">SPACED REVIEW · 间隔复习</span>
          <h2 id="spacedReviewTitle">${dueReviews.length ? `今天到期 ${dueReviews.length} 题` : totalReviews ? '今天的复习已经清空' : '还没有排期题目'}</h2>
          <p>每答一题都会进入间隔复习：答对后按 <b>1 → 3 → 7 → 15 → 30 → 60 天</b>逐步拉开，答错回到今天（题也继续留在错题本）。今日复习每次最多 8 题，先清到期题，再去错题本逐题订正。</p>
          <div class="review-steps"><span>1 天</span><span>3 天</span><span>7 天</span><span>15 天</span><span>30 天</span><span>60 天</span></div>
          <p class="spaced-review-meta">已排期 <b>${totalReviews}</b> 题${nextReviewDue ? ` · 下一批到期 <b>${esc(nextReviewDue)}</b>` : ''} · 今日到期 <b>${dueReviews.length}</b> 题</p>
        </div>
        <div class="spaced-review-actions">
          <button type="button" class="btn btn-primary" data-action="start-quiz" data-mode="review" ${dueReviews.length ? '' : 'disabled'}>开始今日复习 ${dueReviews.length ? `（${Math.min(8, dueReviews.length)} 题）` : ''} ${icon('rotate', 16)}</button>
          <a class="quiet-btn" href="#/quiz" data-scroll-target="quizGuide">了解怎么练 ${icon('arrowRight', 14)}</a>
        </div>
      </section>
      <section class="mistake-book-card" id="quizMistakes" aria-labelledby="mistakeBookTitle">
        <div class="mistake-book-main">
          <span class="kicker">REVIEW QUEUE · 错题本</span>
          <h2 id="mistakeBookTitle">${mistakes.length ? `还有 ${mistakes.length} 道错题待巩固` : '错题本还是空的'}</h2>
          <p>任一模式答错，自动收进错题本；重练时答对即移出。重练会优先抽错得最多、最早没订正的题，每次最多 8 题。已累计订正 <b>${study.mistakeCleared || 0}</b> 题。</p>
          ${mistakes.length ? `<div class="mistake-book-stats"><span>牌堆 <b>${mistakeCards}</b></span><span>技能 <b>${mistakeSkills}</b></span><span>错 ≥2 次 <b>${repeatedMistakes}</b></span></div>` : '<p class="mistake-book-empty">先做任意一轮自测，答错的题会自动保存到这里；换设备前要连学习进度一起导出备份。</p>'}
        </div>
        <div class="mistake-book-actions">
          <button type="button" class="btn btn-primary" data-action="start-quiz" data-mode="mistakes" ${mistakes.length ? '' : 'disabled'}>错题重练 ${mistakes.length ? `（${Math.min(8, mistakes.length)} 题）` : ''} ${icon('rotate', 16)}</button>
          ${mistakes.length ? `<button type="button" class="quiet-btn mistake-clear-btn" data-action="clear-mistake-book">清空错题本</button>` : ''}
        </div>
      </section>
      <div class="quiz-info-grid" id="quizGuide">
        <section class="quiz-info-card">
          <span class="kicker">YOUR RECORD</span><h3>我的自测记录</h3>
          <div class="record-grid">
            <div class="record-item"><span>累计作答</span><b>${overall.answered}</b><small>题</small></div>
            <div class="record-item"><span>累计答对</span><b>${overall.correct}</b><small>题</small></div>
            <div class="record-item"><span>整体正确率</span><b>${overall.accuracy === null ? '—' : overall.accuracy + '%'}</b></div>
            <div class="record-item"><span>完成轮数</span><b>${overall.sessions}</b><small>轮</small></div>
          </div>
          <p class="record-note">${overall.answered ? (overall.accuracy >= 80 ? '手感不错。可以回去读一读错题里的技能原文，把你自己的理解补进笔记。' : '正确率会随着练习上涨。每道错题都先回到原文，再展开关键词词典看一遍。') : '还没有记录？先做一轮综合演练，系统会自动记下正确率与最佳成绩。'}</p>
        </section>
        <section class="quiz-info-card quiz-how">
          <span class="kicker">HOW IT WORKS</span><h3>怎么练更有效</h3>
          <ol>
            <li><b>先认牌阵，再做卡牌题。</b>卡牌题多来自花色、点数与数量的对应关系。</li>
            <li><b>技能题先想“时机 + 代价”。</b>看到技能名，先在心里补全：什么时候、弃什么、得到什么。</li>
            <li><b>错题别只记答案。</b>答错会自动进错题本；到上方“错题重练”再做一轮，答对就会移出。之后回到武将页核对原文与关键词。</li>
          </ol>
        </section>
      </div>
    </div>`;
  }

  function renderQuizActive(s) {
    const q = s.questions[s.index];
    const answer = s.answers[s.index];
    const letters = ['A', 'B', 'C', 'D'];
    const score = s.answers.filter((a) => a && a.correct).length;
    const progress = Math.round(((s.index + (answer ? 1 : 0)) / s.questions.length) * 100);
    const options = q.options.map((text, i) => {
      let cls = '';
      let mark = '';
      if (answer) {
        if (i === q.answer) { cls = 'is-correct'; mark = icon('check', 19, 2.2); }
        else if (i === answer.choice) { cls = 'is-wrong'; mark = icon('close', 19, 2.2); }
        else cls = 'is-muted';
      }
      return `<button type="button" class="quiz-option ${cls}" data-action="answer-quiz" data-choice="${i}" ${answer ? 'disabled' : ''}><span class="quiz-letter">${letters[i]}</span><span class="quiz-option-text">${esc(text).replace(/\n/g, '<br>')}</span><span class="quiz-mark">${mark}</span></button>`;
    }).join('');
    const wrongChoice = answer && !answer.correct ? answer.choice : null;
    const feedback = answer ? `<div class="quiz-feedback ${answer.correct ? 'is-correct' : 'is-wrong'}" role="status">
      <div class="qf-title"><span class="qf-icon">${icon(answer.correct ? 'check' : 'close', 20, 2.2)}</span><div><b>${answer.correct ? '答对了，这一分拿下。' : '差一点，把这条规则收进错题本。'}</b><small>${answer.correct ? '思路正确，继续下一题。' : `正确答案是 ${letters[q.answer]}：${esc(q.options[q.answer])}`}</small></div></div>
      <p>${esc(q.explain)}</p>
      ${wrongChoice !== null ? `<div class="qf-answer"><span>你选了 ${letters[wrongChoice]}</span><span>正确 ${letters[q.answer]}</span></div>` : ''}
      ${answer.clearedMistake ? `<div class="qf-mistake is-cleared">${icon('check', 14)} 已从错题本移出</div>` : answer.recordedMistake ? `<div class="qf-mistake">${icon('book', 14)} 已收入错题本，可在自测页“错题重练”再做</div>` : ''}
    </div>
    <div class="quiz-feedback-actions"><button type="button" class="btn btn-primary" data-action="next-quiz" id="nextQuizBtn">${s.index === s.questions.length - 1 ? '查看本轮成绩' : '下一题'} ${icon('arrowRight', 17)}</button></div>` : '';
    return `<div class="quiz-shell container">
      <div class="quiz-topbar">
        <button type="button" class="quiet-btn" data-action="leave-quiz">${icon('arrowLeft', 15)} 退出本轮</button>
        <div class="quiz-progress-label"><span class="quiz-mode-dot"></span>${MODE_META[s.mode].label} <i></i> 第 <b>${s.index + 1}</b> / ${s.questions.length} 题</div>
        <span class="quiz-live-score">已答对 <b>${score}</b> 题</span>
      </div>
      <div class="quiz-progress-track" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${progress}" aria-label="本轮答题进度"><i style="width:${progress}%"></i></div>
      <div class="quiz-dots" aria-hidden="true">${s.questions.map((_, i) => { const a = s.answers[i]; return `<span class="qd ${a ? (a.correct ? 'is-correct' : 'is-wrong') : ''} ${i === s.index ? 'is-current' : ''}"></span>`; }).join('')}</div>
      <article class="quiz-card" aria-labelledby="quizPrompt">
        <div class="quiz-card-head">
          <span class="q-domain ${q.domain === 'cards' ? 'is-cards' : 'is-skills'}">${icon(q.domain === 'cards' ? 'cards' : 'spark', 15)} ${q.domain === 'cards' ? '牌堆识记' : '武将技能'}</span>
          <span class="q-topic">${esc(q.topic)}</span>
          <span class="q-index">Q${pad2(s.index + 1)}</span>
        </div>
        <h1 class="quiz-prompt" id="quizPrompt">${esc(q.prompt).replace(/\n/g, '<br>')}</h1>
        <div class="quiz-options" role="group" aria-label="选项">${options}</div>
        ${feedback}
      </article>
      <p class="quiz-tip">${icon('info', 14)} 选择后立即判定，不能修改；本轮进度不会因中途离开而清零。</p>
    </div>`;
  }

  function renderQuizResults(s) {
    const letters = ['A', 'B', 'C', 'D'];
    const score = s.score;
    const pct = Math.round((score / s.questions.length) * 100);
    const wrong = s.questions.map((q, i) => ({ q, a: s.answers[i], i })).filter((x) => x.a && !x.a.correct);
    const headline = pct >= 88 ? '这一轮，稳稳拿下。' : pct >= 63 ? '已经摸到门道了。' : '再认一轮，就熟了。';
    const summary = s.mode === 'mistakes'
      ? (wrong.length ? `答对了 ${score} 题，已从错题本移出；剩下 ${wrong.length} 题已重新记下，下一次重练会优先出现。` : '这一轮的错题全部订正，已经移出错题本。可以回普通自测继续积累新的错题。')
      : (pct >= 88 ? '识牌读将的节奏都在点上。换一个模式，或者去挑战综合演练。' : pct >= 63 ? '大方向已经对了，把错题里的细节再抠一遍，下一轮会更稳。' : '别急，错题回看比分数更重要。读一遍解析，再开一轮就会不一样。');
    const statsHtml = s.mode === 'mistakes'
      ? `<span>本轮复习 <b>${s.questions.length}</b> 题</span><span>本轮订正 <b>${score}</b> 题</span><span>错题本剩 <b>${mistakeCount()}</b> 题</span>`
      : `<span>正确率 <b>${pct}%</b></span><span>最佳成绩 <b>${study.quizStats[s.mode].best}/${s.questions.length}</b></span><span>累计完成 <b>${study.quizStats[s.mode].sessions} 轮</b></span>`;
    const wrongHtml = wrong.length ? `<section class="quiz-review" aria-labelledby="reviewTitle"><div class="review-head"><div><span class="kicker">REVIEW</span><h2 id="reviewTitle">错题回看 <small>${wrong.length} 题</small></h2></div><p>先读解析，再回到武将或牌堆里核对原文。</p></div>
      ${wrong.map(({ q, a, i }) => `<article class="review-card">
        <div class="review-top"><span class="q-domain ${q.domain === 'cards' ? 'is-cards' : 'is-skills'}">${icon(q.domain === 'cards' ? 'cards' : 'spark', 14)} ${q.domain === 'cards' ? '牌堆识记' : '武将技能'}</span><span class="q-topic">${esc(q.topic)}</span><span class="q-index">第 ${i + 1} 题</span></div>
        <h3>${esc(q.prompt).replace(/\n/g, '<br>')}</h3>
        <div class="review-answers"><p class="your-wrong"><span>你的答案</span>${letters[a.choice]} · ${esc(q.options[a.choice])}</p><p class="right-answer"><span>正确答案</span>${letters[q.answer]} · ${esc(q.options[q.answer])}</p></div>
        <p class="review-explain">${icon('book', 16)} ${esc(q.explain)}</p>
      </article>`).join('')}
    </section>` : `<div class="perfect-banner"><span class="perfect-seal">${icon('check', 28, 2.2)}</span><div><b>全对！这一轮没有错题。</b><p>可以换一种模式，或者去武将档案里挑一位已上线武将，读原文、写心得。</p></div></div>`;
    return `<div class="page container quiz-results">
      <section class="result-hero" style="--p:${pct * 3.6}deg">
        <div class="result-ring"><div class="result-ring-inner"><b>${score}<small>/${s.questions.length}</small></b><span>本轮答对</span></div></div>
        <div class="result-copy">
          <span class="kicker">ROUND COMPLETE · ${MODE_META[s.mode].label.toUpperCase()}</span>
          <h1>${headline}</h1>
          <p>${summary}</p>
          <div class="result-stats">${statsHtml}</div>
          <div class="result-actions"><button type="button" class="btn btn-primary" data-action="restart-quiz">再来一轮 ${icon('rotate', 16)}</button><button type="button" class="btn btn-outline" data-action="leave-quiz">换一种模式</button><a class="btn btn-text" href="#/home">回到首页 ${icon('arrowRight', 15)}</a></div>
        </div>
      </section>
      ${wrongHtml}
      ${wrong.length ? `<div class="result-bottom-actions"><button type="button" class="btn btn-primary" data-action="restart-quiz">再练一轮 ${icon('rotate', 16)}</button><button type="button" class="btn btn-outline" data-action="leave-quiz">换一种模式</button></div>` : ''}
    </div>`;
  }

  function renderQuizPage() {
    const s = state.quizSession;
    if (!s) return renderQuizLanding();
    if (s.completed) return renderQuizResults(s);
    return renderQuizActive(s);
  }

  function renderNotFound() {
    return `<div class="page container"><div class="empty-state notfound-state"><div class="empty-seal">路</div><h1>这条研习路还没铺好</h1><p>地址里的页面不存在。回到首页，或者从牌堆图谱继续。</p><div class="notfound-actions"><a class="btn btn-primary" href="#/home">回到首页</a><a class="btn btn-outline" href="#/cards">打开牌堆图谱</a></div></div></div>`;
  }

  // ───────────────────────────── 个人笔记、备份、导入与武将工坊 ─────────────────────────────

  function autoGrowTextarea(el) {
    if (!(el instanceof HTMLTextAreaElement)) return;
    el.style.height = 'auto';
    el.style.height = Math.min(Math.max(el.scrollHeight + 2, 54), 560) + 'px';
  }
  function syncNoteStatus(ok) {
    const el = document.getElementById('noteSaveStatus');
    if (!el) return;
    el.classList.toggle('is-error', !ok);
    el.innerHTML = ok ? `${icon('check', 13)} 已保存到本机` : `${icon('info', 13)} ${esc(lastSaveError || '保存失败')}`;
  }
  function setStudyNote(key, value) {
    const text = String(value).slice(0, 20000);
    if (text.trim()) study.notes[key] = text;
    else delete study.notes[key];
    const ok = saveStudy();
    syncNoteStatus(ok);
    return ok;
  }
  function updateNoteUiForTextarea(target) {
    const owner = target.dataset.noteGeneral || target.dataset.noteSkill;
    if (owner) {
      const gg = GENERAL_BY_ID.get(owner);
      if (gg) {
        const foot = document.querySelector(`[data-note-count="${gg.id}"]`);
        if (foot) foot.textContent = String(noteCountFor(gg));
      }
    }
    if (target.dataset.noteGeneral) {
      const countEl = document.getElementById('generalNoteCount');
      if (countEl) countEl.textContent = String(target.value.length);
    }
    if (target.dataset.noteSkill) {
      const g = GENERAL_BY_ID.get(target.dataset.noteSkill);
      const idx = Number(target.dataset.skillIndex);
      if (g && g.skills[idx]) {
        const status = document.getElementById('noteSaveStatus');
        if (status) {
          status.classList.toggle('is-error', !!lastSaveError);
          status.innerHTML = lastSaveError ? `${icon('info', 13)} ${esc(lastSaveError)}` : `${icon('check', 13)} 自动保存到本机`;
        }
        const key = `s:${g.id}::${g.skills[idx].name}`;
        const note = study.notes[key] ? study.notes[key].trim() : '';
        const row = target.closest('.skill-card')?.querySelector('.note-saving-hint');
        if (row) row.textContent = note ? '已保存' : '';
        target.closest('.skill-note-block')?.classList.toggle('has-note', !!note);
        const mark = document.querySelector(`.skill-index-mark[data-skill-mark="${idx}"]`);
        if (mark) mark.innerHTML = note ? `<em>${icon('note', 12)} 有笔记</em>` : icon('arrowRight', 14);
      }
    }
  }

  function downloadBlob(filename, text, type = 'application/json') {
    const blob = new Blob([text], { type: type + ';charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename; a.style.display = 'none';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }
  function backupProgress() {
    return {
      viewedCards: study.viewedCards, masteredCards: study.masteredCards,
      viewedGenerals: study.viewedGenerals, masteredGenerals: study.masteredGenerals,
      inlineAnswers: study.inlineAnswers, quizStats: study.quizStats,
      mistakeBook: study.mistakeBook, mistakeCleared: study.mistakeCleared || 0,
      reviewBook: study.reviewBook, recentOpens: study.recentOpens, bookmarks: study.bookmarks
    };
  }
  function restoreProgress(progress) {
    if (!progress || typeof progress !== 'object' || Array.isArray(progress)) return false;
    let changed = false;
    for (const key of ['viewedCards', 'masteredCards']) {
      if (!Array.isArray(progress[key])) continue;
      study[key] = Array.from(new Set(progress[key].filter((id) => typeof id === 'string' && CARD_BY_ID.has(id))));
      changed = true;
    }
    // 自建武将可能和进度在同一次备份里导入；先接受字符串 id，随后 rebuildLibrary() 会过滤不存在的条目。
    for (const key of ['viewedGenerals', 'masteredGenerals']) {
      if (!Array.isArray(progress[key])) continue;
      study[key] = Array.from(new Set(progress[key].filter((id) => typeof id === 'string')));
      changed = true;
    }
    if (progress.inlineAnswers && typeof progress.inlineAnswers === 'object' && !Array.isArray(progress.inlineAnswers)) {
      study.inlineAnswers = { ...progress.inlineAnswers };
      changed = true;
    }
    if (progress.quizStats && typeof progress.quizStats === 'object') {
      for (const mode of Object.keys(MODE_META)) {
        const src = progress.quizStats[mode];
        if (!src || typeof src !== 'object') continue;
        const num = (v) => Math.max(0, Math.floor(Number(v) || 0));
        study.quizStats[mode] = { answered: num(src.answered), correct: Math.min(num(src.correct), num(src.answered)), sessions: num(src.sessions), best: num(src.best) };
      }
      changed = true;
    }
    if (progress.mistakeBook && typeof progress.mistakeBook === 'object' && !Array.isArray(progress.mistakeBook)) {
      const book = {};
      for (const rec of Object.values(progress.mistakeBook)) {
        if (validStoredQuestion(rec)) book[rec.id] = rec;
      }
      study.mistakeBook = book;
      changed = true;
    }
    if (progress.reviewBook && typeof progress.reviewBook === 'object' && !Array.isArray(progress.reviewBook)) {
      const book = {};
      for (const rec of Object.values(progress.reviewBook)) {
        if (validStoredQuestion(rec) && typeof rec.due === 'string') book[rec.id] = rec;
      }
      study.reviewBook = book;
      changed = true;
    }
    if (Array.isArray(progress.recentOpens)) {
      study.recentOpens = progress.recentOpens.filter((k) => typeof k === 'string').slice(0, 10);
      changed = true;
    }
    if (Array.isArray(progress.bookmarks)) {
      study.bookmarks = progress.bookmarks.filter((b) => b && typeof b.key === 'string' && typeof b.title === 'string').slice(0, 200);
      changed = true;
    }
    if (Number.isFinite(Number(progress.mistakeCleared))) {
      study.mistakeCleared = Math.max(0, Math.floor(Number(progress.mistakeCleared)));
      changed = true;
    }
    return changed;
  }
  function backupPayload() {
    return {
      format: 'shalue-sgs-backup', version: 3, exportedAt: new Date().toISOString(),
      app: '杀略 · 三国杀OL研习台',
      notes: study.notes,
      customGenerals: study.customGenerals,
      progress: backupProgress()
    };
  }
  function downloadBackup() {
    downloadBlob(`杀略-武将库备份-${todayKey()}.json`, JSON.stringify(backupPayload(), null, 2));
    showToast('已导出备份：自建武将 + 笔记 + 学习进度与错题本');
  }
  function makeExampleGeneral() {
    return {
      id: 'my-example-general', name: '试作·云间客', faction: '群', hp: 4, gender: '男', quality: '自建',
      releaseDate: todayKey(), series: '我的自建', tagline: '把牌堆变成自己的手牌',
      summary: '示例定位：先把手牌转化成下一张牌，再用摸牌补回节奏。替换成你自己的理解即可。',
      bio: '这是一位用于演示 JSON 导入格式的自建武将，可以随意修改、删除。',
      skills: [{
        name: '听雨', kind: '主动技', timing: '出牌阶段限一次', tags: ['过牌', '转化'],
        rule: '出牌阶段限一次，你可以弃置一张手牌，然后摸两张牌。',
        strategy: '示例策略提示（可选）：手牌较少时发动，收益更直观。'
      }],
      skins: [],
      notes: '我的心得：这是通过 JSON 导入的示例条目，导入后可以直接在详情页继续编辑。'
    };
  }
  function parseImportPayload(text) {
    let obj;
    try { obj = JSON.parse(String(text || '').trim()); }
    catch (err) { throw new Error('不是合法的 JSON：' + err.message); }
    if (Array.isArray(obj)) return { list: obj, notes: {}, backup: false, progress: null };
    if (obj && typeof obj === 'object' && Array.isArray(obj.customGenerals)) {
      const progress = obj.progress && typeof obj.progress === 'object' && !Array.isArray(obj.progress) ? obj.progress : null;
      return { list: obj.customGenerals, notes: obj.notes && typeof obj.notes === 'object' ? obj.notes : {}, backup: true, progress };
    }
    if (obj && typeof obj === 'object' && Array.isArray(obj.generals)) return { list: obj.generals, notes: obj.notes && typeof obj.notes === 'object' ? obj.notes : {}, backup: false, progress: null };
    if (obj && typeof obj === 'object' && obj.name) return { list: [obj], notes: {}, backup: false, progress: null };
    throw new Error('JSON 需要是单个武将对象、武将数组，或带有 customGenerals / generals 的备份对象');
  }
  function importLibraryPayload(payload, { replaceExisting = true } = {}) {
    if (!Array.isArray(payload.list)) throw new Error('武将列表格式无效');
    if (!payload.list.length && !Object.keys(payload.notes || {}).length && !payload.progress) throw new Error('没有可导入的武将、笔记或学习进度');
    if (payload.list.length > 300) throw new Error('一次最多导入 300 位武将');
    const beforeStudy = JSON.stringify(study);
    const result = { added: 0, updated: 0, renamed: 0, notesMerged: 0, progressRestored: false, errors: [] };
    const seen = new Set();
    payload.list.forEach((raw, i) => {
      try {
        const g = normalizeCustomGeneral(raw);
        const wanted = g.id || '';
        const existingIdx = wanted ? study.customGenerals.findIndex((x) => x.id === wanted) : -1;
        const builtinConflict = BUILTIN_GENERALS.some((x) => x.id === wanted);
        if (existingIdx >= 0 && replaceExisting) {
          g.id = wanted; study.customGenerals[existingIdx] = g; result.updated += 1;
        } else {
          if (!wanted || builtinConflict || existingIdx >= 0 || seen.has(wanted)) {
            g.id = newCustomId([...customIds(), ...seen]);
            if (wanted) result.renamed += 1;
          } else g.id = wanted;
          study.customGenerals.push(g); result.added += 1;
        }
        seen.add(g.id);
        if (raw && typeof raw.notes === 'string' && raw.notes.trim()) {
          study.notes[`g:${g.id}`] = raw.notes.slice(0, 20000);
        }
      } catch (err) { result.errors.push(`第 ${i + 1} 条：${err.message}`); }
    });
    for (const [k, v] of Object.entries(payload.notes || {})) {
      if (/^(g|s):/.test(k) && typeof v === 'string' && v.trim()) {
        study.notes[k] = v.slice(0, 20000); result.notesMerged += 1;
      }
    }
    if (payload.progress) result.progressRestored = restoreProgress(payload.progress);
    if (result.added || result.updated || result.notesMerged || result.progressRestored) {
      if (!saveStudy()) {
        study = JSON.parse(beforeStudy);
        rebuildLibrary(); saveStudy();
        throw new Error(lastSaveError || '写入本地存储失败，已撤销本次导入');
      }
      if (result.added || result.updated || result.progressRestored) rebuildLibrary();
    }
    return result;
  }

  let workshopDraft = { art: '', portraitName: '', skins: [] };
  let lightboxState = null;
  function rememberModalTrigger() {
    if (!modalRoot.innerHTML && document.activeElement && typeof document.activeElement.focus === 'function') lastModalTrigger = document.activeElement;
  }
  function focusModalCard() {
    const card = modalRoot.querySelector('.modal-card');
    if (card) card.focus({ preventScroll: true });
  }
  function openWorkshop(mode = 'import', editId = null) {
    const edit = editId ? GENERAL_BY_ID.get(editId) : null;
    if (editId && (!edit || !edit.custom)) { showToast('内置武将不可直接编辑；可以在“新建武将”里复制其结构建立自建武将。'); return; }
    rememberModalTrigger();
    workshopDraft = {
      art: edit ? edit.art : '',
      portraitName: edit ? '当前经典原画' : '未选择（将使用文字占位原画）',
      skins: edit ? edit.skins.map((s) => ({ name: s.name, image: s.file })).filter((s) => normalizeImageRef(s.image) && !s.image.startsWith('assets/')) : []
    };
    renderWorkshopModal(mode === 'manual' || mode === 'edit' ? 'manual' : 'import', editId);
  }
  function renderWorkshopModal(mode, editId = null) {
    if (!modalRoot.innerHTML) rememberModalTrigger();
    modalRoot.innerHTML = `<div class="modal-backdrop">
      <div class="modal-card workshop-card" role="dialog" aria-modal="true" aria-labelledby="workshopTitle" tabindex="-1">
        <button type="button" class="modal-close" data-action="close-modal" aria-label="关闭武将工坊">${icon('close', 20)}</button>
        <span class="kicker">MY GENERAL LIBRARY</span>
        <h2 id="workshopTitle">武将工坊</h2>
        <p class="modal-lead">导入自己的武将 JSON，或手动新建一位。内置的 ${meta.generalCount} 位全量已上线武将不会被覆盖；自建武将、图片、笔记、学习进度与错题本都保存到当前浏览器，并可随备份迁移。</p>
        <div class="workshop-tabs" role="tablist" aria-label="武将工坊功能">
          <button type="button" class="workshop-tab ${mode === 'import' ? 'is-active' : ''}" role="tab" aria-selected="${mode === 'import'}" data-action="workshop-tab" data-mode="import">${icon('upload', 16)} 导入 / 备份</button>
          <button type="button" class="workshop-tab ${mode === 'manual' ? 'is-active' : ''}" role="tab" aria-selected="${mode === 'manual'}" data-action="workshop-tab" data-mode="manual" ${editId ? `data-edit-id="${esc(editId)}"` : ''}>${icon('edit', 16)} ${editId ? '编辑自建武将' : '手动新建武将'}</button>
        </div>
        <div id="workshopBody">${mode === 'manual' ? renderManualWorkshop(editId) : renderImportWorkshop()}</div>
      </div>
    </div>`;
    document.body.classList.add('modal-open');
    focusModalCard();
  }
  function renderImportWorkshop() {
    const customCount = (study.customGenerals || []).length;
    return `<div class="import-layout">
      <section class="workshop-panel">
        <div class="workshop-panel-head"><h3>粘贴 JSON 或选择文件</h3><span class="workshop-pill">当前自建 ${customCount} 位</span></div>
        <p class="workshop-hint">支持单个武将对象、武将数组，或本应用导出的备份。导入的条目会进入“我的自建”；同 id 的自建条目默认覆盖更新，与内置 / 其他已有 id 冲突时会自动重新编号。带 <code>progress</code> 的备份还会恢复已阅 / 已掌握、自测统计、笔记与错题本（覆盖当前学习进度）；普通武将 / 笔记 JSON 不会改动学习进度。</p>
        <div class="workshop-file-row"><label class="btn btn-outline btn-small file-btn">${icon('upload', 15)} 选择 JSON 文件<input type="file" id="importFile" accept=".json,application/json" hidden></label><button type="button" class="btn btn-outline btn-small" data-action="fill-import-template">${icon('book', 15)} 填入示例模板</button><span id="importFileInfo" class="file-info">未选择文件</span></div>
        <textarea id="importText" class="workshop-textarea" rows="11" spellcheck="false" placeholder="在这里粘贴 JSON…&#10;&#10;可以点“填入示例模板”看一份最小可用的武将数据。"></textarea>
        <div class="workshop-row"><label class="checkbox-label"><input type="checkbox" id="importReplace" checked> 同 id 的已有自建武将用新内容覆盖（恢复备份时建议勾选）</label></div>
        <div class="workshop-actions"><button type="button" class="btn btn-primary" data-action="run-import">${icon('plus', 16)} 导入到我的武将库</button><button type="button" class="btn btn-outline" data-action="download-backup">${icon('download', 16)} 导出备份（含笔记与进度）</button></div>
      </section>
      <aside class="workshop-aside">
        <h3>JSON 字段速查</h3>
        <p><b>必填：</b><code>name</code> 武将名、<code>faction</code>（魏 / 蜀 / 吴 / 群 / 神，或 wei/shu/wu/qun/shen）、<code>hp</code> 体力上限、<code>skills[]</code>（至少 1 个技能）。每个技能至少有 <code>name</code> 与 <code>rule</code> 技能原文。</p>
        <p><b>可选：</b><code>id</code>、<code>quality</code>、<code>releaseDate</code>、<code>tagline</code>、<code>summary</code>、<code>bio</code>、<code>portrait</code>（图片地址或 data URL）、<code>skins[{name,image}]</code>、<code>notes</code> 初始总体心得。</p>
        <p>技能还可带 <code>kind</code>、<code>timing</code>、<code>tags</code>（数组或“过牌、伤害”）与 <code>strategy</code>。完整的字段说明与示例见项目里的 <code>docs/导入格式.md</code>。</p>
        <p class="source-line">备份包含：所有自建武将（含原画 / 皮肤 data URL 与技能）+ 全部个人笔记 + 学习进度（已阅 / 已掌握 / 自测统计 / 错题本 / 已订正数）。内置武将数据不放进备份；恢复时也不会被改动。</p>
      </aside>
    </div>`;
  }
  function skillRowHtml(s = {}) {
    const tags = Array.isArray(s.tags) ? s.tags.join('、') : (s.tags || '');
    return `<div class="skill-edit-row">
      <div class="skill-edit-top"><span class="skill-edit-tag">技能</span><input data-skill-field="name" class="skill-name-input" value="${esc(s.name || '')}" placeholder="技能名（必填）" aria-label="技能名"><button type="button" class="icon-btn skill-remove-btn" data-action="remove-skill-row" aria-label="移除这个技能" title="移除这个技能">${icon('close', 15)}</button></div>
      <div class="form-grid form-grid-3"><label>类型<input data-skill-field="kind" value="${esc(s.kind || '主动技')}" placeholder="主动技 / 锁定技…"></label><label>时机<input data-skill-field="timing" value="${esc(s.timing || '按技能原文')}" placeholder="出牌阶段限一次…"></label><label>标签<input data-skill-field="tags" value="${esc(tags)}" placeholder="过牌、伤害"></label></div>
      <label>技能原文（必填）<textarea data-skill-field="rule" rows="2" placeholder="粘贴或按自己的理解写下完整技能效果；离线也能用。">${esc(s.rule || '')}</textarea></label>
      <label>策略提示（可选）<input data-skill-field="strategy" value="${esc(s.strategy || '')}" placeholder="你的使用技巧，或转述官方玩法提示"></label>
    </div>`;
  }
  function renderManualWorkshop(editId = null) {
    const g = editId ? GENERAL_BY_ID.get(editId) : null;
    const isEdit = !!(g && g.custom);
    const v = (obj, key, fallback = '') => esc(obj && obj[key] !== undefined && obj[key] !== null ? obj[key] : fallback);
    const factionOptions = Object.entries(factions).map(([key, f]) => `<option value="${key}" ${((g && g.faction === key) || (!g && key === 'qun')) ? 'selected' : ''}>${f.label} · ${f.full}</option>`).join('');
    const body = `<form id="manualGeneralForm" class="manual-form" autocomplete="off">
      <input type="hidden" id="manualEditId" value="${isEdit ? esc(g.id) : ''}">
      <div class="form-grid form-grid-4">
        <label>武将名 *<input id="manualName" value="${v(g, 'name')}" maxlength="40" placeholder="例如：族陆昙" required></label>
        <label>势力 *<select id="manualFaction">${factionOptions}</select></label>
        <label>体力上限 *<input id="manualHp" type="number" min="1" max="30" value="${v(g, 'hp', 4)}" required></label>
        <label>性别<select id="manualGender"><option value="男" ${(!g || g.gender === '男') ? 'selected' : ''}>男</option><option value="女" ${(g && g.gender === '女') ? 'selected' : ''}>女</option></select></label>
      </div>
      <div class="form-grid form-grid-3">
        <label>品质<input id="manualQuality" value="${v(g, 'quality', '自建')}" placeholder="自建 / 稀有 / 史诗 / 传说 / 限定"></label>
        <label>首发日期<input id="manualReleaseDate" type="date" value="${v(g, 'releaseDate', todayKey())}"></label>
        <label>扩展 / 系列<input id="manualSeries" value="${v(g, 'series', '我的自建')}" placeholder="我的自建"></label>
      </div>
      <label>一句话定位<input id="manualTagline" value="${v(g, 'tagline')}" maxlength="80" placeholder="例如：弃牌越多，摸牌越猛"></label>
      <label>玩法提示 / 总体概要<textarea id="manualSummary" rows="2" placeholder="你希望先记住的定位、使用方式或官方玩法提示。">${v(g, 'summary')}</textarea></label>
      <label>人物小传（可选）<textarea id="manualBio" rows="2" placeholder="可选：历史背景、设计梗或你的一句话介绍。">${v(g, 'bio')}</textarea></label>
      <div class="manual-images">
        <div class="image-field"><label>经典原画（可选）</label><input type="file" id="manualPortrait" accept="image/png,image/jpeg,image/webp,image/gif"><div class="file-info" id="manualPortraitInfo">${esc(workshopDraft.portraitName || '未选择（将使用文字占位原画）')}</div><img id="manualPortraitPreview" class="image-preview" src="${esc(workshopDraft.art)}" alt="经典原画预览" ${workshopDraft.art ? '' : 'hidden'}></div>
        <div class="image-field"><label>额外皮肤（可多选图片）</label><input type="file" id="manualSkins" accept="image/png,image/jpeg,image/webp,image/gif" multiple><div class="file-info" id="manualSkinsInfo">${workshopDraft.skins.length ? `已添加 ${workshopDraft.skins.length} 张` : '未选择'}</div><div id="manualSkinsPreview" class="skins-preview">${renderDraftSkins()}</div></div>
      </div>
      <p class="workshop-hint workshop-hint-small">图片会先在浏览器内压缩（最长边 900px / WebP）再保存到本机；仅支持 PNG、JPEG、WebP、GIF。文件名将作为皮肤默认名称，最多 24 张。</p>
      <div class="skill-editor-head"><h3>技能（至少 1 个）</h3><button type="button" class="btn btn-outline btn-small" data-action="add-skill-row">${icon('plus', 15)} 添加技能</button></div>
      <div id="skillRows">${(isEdit ? g.skills : [{}]).map(skillRowHtml).join('')}</div>
      <div class="workshop-actions"><button type="submit" class="btn btn-primary">${isEdit ? '保存修改' : '创建并加入我的武将库'}</button><button type="button" class="btn btn-outline" data-action="close-modal">取消</button></div>
    </form>`;
    return body;
  }
  function renderDraftSkins() {
    if (!workshopDraft.skins.length) return '<span class="skins-empty">还没有额外皮肤</span>';
    return workshopDraft.skins.map((s, i) => `<span class="draft-skin"><img src="${esc(s.image)}" alt=""><span>${esc(s.name)}</span><button type="button" data-action="remove-draft-skin" data-index="${i}" aria-label="移除皮肤 ${esc(s.name)}">${icon('close', 11)}</button></span>`).join('');
  }
  function refreshDraftSkinsUi() {
    const preview = document.getElementById('manualSkinsPreview');
    const info = document.getElementById('manualSkinsInfo');
    if (preview) preview.innerHTML = renderDraftSkins();
    if (info) info.textContent = workshopDraft.skins.length ? `已添加 ${workshopDraft.skins.length} 张` : '未选择';
  }
  function compressImageFile(file, maxWidth = 900, quality = 0.8) {
    return new Promise((resolve, reject) => {
      if (!/^image\/(png|jpeg|webp|gif)$/i.test(file.type || '')) { reject(new Error('仅支持 PNG、JPEG、WebP、GIF 图片')); return; }
      if (file.size > 12 * 1024 * 1024) { reject(new Error('单张图片请小于 12 MB')); return; }
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('读取图片失败'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('无法解码这张图片'));
        img.onload = () => {
          let w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
          if (!w || !h) { reject(new Error('图片没有有效尺寸')); return; }
          if (w > maxWidth) { h = Math.round(h * maxWidth / w); w = maxWidth; }
          const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h;
          const ctx = canvas.getContext('2d'); ctx.drawImage(img, 0, 0, w, h);
          let data = canvas.toDataURL('image/webp', quality);
          if (!data.startsWith('data:image/webp')) data = canvas.toDataURL('image/jpeg', quality + 0.02);
          if (data.length > 650000) data = canvas.toDataURL('image/webp', 0.64);
          resolve({ data, baseName: String(file.name || '我的武将').replace(/\.[^.]+$/, '') || '我的武将' });
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }
  function handleImportClick(action, el) {
    if (action === 'fill-import-template') {
      const ta = document.getElementById('importText');
      if (ta) { ta.value = JSON.stringify(makeExampleGeneral(), null, 2); ta.focus(); showToast('已填入示例模板，可直接导入或先改成你的武将'); }
    } else if (action === 'run-import') {
      const ta = document.getElementById('importText');
      if (!ta || !ta.value.trim()) { showToast('请先粘贴 JSON，或选择 / 填入一个 JSON 文件'); ta?.focus(); return; }
      try {
        const payload = parseImportPayload(ta.value);
        const replace = !!document.getElementById('importReplace')?.checked;
        const res = importLibraryPayload(payload, { replaceExisting: replace });
        if (!res.added && !res.updated && !res.notesMerged && !res.progressRestored) throw new Error(res.errors.join('；') || '没有导入任何有效条目');
        closeModal();
        state.generalLimit = Math.max(24, state.generalLimit);
        if (currentRoute().name === 'general' || currentRoute().name === 'generals') rerenderPreserve(); else renderApp({ preserveScroll: true });
        const msgParts = [];
        if (res.added || res.updated) msgParts.push(`已导入：新增 ${res.added}、更新 ${res.updated}`);
        if (res.notesMerged) msgParts.push(`合并个人笔记 ${res.notesMerged} 条`);
        if (res.progressRestored) msgParts.push('已恢复学习进度与错题本');
        let msg = msgParts.join('，') || '导入完成';
        if (res.renamed) msg += `，重编号 ${res.renamed}`;
        if (res.errors.length) msg += `；${res.errors.length} 条跳过（${res.errors[0]}）`;
        showToast(msg);
      } catch (err) { showToast(`导入失败：${err.message}`); }
    }
  }
  function updateManualSubmit(event) {
    event.preventDefault();
    const form = event.target;
    if (!(form instanceof HTMLFormElement) || form.id !== 'manualGeneralForm') return;
    const val = (id) => String(document.getElementById(id)?.value || '').trim();
    const oldId = val('manualEditId');
    const oldG = oldId ? GENERAL_BY_ID.get(oldId) : null;
    const skills = [...form.querySelectorAll('#skillRows .skill-edit-row')].map((row) => {
      const f = (k) => row.querySelector(`[data-skill-field="${k}"]`)?.value.trim() || '';
      return { name: f('name'), kind: f('kind') || '主动技', timing: f('timing') || '按技能原文', tags: f('tags'), rule: f('rule'), strategy: f('strategy') };
    });
    const raw = {
      id: oldId, name: val('manualName'), faction: val('manualFaction'), hp: Number(val('manualHp') || 4), gender: val('manualGender'),
      quality: val('manualQuality') || '自建', releaseDate: val('manualReleaseDate'), series: val('manualSeries') || '我的自建',
      tagline: val('manualTagline') || val('manualSummary') || '我的自建武将', summary: val('manualSummary') || val('manualTagline') || '',
      bio: val('manualBio'), artist: oldG ? oldG.artist : '用户新建', art: workshopDraft.art || '',
      skins: workshopDraft.skins.map((s) => ({ name: s.name, image: s.image })), skills
    };
    const snapshot = JSON.stringify({ customGenerals: study.customGenerals, notes: study.notes });
    try {
      const g = normalizeCustomGeneral(raw);
      if (!g.id) g.id = oldId || newCustomId(customIds());
      const idx = oldId ? study.customGenerals.findIndex((x) => x.id === oldId) : -1;
      if (idx >= 0) study.customGenerals[idx] = g; else study.customGenerals.push(g);
      if (!saveStudy()) {
        const prev = JSON.parse(snapshot); study.customGenerals = prev.customGenerals; study.notes = prev.notes;
        rebuildLibrary(); saveStudy(); throw new Error(lastSaveError || '保存失败');
      }
      rebuildLibrary();
      const newId = g.id;
      closeModal();
      if (currentRoute().name === 'general' || currentRoute().name === 'generals') rerenderPreserve(); else renderApp({ preserveScroll: true });
      showToast(oldId ? `已保存「${g.name}」的修改` : `已创建「${g.name}」并加入我的武将库`);
      if (!oldId) {
        // 新建完成后直接打开新武将档案，方便继续补笔记或导入
        const target = `#/general/${newId}`;
        if (location.hash !== target) location.hash = target;
      }
    } catch (err) { showToast(`保存失败：${err.message}`); }
  }
  function openLightbox(generalId, index) {
    const g = GENERAL_BY_ID.get(generalId);
    if (!g) return;
    const items = galleryFor(g);
    const i = ((Number(index) || 0) % items.length + items.length) % items.length;
    lightboxState = { generalId, index: i };
    rememberModalTrigger();
    modalRoot.innerHTML = `<div class="modal-backdrop lightbox-backdrop">
      <div class="modal-card lightbox-card" role="dialog" aria-modal="true" aria-label="${esc(g.name)} ${esc(items[i].name)}" tabindex="-1">
        <button type="button" class="modal-close lightbox-close" data-action="close-modal" aria-label="关闭大图">${icon('close', 22)}</button>
        <div class="lightbox-stage"><img src="${esc(items[i].file)}" alt="${esc(g.name)} · ${esc(items[i].name)}"></div>
        <div class="lightbox-foot"><div><span class="kicker">${items[i].isDefault ? 'CLASSIC ORIGINAL ART' : 'SKIN GALLERY'} · ${i + 1} / ${items.length}</span><h3>${esc(g.name)} <span>· ${esc(items[i].name)}</span></h3></div>${items.length > 1 ? `<div class="lightbox-nav"><button type="button" class="circle-btn" data-action="skin-prev" aria-label="上一张">${icon('chevronLeft', 18)}</button><button type="button" class="circle-btn" data-action="skin-next" aria-label="下一张">${icon('chevronRight', 18)}</button></div>` : ''}</div>
      </div>
    </div>`;
    document.body.classList.add('modal-open');
    focusModalCard();
  }
  function stepLightbox(delta) {
    if (!lightboxState) return;
    const g = GENERAL_BY_ID.get(lightboxState.generalId);
    if (!g) return;
    const count = galleryFor(g).length;
    openLightbox(g.id, (lightboxState.index + delta + count) % count);
  }
  // ───────────────────────────── 研习工具：裴秀十六州 · 机制词典 · 资料索引 ─────────────────────────────

  const PX_ACTIONS = [
    { dir: 1, suit: '♥', suitName: '红桃', moveName: '向左', diamond: 0 },
    { dir: 2, suit: '♦', suitName: '方片', moveName: '向上', diamond: 1 },
    { dir: 3, suit: '♠', suitName: '黑桃', moveName: '向右', diamond: 0 },
    { dir: 4, suit: '♣', suitName: '梅花', moveName: '向下', diamond: 0 }
  ];
  const pxRouteCache = new Map();

  function pxCoord(c) {
    if (!(c >= 11)) return 0;
    const row = Math.floor(c / 10), col = c % 10;
    if (row < 1 || row > 5 || col < 1 || col > 5) return 0;
    return 5 * (row - 1) + col;
  }
  function pxNorm(c, cellSet) {
    if (c <= 0) return c;
    if (cellSet.has(c)) return c;
    const x = pxCoord(c);
    if (x > 0 && cellSet.has(x)) return x;
    return c > 25 ? (x || c) : c;
  }
  function pxDirectionText(dir) { return dir === 1 ? '左' : dir === 2 ? '上' : dir === 3 ? '右' : dir === 4 ? '下' : '?'; }
  function pxEffectLabel(sp) {
    if (!sp) return '';
    if (sp.effectId === 1) return `抽牌${sp.param1 || 0}`;
    if (sp.effectId === 2) return `回血${sp.param1 || 0}`;
    if (sp.effectId === 3) return `向${pxDirectionText(sp.param1)}移动${sp.param2 || 0}`;
    return '特殊格';
  }
  function pxPrepare(cellId) {
    const px = DATA.peixiu;
    if (!px || !Array.isArray(px.cells) || !px.cells.length) return null;
    const base = px.cells.find((c) => c.cellID === Number(cellId)) || px.cells[0];
    const ui = state.peixiu;
    if (ui.mapId !== base.cellID) { ui.mapId = base.cellID; ui.start = null; ui.removed = []; }
    const cellSet = new Set(base.cells);
    if (!ui.start || !cellSet.has(ui.start)) ui.start = pxNorm(base.preCell, cellSet);
    if (!cellSet.has(ui.start)) ui.start = base.cells[0];
    const removed = new Set(ui.removed);
    const specialCells = base.specialCells.map((s) => ({ ...s, cellId: pxNorm(s.cellId, cellSet) })).filter((s) => cellSet.has(s.cellId) && !removed.has(s.cellId));
    const rewards = base.rewards.map((r) => ({ ...r, cellId: r.cellId === 26 ? 26 : pxNorm(r.cellId, cellSet) })).filter((r) => r.cellId === 26 || (cellSet.has(r.cellId) && !removed.has(r.cellId)));
    return { ...base, cellSet, start: ui.start, specialCells, rewards };
  }
  function pxRawStep(pos, dir) {
    const row = Math.floor((pos - 1) / 5), col = (pos - 1) % 5;
    if (dir === 1 && col > 0) return pos - 1;
    if (dir === 3 && col < 4) return pos + 1;
    if (dir === 2 && row > 0) return pos - 5;
    if (dir === 4 && row < 4) return pos + 5;
    return 0;
  }
  function pxNextCell(pos, dir, map) { const n = pxRawStep(pos, dir); return n > 0 && map.cellSet.has(n) ? n : 0; }
  function pxSimulateAction(start, action, map, targetIndex) {
    let pos = start;
    const path = [start];
    let collectedMask = 0;
    const collectedCells = [];
    let deferredMove = null;
    const collect = (cell) => {
      const bit = targetIndex.get(cell);
      if (bit === undefined) return;
      const flag = 1 << bit;
      if ((collectedMask & flag) === 0) collectedCells.push(cell);
      collectedMask |= flag;
    };
    for (let guard = 0; guard < 30; guard += 1) {
      const moved = pxNextCell(pos, action.dir, map);
      if (!moved) break;
      pos = moved; path.push(pos); collect(pos);
      const sp = map.specialCells.find((s) => s.cellId === pos);
      if (!deferredMove && sp && sp.effectId === 3) deferredMove = { dir: sp.param1, count: sp.param2 || 0, cell: pos };
    }
    const slideEnd = pos;
    if (deferredMove) {
      for (let i = 0; i < deferredMove.count; i += 1) {
        const forced = pxNextCell(pos, deferredMove.dir, map);
        if (!forced) break;
        pos = forced; path.push(pos); collect(pos);
      }
    }
    return { end: pos, path, slideEnd, deferredMoves: deferredMove ? [deferredMove] : [], collectedMask, collectedCells };
  }
  function pxSolveRoute(map) {
    const start = map.start;
    const targets = [...new Set(map.specialCells.map((s) => s.cellId).filter((c) => c > 0 && map.cellSet.has(c) && c !== start))];
    const targetIndex = new Map(targets.map((c, i) => [c, i]));
    const fullMask = targets.length ? (1 << targets.length) - 1 : 0;
    if (!start || !map.cellSet.has(start)) return { found: false, reason: '未找到有效起点' };
    const zero = { pos: start, mask: 0, steps: 0, diamonds: 0, counts: { 红桃: 0, 方片: 0, 黑桃: 0, 梅花: 0 }, actions: [], path: [start], targetOrderList: [] };
    if (!targets.length) return { found: true, start, targets, targetOrder: new Map(), ...zero };
    const queue = [zero];
    const best = new Map([[`${start}|0`, { steps: 0, diamonds: 0 }]]);
    while (queue.length) {
      queue.sort((a, b) => a.steps - b.steps || a.diamonds - b.diamonds);
      const cur = queue.shift();
      const saved = best.get(`${cur.pos}|${cur.mask}`);
      if (!saved || saved.steps !== cur.steps || saved.diamonds !== cur.diamonds) continue;
      if (cur.mask === fullMask) {
        return { found: true, start, targets, targetOrder: new Map(cur.targetOrderList.map((c, i) => [c, i + 1])), ...cur };
      }
      for (const action of PX_ACTIONS) {
        const r = pxSimulateAction(cur.pos, action, map, targetIndex);
        if (r.path.length <= 1) continue;
        const fresh = r.collectedCells.filter((c) => (cur.mask & (1 << targetIndex.get(c))) === 0);
        const next = {
          pos: r.end, mask: cur.mask | r.collectedMask, steps: cur.steps + 1, diamonds: cur.diamonds + action.diamond,
          counts: { ...cur.counts, [action.suitName]: cur.counts[action.suitName] + 1 },
          actions: [...cur.actions, { ...action, from: cur.pos, to: r.end, path: r.path, slideEnd: r.slideEnd, deferredMoves: r.deferredMoves, collected: fresh }],
          path: [...cur.path, ...r.path.slice(1)], targetOrderList: [...cur.targetOrderList, ...fresh]
        };
        const key = `${next.pos}|${next.mask}`;
        const old = best.get(key);
        if (!old || next.steps < old.steps || (next.steps === old.steps && next.diamonds < old.diamonds)) {
          best.set(key, { steps: next.steps, diamonds: next.diamonds }); queue.push(next);
        }
      }
    }
    return { found: false, start, targets, reason: '无法遍历全部内容格' };
  }
  function pxGetRoute(map) {
    const key = [map.cellID, map.start, ...(state.peixiu.removed || []).slice().sort((a, b) => a - b)].join('|');
    if (!pxRouteCache.has(key)) pxRouteCache.set(key, pxSolveRoute(map));
    return pxRouteCache.get(key);
  }
  function renderPeixiuGeography(mapId) {
    const cm = DATA.chinaMap;
    if (!cm || !Array.isArray(cm.states)) return '';
    const active = Number(mapId);
    const vb = (cm.viewBox || '0 0 900 642').split(/\s+/);
    const vw = vb[2], vh = vb[3];
    const paths = cm.provinces.map((p) => `<path data-province="${esc(p.name)}" d="${p.d}"></path>`).join('');
    const inset = cm.inset ? `<div class="px-geo-inset-wrap" aria-label="南海诸岛插图"><svg class="px-geo-inset" viewBox="${esc(cm.inset.viewBox)}" role="img" aria-label="南海诸岛位置插图"><g class="px-geo-inset-provinces">${cm.inset.paths.filter((p) => p.kind !== 'boundary').map((p) => `<path d="${p.d}"></path>`).join('')}</g><g class="px-geo-inset-boundary">${cm.inset.paths.filter((p) => p.kind === 'boundary').map((p) => `<path d="${p.d}"></path>`).join('')}</g></svg><span class="px-geo-inset-label">${esc(cm.inset.label)}</span></div>` : '';
    const pins = cm.states.map((s) => `<button type="button" class="px-geo-pin ${s.cellID === active ? 'is-active' : ''}" style="left:${s.xp}%;top:${s.yp}%" data-action="peixiu-geo" data-map="${s.cellID}" aria-label="${esc(`${s.name}，${s.modern}`)}" title="${esc(`${s.name} · ${s.modern}`)}">${s.cellID}</button>`).join('');
    const list = cm.states.map((s) => `<button type="button" class="px-geo-item ${s.cellID === active ? 'is-active' : ''}" data-action="peixiu-geo" data-map="${s.cellID}" aria-pressed="${s.cellID === active}"><span class="px-geo-no">${pad2(s.cellID)}</span><span class="px-geo-copy"><b>${esc(s.name)}<small>${esc(s.modern)}</small></b><em>${esc(s.desc)}</em></span></button>`).join('');
    return `<div class="px-geo-block" id="pxGeo">
      <div class="px-geo-head"><span class="kicker">WHERE ARE THE SIXTEEN PROVINCES · 今日方位</span><h3>十六州 · 放在今天的中国地图上看</h3><p>十六个州名沿用游戏里的地图；把汉晋时期州域的大致中心标在今天的中国轮廓上，帮助你建立方位感。底图与点位都是<strong>示意</strong>：不是精确历史疆界，也不是行政区划图。</p></div>
      <div class="px-geo-stage">
        <div class="px-geo-map" style="aspect-ratio:${vw} / ${vh}" aria-label="中国地图示意图，标出十六州大致位置">
          <span class="px-geo-watermark">十六州方位示意 · 非历史疆界图</span>
          <div class="px-geo-compass" aria-hidden="true"><span>N</span><i></i></div>
          <svg class="px-geo-main" viewBox="${esc(cm.viewBox)}" role="img" aria-label="高细节简化的中国省级轮廓；十六州编号点位覆盖其上"><g class="px-geo-provinces">${paths}</g></svg>
          <div class="px-geo-pins">${pins}</div>
        </div>
        ${inset}
      </div>
      <div class="px-geo-list">${list}</div>
      <p class="px-geo-note">${icon('info', 14)}<span>点击编号或下方州名可切换上方的裴秀地图；地图上的编号对应列表编号。历史州域跨现代省界、治所与辖境历代有变迁，本图只帮助建立“大致在今天的哪里”的直观印象；现代位置取州域中心附近的主要参照城市。底图轮廓：${esc(cm.meta.sourceLabel)}（公开省级边界，精细简化绘制；右下角为南海诸岛示意插图）。</span></p>
    </div>`;
  }

  function renderPeixiuTool() {
    const px = DATA.peixiu;
    if (!px || !Array.isArray(px.cells) || !px.cells.length) {
      return `<section class="tool-section px-tool" id="peixiuTool" aria-labelledby="pxTitle"><div class="section-head"><span class="kicker">PEIXIU MAP</span><h2 id="pxTitle">裴秀 · 十六州路线规划器</h2></div><p class="px-empty">离线地图数据没有加载成功，请重新运行 <code>node tools/build-data.mjs</code>。</p></section>`;
    }
    const map = pxPrepare(state.peixiu.mapId);
    const route = pxGetRoute(map);
    const rewardById = new Map(px.rewards.map((r) => [r.id, r]));
    const specialByCell = new Map(map.specialCells.map((s) => [s.cellId, s]));
    const rewardAt = (cellId) => { const link = map.rewards.find((x) => x.cellId === cellId); return link ? rewardById.get(link.rewardId) : null; };
    const orderMap = route.found ? route.targetOrder : new Map();
    const removedSet = new Set(state.peixiu.removed || []);
    const states = [...px.cells].sort((a, b) => a.name.localeCompare(b.name, 'zh-Hans-CN'));
    const stateButtons = states.map((s) => `<button type="button" class="px-state-btn ${s.cellID === map.cellID ? 'is-active' : ''}" data-action="peixiu-state" data-map="${s.cellID}" aria-pressed="${s.cellID === map.cellID}"><b>${esc(s.name)}</b><small>${s.specialCells.length} 处内容</small></button>`).join('');

    const boardCells = Array.from({ length: 25 }, (_, i) => {
      const cell = i + 1;
      const active = map.cellSet.has(cell);
      if (!active) return `<span class="px-cell is-empty" aria-hidden="true"><i>${cell}</i></span>`;
      const sp = specialByCell.get(cell);
      const rw = rewardAt(cell);
      const isStart = map.start === cell;
      const isTaken = removedSet.has(cell);
      const orderNo = orderMap.get(cell);
      const label = `${cell} 格${rw ? `，${rw.name}` : ''}${sp ? `，${pxEffectLabel(sp)}` : ''}${isStart ? '，当前起点' : ''}`;
      return `<button type="button" class="px-cell is-active ${isStart ? 'is-start' : ''} ${sp ? 'has-special' : ''} ${isTaken ? 'is-taken' : ''}" data-action="peixiu-cell" data-cell="${cell}" aria-label="${esc(label)}，点击设为起点${sp ? '并取走该格内容' : ''}">
        <i class="px-cell-num">${cell}</i>${isStart ? '<span class="px-cell-start">起</span>' : ''}${orderNo ? `<span class="px-cell-order" title="路线收集顺序">${orderNo}</span>` : ''}
        <span class="px-cell-name">${esc(rw?.name || (sp ? pxEffectLabel(sp) : (isTaken ? '已取' : '通路')))}</span>
        ${sp ? `<span class="px-cell-fx">${esc(pxEffectLabel(sp))}</span>` : isTaken ? '<span class="px-cell-fx">内容已取走</span>' : ''}
      </button>`;
    }).join('');

    let summaryHtml;
    if (route.found) {
      const collected = (route.actions || []).reduce((n, a) => n + (a.collected ? a.collected.length : 0), 0);
      summaryHtml = `<div class="px-summary">
        <div class="px-metrics"><div><span>总步数</span><b>${route.steps}</b></div><div><span>方片数</span><b>${route.diamonds}</b></div><div><span>内容格</span><b>${collected} / ${route.targets.length}</b></div></div>
        <div class="px-suit-counts">${Object.entries(route.counts).map(([suit, n]) => `<span><b>${suit}</b> ${n}</span>`).join('')}</div>
        ${route.targets.length === 0 ? '<p class="px-note">当前已无内容格，0 步即可完成。</p>' : ''}
      </div>`;
    } else {
      summaryHtml = `<div class="px-error"><b>${esc(route.reason || '未找到可行路线')}</b><small>可以换一个州，或重置已取内容后再试。</small></div>`;
    }

    const stepsHtml = route.found && route.actions.length
      ? `<ol class="px-steps">${route.actions.map((a, i) => `<li><span class="px-step-no">${pad2(i + 1)}</span><span class="px-step-suit">${a.suit}</span><span class="px-step-move">${a.suitName} · ${a.moveName}</span><span class="px-step-path">${a.path.map((c) => esc(String(c))).join(' → ')}</span></li>`).join('')}</ol>`
      : `<p class="px-empty">${route.found ? '当前无需出牌移动。' : '先解决上面的路线提示，或重置地图。'}</p>`;

    const entries = map.rewards.filter((r) => r.cellId >= 1 && r.cellId <= 25).map((r) => ({ cell: r.cellId, info: rewardById.get(r.rewardId), order: orderMap.get(r.cellId) || 0 })).filter((x) => x.order > 0).sort((a, b) => a.order - b.order);
    const skillsHtml = entries.length
      ? `<div class="px-skill-grid">${entries.map((e) => `<article class="px-skill-card"><span class="px-skill-order">${e.order}</span><div><h4>${esc(e.info?.name || '城市技能')}<small>第 ${e.cell} 格</small></h4><p>${esc(e.info?.desc || '暂无描述')}</p></div></article>`).join('')}</div>`
      : `<p class="px-empty">当前路线没有已收集的城市技能。点击内容格会把那格从地图内容中取走；点“重置地图”恢复。</p>`;
    const finalLink = map.rewards.find((r) => r.cellId === 26);
    const finalReward = finalLink ? rewardById.get(finalLink.rewardId) : null;

    return `<section class="tool-section px-tool" id="peixiuTool" aria-labelledby="pxTitle">
      <div class="section-head"><span class="kicker">PEIXIU MAP · OFFLINE SOLVER</span><h2 id="pxTitle">裴秀 · 十六州路线规划器</h2><p>选择一幅州图、调整起点或取走已收集的内容格，应用会在本机重算“遍历所有内容格”的最短出牌路线。规则来自官方地图配置；不需要连接任何网站。</p></div>
      ${renderPeixiuRhyme()}
      <div class="px-state-picker" role="group" aria-label="选择州">${stateButtons}</div>
      <div class="px-layout">
        <div class="px-board-wrap">
          <div class="px-board-head"><div><b>${esc(map.name)}</b><span>当前起点：第 ${map.start} 格 · 剩余内容格 ${map.specialCells.length} 个</span></div><button type="button" class="btn btn-outline btn-small" data-action="peixiu-reset">${icon('rotate', 14)} 重置地图</button></div>
          <div class="px-board" role="group" aria-label="${esc(map.name)}地图，5×5 格">${boardCells}</div>
          <div class="px-legend"><span><i class="px-legend-start">起</i>起点</span><span><i class="px-legend-order">1</i>收集顺序</span><span><i class="px-legend-fx">抽牌 1</i>特殊格</span><span>暗格不可行走；亮格可点击设为起点</span></div>
          <p class="px-hint">点击亮起的格子可以更改起点；如果该格是内容格（特殊格），会同时取走它的效果与城市技能并重算路线。重置后恢复初始状态。</p>
        </div>
        <aside class="px-result">
          <div class="px-result-head"><span class="kicker">OPTIMAL ROUTE</span><h3>最优路线</h3></div>
          ${summaryHtml}
          <h4 class="px-subtitle">出牌步骤</h4>
          ${stepsHtml}
          <div class="px-route-legend"><span>♥ 向左</span><span>♦ 向上（计方片数）</span><span>♠ 向右</span><span>♣ 向下</span></div>
        </aside>
      </div>
      ${renderPeixiuGeography(map.cellID)}
      <div class="px-city-results"><div class="px-result-head"><span class="kicker">CITY SKILLS IN ROUTE ORDER</span><h3>按路线顺序获得的城市技能</h3></div>${skillsHtml}${finalReward ? `<p class="px-final-reward">${icon('spark', 15)} 整幅地图完成奖励：<b>${esc(finalReward.name)}</b> · ${esc(finalReward.desc)}</p>` : ''}</div>
      <p class="px-credit">地图与城市技能：官方 <code>cha_spellextend.sgs</code> / <code>PXcell</code> · <code>PXreward</code>（${esc(px.meta.updatedAt)} 快照）。玩法呈现参考社区工具 <a href="https://peixiu.hmty.top/" target="_blank" rel="noopener noreferrer">peixiu.hmty.top ${icon('arrowUpRight', 12)}</a>；路线求解为本应用独立实现的离线代码。仅供个人学习。</p>
    </section>`;
  }

  function filteredMechanics() {
    const term = state.glossarySearch.trim().toLowerCase();
    return mechanics.filter((m) => !term || fuzzyTextMatch(m.name + ' ' + m.explain, term) || pinyinTargetMatch([m.name], term));
  }
  function renderGlossaryList() {
    const list = filteredMechanics();
    if (!list.length) return '<p class="px-empty">没有找到匹配的机制关键词。试试“拼点”“入魔”或清空搜索。</p>';
    return `<div class="glossary-grid">${list.map((m) => `<article class="glossary-card"><h3>${esc(m.name)}</h3><p>${esc(m.explain)}</p></article>`).join('')}</div>`;
  }
  function renderNumberGroups() {
    const rules = DATA.rules;
    if (!rules) return '';
    return `<div class="num-groups">${rules.values.map((group) => `<section class="num-group"><div class="num-group-head"><span class="num-group-icon">${icon(group.icon, 20)}</span><h4>${esc(group.group)}</h4></div><div class="num-items">${group.items.map((item) => `<article class="num-item ${item.wide ? 'is-wide' : ''}"><span class="num-item-label">${esc(item.label)}</span><b class="num-item-value">${esc(item.value)}</b><p>${esc(item.note)}</p></article>`).join('')}</div></section>`).join('')}</div>`;
  }
  function renderWeaponRangeTable() {
    const weapons = cards.filter((c) => c.group === 'weapon').sort((a, b) => a.range - b.range || a.name.localeCompare(b.name, 'zh-Hans-CN'));
    const byRange = new Map();
    weapons.forEach((w) => { if (!byRange.has(w.range)) byRange.set(w.range, []); byRange.get(w.range).push(w.name); });
    const rows = [...byRange.entries()].sort((a, b) => a[0] - b[0]).map(([range, names]) => `<tr><td><b>${range}</b></td><td>${names.map(esc).join('、')}</td></tr>`).join('');
    return `<div class="weapon-table-wrap"><table class="weapon-table"><thead><tr><th>攻击范围</th><th>本版军争牌堆中的武器</th></tr></thead><tbody>${rows}</tbody></table></div><p class="num-table-note">未装备武器时基础攻击范围 1；武器的攻击范围打印在武器牌面上。进攻坐骑令你到他人的距离 −1，防御坐骑令他人到你的距离 +1；不是同一概念。</p>`;
  }
  function statBar(label, count, total, suffix = '位') {
    const pct = total ? Math.round(count / total * 100) : 0;
    return `<div class="gstat-bar"><span>${esc(label)}</span><div class="gstat-track"><i style="width:${pct}%"></i></div><b>${count}<small>${suffix}</small></b></div>`;
  }
  function renderGeneralStatsPanel() {
    const total = GENERALS.length || 1;
    const hpCounts = new Map(); const skillCounts = new Map(); const genderCounts = new Map(); const roleCounts = new Map();
    let sumHp = 0, sumSkills = 0, withSkins = 0, roleCoverage = 0;
    GENERALS.forEach((g) => {
      hpCounts.set(g.hp, (hpCounts.get(g.hp) || 0) + 1); skillCounts.set(g.skills.length, (skillCounts.get(g.skills.length) || 0) + 1);
      genderCounts.set(g.gender, (genderCounts.get(g.gender) || 0) + 1); sumHp += g.hp; sumSkills += g.skills.length;
      if (g.skins.length) withSkins += 1;
      if ((g.roles || []).length) roleCoverage += 1;
      (g.roles || []).forEach((r) => roleCounts.set(r, (roleCounts.get(r) || 0) + 1));
    });
    const hpBars = [...hpCounts.entries()].sort((a, b) => a[0] - b[0]).map(([hp, n]) => statBar(`${hp} 点体力`, n, total)).join('');
    const skillBars = [...skillCounts.entries()].sort((a, b) => a[0] - b[0]).map(([k, n]) => statBar(`${k} 个技能`, n, total)).join('');
    const roleLine = [...roleCounts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'zh-Hans-CN')).slice(0, 12).map(([r, n]) => `<span><b>${esc(r)}</b>${n}</span>`).join('');
    const genderLine = [...genderCounts.entries()].sort((a, b) => b[1] - a[1]).map(([k, n]) => `<span><b>${esc(k)}</b>${n}</span>`).join('');
    return `<div class="gstat-top"><div><span>当前武将库</span><b>${GENERALS.length}</b><small>${GENERALS.length > BUILTIN_GENERALS.length ? `内置 ${BUILTIN_GENERALS.length} + 自建 ${GENERALS.length - BUILTIN_GENERALS.length}` : `内置 ${BUILTIN_GENERALS.length} 位`}</small></div><div><span>平均体力</span><b>${(sumHp / total).toFixed(2)}</b><small>体力上限</small></div><div><span>平均技能数</span><b>${(sumSkills / total).toFixed(2)}</b><small>个 / 将</small></div><div><span>有额外皮肤</span><b>${withSkins}</b><small>/ ${GENERALS.length} 位</small></div></div>
      <div class="gstat-panels"><div class="gstat-panel"><h5>体力上限分布</h5>${hpBars}</div><div class="gstat-panel"><h5>技能数量分布</h5>${skillBars}</div></div>
      <div class="gstat-lines"><div><span>性别</span>${genderLine}</div><div><span>经典定位</span>${roleLine}<small>一人可多定位；仅统计有 BWIKI 定位的 ${roleCoverage} 位</small></div></div>`;
  }
  function renderConceptList() {
    const src = DATA.concepts;
    if (!src) return '';
    const term = state.conceptSearch.trim().toLowerCase();
    const group = state.conceptGroup;
    const list = src.concepts.filter((c) => (group === 'all' || c.group === group) && (!term || fuzzyTextMatch(c.name + ' ' + c.explain + ' ' + c.group, term) || pinyinTargetMatch([c.name], term)));
    if (!list.length) return '<p class="px-empty">没有找到匹配的概念。试试“锁定技”“拼点”“转换技”，或清空搜索。</p>';
    return `<div class="concept-grid">${list.map((c) => `<article class="concept-card"><div class="concept-card-head"><h4>${esc(c.name)}</h4><span class="concept-group-tag">${esc(c.group)}</span></div><p>${esc(c.explain)}</p><a class="concept-src" href="${esc(c.url)}" target="_blank" rel="noopener noreferrer">${esc(c.source)} ${icon('arrowUpRight', 12)}</a></article>`).join('')}</div>`;
  }
  function renderKnowledgeSection() {
    const src = DATA.concepts;
    if (!DATA.rules || !src) return '';
    const groups = ['all', ...src.groups];
    const groupChips = groups.map((group) => {
      const count = group === 'all' ? src.concepts.length : src.concepts.filter((c) => c.group === group).length;
      return `<button type="button" class="chip ${state.conceptGroup === group ? 'is-active' : ''}" data-action="set-concept-group" data-value="${esc(group)}" aria-pressed="${state.conceptGroup === group}">${group === 'all' ? '全部' : esc(group)}<span class="chip-count">${count}</span></button>`;
    }).join('');
    return `<section class="tool-section knowledge-section" id="knowledge" aria-labelledby="knowledgeTitle">
      <div class="section-head"><span class="kicker">RULES &amp; NUMBERS · OFFLINE ENCYCLOPEDIA</span><h2 id="knowledgeTitle">武将机制与数值百科</h2><p>把散落在牌面、技能描述与规则里的“数值”和“术语”做成随时能查的离线速查：核心数值、武器范围、当前武将库的数值分布，以及 BWIKI 社区整理的技能标签、定位与结算概念 49 条。</p></div>
      <div class="knowledge-block"><div class="knowledge-subhead"><span class="num-group-icon">${icon('stats', 20)}</span><div><h3>核心数值速查</h3><p>通用基础规则的数字与界限；具体技能 / 模式可改写。</p></div></div>${renderNumberGroups()}</div>
      <div class="knowledge-block"><div class="knowledge-subhead"><span class="num-group-icon">${icon('cards', 20)}</span><div><h3>武器攻击范围速查</h3><p>直接取自本应用军争牌堆的 12 种武器牌。</p></div></div>${renderWeaponRangeTable()}</div>
      <div class="knowledge-block"><div class="knowledge-subhead"><span class="num-group-icon">${icon('generals', 20)}</span><div><h3>当前武将库 · 基础数值分布 <small>随自建导入实时更新</small></h3><p>不只看个别武将：从 ${GENERALS.length} 位武将的体力、技能数与定位分布，感受这个武将库的结构。</p></div></div><div class="gstat-wrap">${renderGeneralStatsPanel()}</div></div>
      <div class="knowledge-block concept-block" id="concepts"><div class="section-head-row"><div class="knowledge-subhead"><span class="num-group-icon">${icon('book', 20)}</span><div><h3>机制与定位概念 <small>${src.concepts.length} 条 · BWIKI 社区整理</small></h3><p>技能标签、定位词与操作 / 国战术语。与上方 31 条官方 <code>spellnotes</code> 互为补充；属于社区整理，不是官方规则手册。点击条目下的原页链接可联网对照。</p></div></div><div class="search-box concept-search-box">${icon('search', 17)}<input id="conceptSearch" type="search" value="${esc(state.conceptSearch)}" placeholder="搜概念，例如：限定技、拼点…" autocomplete="off" aria-label="搜索机制与定位概念"></div></div>
        <div class="chip-set concept-groups" role="group" aria-label="按概念分组筛选">${groupChips}</div>
        <div id="conceptList">${renderConceptList()}</div>
      </div>
    </section>`;
  }
  function renderModePanel(mode) {
    const rules = DATA.rules;
    if (!rules || !mode) return '';
    const byId = new Map(rules.sources.map((s) => [s.id, s]));
    const cites = (mode.sourceIds || []).map((id) => {
      const s = byId.get(id); if (!s) return '';
      return s.url ? `<a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.label)} ${icon('arrowUpRight', 12)}</a>` : `<span class="mode-cite-chip">${esc(s.label)}</span>`;
    }).join('');
    return `<article class="mode-detail mode-${esc(mode.id)}">
      <div class="mode-detail-head"><span class="mode-detail-icon">${icon(mode.icon, 28)}</span><div class="mode-detail-title"><span class="mode-badge-text">${esc(mode.badge)}</span><h3>${esc(mode.name)}</h3><small>${esc(mode.subtitle)}</small></div></div>
      <p class="mode-intro">${esc(mode.intro)}</p>
      <ul class="mode-rule-list">${mode.rules.map((line) => `<li>${icon('check', 13, 2.2)}<span>${esc(line)}</span></li>`).join('')}</ul>
      <div class="mode-cite"><span>依据</span>${cites}${mode.id === 'danqi' || mode.id === 'doudizhu' ? '<em>规则随活动 / 赛季更新，以游戏内当前说明为准</em>' : ''}</div>
    </article>`;
  }
  function renderModesSection() {
    const rules = DATA.rules;
    if (!rules) return '';
    const active = rules.modes.find((m) => m.id === state.modeTab) || rules.modes[0];
    const tabs = rules.modes.map((m) => `<button type="button" class="mode-tab-btn ${m.id === active.id ? 'is-active' : ''}" data-action="set-mode-tab" data-mode="${m.id}" role="tab" aria-selected="${m.id === active.id}">${icon(m.icon, 17)}<span><b>${esc(m.name)}</b><small>${esc(m.subtitle)}</small></span></button>`).join('');
    const sources = rules.sources.map((s) => `<li><b>${esc(s.label)}</b>${s.url ? ` <a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">打开 ${icon('arrowUpRight', 12)}</a>` : ''}<span>${esc(s.note)}</span></li>`).join('');
    return `<section class="tool-section modes-section" id="modes" aria-labelledby="modesTitle">
      <div class="section-head"><span class="kicker">GAME MODES · RULE CHEATSHEET</span><h2 id="modesTitle">游戏模式规则速查 <small>${rules.modes.length} 种</small></h2><p>从官方模式介绍与官方公告 / 社区攻略整理：人数、阵营、胜负、关键数值和容易记错的版本调整。先选模式，再看要点；最后仍以游戏内当前规则和当季将池 / 活动页为准。</p></div>
      <div class="mode-tabs" role="tablist" aria-label="选择游戏模式">${tabs}</div>
      <div id="modePanel">${renderModePanel(active)}</div>
      <details class="mode-source-index"><summary>规则出处、公告日期与核对（${esc(rules.meta.updatedAt)}）· 带 ↗ 的链接需要联网</summary><ul>${sources}</ul></details>
      <p class="mode-note">${icon('info', 14)}<span>数值与规则为帮助记忆的摘要，不是完整结算手册；将池、技能改动、赛季细则、活动玩法会更新，请以游戏内当前说明与官方公告为准。斗地主“共苦”已于 2025-09-22 删除，本页采用的是现行“队友阵亡自动摸 1 张牌”。</span></p>
    </section>`;
  }

  // ───────────────────────────── 三国百科全书 · 文史卷 ─────────────────────────────

  let encyclopediaIdiomOffset = 0;
  function currentCultureIdiom() {
    const idioms = (DATA.culture && DATA.culture.idioms) || [];
    if (!idioms.length) return null;
    return idioms[((dayNumber() + encyclopediaIdiomOffset) % idioms.length + idioms.length) % idioms.length];
  }
  function cultureGeneralByName(name) {
    const direct = GENERALS.find((g) => g.name === name);
    if (direct) return direct;
    return name === '司马懿' ? GENERALS.find((g) => g.name === '晋司马懿') : null;
  }
  function cultureBaseName(name) {
    return String(name || '').replace(/^(?:SP|界|谋|神|族|魔|闪|晋|将)/, '');
  }
  function cultureFigureGroups() {
    const groups = new Map();
    for (const g of generals) {
      const base = cultureBaseName(g.name);
      let group = groups.get(base);
      if (!group) {
        group = { name: base, members: [], bio: '', honor: '', search: '' };
        groups.set(base, group);
      }
      group.members.push(g);
      const bio = (g.bio || '').trim();
      if (bio.length > group.bio.length) group.bio = bio;
      if (!group.honor && g.honor) group.honor = g.honor;
      if (g.name === base && g.honor) group.honor = g.honor;
    }
    for (const group of groups.values()) {
      group.search = [group.name, group.honor, ...group.members.map((m) => m.name), ...group.members.map((m) => m.honor || ''), group.bio].join(' ').toLowerCase();
    }
    return [...groups.values()];
  }
  function cultureLabelTone(label) {
    if (/半实|半虚|有核|有影|俗语|文学加工|归因复杂|文学化/.test(label)) return 'is-mixed';
    if (/史传有据|史传有载|史载有据|史载其事|裴注/.test(label)) return 'is-historical';
    if (/演义|虚构|传说|小说家言/.test(label)) return 'is-literary';
    return 'is-mixed';
  }
  function culturePeopleLinks(names) {
    return (names || []).map((name) => {
      const g = cultureGeneralByName(name);
      return g ? `<a class="culture-person-link" href="#/general/${g.id}">${esc(name)}</a>` : `<span>${esc(name)}</span>`;
    }).join('、');
  }
  function cultureSourceLinks(ids) {
    const byId = new Map(((DATA.culture && DATA.culture.sources) || []).map((s) => [s.id, s]));
    return (ids || []).map((id) => {
      const s = byId.get(id);
      if (!s) return '';
      return `<a class="culture-source-chip" href="${esc(s.url)}" target="_blank" rel="noopener noreferrer" title="${esc(s.note)}">${esc(s.title)}</a>`;
    }).join('');
  }
  function renderCultureMeta(people, sourceIds) {
    const parts = [];
    if (people && people.length) parts.push(`<span class="culture-people"><i>人物</i>${culturePeopleLinks(people)}</span>`);
    if (sourceIds && sourceIds.length) parts.push(`<span class="culture-sources"><i>出处</i>${cultureSourceLinks(sourceIds)}</span>`);
    return parts.length ? `<div class="culture-meta">${parts.join('')}</div>` : '';
  }
  function renderHomeCulturePromo() {
    const c = DATA.culture;
    const d = currentCultureIdiom();
    if (!c || !d) return '';
    return `<section class="home-culture-promo" id="homeCulture" aria-labelledby="homeCultureTitle">
      <div class="hcp-copy">
        <span class="kicker">ENCYCLOPEDIA · 文史百科</span>
        <h2 id="homeCultureTitle">从牌桌，走进三国。</h2>
        <p>除了怎么玩，也读一点“为什么”。${c.timeline.length} 个历史节点、${c.themes.length} 篇深度专题、${c.idioms.length} 个典故与演义辨析、覆盖 ${generals.length} 位武将的全量人物志与 ${c.modernWorks ? c.modernWorks.length : 0} 项当代三国重述：分清陈寿的史笔与罗贯中的小说笔法。</p>
      </div>
      <a class="hcp-today" href="#/encyclopedia">
        <small>今日文史卡 · ${esc(d.label)}</small>
        <b>${esc(d.term)}<i>${esc(d.pinyin || '')}</i></b>
        <span>${esc(d.story)}</span>
      </a>
      <div class="hcp-actions">
        <a class="btn btn-primary" href="#/encyclopedia">翻文史百科 ${icon('arrowRight', 16)}</a>
        <button type="button" class="btn btn-outline" data-action="next-culture-idiom">换一则 ${icon('rotate', 14)}</button>
      </div>
    </section>`;
  }
  function renderEncyclopediaPage() {
    const c = DATA.culture;
    if (!c) return `<div class="page container"><p class="px-empty">文史百科数据未加载。</p></div>`;
    const daily = currentCultureIdiom();
    const figureGroups = cultureFigureGroups();
    const detailedBases = new Set(c.profiles.map((p) => p.historicalName || p.name));
    const simpleGroups = figureGroups.filter((g) => !detailedBases.has(g.name));
    const coveredCount = figureGroups.reduce((n, g) => n + g.members.length, 0);
    const simpleCoveredCount = simpleGroups.reduce((n, g) => n + g.members.length, 0);
    const bySource = new Map(c.sources.map((s) => [s.id, s]));
    const shared = new Map();
    const mechCount = new Map();
    let longest = null;
    const hpCount = new Map();
    for (const g of generals) {
      hpCount.set(g.hp, (hpCount.get(g.hp) || 0) + 1);
      for (const s of g.skills) {
        shared.set(s.name, (shared.get(s.name) || 0) + 1);
        if (!longest || s.rule.length > longest.s.rule.length) longest = { g, s };
        for (const m of s.mechanics || []) mechCount.set(m, (mechCount.get(m) || 0) + 1);
      }
    }
    const topShared = [...shared.entries()].filter(([name, n]) => n > 1).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'zh-Hans-CN')).slice(0, 5);
    const topMech = [...mechCount.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
    const hpTop = [...hpCount.entries()].sort((a, b) => b[1] - a[1]).slice(0, 2);
    const tocItems = [
      { id: 'encyclopediaDaily', label: '今日文史卡', keywords: '每日 文史卡 换一换 翻牌' },
      { id: 'encyclopediaTimeline', label: '时间轴', keywords: '历史 年代 184 280 黄巾 官渡 赤壁 五丈原 归晋' },
      { id: 'encyclopediaThemes', label: '深度专题', keywords: '专题 导读 史书 演义 制度 地理 女性 名 字' },
      { id: 'encyclopediaIdioms', label: '典故辨析', keywords: '史记 史料 演义 文学 虚实 成语 典故' },
      { id: 'encyclopediaInstitutions', label: '制度称谓', keywords: '州牧 刺史 丞相 九品 屯田 假节 都督 谥号' },
      { id: 'encyclopediaPeople', label: '文史人物', keywords: '人物志 全量 武将 小传 深度名片 游戏之外' },
      { id: 'encyclopediaAuthors', label: '史家作者', keywords: '陈寿 裴松之 罗贯中 范晔 司马光 作者 史家' },
      { id: 'encyclopediaGame', label: '游戏百科', keywords: '游戏 数据 同名技能 机制 热词 最长技能 体力' },
      { id: 'encyclopediaSources', label: '史料书架', keywords: '出处 史书 书籍 原典 三国志 后汉书 资治通鉴 演义 世说新语 晋书' },
      { id: 'encyclopediaModern', label: '当代重述', keywords: '小说 影视 漫画 游戏 现代 IP 马伯庸 风起陇西' }
    ];
    const searchRecords = [];
    const addSearch = (type, title, detail, target, extra = '') => {
      searchRecords.push({ type, title, detail, target, hay: [type, title, detail, extra].join(' ').toLowerCase() });
    };
    for (const it of tocItems) addSearch('栏目', it.label, it.keywords || '', it.id, it.keywords || '');
    for (const e of c.timeline) addSearch('历史节点', `${e.year} ${e.title}`, `${e.summary} ${e.lesson || ''}`, `timeline-${e.year}`, (e.figures || []).join(' '));
    for (const e of c.themes) addSearch('深度专题', e.title, `${e.kicker} · ${e.lead}`, `theme-${e.id}`, `${(e.body || []).join(' ')} ${(e.related || []).join(' ')}`);
    for (const e of c.idioms) addSearch('典故辨析', e.term, `${e.label} · ${e.story}`, `idiom-${e.id}`, `${e.pinyin || ''} ${e.history} ${e.novel} ${(e.people || []).join(' ')}`);
    c.institutions.forEach((e, i) => addSearch('制度称谓', e.term, `${e.kicker} · ${e.text}`, `institution-${i}`));
    c.authors.forEach((e, i) => addSearch('史家作者', e.name, `${e.era} · ${e.role} · ${e.note}`, `culture-author-${i}`, `${e.life || ''}`));
    c.profiles.forEach((e, i) => addSearch('深度人物', e.historicalName || e.name, `${e.identity} · ${e.history}`, `culture-profile-${i}`, `${e.courtesy || ''} ${e.life} ${e.origin || ''} ${e.literature}`));
    c.modernWorks.forEach((e) => addSearch('当代重述', e.title, `${e.creator} · ${e.year} · ${e.kind} · ${e.summary}`, `culture-modern-${e.id}`, e.note));
    simpleGroups.forEach((g, i) => addSearch('全量人物', g.name, g.bio, `culture-figure-${i}`, g.members.map((m) => m.name).join(' ')));
    encyclopediaSearchRecords = searchRecords;
    return `<div class="page container encyclopedia-page">
      <section class="page-head encyclopedia-head">
        <div>
          <span class="kicker">THREE KINGDOMS ENCYCLOPEDIA · 从牌桌到史册</span>
          <h1>三国百科全书</h1>
          <p>一边把牌、技能、模式读明白，一边分清<strong>史书里的三国</strong>与<strong>小说里的三国</strong>。这里不是游戏攻略的另一个名字：时间线帮你建立年代感，典故辨析带你看《三国志》与《演义》怎么“移花接木”，制度词条解释人物行为背后的规则，最后再回到游戏里看设计师怎样取材。</p>
        </div>
        <div class="page-head-aside"><div class="page-stamp"><b>${c.timeline.length}</b><span>个历史节点</span></div></div>
      </section>

      ${renderFloatingToc(tocItems, '文史百科目录')}
      <section class="page-search culture-search" id="cultureSearchPanel" aria-label="文史百科检索">
        <div class="page-search-row">${icon('search', 19)}<input id="cultureSearch" type="search" value="${esc(state.cultureSearch)}" placeholder="搜典故、人物、事件、书名… 如：草船借箭 / 马伯庸 / 诸葛亮 / 官渡" autocomplete="off" aria-label="跨栏目检索文史百科"><button type="button" id="cultureSearchClear" class="search-clear" data-action="clear-culture-search" aria-label="清空文史搜索" ${state.cultureSearch ? '' : 'hidden'}>${icon('close', 14)}</button></div>
        <p class="page-search-hint">跨栏目搜索：历史节点 · 9 篇专题 · ${c.idioms.length} 则典故 · 制度 · 深度人物 · 全量人物志 · 史家作者 · 当代重述。点结果会自动打开折叠卡片并定位。</p>
        <div id="cultureSearchResults" class="page-search-results" role="region" aria-live="polite" hidden></div>
      </section>

      ${daily ? `<section class="culture-daily" id="encyclopediaDaily" aria-labelledby="cultureDailyTitle">
        <div class="culture-daily-top"><span class="kicker">DAILY CULTURE CARD</span><span class="culture-label">${esc(daily.label)}</span></div>
        <h2 id="cultureDailyTitle">${esc(daily.term)}<small>${esc(daily.pinyin || '')}</small></h2>
        <p class="culture-daily-story">${esc(daily.story)}</p>
        <div class="culture-compare">
          <div><b>史书 / 史料里</b><p>${esc(daily.history)}</p></div>
          <div><b>演义 / 文学里</b><p>${esc(daily.novel)}</p></div>
        </div>
        ${renderCultureMeta(daily.people, daily.sources)}
        <div class="culture-daily-actions"><button type="button" class="quiet-btn" data-action="next-culture-idiom">${icon('rotate', 14)} 换一则</button><span>每天换一张，也可手动翻牌</span></div>
      </section>` : ''}

      <section class="encyclopedia-block" id="encyclopediaTimeline" aria-labelledby="encTimelineTitle">
        <div class="section-head"><span class="kicker">TIMELINE · 184—280</span><h2 id="encTimelineTitle">历史时间轴 <small>${c.timeline.length} 个节点</small></h2><p>从黄巾起义到西晋灭吴。每个节点附一条“为什么重要”和出处；先记大脉络，再回人物本传看细节。</p></div>
        <div class="culture-timeline">${c.timeline.map((e) => `<article class="culture-time-item" id="timeline-${e.year}">
          <div class="ct-year"><b>${esc(e.year)}</b><span>${esc(e.era)}</span></div>
          <div class="ct-body"><h3>${esc(e.title)}</h3><p>${esc(e.summary)}</p>${e.lesson ? `<p class="ct-lesson">${icon('spark', 13)} ${esc(e.lesson)}</p>` : ''}${renderCultureMeta(e.figures, e.sources)}</div>
        </article>`).join('')}</div>
      </section>

      <section class="encyclopedia-block" id="encyclopediaThemes" aria-labelledby="encThemesTitle">
        <div class="section-head"><span class="kicker">DEEP READING · 文史专题</span><h2 id="encThemesTitle">把知识点连成理解 <small>${c.themes.length} 篇</small></h2><p>不是“记住哪一年”，而是理解一批人物与事件为何会那样发生。点开任意专题阅读，出处可点开核对。</p></div>
        <div class="culture-theme-list">${c.themes.map((e, i) => `<details class="culture-theme" id="theme-${e.id}">
          <summary><span class="ct-index">${pad2(i + 1)}</span><span class="ct-title"><small>${esc(e.kicker)}</small><b>${esc(e.title)}</b><em>${esc(e.lead)}</em></span></summary>
          <div class="culture-theme-body">${e.body.map((p) => `<p>${esc(p)}</p>`).join('')}${renderCultureMeta(e.related, e.sources)}</div>
        </details>`).join('')}</div>
      </section>

      <section class="encyclopedia-block" id="encyclopediaIdioms" aria-labelledby="encIdiomsTitle">
        <div class="section-head"><span class="kicker">ALLUSIONS · 典故与演义辨析</span><h2 id="encIdiomsTitle">先别急着把小说当历史 <small>${c.idioms.length} 则</small></h2><p>每一则都把“史书 / 史料里”和“演义 / 文学里”分开写。点开看细节；绿色标签更接近史传，红色标签更多是文学创造或后世传说。</p></div>
        <div class="culture-idiom-list">${c.idioms.map((e) => `<details class="culture-idiom-card" id="idiom-${e.id}">
          <summary><span class="ci-term">${esc(e.term)}<small>${esc(e.pinyin || '')}</small></span><span class="ci-label ${cultureLabelTone(e.label)}">${esc(e.label)}</span></summary>
          <div class="ci-body"><p class="ci-story">${esc(e.story)}</p><div class="culture-compare"><div><b>史书 / 史料里</b><p>${esc(e.history)}</p></div><div><b>演义 / 文学里</b><p>${esc(e.novel)}</p></div></div>${renderCultureMeta(e.people, e.sources)}</div>
        </details>`).join('')}</div>
      </section>

      <section class="encyclopedia-block" id="encyclopediaInstitutions" aria-labelledby="encInstitutionsTitle">
        <div class="section-head"><span class="kicker">INSTITUTIONS · 制度与称谓</span><h2 id="encInstitutionsTitle">读懂官名背后的权力 <small>${c.institutions.length} 条</small></h2><p>“州牧”“假节”“都督”不是称号皮肤：它们关系到谁能管兵、管粮、管地方。游戏里的官职与门阀想象，也能在这里找到历史背景。</p></div>
        <div class="culture-term-grid">${c.institutions.map((e, i) => `<article class="culture-term-card" id="institution-${i}"><span>${esc(e.kicker)}</span><h3>${esc(e.term)}</h3><p>${esc(e.text)}</p>${renderCultureMeta([], e.sources)}</article>`).join('')}</div>
      </section>

      <section class="encyclopedia-block" id="encyclopediaPeople" aria-labelledby="encPeopleTitle">
        <div class="section-head"><span class="kicker">LIVES · 人物文史名片</span><h2 id="encPeopleTitle">游戏之外，他们是谁 <small>${c.profiles.length} 张深度名片 · 覆盖 ${coveredCount} / ${generals.length} 位</small></h2><p>上方是 ${c.profiles.length} 张重点人物的深度文史名片；下方“全量人物志”把同一人物的不同游戏版本合并成组（如曹操、界曹操、神曹操、魔曹操），加上深度名片共覆盖全部 ${generals.length} 位已发布主版本武将。深度名片区分史传与演义；简明小传来自游戏人物设定素材，引用前仍应回原典核对。</p></div>
        <div class="culture-person-grid">${c.profiles.map((e, i) => `<details class="culture-person-card" id="culture-profile-${i}">
          <summary><span><b>${esc(e.historicalName || e.name)}</b>${e.courtesy ? `<small>字 ${esc(e.courtesy)}</small>` : ''}</span><em>${esc(e.life)}</em><span class="cp-identity">${esc(e.identity)}</span></summary>
          <div class="culture-person-body"><p class="cp-meta">${e.origin ? `籍贯 / 出处：${esc(e.origin)}` : ''}</p><p><b>史传里的 TA</b>${esc(e.history)}</p><p><b>演义 / 文学里的 TA</b>${esc(e.literature)}</p>${renderCultureMeta([], e.sources)}</div>
        </details>`).join('')}</div>
        <details class="culture-all-people" id="encyclopediaAllPeople" data-covered="${coveredCount}" data-total="${generals.length}" data-groups="${figureGroups.length}">
          <summary><span class="cap-kicker">FULL REGISTER · 全量人物志</span><b>展开其余 ${simpleGroups.length} 组人物小传</b><em>覆盖 ${simpleCoveredCount} 个游戏版本；与上方深度名片合计 ${coveredCount} / ${generals.length} 位已发布武将。</em></summary>
          <div class="culture-all-people-body">
            <p class="culture-all-note">这里只做“认识人物”的简明入门：同一人物的界、谋、SP、神、族、魔、闪、晋、将等版本合并成一组，小传取组内最完整的游戏人物设定文本。它可能混有史传、演义与游戏再创作，史料边界请以上方历史时间轴、典故辨析与出处书架为准。</p>
            <div class="culture-person-filter"><label for="culturePersonFilter">${icon('search', 15)} 全量人物检索</label><input id="culturePersonFilter" type="search" placeholder="搜人物名 / 游戏版本 / 小传关键词，如：乐进、族王明山、五虎将" autocomplete="off"><span id="culturePersonCount">显示 ${simpleGroups.length} 组 / 共 ${simpleCoveredCount} 个版本</span></div>
            <div class="culture-person-grid" id="cultureAllPeopleGrid">${simpleGroups.map((g, i) => `<details class="culture-person-card culture-person-mini" id="culture-figure-${i}" data-figure-card data-figure-search="${esc(g.search)}">
              <summary><span><b>${esc(g.name)}</b>${g.honor ? `<small>${esc(g.honor)}</small>` : ''}</span><em>${g.members.length > 1 ? `${g.members.length} 个版本` : ''}</em><span class="cp-identity">${esc(g.members.map((m) => m.name).join(' / '))}</span></summary>
              <div class="culture-person-body"><p class="cp-meta">游戏内版本：${esc(g.members.map((m) => m.name).join(' / '))}</p><p>${esc(g.bio || '暂未收录该人物的小传。')}</p><p class="cp-meta">人物小传取自游戏人物设定素材（可能合并史传、演义与游戏叙事）。</p></div>
            </details>`).join('')}</div>
          </div>
        </details>
      </section>

      <section class="encyclopedia-block" id="encyclopediaAuthors" aria-labelledby="encAuthorsTitle">
        <div class="section-head"><span class="kicker">WRITERS & HISTORIANS</span><h2 id="encAuthorsTitle">写下三国的人 <small>${c.authors.length} 位</small></h2><p>《三国志》《三国演义》不是从天上掉下来的：史家、注家、小说家与评点家一层层塑造了我们今天看到的三国。</p></div>
        <div class="culture-author-grid">${c.authors.map((e, i) => `<article class="culture-author-card" id="culture-author-${i}"><span class="ca-era">${esc(e.era)} · ${esc(e.life || '')}</span><h3>${esc(e.name)}</h3><p class="ca-role">${esc(e.role)}</p><p>${esc(e.note)}</p>${renderCultureMeta([], e.sources)}</article>`).join('')}</div>
      </section>

      <section class="encyclopedia-block" id="encyclopediaGame" aria-labelledby="encGameTitle">
        <div class="section-head"><span class="kicker">GAME LITERACY · 游戏百科</span><h2 id="encGameTitle">把游戏本身也当作一门学问</h2><p>从“这张牌是什么”到“这个技能为什么这样写”。下面是由当前全量内置数据实时算出的观察，帮你把规则、概率、设计语言串起来。</p></div>
        <div class="culture-game-grid">
          <article class="culture-game-card"><span class="kicker">01 · 牌堆结构</span><h3>160 张牌，43 种牌名</h3><p>基本牌 85 张、锦囊 50 张、装备 25 张。四花色各 40 张，13 个点数各有分布；认牌阵，就是给记牌建立空间坐标。</p><a class="text-link" href="#/cards">打开牌堆图谱 ${icon('arrowRight', 13)}</a></article>
          <article class="culture-game-card"><span class="kicker">02 · 技能语言</span><h3>1246 条技能，${shared.size} 个名字</h3><p>同名技能是设计的复用：${topShared.map(([n, c]) => `${esc(n)} <b>×${c}</b>`).join(' · ')}。遇到“同名不同版本”时，先看原文适用对象，自测也会跳过有歧义的题。</p></article>
          <article class="culture-game-card"><span class="kicker">03 · 机制热词</span><h3>31 条机制词典</h3><p>${topMech.map(([n, c]) => `${esc(n)} <b>${c}</b>`).join(' · ')}。这些词不是装饰：读懂机制，才能把技能原文化成自己的出牌顺序。</p><a class="text-link" href="#/tools" data-scroll-target="glossary">查机制词典 ${icon('arrowRight', 13)}</a></article>
          <article class="culture-game-card"><span class="kicker">04 · 数据之最</span><h3>最长的一条技能原文</h3><p><b>${esc(longest.g.name)} · ${esc(longest.s.name)}</b>：${longest.s.rule.length} 字。${hpTop.map(([h, c]) => `${h} 体力 ${c} 位`).join('，')}。读长文时先圈“时机 / 代价 / 目标”，再背结论。</p><button type="button" class="text-link culture-link-btn" data-action="search-skill-from-encyclopedia" data-value="${esc(longest.s.name)}">到武将档案搜这条技能 ${icon('arrowRight', 13)}</button></article>
        </div>
        <p class="culture-game-note">${icon('info', 14)} 以上数字来自当前内置全量库（不含自建武将）。游戏知识不只在“背技能”：把牌堆概率、技能类型、机制与模式规则连起来，才算真正读懂。</p>
      </section>

      <section class="encyclopedia-block" id="encyclopediaSources" aria-labelledby="encSourcesTitle">
        <div class="section-head"><span class="kicker">SOURCES · 史料书架</span><h2 id="encSourcesTitle">把出处摊开：读史与读小说</h2><p>前 7 种是《三国志》等原典与史料，下面另设“当代重述 / 跨媒介”书架：小说、影视、漫画、游戏和通俗历史都在不断重写三国，但它们是再创作，不是史实依据。遇到争议年代、人物细节或史料异说时，回到原书和裴注核对；游戏内数据请以游戏当前版本为准。</p></div>
        <div class="culture-source-grid">${c.sources.map((s) => `<article class="culture-book-card"><span class="cb-kind">${esc(s.kind)} · ${esc(s.era)}</span><h3>${esc(s.title)}</h3><p class="cb-author">${esc(s.author)}</p><p>${esc(s.note)}</p><a class="text-link" href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">公开文本 / 参读 ${icon('arrowUpRight', 12)}</a></article>`).join('')}</div>
        <p class="culture-reader-note"><b>怎么读：</b>先读《三国志》本传与裴注，再读《资治通鉴》确定时间线，最后把《三国演义》当文学经典来欣赏其叙事与人物塑造。遇到“史书没写、演义有”的精彩桥段，先问：它是文学创作、后世传说，还是确有史料来源？</p>
        <div class="culture-modern" id="encyclopediaModern" aria-labelledby="encModernTitle">
          <div class="culture-modern-head"><span class="kicker">MODERN AFTERLIVES · 当代重述 / 跨媒介</span><h3 id="encModernTitle">除了原典与古典小说，三国还在被不断重写</h3><p>${esc(c.modernNote || '')}</p></div>
          <div class="culture-modern-grid">${c.modernWorks.map((w) => `<article class="culture-modern-card" id="culture-modern-${w.id}">
            <span class="cm-kind">${esc(w.kind)}</span>
            <h4>${esc(w.title)}</h4>
            <p class="cm-credit">${esc(w.creator)} <small>${esc(w.year)}</small></p>
            <p class="cm-summary">${esc(w.summary)}</p>
            <p class="cm-note">${icon('info', 13)} ${esc(w.note)}</p>
          </article>`).join('')}</div>
          <p class="culture-modern-foot">${icon('book', 14)} 这些书名只为打开“当代如何想象三国”的入口，不参与上方的史实论证。阅读时不妨继续追问：哪些来自《三国志》，哪些来自《演义》或民间，哪些是作者 / 游戏设计师的新发明？</p>
        </div>
      </section>
    </div>`;
  }
  function renderHeritageNotes(g) {
    const c = DATA.culture;
    if (!c) return '';
    const baseName = cultureBaseName(g.name);
    const profile = (c.profiles || []).find((p) => p.name === g.name || p.historicalName === g.name || p.name === baseName || p.historicalName === baseName);
    const aliases = [...new Set([g.name, baseName, profile && profile.name, profile && profile.historicalName].filter(Boolean))];
    const idioms = (c.idioms || []).filter((i) => (i.people || []).some((n) => aliases.includes(n)));
    const timeline = (c.timeline || []).filter((e) => (e.figures || []).some((n) => aliases.includes(n)));
    const themes = (c.themes || []).filter((e) => (e.related || []).some((n) => aliases.includes(n)));
    if (!profile && !idioms.length && !timeline.length && !themes.length) return '';
    const displayName = (profile && (profile.historicalName || profile.name)) || g.name;
    return `<section class="heritage-notes" id="heritageNotes" aria-labelledby="heritageNotesTitle">
      <div class="section-head"><span class="kicker">HISTORY & LITERATURE · 文史坐标</span><h2 id="heritageNotesTitle">文史里的${esc(displayName)}</h2><p>游戏之外，再看一眼史传里的生平与《三国演义》的文学笔法。这里有明确出处，也可以顺着链接进入文史百科继续读。</p></div>
      ${profile ? `<div class="heritage-profile">
        <div class="heritage-facts">
          ${profile.courtesy ? `<span><small>字</small><b>${esc(profile.courtesy)}</b></span>` : ''}
          <span><small>生卒 / 时代</small><b>${esc(profile.life)}</b></span>
          ${profile.origin ? `<span><small>籍贯 / 出处</small><b>${esc(profile.origin)}</b></span>` : ''}
          <span><small>文史身份</small><b>${esc(profile.identity)}</b></span>
        </div>
        <div class="heritage-columns">
          <div><h3>史传里的 TA</h3><p>${esc(profile.history)}</p></div>
          <div><h3>演义 / 文学里的 TA</h3><p>${esc(profile.literature)}</p></div>
        </div>
        ${renderCultureMeta([], profile.sources)}
      </div>` : ''}
      ${(idioms.length || timeline.length || themes.length) ? `<div class="heritage-related">
        ${idioms.length ? `<div class="heritage-list-block"><h3>相关典故与辨析</h3><ul>${idioms.map((i) => `<li><b>${esc(i.term)}</b><span class="ci-label">${esc(i.label)}</span><span>${esc(i.history)}</span></li>`).join('')}</ul></div>` : ''}
        ${timeline.length ? `<div class="heritage-list-block"><h3>生平与时代节点</h3><ul>${timeline.map((e) => `<li><b>${esc(e.year)} · ${esc(e.title)}</b><span>${esc(e.summary)}</span></li>`).join('')}</ul></div>` : ''}
        ${themes.length ? `<div class="heritage-list-block"><h3>延伸专题</h3><ul>${themes.map((e) => `<li><b>${esc(e.title)}</b><span>${esc(e.lead)}</span></li>`).join('')}</ul></div>` : ''}
      </div>` : ''}
      <p class="heritage-foot"><a class="text-link" href="#/encyclopedia">打开三国文史百科：时间轴 · 典故 · 史传与演义对读 ${icon('arrowRight', 13)}</a></p>
    </section>`;
  }

  // ───────────────────────────── 技能图谱：以技能为第一视角 ─────────────────────────────

  let skillFamiliesCache = null;
  const SKILL_KIND_ORDER = ['主动技', '触发技', '锁定技', '限定技', '觉醒技', '主公技', '转换技', '宗族技', '阵法技', '势力技'];
  const SKILL_TAG_PROS = {
    '过牌': '过牌 / 补牌：能摸牌或循环手牌，更容易找到需要的牌；也要防手牌溢出与贪牌。',
    '拆牌': '弃牌 / 拆牌：围绕弃置或拆解牌做文章，能消耗牌资源；实际是拆自己还是对手以原文为准。',
    '伤害': '伤害：有直接或转化后的伤害手段，能压血线、补刀或打断对手节奏。',
    '牌差': '牌差：通过摸牌、给牌、弃牌或交换形成资源差，牌差能滚成后续优势。',
    '技能': '技能向：涉及获得、修改或利用其他技能，玩法空间大，理解与记忆成本也更高。',
    '回复': '回复 / 续航：能回复体力或放大回复收益，容错与拉锯能力更强。',
    '转化': '转化：能把冗余牌当作另一种牌使用，降低卡手、提高牌利用率。',
    '次数/距离': '次数 / 距离：影响出杀次数、攻击范围或距离，会改变进攻节奏与可及目标。',
    '限定': '限定收益：常与一次性或次数受限的大效果有关，单次上限值得留意。',
    '形态': '形态变化：能按阶段 / 条件切换形态，适应面广，但需要记住各形态效果。',
    '拼点': '拼点：通过点数比较博弈，赢点有额外收益，留大点与备好拼输方案都重要。',
    '翻面': '翻面：能翻转武将牌，打乱行动节奏或换取效果，适合围绕翻面时机做文章。',
    '判定': '判定：围绕判定结果触发或改变效果，能利用牌堆信息与改判空间。'
  };
  const SKILL_TAG_SYNERGY = {
    '过牌': ['伤害', '转化', '次数/距离', '牌差'],
    '伤害': ['过牌', '拆牌', '次数/距离', '转化'],
    '拆牌': ['伤害', '过牌', '牌差'],
    '回复': ['伤害', '转化', '次数/距离'],
    '转化': ['过牌', '伤害', '次数/距离'],
    '判定': ['过牌', '回复', '牌差'],
    '拼点': ['过牌', '牌差', '次数/距离'],
    '次数/距离': ['伤害', '过牌', '转化'],
    '翻面': ['伤害', '回复', '限定'],
    '牌差': ['伤害', '次数/距离', '转化'],
    '技能': ['过牌', '牌差', '伤害'],
    '限定': ['过牌', '伤害', '牌差'],
    '形态': ['伤害', '过牌', '回复']
  };
  function skillFeatureSet(family) {
    if (family._features) return family._features;
    const set = new Set();
    for (const t of family.tags) set.add(`t:${t}`);
    for (const m of family.mechanics) set.add(`m:${m}`);
    const rules = family.ruleText;
    const patterns = [
      ['摸牌', /摸.{0,5}张牌|观看牌堆顶|获得.{0,5}张牌/],
      ['弃置', /弃置|弃牌/],
      ['伤害', /伤害/],
      ['回复', /回复|恢复/],
      ['失去体力', /失去.{0,4}体力/],
      ['判定', /判定/],
      ['拼点', /拼点/],
      ['翻面', /翻面/],
      ['视为使用', /视为使用|当【/],
      ['距离', /距离|攻击范围/],
      ['次数', /次数|限一次|每回合/],
      ['装备', /装备/],
      ['锦囊', /锦囊/],
      ['杀', /【杀】/],
      ['闪', /【闪】/],
      ['桃', /【桃】/],
      ['酒', /【酒】/],
      ['技能', /技能/]
    ];
    for (const [key, re] of patterns) if (re.test(rules)) set.add(`k:${key}`);
    family._features = set;
    return set;
  }
  function skillSimilarity(a, b) {
    const A = skillFeatureSet(a), B = skillFeatureSet(b);
    let inter = 0, union = 0;
    for (const x of new Set([...A, ...B])) {
      const weight = x.startsWith('t:') ? 1.15 : x.startsWith('m:') ? 0.8 : 0.45;
      union += weight;
      if (A.has(x) && B.has(x)) inter += weight;
    }
    return union ? inter / union : 0;
  }
  function skillFamilyPros(family) {
    const out = [];
    for (const tag of ['过牌', '拆牌', '伤害', '牌差', '技能', '回复', '转化', '次数/距离', '限定', '形态', '拼点', '翻面', '判定']) {
      if (family.tags.includes(tag) && SKILL_TAG_PROS[tag]) out.push(SKILL_TAG_PROS[tag]);
      if (out.length >= 3) break;
    }
    if (!out.length) out.push('自动标签较少：请以技能原文与所属武将的实际定位为准。');
    return out;
  }
  function skillFamilyCons(family) {
    const out = [];
    const kinds = family.kindTokens;
    const rules = family.ruleText;
    if (kinds.includes('锁定技')) out.push('锁定效果不能关闭：收益与副作用会一起生效。');
    if (kinds.includes('限定技')) out.push('限定技通常整局只能发动一次：关键回合再交。');
    if (kinds.includes('觉醒技')) out.push('觉醒技要先满足条件：觉醒前要为条件铺路。');
    if (kinds.includes('主公技')) out.push('主公技只在主公身份时稳定生效：其他身份不要按满收益估计。');
    if (kinds.includes('转换技')) out.push('转换技有阴阳形态：先确认当前形态，别在错的形态交出关键牌。');
    if (/失去.{0,4}体力/.test(rules)) out.push('有失去体力的代价：先看血线与回复，不要把自己送进对手的斩杀线。');
    if (/翻面/.test(rules)) out.push('涉及翻面：要能承受少一回合行动的代价。');
    if (/拼点/.test(rules)) out.push('涉及拼点：留大点，同时准备拼输的兜底。');
    if (/判定/.test(rules)) out.push('涉及判定：结果有牌堆随机性，关键时先准备后手。');
    if (/每回合.{0,4}限一次|每项各限一次|每阶段.{0,4}限一次/.test(rules)) out.push('有每回合 / 每阶段的次数上限：并非每回合都能拿满收益。');
    if (/弃置/.test(rules)) out.push('需要弃置牌：先想好弃什么，别拆到自己的关键防御。');
    if (family.variants.some((v) => v.rule.length > 90)) out.push('原文分支较多，实战容易漏算时机、目标与限制。');
    if (!out.length && kinds.includes('触发技')) out.push('触发技要等条件出现：对手可以绕开时，收益不一定稳定。');
    if (out.length < 3 && kinds.includes('主动技')) out.push('主动技需要占出牌阶段与牌序：空放收益通常有限。');
    if (!out.length) out.push('自动分析只依据标签与原文关键词，具体强弱要结合将池、座次与牌序判断。');
    return [...new Set(out)].slice(0, 3);
  }
  function getSkillFamilies() {
    if (skillFamiliesCache) return skillFamiliesCache;
    const map = new Map();
    for (const g of generals) {
      for (const s of g.skills) {
        let family = map.get(s.name);
        if (!family) {
          family = { name: s.name, entries: [], owners: [], ownerIds: [], kindTokens: [], tags: [], mechanics: [], variants: [], ruleText: '', searchText: '', pros: [], cons: [], tips: [] };
          map.set(s.name, family);
        }
        family.entries.push({ general: g, skill: s });
      }
    }
    const families = [...map.values()];
    for (const family of families) {
      const ownerMap = new Map();
      for (const entry of family.entries) if (!ownerMap.has(entry.general.id)) ownerMap.set(entry.general.id, entry.general);
      family.owners = [...ownerMap.values()];
      family.ownerIds = family.owners.map((g) => g.id);
      family.ownerNames = family.owners.map((g) => g.name);
      family.kindTokens = [...new Set(family.entries.flatMap((e) => String(e.skill.kind || '').split(/\s*·\s*/).filter(Boolean)))];
      family.tags = [...new Set(family.entries.flatMap((e) => e.skill.tags || []))];
      family.mechanics = [...new Set(family.entries.flatMap((e) => e.skill.mechanics || []))];
      const variantMap = new Map();
      for (const entry of family.entries) {
        const s = entry.skill;
        const rule = s.rule || '';
        if (!variantMap.has(rule)) variantMap.set(rule, { rule, owners: [], kinds: [], timings: [] });
        const v = variantMap.get(rule);
        if (!v.owners.some((g) => g.id === entry.general.id)) v.owners.push(entry.general);
        v.kinds.push(s.kind || '');
        v.timings.push(s.timing || '按技能原文');
      }
      family.variants = [...variantMap.values()];
      family.ruleText = family.variants.map((v) => v.rule).join('\n');
      family.searchText = [family.name, ...family.ownerNames, ...family.tags, ...family.mechanics, ...family.kindTokens, ...family.variants.map((v) => v.rule), ...family.variants.flatMap((v) => v.timings)].join(' ').toLowerCase();
      family.pros = skillFamilyPros(family);
      family.cons = skillFamilyCons(family);
      family.tips = battleSkillTips({ rule: family.ruleText, kind: family.kindTokens.join(' · '), timing: [...new Set(family.variants.flatMap((v) => v.timings))].join(' / ') })
        .filter((tip) => !/^(锁定技|限定技|觉醒技|主公技|转换技)/.test(tip)).slice(0, 2);
      family.modeHints = skillModeHints(family);
    }
    families.sort((a, b) => a.name.localeCompare(b.name, 'zh-Hans-CN'));
    families.forEach((f, i) => { f.index = i; });
    skillFamiliesCache = families;
    return families;
  }
  function getSimilarSkillFamilies(family) {
    if (family._similar) return family._similar;
    const rows = [];
    for (const other of getSkillFamilies()) {
      if (other === family) continue;
      const score = skillSimilarity(family, other);
      if (score < 0.16) continue;
      const sharedTags = family.tags.filter((t) => other.tags.includes(t));
      const sharedMechanics = family.mechanics.filter((m) => other.mechanics.includes(m));
      const sharedKeywords = [...skillFeatureSet(family)].filter((x) => x.startsWith('k:') && skillFeatureSet(other).has(x)).map((x) => x.slice(2));
      if (!sharedTags.length && sharedMechanics.length < 2 && sharedKeywords.length < 2) continue;
      rows.push({ family: other, score, sharedTags, sharedMechanics, sharedKeywords });
    }
    rows.sort((a, b) => b.score - a.score || a.family.name.localeCompare(b.family.name, 'zh-Hans-CN'));
    family._similar = rows.slice(0, 3);
    return family._similar;
  }
  function getSynergySkillFamilies(family) {
    if (family._synergy) return family._synergy;
    const wanted = new Set();
    for (const tag of family.tags) for (const target of SKILL_TAG_SYNERGY[tag] || []) wanted.add(target);
    const rows = [];
    for (const other of getSkillFamilies()) {
      if (other === family) continue;
      if (other.ownerIds.some((id) => family.ownerIds.includes(id))) continue;
      const hits = [...wanted].filter((t) => other.tags.includes(t));
      if (!hits.length) continue;
      rows.push({ family: other, hits, score: hits.length });
    }
    rows.sort((a, b) => b.score - a.score || a.family.name.localeCompare(b.family.name, 'zh-Hans-CN'));
    family._synergy = rows.slice(0, 4);
    return family._synergy;
  }
  function getSameGeneralSkills(family) {
    if (family._same) return family._same;
    const rows = [];
    const seen = new Set();
    for (const entry of family.entries) {
      for (const s of entry.general.skills) {
        if (s.name === family.name) continue;
        const key = `${entry.general.id}|${s.name}`;
        if (seen.has(key)) continue;
        seen.add(key);
        rows.push({ general: entry.general, skill: s });
      }
    }
    family._same = rows.slice(0, 4);
    return family._same;
  }
  function diffSkillRules(base, next) {
    const n = base.length, m = next.length;
    const dp = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
    for (let i = n - 1; i >= 0; i -= 1) for (let j = m - 1; j >= 0; j -= 1) {
      dp[i][j] = base[i] === next[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
    const ops = [];
    const push = (type, ch) => { const last = ops[ops.length - 1]; if (last && last.type === type) last.text += ch; else ops.push({ type, text: ch }); };
    let i = 0, j = 0;
    while (i < n || j < m) {
      if (i < n && j < m && base[i] === next[j]) { push('same', base[i]); i += 1; j += 1; }
      else if (j < m && (i === n || dp[i][j + 1] >= dp[i + 1][j])) { push('add', next[j]); j += 1; }
      else { push('del', base[i]); i += 1; }
    }
    let baseHtml = '', nextHtml = '', added = 0, removed = 0;
    for (const op of ops) {
      if (op.type === 'same') { const text = esc(op.text); baseHtml += text; nextHtml += text; }
      else if (op.type === 'del') { baseHtml += `<del>${esc(op.text)}</del>`; removed += op.text.length; }
      else { nextHtml += `<ins>${esc(op.text)}</ins>`; added += op.text.length; }
    }
    return { baseHtml, nextHtml, added, removed };
  }
  function skillModeHints(family) {
    const kinds = family.kindTokens, tags = family.tags;
    const hints = [];
    if (kinds.includes('主公技')) hints.push('身份场主公：这是最自然的舞台；其他身份 / 斗地主等模式通常不能按“主公技满收益”估计，需看具体模式规则与座次。');
    if (kinds.includes('限定技') || tags.includes('限定')) hints.push('斗地主 / 单骑等节奏快的模式：限定窗口更短、留给关键回合；身份场 / 国战等拉锯局可多等更稳的时机。');
    if (tags.includes('翻面')) hints.push('身份场 / 国战等长局：翻面可用来组织轮次；斗地主等快节奏里少一回合行动的代价通常更重。');
    if (tags.includes('判定')) hints.push('各模式牌堆、改判手段不同：不要把判定收益写成确定值；关键前先留后手。');
    if (tags.includes('过牌') || tags.includes('转化')) hints.push('斗地主 / 单骑更看单回合节奏：过牌与转化更容易立刻变成可用牌；身份场还要把身份、队友与团队收益一起算。');
    if (tags.includes('回复')) hints.push('身份 / 国战拉锯：回复能换回血线与后续行动；快节奏模式中少一次行动回血，未必换得回节奏。');
    if (tags.includes('伤害') || tags.includes('次数/距离')) hints.push('集火、爆发位或残局更看重伤害与攻击范围；但实际强度仍取决于座次、距离、牌序与将池。');
    if (!hints.length) hints.push('模式适配取决于身份、座次、将池与牌序；本工具只给思考角度，不提供模式胜率或梯队。');
    return [...new Set(hints)].slice(0, 3);
  }
  // 编辑校订的少量配合示例：只收录能从已录原文直接验证关系的组合；
  // 同时保留“同将≠连锁”“会失去前置技能”的反例，避免标签互补被误读成固定组合表。
  const CURATED_SKILL_COMBOS = [
    {
      id: 'rende-wusheng', skills: ['仁德', '武圣'], verdict: '配合',
      title: '仁德 → 武圣：把红色手牌交给关羽',
      summary: '刘备通过仁德把红色手牌交给关羽；关羽用武圣把红色牌当【杀】使用或打出。',
      conditions: '需要仁德仍能交牌、手中有红色牌、关羽在出杀时满足目标与距离条件。界关羽的方片【杀】无距离限制，但仍受出【杀】次数限制。',
      caution: '刘备 / 界刘备的仁德限制不同（旧版“任意张给他人、第二张起回复”；界版“每名角色限一次、第二张给牌时可视为使用基本牌”）。给牌后还得能出手，不是无损闭环。'
    },
    {
      id: 'rende-jijiang', skills: ['仁德', '激将'], verdict: '配合',
      title: '仁德 → 激将：主公刘备给蜀将递牌',
      summary: '刘备的仁德可为其他蜀势力角色补手牌；其主公技激将允许其他蜀势力角色在需要时代为使用或打出【杀】。',
      conditions: '需为身份场主公，场上有其他蜀势力角色；对手牌、响应时机与【杀】的使用次数仍按原文结算。',
      caution: '依赖身份、队友与场上位置；不是每个模式都能用主公技。界刘备的激将还追加“回合外蜀将代出杀令主公摸牌”，与旧版不同。'
    },
    {
      id: 'quanyu-tianen', skills: ['权御', '天恩'], verdict: '配合',
      title: '权御 → 天恩：按本轮选择的权御效果结算',
      summary: '权御在每轮开始时让所有角色选择效果；天恩在你使用牌指定唯一目标后，比较本轮你与其选的权御效果：不同则弃其一张并对其发动一次权御，相同则获得一张不计手牌上限的【杀】。',
      conditions: '每回合每项各限一次；要使用牌且指定唯一目标；同一轮内已选择的权御效果是判断依据。',
      caution: '效果相同 / 不同走向不同，不要只按“摸杀”记收益；具体选择与结算仍以游戏内当前规则为准。'
    },
    {
      id: 'quanyu-qiangang', skills: ['权御', '乾纲'], verdict: '冲突提醒',
      title: '乾纲会失去天恩：不能按三个技能同时在场的收益估计',
      summary: '乾纲的发动代价是失去天恩并入魔；之后你的【杀】指定唯一目标时可执行目标选择过的所有权御效果。',
      conditions: '只有主动选择发动乾纲后才进入此形态；发动后原天恩不再生效，权御仍是你判断效果名称的基础。',
      caution: '这是升级 / 替换，不是“天恩 + 乾纲”叠加。把天恩的摸杀、弃牌和乾纲的全效果同时算进一套收益会高估强度。'
    },
    {
      id: 'tianDu-yiji', skills: ['天妒', '遗计'], verdict: '反例辨析',
      title: '天妒 × 遗计：同将不等于触发链',
      summary: '天妒在判定牌生效后获得该牌；遗计在受到伤害后看牌并分牌。两者都产生牌资源，但原文没有让其中一个触发另一个的链条。',
      conditions: '天妒要有已生效的判定牌；遗计要实际受到伤害。',
      caution: '可同属郭嘉 / 界郭嘉并各自提供资源，但不能写成“无伤循环”或“稳定永动”；不要把同将共存当作强配合。'
    },
    {
      id: 'zhiheng-jiuyuan', skills: ['制衡', '救援'], verdict: '反例辨析',
      title: '制衡 × 救援：找桃不等于触发救援',
      summary: '孙权可以制衡换牌找【桃】或防御牌；救援是主公技，效果是其他吴势力角色对孙权使用【桃】时回复值 +1。',
      conditions: '救援需要孙权是主公、由其他吴势力角色对孙权使用【桃】；制衡本身不产生桃，也不改变别人回血。',
      caution: '“制衡能找桃”只是提高容错，不等于直接触发救援；把两者当作必有联动会夸大收益。'
    }
  ];
  function curatedCombosForSkill(name) {
    return CURATED_SKILL_COMBOS.filter((combo) => combo.skills.includes(name));
  }
  function scoreSkillFamilySearch(family, query) {
    const q = query.toLowerCase();
    const name = family.name.toLowerCase();
    let score = 0;
    if (name === q) score += 1000;
    else if (name.startsWith(q)) score += 520;
    else if (name.includes(q)) score += 320;
    if (family.ownerNames.some((n) => n.toLowerCase().includes(q))) score += 90;
    if (family.tags.some((t) => t.toLowerCase().includes(q))) score += 70;
    if (family.mechanics.some((m) => m.toLowerCase().includes(q))) score += 50;
    return score;
  }
  function filteredSkillFamilies() {
    const query = state.skillSearch.trim().toLowerCase();
    const tokens = query ? query.split(/\s+/).filter(Boolean) : [];
    const list = getSkillFamilies().filter((f) => (state.skillKind === 'all' || f.kindTokens.includes(state.skillKind)) && (state.skillTag === 'all' || f.tags.includes(state.skillTag)) && (!tokens.length || tokens.every((t) => f.searchText.includes(t))));
    if (query) list.sort((a, b) => scoreSkillFamilySearch(b, query) - scoreSkillFamilySearch(a, query) || a.name.localeCompare(b.name, 'zh-Hans-CN'));
    return list;
  }
  function skillOwnerLinks(owners) {
    return owners.map((g) => `<a class="skill-owner-link" href="#/general/${g.id}">${esc(g.name)}</a>`).join(' / ');
  }
  function renderSkillAtlasCard(family) {
    const similar = getSimilarSkillFamilies(family);
    const synergy = getSynergySkillFamilies(family);
    const same = getSameGeneralSkills(family);
    const variants = family.variants.map((v, vi) => {
      const delta = vi > 0 ? diffSkillRules(family.variants[0].rule, v.rule) : null;
      const diffHtml = delta ? `<details class="skill-variant-diff"><summary>对比第 1 版原文 <span class="skill-diff-add">+${delta.added} 字</span><span class="skill-diff-del">−${delta.removed} 字</span></summary><div class="skill-diff-grid"><div><h5>第 1 版 · ${esc(family.variants[0].owners.map((g) => g.name).join(' / '))}</h5><p>${delta.baseHtml}</p></div><div><h5>本版 · ${esc(v.owners.map((g) => g.name).join(' / '))}</h5><p>${delta.nextHtml}</p></div></div></details>` : '';
      return `<div class="skill-variant-block"><div class="skill-variant-owners">${v.owners.map((g) => `<a href="#/general/${g.id}">${esc(g.name)}</a>`).join('')}<span>${esc([...new Set(v.kinds.filter(Boolean))].join(' · '))} · ${esc([...new Set(v.timings)].join(' / '))}</span></div><p>${esc(v.rule)}</p>${diffHtml}</div>`;
    }).join('');
    const similarHtml = similar.length ? `<ul class="skill-ref-list">${similar.map((x) => `<li><button type="button" class="skill-ref-name" data-skill-query="${esc(x.family.name)}">${esc(x.family.name)}</button><span class="skill-ref-owner">${skillOwnerLinks(x.family.owners.slice(0, 3))}${x.family.owners.length > 3 ? ' …' : ''}</span><small>${esc(x.sharedTags.length ? `同带：${x.sharedTags.join(' / ')}` : x.sharedMechanics.length ? `同机制：${x.sharedMechanics.join(' / ')}` : `同关键词：${x.sharedKeywords.join(' / ')}`)}</small></li>`).join('')}</ul>` : '<p class="skill-ref-empty">暂未找到足够相似的技能，可点开原文与其他技能名对照。</p>';
    const synergyHtml = synergy.length ? `<ul class="skill-ref-list">${synergy.map((x) => `<li><button type="button" class="skill-ref-name" data-skill-query="${esc(x.family.name)}">${esc(x.family.name)}</button><span class="skill-ref-owner">${skillOwnerLinks(x.family.owners.slice(0, 2))}${x.family.owners.length > 2 ? ' …' : ''}</span><small>互补标签：${esc(x.hits.join(' / '))}</small></li>`).join('')}</ul>` : '<p class="skill-ref-empty">标签较少，暂无可靠的标签互补候选。</p>';
    const sameHtml = same.length ? `<ul class="skill-ref-list same-kit">${same.map((x) => `<li><span class="skill-ref-owner"><a href="#/general/${x.general.id}">${esc(x.general.name)}</a></span><button type="button" class="skill-ref-name" data-skill-query="${esc(x.skill.name)}">${esc(x.skill.name)}</button><small>${esc(x.skill.timing || '同将技能')}</small></li>`).join('')}</ul>` : '<p class="skill-ref-empty">这是该武将唯一的技能，或没有可列出的同将技能。</p>';
    const curated = curatedCombosForSkill(family.name);
    const curatedHtml = curated.length ? `<div class="skill-curated-combos"><h4>校订搭配示例 <small>${curated.length} 条 · 有原文依据与限制 · 非固定组合表</small></h4>${curated.map((combo) => `<article class="curated-combo ${/反例|冲突/.test(combo.verdict) ? 'is-caution' : 'is-combo'}" data-combo="${esc(combo.id)}"><div class="curated-combo-head"><b>${esc(combo.title)}</b><span>${esc(combo.verdict)}</span></div><p>${esc(combo.summary)}</p><dl><dt>前提</dt><dd>${esc(combo.conditions)}</dd><dt>注意 / 反例</dt><dd>${esc(combo.caution)}</dd></dl><div class="curated-combo-skills">涉及技能：${combo.skills.map((s) => s === family.name ? `<span>${esc(s)}（当前）</span>` : `<button type="button" data-skill-query="${esc(s)}">${esc(s)}</button>`).join(' / ')}</div></article>`).join('')}</div>` : '';
    return `<details class="skill-atlas-card" id="skill-atlas-${family.index}" data-skill-card="${esc(family.name)}">
      <summary><span class="skill-atlas-name">${esc(family.name)}</span><span class="skill-atlas-kinds">${family.kindTokens.map((k) => `<i>${esc(k)}</i>`).join('')}</span><span class="skill-atlas-owners">${family.owners.map((g) => `<a href="#/general/${g.id}">${esc(g.name)}</a>`).join(' / ')}</span><span class="skill-atlas-tags">${family.tags.map((t) => `<em>${esc(t)}</em>`).join('')}</span></summary>
      <div class="skill-atlas-body">
        <div class="skill-atlas-section"><h4>技能原文 · ${family.variants.length} 个版本</h4>${variants}${family.mechanics.length ? `<p class="skill-atlas-mechanics">机制关键词：${family.mechanics.map((m) => `<span>${esc(m)}</span>`).join(' ')}</p>` : ''}</div>
        <div class="skill-trust-row" data-trust="auto"><span class="skill-trust-badge">规则推演 · 未人工校订</span><span class="skill-trust-evidence">判断依据：类型「${esc(family.kindTokens.join(' / '))}」${family.tags.length ? ` · 标签「${esc(family.tags.join(' / '))}」` : ''}${family.mechanics.length ? ` · 机制「${esc(family.mechanics.slice(0, 6).join(' / '))}」` : ''} · 原文关键词</span></div>
        <button type="button" class="skill-bookmark-btn ${isBookmarked(`skill:${family.name}`) ? 'is-bookmarked' : ''}" data-action="toggle-skill-bookmark" data-skill="${esc(family.name)}" aria-pressed="${isBookmarked(`skill:${family.name}`)}">${icon('book', 14)}<span class="bookmark-label">${isBookmarked(`skill:${family.name}`) ? '已收藏技能' : '收藏技能'}</span></button>
        <div class="skill-atlas-two-col">
          <section class="skill-atlas-analysis"><h4>可取之处</h4><ul>${family.pros.map((p) => `<li>${esc(p)}</li>`).join('')}</ul></section>
          <section class="skill-atlas-analysis is-caution"><h4>注意与代价</h4><ul>${family.cons.map((p) => `<li>${esc(p)}</li>`).join('')}</ul></section>
        </div>
        ${family.tips.length ? `<div class="skill-atlas-tips"><h4>使用提示</h4><ul>${family.tips.map((t) => `<li>${esc(t)}</li>`).join('')}</ul></div>` : ''}
        <div class="skill-mode-hints"><h4>模式适配提示 <small>自动思考角度 · 非强度评级</small></h4><ul>${family.modeHints.map((h) => `<li>${esc(h)}</li>`).join('')}</ul></div>
        ${curatedHtml}
        <div class="skill-atlas-related">
          <section><h4>同将技能</h4>${sameHtml}</section>
          <section><h4>类似技能</h4>${similarHtml}</section>
          <section><h4>可配合的技能 <small>按标签互补筛选 · 示例</small></h4>${synergyHtml}</section>
        </div>
        <p class="skill-atlas-disclaimer">以上“可取之处 / 注意 / 类似 / 配合”由技能类型、标签、时机与原文关键词在本地自动归纳，不是官方强度评价、胜率或固定组合表。配合也受座次、牌序与将池影响；点技能名可在技能图谱中查它，点武将名进入武将档案。</p>
      </div>
    </details>`;
  }
  function renderSkillAtlasResults() {
    const all = getSkillFamilies();
    const list = filteredSkillFamilies();
    const shown = list.slice(0, state.skillAtlasLimit);
    const activeFilter = state.skillSearch.trim() || state.skillKind !== 'all' || state.skillTag !== 'all';
    const summary = activeFilter ? `匹配 <b>${list.length}</b> 个技能名 / 当前显示 ${shown.length} 个` : `共 <b>${all.length}</b> 个技能名，覆盖 <b>${generals.reduce((n, g) => n + g.skills.length, 0)}</b> 条技能词条 · 当前显示 ${shown.length} 个`;
    return `<div class="skill-atlas-status"><p>${summary}</p>${activeFilter ? '<button type="button" class="quiet-btn" data-action="reset-skill-filters">清空筛选</button>' : ''}</div>
      ${shown.length ? `<div class="skill-atlas-grid">${shown.map(renderSkillAtlasCard).join('')}</div>` : '<div class="skill-atlas-empty"><b>没有找到匹配的技能</b><p>试试技能名中的字、武将名、标签或原文关键词，例如：权御 / 孙权 / 过牌 / 摸牌 / 拼点。</p></div>'}
      ${list.length > shown.length ? `<div class="skill-atlas-more"><button type="button" class="btn btn-outline btn-small" data-action="load-more-skills">加载更多技能 <span>还有 ${list.length - shown.length} 个</span></button></div>` : ''}`;
  }
  function updateSkillAtlasResultsDom() {
    const target = document.getElementById('skillAtlasResults');
    if (target) target.innerHTML = renderSkillAtlasResults();
    const clear = document.getElementById('skillSearchClear');
    if (clear) clear.hidden = !state.skillSearch;
  }
  function renderSkillAtlasViewSwitch() {
    const matrix = state.skillAtlasView === 'matrix';
    return `<div class="skill-view-bar"><span class="skill-view-label">${icon('grid', 14)} 技能图谱视图</span><div class="skill-view-switch" role="group" aria-label="技能图谱视图"><button type="button" class="skill-view-btn ${matrix ? '' : 'is-active'}" data-action="set-skill-atlas-view" data-view="cards" aria-pressed="${!matrix}">技能卡</button><button type="button" class="skill-view-btn ${matrix ? 'is-active' : ''}" data-action="set-skill-atlas-view" data-view="matrix" aria-pressed="${matrix}">技阵 · 类型 × 标签</button></div><span class="skill-view-hint">${matrix ? '把技能名放到“类型 × 标签”的格子里：看分布、找交叉；点击数字可跳到对应技能卡列表。' : '按技能名展开原文、优劣、相似与配合；可搜索 / 按类型与标签筛选。'}</span></div>`;
  }
  function renderSkillAtlasMatrix() {
    const families = getSkillFamilies();
    const kindTotals = new Map();
    const tagTotals = new Map();
    for (const f of families) {
      for (const k of f.kindTokens) kindTotals.set(k, (kindTotals.get(k) || 0) + 1);
      for (const t of f.tags) tagTotals.set(t, (tagTotals.get(t) || 0) + 1);
    }
    const kinds = SKILL_KIND_ORDER.filter((k) => kindTotals.has(k));
    const tags = [...tagTotals.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'zh-Hans-CN')).map(([t]) => t);
    const cellCount = new Map();
    let maxCell = 0;
    for (const kind of kinds) for (const tag of tags) {
      const n = families.filter((f) => f.kindTokens.includes(kind) && f.tags.includes(tag)).length;
      cellCount.set(`${kind}\u0001${tag}`, n);
      if (n > maxCell) maxCell = n;
    }
    const topCells = [...cellCount.entries()].filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([key, n]) => ({ kind: key.split('\u0001')[0], tag: key.split('\u0001')[1], n }));
    const levelOf = (n) => (n ? Math.max(1, Math.min(4, Math.ceil((n / maxCell) * 4))) : 0);
    const headCells = tags.map((tag) => `<th scope="col"><button type="button" class="skill-matrix-head matrix-tag-head" data-action="skill-matrix-pick" data-kind="" data-tag="${esc(tag)}" data-matrix-tag="${esc(tag)}" aria-label="只看带“${esc(tag)}”标签的技能">${esc(tag)}<small>${tagTotals.get(tag)}</small></button></th>`).join('');
    const bodyRows = kinds.map((kind) => `<tr><th scope="row"><button type="button" class="skill-matrix-head matrix-kind-head" data-action="skill-matrix-pick" data-kind="${esc(kind)}" data-tag="" data-matrix-kind="${esc(kind)}" aria-label="只看“${esc(kind)}”类型的技能">${esc(kind)}<small>${kindTotals.get(kind)}</small></button></th>${tags.map((tag) => { const n = cellCount.get(`${kind}\u0001${tag}`); return `<td><button type="button" class="skill-matrix-cell is-l${levelOf(n)}" data-action="skill-matrix-pick" data-kind="${esc(kind)}" data-tag="${esc(tag)}" data-matrix-cell="1" aria-label="${esc(kind)} × ${esc(tag)}：${n} 个技能名${n ? '，点击查看' : ''}" ${n ? '' : 'disabled'}><span>${n || '·'}</span></button></td>`; }).join('')}<td class="skill-matrix-total" data-matrix-row-total="${esc(kind)}">${kindTotals.get(kind)}</td></tr>`).join('');
    return `<div class="skill-matrix-wrap" id="skillAtlasMatrix">
      <div class="skill-matrix-summary"><span class="skill-matrix-chip">${icon('stats', 14)} ${families.length} 个技能名</span><span>${kinds.length} 种类型 × ${tags.length} 个标签</span><span>最密集交叉：${topCells.map((x) => `<b>${esc(x.kind)} × ${esc(x.tag)}</b>（${x.n}）`).join('；')}</span></div>
      <div class="skill-matrix-scroll" role="region" aria-label="技阵：技能类型 × 标签分布；可横向滚动" tabindex="0">
        <table class="skill-matrix-table">
          <caption class="skill-matrix-caption">行 = 技能类型，列 = 标签；数字为同时带该类型与标签的技能名数。一个技能可有多个类型 / 标签，因此可重复计数，行列合计相加不等于 1048。颜色越深表示该格越多；“·”表示 0 个技能名。</caption>
          <thead><tr><th scope="col" class="skill-matrix-corner">类型 ＼ 标签</th>${headCells}<th scope="col">行合计</th></tr></thead>
          <tbody>${bodyRows}</tbody>
          <tfoot><tr><th scope="row">列合计</th>${tags.map((tag) => `<td class="skill-matrix-total" data-matrix-col-total="${esc(tag)}">${tagTotals.get(tag)}</td>`).join('')}<td class="skill-matrix-total is-grand">${families.length}</td></tr></tfoot>
        </table>
      </div>
      <p class="skill-matrix-tip">${icon('info', 13)} 点击任意非空数字 → 带着“类型 + 标签”筛选回到技能卡；点击行标题 / 列标题 → 只看该类型 / 该标签。技阵统计全部 1048 个技能名，不受技能卡搜索词影响。</p>
    </div>`;
  }
  const APP_RELEASE_LOG = [
    { version: 'v6.15', date: '2027-01-01', title: '新武将收录与11轴模式雷达', items: ['元旦新武将：族诸葛果、谋孟获、界辛宪英；616位 / 1252技能词条，获取途径615/616', '每位武将评价雷达新增单骑无双先手 / 后手、山河图；8轴→11轴并同步图例与档案'] },
    { version: 'v6.14', date: '2026-12-29', title: '月度攒灯倍率模型', items: ['周卡 1200×倍率5；月卡30元/3000×倍率6；6个充值档位各加倍数（默认1）', '招财树改为平均每天元宝数（默认120），与全部充值元宝统一买灯；地主豆上限默认30盏'] },
    { version: 'v6.13', date: '2026-12-29', title: '获取途径复核与倍率修正', items: ['复核当期活动：65 位 / 68 条价，新增 17 条、校正 4 条（界徐盛 +100同心结）；归一“如意节”错字', '计算器用充值倍率：1元 = 基础元宝 × 倍率；默认基础 100、倍率 5 → 500 元宝'] },
    { version: 'v6.12', date: '2026-12-29', title: '获取途径与价格计算器', items: ['BWIKI 获取方式 612/613 位（界曹休 16800元宝/8玉玺等）；更新工具自动同步', '充值 / 购灯 / 出结 / 玉玺等价换算与月度攒灯方案模拟；支持周卡、月卡、档位、地主豆、招财树等'] },
    { version: 'v6.11', date: '2026-12-28', title: '界限突破对照', items: ['工具页新增 90 组标准版 ↔ 界武将技能对照：修改 / 新增 / 移除', '技能改动逐字高亮；武将档案内嵌对应版本突破详情与工具入口'] },
    { version: 'v6.10', date: '2026-12-27', title: '访客记录与数据刷新', items: ['自托管 Docker 访客记录：IP / 时间 / 路径 / UA，管理员口令查看与 CSV 导出', '数据快照刷新至 2026-12-27（内容无变化，差异报告 hasChanges=false）；静态 GitHub Pages 不记录访客'] },
    { version: 'v6.9', date: '2026-12-27', title: '配合校订与自动验证', items: ['6 条编辑校订搭配：前提、限制与反例（含“失去前置技能”提醒）', 'tools/verify.mjs 一键验证 + GitHub Actions；PWA / 可访问性 / 性能预算检查'] },
    { version: 'v6.8', date: '2026-12-27', title: '差异高亮、书签与 PWA', items: ['同名技能原文逐字差异（并排 del / ins）、模式适配提示', '技能 / 牌名 / 武将书签、首页学习清单、Markdown 与打印版复习单、PWA 离线壳'] },
    { version: 'v6.7', date: '2026-12-27', title: '数据体检与反向关联', items: ['五项数据完整度、快照日期、应用版本日志与更新差异报告机制', '技能分析标注“规则推演 · 未人工校订”及依据；卡牌详情反查提到它的技能'] },
    { version: 'v6.6', date: '2026-12-27', title: '全局搜索与间隔复习', items: ['Ctrl+K 统一检索 8 类索引、类型筛选与最近访问', '间隔复习 1→3→7→15→30→60 天排期，今日到期队列'] },
    { version: 'v6.5', date: '2026-12-25', title: '技阵与武将直达', items: ['技能图谱新增类型×标签技阵（10×13 热力矩阵）', '技能卡摘要相关武将全部链接到档案'] },
    { version: 'v6.4', date: '2026-12-25', title: '牌阵双视角与统计修复', items: ['按牌名看花色点数，重复点数标 ×2/×3', '统计页点数柱像素化，修复标题与数字重叠'] },
    { version: 'v6.3', date: '2026-12-25', title: '工具页技能图谱', items: ['1048 个技能名第一视角：原文、优劣、类似、配合', '工具全页搜索纳入技能，共 1160 条'] },
    { version: 'v6.2', date: '2026-12-25', title: '浮动目录与全页检索', items: ['六个一级模块新增吸顶目录与滚动高亮', '文史 544 条、工具 111 条全文索引'] },
    { version: 'v6.1', date: '2026-12-25', title: '文史与深入学习层', items: ['典故扩至 42、深度人物 25 位、全量人物志 435 组', '8 轴雷达模式适配、牌堆 / 裴秀顺口溜与助记图'] }
  ];
  function renderDataHealthSection() {
    const totalG = generals.length;
    const entries = generals.flatMap((g) => g.skills);
    const totalS = entries.length;
    const missingRoles = generals.filter((g) => !(g.roles || []).length).length;
    const missingHonor = generals.filter((g) => !g.honor).length;
    const missingQuote = generals.filter((g) => !String(g.quote || '').trim()).length;
    const missingMech = entries.filter((s) => !(s.mechanics || []).length).length;
    const pct = (n, d) => d ? Math.round((n / d) * 100) : 0;
    const gauges = [
      { label: '名册 · 势力 · 技能原文', good: totalG, total: totalG, note: `${totalG} 位名册与 ${totalS} 条技能原文均有值` },
      { label: '经典定位', good: totalG - missingRoles, total: totalG, note: `仍有 ${missingRoles} 位未填` },
      { label: '称号', good: totalG - missingHonor, total: totalG, note: `仍有 ${missingHonor} 位未填` },
      { label: '阵亡台词', good: totalG - missingQuote, total: totalG, note: `仍有 ${missingQuote} 位未填` },
      { label: '技能机制关键词', good: totalS - missingMech, total: totalS, note: `${missingMech} 条技能无机制关键词（不少是普通技能，不代表错误）` }
    ];
    const report = meta.lastUpdateReport;
    const reportHtml = report
      ? `<div class="health-report ${report.hasChanges ? 'has-changes' : ''}"><h3>最近一次更新差异 · ${esc(report.generatedAt || '')}</h3><p>${report.hasChanges ? '有变化' : '没有新增、移除或原文变化'} · 武将 ${report.oldGeneralCount ?? '—'} → ${report.newGeneralCount ?? '—'} ${report.addedGenerals && report.addedGenerals.length ? `· 新增 ${report.addedGenerals.map(esc).join('、')}` : ''}${report.removedGenerals && report.removedGenerals.length ? ` · 移除 ${report.removedGenerals.map(esc).join('、')}` : ''}</p>${report.hasChanges ? `<ul><li>技能新增 ${report.skillsAdded.length} / 移除 ${report.skillsRemoved.length} / 修改 ${report.skillsChanged.length}</li><li>字段变化：${Object.entries(report.changedFields || {}).map(([k, n]) => `${esc(k)}×${n}`).join('、') || '无'}</li></ul>` : ''}</div>`
      : '<p class="health-report-empty">当前是内置基线快照，尚未附带上一次更新差异。运行 <code>python tools/update_library.py --refresh</code> 后会对比旧库并写入这里：新增 / 移除 / 改名武将、技能原文修改与字段变化。</p>';
    return `<section class="tool-section data-health-section" id="dataHealth" aria-labelledby="dataHealthTitle">
      <div class="section-head"><span class="kicker">DATA HEALTH &amp; RELEASE LOG · 更新体检</span><h2 id="dataHealthTitle">数据体检与更新日志 <small>快照 ${esc(meta.updatedAt)}</small></h2><p>把“内容来自哪里、缺了什么、最近改了什么”说清楚。这里只读当前 <code>data-src</code> / <code>js/data.js</code> 快照；不访问网络。<strong>缺失 ≠ 错误</strong>：经典定位、称号、台词等是补充字段，留空表示官方 / BWIKI 未填。</p></div>
      <div class="health-grid">
        <div class="health-metrics">${gauges.map((g) => `<div class="health-meter"><div class="health-meter-head"><span>${esc(g.label)}</span><b>${g.good} / ${g.total}</b></div><div class="health-bar" role="img" aria-label="${esc(g.label)}完整度 ${pct(g.good, g.total)}%"><i style="width:${pct(g.good, g.total)}%"></i></div><small>${esc(g.note)}</small></div>`).join('')}</div>
        <div class="health-side">
          <div class="health-snapshot"><span class="health-kicker">SNAPSHOT</span><b>${esc(meta.updatedAt)}</b><p>${totalG} 位已上线武将 · ${totalS} 条技能词条 / ${meta.uniqueSkillCount || 1048} 个技能名 · ${cards.length} 种牌名 / ${deck.length} 张 · 文史 544 条</p><p>名册 ${esc(meta.dateFrom)} 至 ${esc(meta.dateTo)}；数据快照来自官方静态配置与 BWIKI 缓存。</p><a class="text-link" href="docs/使用手册.html" target="_blank" rel="noopener noreferrer">查看更新步骤 ${icon('arrowUpRight', 14)}</a></div>
          ${reportHtml}
        </div>
      </div>
      <div class="release-log"><h3>应用版本日志 <small>最近 ${APP_RELEASE_LOG.length} 版，按时间倒序</small></h3><ol class="release-log-list">${APP_RELEASE_LOG.map((r) => `<li><span class="release-ver">${esc(r.version)}</span><span class="release-date">${esc(r.date)}</span><div><b>${esc(r.title)}</b><small>${r.items.map(esc).join(' · ')}</small></div></li>`).join('')}</ol></div>
      <div class="health-next"><p><b>下一次更新会生成差异报告：</b> <code>python tools/update_library.py --refresh</code> → <code>node tools/build-data.mjs</code> → <code>node tools/e2e.mjs</code>。更新工具会把新增 / 移除 / 改名武将、技能原文修改与字段变化写入 <code>meta.lastUpdateReport</code>，本面板随即显示。</p></div>
    </section>`;
  }
  // ───────────────────────────── 界限突破对照（标准版 ↔ 界X） ─────────────────────────────
  function getBreakthroughPairs() {
    const byName = new Map(GENERALS.map((g) => [g.name, g]));
    const pairs = [];
    for (const boundary of GENERALS) {
      if (!boundary.name.startsWith('界') || boundary.name.length < 2) continue;
      const base = byName.get(boundary.name.slice(1));
      if (!base || base === boundary) continue;
      const oldSkills = new Map(base.skills.map((s) => [s.name, s]));
      const newSkills = new Map(boundary.skills.map((s) => [s.name, s]));
      const added = boundary.skills.filter((s) => !oldSkills.has(s.name));
      const removed = base.skills.filter((s) => !newSkills.has(s.name));
      const modified = boundary.skills.filter((s) => {
        const old = oldSkills.get(s.name);
        return old && (old.rule !== s.rule || old.kind !== s.kind || old.timing !== s.timing);
      });
      const kept = boundary.skills.filter((s) => {
        const old = oldSkills.get(s.name);
        return old && old.rule === s.rule && old.kind === s.kind && old.timing === s.timing;
      });
      let category = '原文相同';
      if (added.length && removed.length && !modified.length) category = '删旧增新';
      else if (added.length && modified.length) category = '新增 + 修改';
      else if (added.length) category = '新增技能';
      else if (removed.length) category = '技能删减';
      else if (modified.length) category = '原技能突破';
      pairs.push({ key: `${base.id}|${boundary.id}`, base, boundary, added, removed, modified, kept, category });
    }
    pairs.sort((a, b) => a.base.name.localeCompare(b.base.name, 'zh-Hans-CN'));
    return pairs;
  }
  function breakthroughPairFor(g) {
    return getBreakthroughPairs().find((p) => p.base.id === g.id || p.boundary.id === g.id) || null;
  }
  function breakthroughPairByKey(key) {
    const pairs = getBreakthroughPairs();
    return pairs.find((p) => p.key === key) || pairs.find((p) => p.key === 'g158|g587') || pairs[0] || null;
  }
  function breakthroughSummaryHtml(pair) {
    if (!pair) return '';
    return `<div class="bt-summary"><span class="bt-name bt-base" title="标准版">${esc(pair.base.name)}</span><span class="bt-arrow" aria-hidden="true">→</span><span class="bt-name bt-upgraded" title="界限突破">${esc(pair.boundary.name)}</span><span class="bt-category">${esc(pair.category)}</span><span class="bt-counts">修改 <b>${pair.modified.length}</b> · 新增 <b>${pair.added.length}</b> · 移除 <b>${pair.removed.length}</b>${pair.kept.length ? ` · 保留未改 <b>${pair.kept.length}</b>` : ''}</span></div>`;
  }
  function breakthroughDetailsHtml(pair) {
    if (!pair) return '';
    const oldSkills = new Map(pair.base.skills.map((s) => [s.name, s]));
    const newSkills = new Map(pair.boundary.skills.map((s) => [s.name, s]));
    const modifiedHtml = pair.modified.map((s) => {
      const old = oldSkills.get(s.name);
      const delta = diffSkillRules(old.rule, s.rule);
      const attr = [];
      if (old.kind !== s.kind) attr.push(`类型：${old.kind} → ${s.kind}`);
      if (old.timing !== s.timing) attr.push(`时机：${old.timing} → ${s.timing}`);
      return `<article class="bt-skill is-modified" data-bt-skill="${esc(s.name)}" data-bt-type="modified"><div class="bt-skill-head"><span class="bt-change-tag">修改</span><h4>${esc(s.name)}</h4><span class="bt-delta">+${delta.added} / −${delta.removed} 字</span></div>${attr.length ? `<p class="bt-attr-change">${attr.map(esc).join('；')}</p>` : ''}<div class="bt-diff-grid"><div><h5>标准版 · ${esc(pair.base.name)}</h5><p>${delta.baseHtml}</p></div><div><h5>界限突破 · ${esc(pair.boundary.name)}</h5><p>${delta.nextHtml}</p></div></div></article>`;
    }).join('');
    const addedHtml = pair.added.map((s) => `<article class="bt-skill is-added" data-bt-skill="${esc(s.name)}" data-bt-type="added"><div class="bt-skill-head"><span class="bt-change-tag">新增技能</span><h4>${esc(s.name)}</h4><span class="bt-delta">${esc(s.kind)}</span></div><p>${esc(s.rule)}</p><small>标准版没有同名技能；这是界限突破新增的招式。</small></article>`).join('');
    const removedHtml = pair.removed.map((s) => `<article class="bt-skill is-removed" data-bt-skill="${esc(s.name)}" data-bt-type="removed"><div class="bt-skill-head"><span class="bt-change-tag">移除技能</span><h4>${esc(s.name)}</h4><span class="bt-delta">${esc(s.kind)}</span></div><p>${esc(s.rule)}</p><small>标准版原有，界限突破已没有这个同名技能。</small></article>`).join('');
    const unchanged = pair.kept.length ? `<p class="bt-kept">保留未改：${pair.kept.map((s) => `<span>${esc(s.name)}</span>`).join(' ')}</p>` : '';
    const empty = !pair.modified.length && !pair.added.length && !pair.removed.length ? '<p class="bt-empty">两个版本的技能名与原文一致，没有可标注的突破点。</p>' : '';
    return `<div class="bt-skill-list">${modifiedHtml}${addedHtml}${removedHtml}</div>${unchanged}${empty}`;
  }
  function renderBreakthroughCompare(pair) {
    if (!pair) return '<p>暂无数据。</p>';
    return `${breakthroughSummaryHtml(pair)}<div class="bt-owners"><a class="bt-owner-link bt-standard" href="#/general/${pair.base.id}">标准版 · ${esc(pair.base.name)} ${icon('arrowUpRight', 13)}</a><span aria-hidden="true">↔</span><a class="bt-owner-link bt-limit" href="#/general/${pair.boundary.id}">界限突破 · ${esc(pair.boundary.name)} ${icon('arrowUpRight', 13)}</a></div><div class="bt-detail-body">${breakthroughDetailsHtml(pair)}</div>`;
  }
  function updateBreakthroughCompareDom() {
    const pair = breakthroughPairByKey(state.breakthroughPair);
    if (!pair) return;
    state.breakthroughPair = pair.key;
    const box = document.getElementById('breakthroughCompare');
    if (box) { box.dataset.pair = pair.key; box.innerHTML = renderBreakthroughCompare(pair); }
    const select = document.getElementById('breakthroughPairSelect');
    if (select) select.value = pair.key;
  }
  function renderBreakthroughTool() {
    const pairs = getBreakthroughPairs();
    const pair = breakthroughPairByKey(state.breakthroughPair);
    if (pair) state.breakthroughPair = pair.key;
    const counts = new Map();
    for (const p of pairs) counts.set(p.category, (counts.get(p.category) || 0) + 1);
    const examples = [['g158|g587', '界徐盛 ↔ 徐盛'], ['g333|g767', '界曹休 ↔ 曹休'], ['g3|g301', '界张飞 ↔ 张飞'], ['g22|g318', '界华佗 ↔ 华佗'], ['g9|g305', '界甘宁 ↔ 甘宁']].filter(([key]) => pairs.some((p) => p.key === key));
    const options = pairs.map((p) => `<option value="${esc(p.key)}" ${pair && p.key === pair.key ? 'selected' : ''}>${esc(p.boundary.name)} ↔ ${esc(p.base.name)} · ${esc(p.category)}</option>`).join('');
    return `<section class="tool-section breakthrough-tool" id="breakthroughTool" aria-labelledby="breakthroughTitle">
      <div class="section-head"><span class="kicker">BREAKTHROUGH LAB · 界限突破对照</span><h2 id="breakthroughTitle">界限突破，到底突了什么？ <small>${pairs.length} 组标准版 ↔ 界武将</small></h2><p>把标准版武将和同名界限突破逐技能并排：<strong>原技能改了哪些字、加了什么新技能、删了什么旧技能</strong>，全部从当前已录原文直接对照。突破分组：${[...counts.entries()].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${esc(k)} ${n} 组`).join(' · ')}。只匹配库中有同名标准版的界武将；如界司马懿 / 界张春华没有同名标准版，不强行配。</p></div>
      <div class="bt-picker"><label for="breakthroughPairSelect">选择一组对比</label><select id="breakthroughPairSelect">${options}</select><button type="button" class="btn btn-outline btn-small" data-action="random-breakthrough">${icon('rotate', 14)} 随机一组</button><span>示例：${examples.map(([key, label]) => `<button type="button" class="bt-example" data-action="set-breakthrough-pair" data-pair="${esc(key)}">${esc(label)}</button>`).join('')}</span></div>
      <div id="breakthroughCompare" class="bt-compare" data-pair="${pair ? esc(pair.key) : ''}">${renderBreakthroughCompare(pair)}</div>
    </section>`;
  }
  function renderBreakthroughInline(g) {
    const pair = breakthroughPairFor(g);
    if (!pair) return '';
    const isBase = pair.base.id === g.id;
    const other = isBase ? pair.boundary : pair.base;
    return `<section class="bt-inline" id="breakthroughCompare" aria-labelledby="btInlineTitle"><div class="bt-inline-head"><div><span class="kicker">BREAKTHROUGH FILE · 突破对照</span><h2 id="btInlineTitle">${isBase ? `界限突破：${esc(pair.boundary.name)}` : `标准版：${esc(pair.base.name)}`}</h2><p>${isBase ? '看看这位武将在界限突破里改了哪些技能、加了或删了什么。' : '这是界限突破武将；和它的标准版并排看，更容易看出突破点。'} 另一个版本：<a class="text-link" href="#/general/${other.id}">${esc(other.name)} ${icon('arrowRight', 14)}</a></p></div><button type="button" class="btn btn-outline btn-small" data-action="open-breakthrough-tool" data-pair="${esc(pair.key)}">在工具中打开完整对照 ${icon('arrowUpRight', 14)}</button></div>${breakthroughSummaryHtml(pair)}<details class="bt-inline-details"><summary>展开技能突破详情 <small>${pair.modified.length} 修改 / ${pair.added.length} 新增 / ${pair.removed.length} 移除</small></summary>${breakthroughDetailsHtml(pair)}</details></section>`;
  }
  function acquisitionFor(g) {
    return DATA.acquisitions && DATA.acquisitions.generals ? DATA.acquisitions.generals[g.id] || null : null;
  }
  function acquisitionLiveOffers(row) {
    const today = todayKey();
    return (row.currentOffers || []).filter((o) => o.validFrom <= today && today <= o.validTo);
  }
  function acquisitionCurrencyFamily(part) {
    if (/玉玺/.test(part)) return '玉玺';
    if (/同心结|如意结/.test(part)) return '结';
    return '';
  }
  function renderAcquisitionPanel(g) {
    const acq = DATA.acquisitions || {};
    const row = acquisitionFor(g);
    const meta = acq.meta || {};
    if (!row) {
      const missing = (meta.missing || []).find((m) => m.id === g.id);
      return `<section class="acq-panel acq-missing" aria-label="获取途径"><div class="acq-title">${icon('compass', 17)} 获取途径与花费 <small>BWIKI 暂无独立字段</small></div><p class="acq-missing-text">${g.custom ? '这是你的自建武将，不在 BWIKI 已收录武将中。' : missing && missing.reason ? `暂未取到：${esc(missing.reason)}。不猜测价格。` : '暂无公开的获取方式记录。'}</p></section>`;
    }
    const live = acquisitionLiveOffers(row);
    if (row.overlayOnly && !live.length) {
      return `<section class="acq-panel acq-missing" aria-label="获取途径"><div class="acq-title">${icon('compass', 17)} 获取途径与花费 <small>当期公告补充</small></div><p class="acq-missing-text">该武将的当期公告补充已过期，BWIKI 暂无独立字段；不猜测永久获取方式。</p></section>`;
    }
    const baseParts = (row.overlayOnly || row.hideWikiRaw) ? [] : row.raw.split(/\s*[/／]\s*/).filter(Boolean);
    const liveByFamily = new Map(live.map((o) => [o.family, o]));
    const usedFamilies = new Set();
    const parts = [];
    for (const p of baseParts) {
      const family = acquisitionCurrencyFamily(p);
      const offer = family ? liveByFamily.get(family) : null;
      if (!offer) { parts.push({ text: p, live: false }); continue; }
      if (usedFamilies.has(family)) continue;
      usedFamilies.add(family);
      parts.push({ text: offer.text, live: true, offer });
    }
    for (const offer of live) if (!usedFamilies.has(offer.family)) parts.push({ text: offer.text, live: true, offer });
    const changedFromWiki = !!row.raw && parts.map((x) => x.text).join('/') !== row.raw;
    const sourceRows = [...new Set(live.map((o) => o.sourceId))].map((id) => ({ id, ...(acq.current?.sources?.[id] || {}) })).filter((s) => s.url);
    const wikiUrl = `https://wiki.biligame.com/sgsol/${encodeURIComponent(row.wikiTitle || g.name)}`;
    return `<section class="acq-panel" aria-label="获取途径与花费">
      <div class="acq-head"><div class="acq-title">${icon('compass', 17)} 获取途径与花费 <small>${(row.overlayOnly || row.hideWikiRaw) ? '当期官方公告补充' : 'BWIKI 获取方式原文'}</small></div><span class="acq-updated">抓取 ${esc(meta.fetchedAt || '')}${row.pageUpdatedAt ? ` · 页面更新 ${esc(row.pageUpdatedAt.slice(0, 10))}` : ''}${row.field === '国战获取方式' ? ' · 国战获取字段' : ''}</span></div>
      <div class="acq-offers">${parts.map((p) => p.live ? `<span class="acq-offer is-live" title="当期活动 ${esc(p.offer.validFrom)} ~ ${esc(p.offer.validTo)} · ${esc(acq.current?.sources?.[p.offer.sourceId]?.label || '')}">${esc(p.text)}<em>当期</em></span>` : `<span class="acq-offer">${esc(p.text)}</span>`).join('')}</div>
      ${live.length ? `<div class="acq-live-note">${icon('info', 13)} <span><b>当期活动价</b>（${[...new Set(live.map((o) => `${o.currency}至 ${o.validTo}`))].join('；')}）：${sourceRows.map((s) => `<a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.label)} ${icon('arrowUpRight', 11)}</a>`).join(' · ')}${changedFromWiki ? `<br><span class="acq-wiki-old">BWIKI 原记录：${esc(row.raw)}（已被当期价校正；标记“当期”的片段以活动为准）</span>` : ''}</span></div>` : ''}
      <div class="acq-actions">${row.overlayOnly ? '' : `<a class="acq-source" href="${esc(wikiUrl)}" target="_blank" rel="noopener noreferrer">BWIKI 来源页 ${icon('arrowUpRight', 12)}</a>`}<button type="button" class="quiet-btn acq-calc-link" data-action="open-cost-calculator">去道具价格计算器折算 ${icon('arrowRight', 13)}</button><span>以游戏内 / 当期官方公告为准；活动可能返场或改价</span></div>
    </section>`;
  }
  // ───────────────────────────── 道具价格计算器 / 月度攒灯方案模拟 ─────────────────────────────
  const COST_TIERS = [
    { price: 6, yuanbao: 600 }, { price: 30, yuanbao: 3000 }, { price: 60, yuanbao: 6000 },
    { price: 128, yuanbao: 12800 }, { price: 328, yuanbao: 32800 }, { price: 648, yuanbao: 64800 }
  ];
  function defaultCostCalcState() {
    return {
      baseYuanbaoPerRmb: 100, rechargeMultiplier: 5, lampFace: 1000, lampDiscount: 3,
      ruyiPerLamp: 0.8, ruyiToTong: 1, tongToYuxi: 9,
      weeklyCount: 0, weeklyPrice: 12, weeklyYuanbao: 1200, weeklyMultiplier: 5,
      monthlyCard: false, monthlyPrice: 30, monthlyYuanbao: 3000, monthlyMultiplier: 6,
      tierCounts: [0, 0, 0, 0, 0, 0], tierMultipliers: [1, 1, 1, 1, 1, 1], extraYuanbao: 0,
      landlordBeans: 0, beansPerLamp: 2500, beanLampCap: 30,
      treeDays: 0, treeYuanbaoPerDay: 120, otherLamps: 0, targetLamps: 100,
      customName: '自定义道具', customTotalCny: 0, customQty: 0
    };
  }
  function costFmt(v, digits = 2) {
    if (v === null || v === undefined || !Number.isFinite(Number(v))) return '—';
    // 避免 0.3 / 0.8 * 9 这类二进制小数显示成 3.374999… / 3.37；按展示精度四舍五入。
    const factor = 10 ** digits;
    const rounded = Math.round((Number(v) + Number.EPSILON) * factor) / factor;
    return rounded.toLocaleString('zh-CN', { maximumFractionDigits: digits });
  }
  function costMoney(v) { return v === null || !Number.isFinite(Number(v)) ? '—' : `¥${costFmt(v, 2)}`; }
  function computeCostValues() {
    const c = state.costCalc;
    const yuanbaoPerRmb = c.baseYuanbaoPerRmb * c.rechargeMultiplier;
    const lampYuanbao = c.lampFace * c.lampDiscount / 10;
    const lampRmb = yuanbaoPerRmb > 0 ? lampYuanbao / yuanbaoPerRmb : null;
    const ruyiRmb = lampRmb !== null && c.ruyiPerLamp > 0 ? lampRmb / c.ruyiPerLamp : null;
    const tongRmb = ruyiRmb !== null && c.ruyiToTong > 0 ? ruyiRmb / c.ruyiToTong : null;
    const yuxiRmb = tongRmb !== null && c.tongToYuxi > 0 ? tongRmb * c.tongToYuxi : null;
    const tenRuyi = c.ruyiPerLamp * 10;
    const tenTong = tenRuyi * c.ruyiToTong;
    const tenYuxi = c.tongToYuxi > 0 ? tenTong / c.tongToYuxi : null;
    const customUnitCny = c.customQty > 0 ? c.customTotalCny / c.customQty : null;
    const customUnitYuanbao = customUnitCny !== null && yuanbaoPerRmb > 0 ? customUnitCny * yuanbaoPerRmb : null;
    return { yuanbaoPerRmb, lampYuanbao, lampRmb, ruyiRmb, tongRmb, yuxiRmb, yuxiYuanbao: yuxiRmb !== null ? yuxiRmb * yuanbaoPerRmb : null, tenRuyi, tenTong, tenYuxi, customUnitCny, customUnitYuanbao };
  }
  function computePlanValues() {
    const c = state.costCalc;
    const rates = computeCostValues();
    const tierRows = COST_TIERS.map((tier, i) => {
      const count = Math.max(0, Math.floor(c.tierCounts[i] || 0));
      const multiplier = Math.max(0, Number(c.tierMultipliers[i]) || 0);
      return { ...tier, count, multiplier, ybPer: tier.yuanbao * multiplier, cost: tier.price * count, yb: tier.yuanbao * multiplier * count };
    });
    const weeklyCount = Math.max(0, Math.floor(c.weeklyCount || 0));
    const weeklyCost = weeklyCount * Math.max(0, c.weeklyPrice);
    const weeklyYuanbaoBase = Math.max(0, c.weeklyYuanbao);
    const weeklyMultiplier = Math.max(0, c.weeklyMultiplier || 0);
    const weeklyPerCard = weeklyYuanbaoBase * weeklyMultiplier;
    const weeklyYuanbao = weeklyCount * weeklyPerCard;
    const monthlyCost = c.monthlyCard ? Math.max(0, c.monthlyPrice) : 0;
    const monthlyYuanbaoBase = Math.max(0, c.monthlyYuanbao);
    const monthlyMultiplier = Math.max(0, c.monthlyMultiplier || 0);
    const monthlyPerCard = monthlyYuanbaoBase * monthlyMultiplier;
    const monthlyYuanbao = c.monthlyCard ? monthlyPerCard : 0;
    const tiersCost = tierRows.reduce((n, row) => n + row.cost, 0);
    const tiersYuanbao = tierRows.reduce((n, row) => n + row.yb, 0);
    const totalRmb = weeklyCost + monthlyCost + tiersCost;
    const extraYuanbao = Math.max(0, c.extraYuanbao);
    const rechargeYuanbao = weeklyYuanbao + monthlyYuanbao + tiersYuanbao + extraYuanbao;
    const treeDays = Math.max(0, c.treeDays || 0);
    const treeYuanbaoPerDay = Math.max(0, c.treeYuanbaoPerDay || 0);
    const treeYuanbao = treeDays * treeYuanbaoPerDay;
    const totalYuanbao = rechargeYuanbao + treeYuanbao;
    const lampsByYuanbao = rates.lampYuanbao > 0 ? Math.floor(totalYuanbao / rates.lampYuanbao) : 0;
    const leftoverYuanbao = rates.lampYuanbao > 0 ? totalYuanbao - lampsByYuanbao * rates.lampYuanbao : totalYuanbao;
    const beans = Math.max(0, Math.floor(c.landlordBeans || 0));
    const perLamp = Math.max(1, c.beansPerLamp || 0);
    const beanCap = Math.max(0, Math.floor(c.beanLampCap || 0));
    const beanLamps = Math.min(Math.floor(beans / perLamp), beanCap);
    const otherLamps = Math.max(0, Math.floor(c.otherLamps || 0));
    const totalLamps = lampsByYuanbao + beanLamps + otherLamps;
    const target = Math.max(0, Math.floor(c.targetLamps || 0));
    const gap = Math.max(0, target - totalLamps);
    const extraYuanbaoNeed = gap > 0 && rates.lampYuanbao > 0 ? Math.max(0, gap * rates.lampYuanbao - leftoverYuanbao) : 0;
    const extraRmbNeed = rates.yuanbaoPerRmb > 0 ? extraYuanbaoNeed / rates.yuanbaoPerRmb : null;
    return { rates, tierRows, weeklyCount, weeklyCost, weeklyYuanbaoBase, weeklyMultiplier, weeklyPerCard, weeklyYuanbao, monthlyCost, monthlyYuanbaoBase, monthlyMultiplier, monthlyPerCard, monthlyYuanbao, tiersCost, tiersYuanbao, totalRmb, extraYuanbao, rechargeYuanbao, treeDays, treeYuanbaoPerDay, treeYuanbao, totalYuanbao, lampsByYuanbao, leftoverYuanbao, beans, perLamp, beanCap, beanLamps, otherLamps, totalLamps, target, gap, extraYuanbaoNeed, extraRmbNeed, averageRmb: totalLamps > 0 ? totalRmb / totalLamps : null };
  }
  function renderCostResults() {
    const c = state.costCalc;
    const v = computeCostValues();
    return `<div class="cost-result-grid">
      <article class="cost-result-card is-rate"><span>平均 1 元 → 元宝</span><b>${costFmt(v.yuanbaoPerRmb)} 元宝</b><small>基础 ${costFmt(c.baseYuanbaoPerRmb)} × 倍率 ${costFmt(c.rechargeMultiplier, 2)}</small></article>
      <article class="cost-result-card"><span>1 盏祈福灯</span><b>${costFmt(v.lampYuanbao)} 元宝</b><small>≈ ${costMoney(v.lampRmb)} · 原价 ${costFmt(c.lampFace)} × ${costFmt(c.lampDiscount, 1)} 折</small></article>
      <article class="cost-result-card"><span>1 个如意结</span><b>${costMoney(v.ruyiRmb)}</b><small>≈ ${costFmt(v.ruyiRmb !== null && v.yuanbaoPerRmb ? v.ruyiRmb * v.yuanbaoPerRmb : null)} 元宝 · 每灯出结 ${costFmt(c.ruyiPerLamp)}</small></article>
      <article class="cost-result-card"><span>1 个同心结</span><b>${costMoney(v.tongRmb)}</b><small>1 如意结 = ${costFmt(c.ruyiToTong)} 同心结</small></article>
      <article class="cost-result-card is-yuxi"><span>1 个传世玉玺</span><b>${costMoney(v.yuxiRmb)}</b><small>≈ ${costFmt(v.yuxiYuanbao)} 元宝 · ${costFmt(c.tongToYuxi)} 同心结 = 1 玉玺</small></article>
    </div>
    <div class="cost-chain"><b>换算链：</b>10 盏祈福灯 ≈ <strong>${costFmt(v.tenRuyi)}</strong> 如意结 ≈ <strong>${costFmt(v.tenTong)}</strong> 同心结 ≈ <strong>${costFmt(v.tenYuxi)}</strong> 传世玉玺 <span>（向下取整后才可实际兑换）</span></div>
    <p class="cost-custom-result"><b>其他道具：</b>${esc(c.customName || '自定义道具')} → ${costMoney(v.customUnitCny)} / 个 ≈ ${costFmt(v.customUnitYuanbao)} 元宝 / 个 <small>（按你填的总价 ÷ 数量）</small></p>`;
  }
  function renderPlanResults() {
    const p = computePlanValues();
    const reached = p.totalLamps >= p.target;
    const tierBreakdown = p.tierRows.filter((r) => r.count > 0).map((r) => `${r.price}元档×${r.count}次×${costFmt(r.multiplier)}倍`).join('、') || '未充直购档位';
    const weeklyText = p.weeklyCount ? `周卡 ${p.weeklyCount} 张（每张 ${costFmt(p.weeklyYuanbaoBase)}×${costFmt(p.weeklyMultiplier)}=${costFmt(p.weeklyPerCard)}元宝 → ${costFmt(p.weeklyYuanbao)}元宝）` : '周卡 0 张';
    const monthlyText = p.monthlyCost ? `月卡（${costFmt(p.monthlyYuanbaoBase)}×${costFmt(p.monthlyMultiplier)}=${costFmt(p.monthlyPerCard)}元宝 → ${costFmt(p.monthlyYuanbao)}元宝）` : '月卡不充';
    const tierText = p.tierRows.filter((r) => r.count > 0).map((r) => `${r.price}元档×${r.count}次×${costFmt(r.multiplier)}倍 = ${costFmt(r.yb)}元宝`).join('；') || '档位不充';
    const lampDiscountLabel = costFmt(state.costCalc.lampDiscount, 1);
    return `<div class="plan-result-headline ${reached ? 'is-met' : ''}"><span>预计本月可攒</span><b>${p.totalLamps} 盏祈福灯</b><em>目标 ${p.target} 盏 · ${reached ? `已达标，超出 ${p.totalLamps - p.target} 盏` : `还差 ${p.gap} 盏`}</em></div>
      <div class="plan-result-grid">
        <div><span>本月实付现金</span><b>${costMoney(p.totalRmb)}</b><small>周卡 ${p.weeklyCount} 张 ${costMoney(p.weeklyCost)} · 月卡 ${p.monthlyCost ? costMoney(p.monthlyCost) : '未充'} · 档位 ${costMoney(p.tiersCost)}</small></div>
        <div><span>全部可用于买灯的元宝</span><b>${costFmt(p.totalYuanbao)}</b><small>充值 / 已有 ${costFmt(p.rechargeYuanbao)} + 招财树 ${costFmt(p.treeYuanbao)} · 可买 ${p.lampsByYuanbao} 盏，余 ${costFmt(p.leftoverYuanbao)} 元宝</small></div>
        <div><span>其他途径灯</span><b>${p.beanLamps + p.otherLamps} 盏</b><small>地主豆 ${p.beanLamps} · 其他免费 / 活动 ${p.otherLamps} · 招财树已进元宝池</small></div>
        <div><span>综合平均</span><b>${costMoney(p.averageRmb)} / 盏</b><small>${p.totalLamps ? '总实付 ÷ 总祈福灯' : '暂无祈福灯，无法计算'}</small></div>
      </div>
      <ul class="plan-breakdown">
        <li><b>充值细节：</b>${weeklyText}；${monthlyText}；${tierText}；其他已有元宝 ${costFmt(p.extraYuanbao)}元宝 → 充值合计 <strong>${costFmt(p.rechargeYuanbao)}元宝</strong>。</li>
        <li><b>招财树：</b>${costFmt(p.treeDays)} 天 × ${costFmt(p.treeYuanbaoPerDay)} 元宝/天 = <strong>${costFmt(p.treeYuanbao)}元宝</strong>；<strong>并入元宝池</strong>，不直接记成灯。</li>
        <li><b>全部元宝买灯：</b>${costFmt(p.rechargeYuanbao)} + ${costFmt(p.treeYuanbao)} = <strong>${costFmt(p.totalYuanbao)}元宝</strong>；全部按上方购灯折扣（${lampDiscountLabel} 折，${costFmt(p.rates.lampYuanbao)}元宝/盏）→ <b>${p.lampsByYuanbao}</b> 盏，余 ${costFmt(p.leftoverYuanbao)}元宝。</li>
        <li><b>其他来源：</b>地主豆 ${costFmt(p.beans)} ÷ ${costFmt(p.perLamp)} = ${Math.floor(p.beans / p.perLamp)} 盏，受本月上限 ${p.beanCap} 盏限制实际 <b>${p.beanLamps}</b> 盏；其他免费 / 活动 <b>${p.otherLamps}</b> 盏。</li>
      </ul>
      <p class="plan-verdict">${reached ? `以填写的付出组合已达标；可少换 ${p.totalLamps - p.target} 盏或多攒余量。` : `还差 ${p.gap} 盏：按当前充值效率约需追加 <b>${costMoney(p.extraRmbNeed)}</b>（≈ ${costFmt(p.extraYuanbaoNeed)} 元宝，已抵扣余 ${costFmt(p.leftoverYuanbao)} 元宝）。`}</p>
      <p class="plan-note">所有元宝（充值 / 已有 / 招财树）全部用于按上方购灯折扣买灯（默认 3 折），不另留元宝。模型只做加减乘除：不把“未抽中”的概率当成确定收益；祈愿台 / 翻翻乐等概率途径的保底随当期活动变化，计算结果仅为预算模拟。</p>`;
  }
  function calcField(label, key, unit = '', step = 'any') {
    return `<label class="calc-field"><span>${label}</span><span class="calc-input"><input type="number" min="0" step="${step}" inputmode="decimal" data-cost="${key}" value="${esc(state.costCalc[key])}">${unit ? `<i>${unit}</i>` : ''}</span></label>`;
  }
  function renderCostCalculator() {
    const c = state.costCalc;
    const tiers = COST_TIERS.map((t, i) => `<div class="calc-tier"><span>${t.price} 元档<small>${t.yuanbao} 元宝</small></span><span class="calc-tier-inputs"><input type="number" min="0" step="1" inputmode="numeric" data-cost="tier${i}" value="${esc(c.tierCounts[i])}" aria-label="${t.price}元档充值次数"><i>次</i><input type="number" min="0" step="0.1" inputmode="decimal" data-cost="tierMult${i}" value="${esc(c.tierMultipliers[i])}" aria-label="${t.price}元档元宝倍数"><i>倍</i></span></div>`).join('');
    return `<section class="tool-section cost-calculator" id="costCalculator" aria-labelledby="costCalculatorTitle">
      <div class="section-head"><span class="kicker">RESOURCE VALUE LAB · 道具价值与攒灯模拟</span><h2 id="costCalculatorTitle">充值和祈福，到底值多少钱？ <small>所有参数可改 · 默认只是演示</small></h2><p>第一块用你输入的充值倍率、购灯折扣、出结率、结→玉玺比例，反推 <strong>1 盏祈福灯 / 1 个如意结 / 1 个同心结 / 1 个传世玉玺</strong> 的等价元宝与人民币。第二块把周卡 / 月卡 / 充值档位各自的元宝倍率、地主豆、招财树元宝与活动产出组合起来；<strong>所有元宝（含招财树）全部用于购买上方折扣的祈福灯（默认3折）</strong>，看本月能攒多少灯、离目标还差多少。所有结果只是线性预算模拟，不是官方定价、期货价值或消费建议。</p></div>
      <div class="cost-block">
        <div class="cost-block-title"><h3>① 单价与等价换算</h3><button type="button" class="quiet-btn" data-action="reset-cost-calc">${icon('rotate', 13)} 恢复默认示例</button></div>
        <div class="cost-input-grid">${calcField('基础充值：1元 = ? 元宝', 'baseYuanbaoPerRmb', '元宝', '1')}${calcField('充值倍率（1=原价，5=5倍）', 'rechargeMultiplier', '倍', '0.1')}${calcField('祈福灯原价（元宝/盏）', 'lampFace', '元宝', '1')}${calcField('购灯折扣（折）', 'lampDiscount', '折', '0.1')}${calcField('平均每盏灯出如意结', 'ruyiPerLamp', '个', '0.01')}${calcField('1 如意结 = ? 同心结', 'ruyiToTong', '个', '0.01')}${calcField('? 同心结 = 1 传世玉玺', 'tongToYuxi', '个', '1')}</div>
        <div class="cost-custom-row"><label class="calc-text-field"><span>其他道具名称</span><input type="text" maxlength="30" data-cost="customName" value="${esc(c.customName)}"></label>${calcField('总花费（人民币）', 'customTotalCny', '元', '0.01')}${calcField('总数量', 'customQty', '个', '1')}</div>
        <div id="costResults" class="cost-results">${renderCostResults()}</div>
      </div>
      <div class="cost-block plan-block"><div class="cost-block-title"><h3>② 月度攒灯方案模拟</h3><span>填写充值 + 其他途径 → 看结果</span></div>
        <div class="plan-fields">
          <fieldset><legend>充值：周卡 / 月卡（基础元宝 × 倍率）</legend><div class="calc-field-grid">${calcField('周卡张数', 'weeklyCount', '张', '1')}${calcField('周卡单价', 'weeklyPrice', '元', '0.01')}${calcField('每张周卡元宝', 'weeklyYuanbao', '元宝', '1')}${calcField('周卡倍率', 'weeklyMultiplier', '倍', '0.1')}${calcField('月卡单价', 'monthlyPrice', '元', '0.01')}${calcField('月卡元宝', 'monthlyYuanbao', '元宝', '1')}${calcField('月卡倍率', 'monthlyMultiplier', '倍', '0.1')}<label class="calc-check"><input type="checkbox" data-cost="monthlyCard" ${c.monthlyCard ? 'checked' : ''}><span>本月充月卡</span></label></div><p class="fieldset-note">例：周卡每张 1,200 × 倍率 5 = 6,000元宝；月卡 3,000 × 倍率 6 = 18,000元宝；未充月卡时月卡不产出元宝。</p></fieldset>
          <fieldset><legend>元宝充值档位（次数 × 倍数）</legend><div class="calc-tier-grid">${tiers}</div>${calcField('其他已有 / 额外元宝', 'extraYuanbao', '元宝', '1')}<p class="fieldset-note">每个档位到账 = 标称元宝 × 该档倍数；档位金额为 6/30/60/128/328/648 元。所有到账元宝全部进入灯池买灯。</p></fieldset>
          <fieldset><legend>其他获取途径</legend><div class="calc-field-grid">${calcField('地主豆总数', 'landlordBeans', '豆', '1')}${calcField('每 ? 豆 = 1 灯', 'beansPerLamp', '豆', '1')}${calcField('本月地主豆兑换上限灯数', 'beanLampCap', '盏', '1')}${calcField('摇招财树天数', 'treeDays', '天', '1')}${calcField('招财树平均每天元宝数', 'treeYuanbaoPerDay', '元宝/天', '0.01')}${calcField('其他免费 / 活动灯', 'otherLamps', '盏', '1')}</div><p class="fieldset-note">招财树按“天数 × 每天元宝数”产出元宝，全部并入灯池买灯，不再直接记为灯。</p></fieldset>
          <fieldset><legend>目标与口径</legend>${calcField('想攒多少盏祈福灯', 'targetLamps', '盏', '1')}<p class="fieldset-note">所有元宝（充值 / 已有 / 招财树）全部用于购买上方购灯折扣的灯（默认 3 折 = 300元宝/盏）。地主豆仍按兑灯数计入；缺省值 0 表示不考虑该途径。</p></fieldset>
        </div>
        <div id="planResults" class="plan-results" aria-live="polite">${renderPlanResults()}</div>
      </div>
      <div class="cost-disclaimer">${icon('info', 14)} 计算口径：1 元 = 基础元宝 × 充值倍率（例：基础 100、倍率 5 → 1 元 = 500 元宝）；1 盏灯成本 = 原价 × 购灯折扣 ÷ 10；1 如意结 = 灯成本 ÷ 每灯出结率；同心结按比例换算；1 玉玺 = 同心结成本 × 同心结数。出结率、到账元宝、活动产出都可能波动，结果取理论平均值；实际兑换按游戏内整数与限购规则。请理性消费。</div>
    </section>`;
  }
  function updateCostCalculatorResults() {
    const cr = document.getElementById('costResults');
    if (cr) cr.innerHTML = renderCostResults();
    const pr = document.getElementById('planResults');
    if (pr) pr.innerHTML = renderPlanResults();
  }
  function renderSkillAtlasSection() {
    const families = getSkillFamilies();
    const kindCounts = new Map();
    const tagCounts = new Map();
    for (const f of families) {
      for (const k of f.kindTokens) kindCounts.set(k, (kindCounts.get(k) || 0) + 1);
      for (const t of f.tags) tagCounts.set(t, (tagCounts.get(t) || 0) + 1);
    }
    const kindOptions = SKILL_KIND_ORDER.filter((k) => kindCounts.has(k)).map((k) => `<option value="${esc(k)}" ${state.skillKind === k ? 'selected' : ''}>${esc(k)} · ${kindCounts.get(k)}</option>`).join('');
    const tagOptions = [...tagCounts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'zh-Hans-CN')).map(([t, n]) => `<option value="${esc(t)}" ${state.skillTag === t ? 'selected' : ''}>${esc(t)} · ${n}</option>`).join('');
    const viewSwitch = renderSkillAtlasViewSwitch();
    const viewBody = state.skillAtlasView === 'matrix'
      ? renderSkillAtlasMatrix()
      : `<div class="skill-atlas-controls">
          <div class="search-box skill-atlas-search">${icon('search', 17)}<input id="skillSearch" type="search" value="${esc(state.skillSearch)}" placeholder="搜技能名 / 原文 / 武将 / 标签… 如：权御、孙权、过牌、摸牌" autocomplete="off" aria-label="搜索技能名、技能原文、所属武将与标签"><button type="button" id="skillSearchClear" class="search-clear" data-action="clear-skill-search" aria-label="清空技能搜索" ${state.skillSearch ? '' : 'hidden'}>${icon('close', 14)}</button></div>
          <label class="skill-atlas-select"><span>类型</span><select id="skillKindFilter"><option value="all">全部类型</option>${kindOptions}</select></label>
          <label class="skill-atlas-select"><span>标签</span><select id="skillTagFilter"><option value="all">全部标签</option>${tagOptions}</select></label>
        </div>
        <div id="skillAtlasResults">${renderSkillAtlasResults()}</div>`;
    return `<section class="tool-section skill-atlas-section" id="skillAtlas" aria-labelledby="skillAtlasTitle">
      <div class="section-head"><span class="kicker">SKILL ATLAS · 技能第一视角</span><h2 id="skillAtlasTitle">技能图谱 <small>${families.length} 个技能名 / ${generals.reduce((n, g) => n + g.skills.length, 0)} 条词条</small></h2><p>武将档案是“从将对技能”，这里反过来：<strong>以技能名为主角</strong>。同名、同文的技能合并成一张卡，同名不同版本分别列出原文；每张卡自动归纳可取之处 / 注意代价、相似技能与互补配合，并链接到对应武将。分析是规则推演，不是官方强度榜或胜率。</p></div>
      ${viewSwitch}
      ${viewBody}
    </section>`;
  }

  function buildToolsSearchRecords(tocItems) {
    const records = [];
    const add = (type, title, detail, target, kind = '', value = '', extra = '') => {
      records.push({ type, title, detail, target, kind, value, hay: [type, title, detail, extra].join(' ').toLowerCase() });
    };
    for (const it of tocItems) add('栏目', it.label, it.keywords || '', it.id, 'section', '', it.keywords || '');
    for (const m of mechanics) add('机制', m.name, m.explain, 'glossary', 'mechanic', m.name);
    for (const c of (DATA.concepts && DATA.concepts.concepts) || []) add('概念', c.name, c.explain, 'concepts', 'concept', c.name, c.group);
    for (const g of (DATA.rules && DATA.rules.values) || []) for (const item of g.items || []) add('数值', item.label, `${item.value} · ${item.note}`, 'knowledge', 'section', '', g.group);
    for (const m of (DATA.rules && DATA.rules.modes) || []) add('模式', m.name, `${m.subtitle || ''} · ${m.intro || ''}`, 'modes', 'mode', m.id, `${m.badge || ''} ${Array.isArray(m.rules) ? m.rules.join(' ') : ''}`);
    for (const f of getSkillFamilies()) add('技能', f.name, `${f.ownerNames.join(' / ')} · ${f.tags.join(' / ') || '技能'} · ${f.variants[0] ? f.variants[0].rule : ''}`, 'skillAtlas', 'skill', f.name, `${f.kindTokens.join(' ')} ${f.mechanics.join(' ')} ${f.ruleText}`);
    return records;
  }

  function renderToolsPage() {
    const pxCount = DATA.peixiu ? DATA.peixiu.cells.length : 0;
    const modeCount = DATA.rules ? DATA.rules.modes.length : 0;
    const conceptCount = DATA.concepts ? DATA.concepts.concepts.length : 0;
    const valueCount = DATA.rules ? DATA.rules.values.reduce((n, g) => n + g.items.length, 0) : 0;
    const skillFamilies = getSkillFamilies();
    const toolsToc = [
      { id: 'dataHealth', label: '数据体检与日志', keywords: '数据 完整度 体检 更新 差异 日志 缺失 快照' },
      { id: 'breakthroughTool', label: '界限突破对比', keywords: '界限突破 标准版 对比 界徐盛 界曹休 技能差异 突破点' },
      { id: 'skillAtlas', label: '技能图谱', keywords: '技能 词条 原文 优劣 类似 配合 武将 同将' },
      { id: 'costCalculator', label: '道具价格计算器', keywords: '充值 折 元宝 祈福灯 如意结 同心结 玉玺 周卡 月卡 招财树 地主豆 攒灯 预算 价值' },
      { id: 'peixiuTool', label: '裴秀十六州', keywords: '路线规划 十六州 棋盘 最优路线 司州 并州' },
      { id: 'peixiuMnemonic', label: '口诀与助记图', keywords: '裴秀走地图顺口溜 羊上蚁下 徐娘 青眼 私域流量 州名 谐音 助记图' },
      { id: 'pxGeo', label: '今日方位图', keywords: '中国地图 方位 罗盘 省份 禹贡 九州' },
      { id: 'glossary', label: '官方机制词典', keywords: 'spellnotes 机制 关键词' },
      { id: 'knowledge', label: '数值与概念百科', keywords: '数值 武器 范围 概念 锁定技 技能类型' },
      { id: 'modes', label: '模式规则', keywords: '身份场 斗地主 单骑 国战 排位 欢乐成双 统率三军 山河图' },
      { id: 'resources', label: '资料来源', keywords: '出处 在线参考 BWIKI 官方公告' }
    ];
    toolsSearchRecords = buildToolsSearchRecords(toolsToc);
    return `<div class="page container tools-page">
      <section class="page-head">
        <div><span class="kicker">TOOLBOX &amp; OFFLINE REFERENCE · 研习工具</span><h1>工具与资料，收进本机。</h1><p>这里放着不依赖外站也能用的研习工具与离线资料：<strong>技能图谱</strong>（${skillFamilies.length} 个技能名，按技能看原文 / 优劣 / 相似 / 配合）、<strong>裴秀十六州路线规划器</strong>、${valueCount} 条数值速查、${conceptCount} 条机制概念、${mechanics.length} 条官方机制词典、${modeCount} 种游戏模式规则，以及数据来源索引。外站打不开时，工具和知识点仍然在这里。</p></div>
        <div class="page-head-aside"><div class="page-stamp"><b>${pxCount || '—'}</b><span>州地图</span></div></div>
      </section>
      ${renderFloatingToc(toolsToc, '工具与资料目录')}
      <section class="page-search" id="toolsSearchPanel" aria-label="全工具检索">
        <div class="page-search-row">${icon('search', 19)}<input id="toolsQuickSearch" type="search" value="${esc(state.toolsSearch)}" placeholder="全工具搜索：权御 / 入魔 / 飞扬 / 初始手牌 / 斗地主 / 裴秀…" autocomplete="off" aria-label="检索技能、机制、概念、数值、模式与工具"><button type="button" id="toolsQuickSearchClear" class="search-clear" data-action="clear-tools-search" aria-label="清空工具搜索" ${state.toolsSearch ? '' : 'hidden'}>${icon('close', 14)}</button></div>
        <p class="page-search-hint">可检索全页的 ${skillFamilies.length} 个技能名、机制释义、概念词条、规则数值、游戏模式与工具栏目；结果会带你定位到对应卡片。</p>
        <div id="toolsSearchResults" class="page-search-results" role="region" aria-live="polite" hidden></div>
      </section>
      ${renderDataHealthSection()}
      ${renderBreakthroughTool()}
      ${renderSkillAtlasSection()}
      ${renderCostCalculator()}
      ${renderPeixiuTool()}
      <section class="tool-section glossary-section" id="glossary" aria-labelledby="glossaryTitle">
        <div class="section-head-row"><div class="section-head"><span class="kicker">MECHANICS GLOSSARY · OFFLINE</span><h2 id="glossaryTitle">官方机制词典 · 离线速查 <small>${mechanics.length} 条</small></h2><p>来自 OL 客户端 <code>cha_spell.sgs</code> 的 <code>spellnotes</code>，已清洗为纯文本。技能卡中出现的机制也会自动挂到对应释义。下面的“机制与定位概念”是补充的社区整理素材。</p></div><div class="search-box glossary-search-box">${icon('search', 17)}<input id="glossarySearch" type="search" value="${esc(state.glossarySearch)}" placeholder="搜机制，例如：入魔、拼点…" autocomplete="off" aria-label="搜索机制词典"></div></div>
        <div id="glossaryList">${renderGlossaryList()}</div>
      </section>
      ${renderKnowledgeSection()}
      ${renderModesSection()}
      <section class="tool-section resources-section" id="resources" aria-labelledby="resourcesTitle">
        <div class="section-head"><span class="kicker">SOURCES &amp; FURTHER READING</span><h2 id="resourcesTitle">资料来源与在线参考</h2><p>离线数据与在线延伸阅读分开列出：下载包内的内容无需联网；下面带 ↗ 的链接需要联网才能打开。</p></div>
        <div class="resource-grid">
          <article class="resource-card"><span class="resource-tag">离线 · 官方静态配置</span><h3>游戏原文与地图数据的根</h3><p><code>character.sgs</code>、<code>cha_spell.sgs</code>、<code>list2.sgs</code> 与 <code>cha_spellextend.sgs</code> 是名册、技能原文、皮肤编号和裴秀地图的原始公开配置；应用只保存核对日的整理结果，不依赖联网读取。</p><p class="resource-meta">核对日 ${esc(meta.updatedAt)} · 抓取与字段说明见项目 docs/数据来源.md</p></article>
          <article class="resource-card"><span class="resource-tag">离线 · BWIKI 字段</span><h3>三国杀OL BWIKI</h3><p>武将包、经典品质，以及称号、经典定位、经典画师、形象故事、阵亡台词等字段来自逐页抓取的 BWIKI 武将页（经典旧将能匹配到的页面沿用缓存；没有页面的新增旧将留空或回退官方配置）；机制与定位概念 49 条来自 BWIKI 的概念分类页面。原文与字段保真清洗后写入 data-src/ 下的 JSON。</p><a class="text-link" href="https://wiki.biligame.com/sgsol/" target="_blank" rel="noopener noreferrer">打开 BWIKI · 三国杀OL ${icon('arrowUpRight', 14)}</a></article>
          <article class="resource-card"><span class="resource-tag">规则与数值 · 官方公告 + 社区补注</span><h3>游戏模式与数值来源</h3><p>模式规则以三国杀OL官网《模式介绍》与官方公告为主：斗地主（2023-05-19、2025-09-22）、单骑无双（2024-07-29 维护公告）、国战（2018-11-06 基础规则 / 2019-04-19 鏖战）等；单骑部分细节参考 2024-12 社区攻略并在卡片内标注。每个模式卡片底部逐条列出依据与核对日期。</p><a class="text-link" href="https://www.sanguosha.com/mode" target="_blank" rel="noopener noreferrer">打开官方模式介绍 ${icon('arrowUpRight', 14)}</a></article>
          <article class="resource-card"><span class="resource-tag">离线重实现 · 灵感来源</span><h3>裴秀 · 十六州路线</h3><p>社区工具 peixiu.hmty.top 的玩法呈现给了我们很大帮助。本应用没有整站复制它，而是读取官方 <code>PXcell</code> / <code>PXreward</code> 数据，独立实现了离线路线搜索、状态切换与内容格取走逻辑；原站可作对照与补充阅读。方位图的轮廓来自公开的 DataV.GeoAtlas 省级边界数据（简化示意）。</p><a class="text-link" href="https://peixiu.hmty.top/" target="_blank" rel="noopener noreferrer">打开 peixiu.hmty.top ${icon('arrowUpRight', 14)}</a></article>
          <article class="resource-card"><span class="resource-tag">离线 · 更新工具</span><h3>辉弥天野资源站 · 全量更新</h3><p><a href="https://olziyuan.hmty.top/" target="_blank" rel="noopener noreferrer">olziyuan.hmty.top</a> 展示武将经典原画、头像、信息图与皮肤；本应用使用它同源的官方 <code>character.sgs</code> / <code>cha_spell.sgs</code> 和官方图片入口。全量工具 <code>tools/update_library.py</code> 会筛出正式上线武将（含经典旧将）、同名模式版本只留主版本，补齐缺失原画并重算技能解释。详细步骤、失败处理和 GitHub 链接更换见 <a href="docs/使用手册.html" target="_blank" rel="noopener noreferrer">使用手册</a>。</p><a class="text-link" href="docs/使用手册.html" target="_blank" rel="noopener noreferrer">打开使用手册 ${icon('arrowUpRight', 14)}</a></article>
        </div>
        <p class="resource-note">${icon('info', 15)} 尊重作者与版权：外部网站仅作为参考与链接来源；离线内容取自官方公开静态配置及社区公开 wiki 元数据，仅供个人学习。若需转载、公开分发或商业使用，请先取得相关权利人 / 站点的许可。</p>
      </section>
    </div>`;
  }
  // ───────────────────────────── 总渲染与事件 ─────────────────────────────

  function viewForRoute(r) {
    switch (r.name) {
      case 'home': return renderHome();
      case 'cards': return renderCardsPage();
      case 'card': { const card = CARD_BY_ID.get(r.id); return card ? renderCardDetail(card) : renderNotFound(); }
      case 'generals': return renderGeneralsPage();
      case 'general': { const g = GENERAL_VIEW.get(r.id); return g ? renderGeneralDetail(g) : renderNotFound(); }
      case 'encyclopedia': return renderEncyclopediaPage();
      case 'tools': return renderToolsPage();
      case 'quiz': return renderQuizPage();
      case 'visitors': return renderVisitorsPage();
      default: return renderNotFound();
    }
  }

  let lastRouteName = null;
  function renderApp({ preserveScroll = false, scrollTop = false } = {}) {
    ensureDaily();
    const r = currentRoute();
    // 完成一轮后如果离开自测页，再回来时展示模式选择，而不是上一轮的旧成绩；未完成的进度仍会保留。
    if (r.name === 'quiz' && lastRouteName !== 'quiz' && state.quizSession && state.quizSession.completed) state.quizSession = null;
    lastRouteName = r.name;
    const previousScroll = window.scrollY || 0;
    if (r.name === 'card' && CARD_BY_ID.has(r.id)) {
      if (addUnique(study.viewedCards, r.id)) saveStudy();
      study.lastVisited = { type: 'card', id: r.id };
      saveStudy();
    } else if (r.name === 'general' && GENERAL_VIEW.has(r.id)) {
      if (addUnique(study.viewedGenerals, r.id)) saveStudy();
      study.lastVisited = { type: 'general', id: r.id };
      markDaily('general');
      saveStudy();
    } else if (r.name === 'cards' && state.cardView === 'matrix') {
      markDaily('matrix');
    }
    const body = viewForRoute(r);
    app.innerHTML = `${renderHeader(r)}<main id="main" class="main" tabindex="-1">${body}</main>${renderFooter()}`;
    app.querySelectorAll('textarea.note-textarea').forEach(autoGrowTextarea);
    if (r.name === 'home') document.title = '杀略 · 三国杀OL三国百科全书';
    else if (r.name === 'cards') document.title = '牌堆图谱 · 杀略';
    else if (r.name === 'card') { const c = CARD_BY_ID.get(r.id); document.title = `${c ? c.name : '卡牌'} · 牌堆图谱 · 杀略`; }
    else if (r.name === 'generals') document.title = '武将档案 · 杀略';
    else if (r.name === 'general') { const g = GENERAL_VIEW.get(r.id); document.title = `${g ? g.name : '武将'} · 武将档案 · 杀略`; }
    else if (r.name === 'encyclopedia') document.title = '文史百科 · 杀略';
    else if (r.name === 'tools') document.title = '研习工具 · 杀略';
    else if (r.name === 'quiz') document.title = '自测演练 · 杀略';
    else if (r.name === 'visitors') document.title = '访客记录 · 杀略';
    else document.title = '未找到页面 · 杀略';
    // 路由切换 / 保留滚动位置应是即时的；否则全站 `scroll-behavior: smooth`
    // 会在长页切换时留下“反向滚动”动画，甚至把新页面带离顶部。
    if (scrollTop) window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    else if (preserveScroll) window.scrollTo({ top: previousScroll, left: 0, behavior: 'instant' });
    initPageFeatures();
    if (r.name === 'visitors' && visitorLogEnabled() && !state.visitorData && !state.visitorLoading) {
      let saved = '';
      try { saved = sessionStorage.getItem('shalue.visitor.token') || ''; } catch (err) { /* ignore */ }
      if (saved) { state.visitorToken = saved; loadVisitorLog(saved); }
    }
  }

  function rerenderPreserve() { renderApp({ preserveScroll: true }); }
  function rerenderTop() { renderApp({ scrollTop: true }); }

  function updateCardResultsDom() {
    const target = document.getElementById('cardResults');
    if (target) target.innerHTML = renderCardResults();
  }
  function updateGeneralResultsDom() {
    const target = document.getElementById('generalResults');
    if (target) target.innerHTML = renderGeneralResults();
  }

  // 事件委托：点击
  app.addEventListener('click', (event) => {
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;

    // 技能卡摘要里的武将名也是档案链接：阻止 <summary> 顺带折叠，直接进入武将档案。
    const skillSummaryOwner = target.closest('.skill-atlas-owners a');
    if (skillSummaryOwner) {
      event.preventDefault();
      const href = skillSummaryOwner.getAttribute('href');
      if (href) navigate(href);
      return;
    }

    // 带视图切换的导航链接（例如：去牌阵里核对、打开图鉴）
    const linkWithView = target.closest('a[data-card-view]');
    if (linkWithView) {
      state.cardView = ['grid', 'matrix', 'stats'].includes(linkWithView.dataset.cardView) ? linkWithView.dataset.cardView : 'grid';
      if (state.cardView === 'matrix') state.cardMatrixMode = 'board';
      if (linkWithView.dataset.resetFilters === '1') {
        state.cardCategory = 'all'; state.cardGroup = 'all'; state.cardSearch = '';
      }
      if (linkWithView.dataset.cardCategory) state.cardCategory = linkWithView.dataset.cardCategory;
      if (linkWithView.dataset.cardGroup) state.cardGroup = linkWithView.dataset.cardGroup;
      if (linkWithView.dataset.cardSearch !== undefined) state.cardSearch = linkWithView.dataset.cardSearch;
      if (currentRoute().name === 'cards') {
        event.preventDefault();
        rerenderTop();
      }
      return;
    }

    const tocLink = target.closest('[data-toc-target]');
    if (tocLink) {
      event.preventDefault();
      const el = document.getElementById(tocLink.dataset.tocTarget);
      if (el) {
        scrollToSection(el);
        for (const link of document.querySelectorAll('.page-toc [data-toc-target]')) {
          const on = link === tocLink;
          link.classList.toggle('is-active', on);
          if (on) link.setAttribute('aria-current', 'location'); else link.removeAttribute('aria-current');
        }
      }
      return;
    }

    const cultureJump = target.closest('[data-culture-jump]');
    if (cultureJump) {
      event.preventDefault();
      const el = document.getElementById(cultureJump.dataset.cultureJump);
      if (el) scrollToSection(el);
      return;
    }

    const skillQueryLink = target.closest('[data-skill-query]');
    if (skillQueryLink) {
      event.preventDefault();
      state.skillSearch = skillQueryLink.dataset.skillQuery || '';
      state.skillKind = 'all'; state.skillTag = 'all'; state.skillAtlasLimit = 12; state.skillAtlasView = 'cards';
      const onTools = currentRoute().name === 'tools';
      if (onTools) renderApp({ preserveScroll: true });
      else location.hash = '#/tools';
      let tries = 0;
      const focusAtlas = () => {
        const el = document.getElementById('skillAtlas');
        if (el) {
          scrollToSection(el);
          const input = document.getElementById('skillSearch');
          if (input) input.focus({ preventScroll: true });
        } else if (tries++ < 24) window.setTimeout(focusAtlas, 80);
      };
      window.setTimeout(focusAtlas, onTools ? 50 : 110);
      return;
    }

    const toolJump = target.closest('[data-tools-jump]');
    if (toolJump) {
      event.preventDefault();
      const kind = toolJump.dataset.toolKind || '';
      const value = toolJump.dataset.toolValue || '';
      let rerender = false;
      if (kind === 'mechanic' && mechanics.some((m) => m.name === value)) { state.glossarySearch = value; rerender = true; }
      else if (kind === 'concept') { state.conceptSearch = value; state.conceptGroup = 'all'; rerender = true; }
      else if (kind === 'mode') { state.modeTab = value; rerender = true; }
      else if (kind === 'skill') { state.skillSearch = value; state.skillKind = 'all'; state.skillTag = 'all'; state.skillAtlasLimit = 12; state.skillAtlasView = 'cards'; rerender = true; }
      if (rerender) {
        renderApp({ preserveScroll: true });
        window.setTimeout(() => { const el = document.getElementById(toolJump.dataset.toolTarget); if (el) scrollToSection(el); }, 60);
      } else {
        const el = document.getElementById(toolJump.dataset.toolTarget);
        if (el) scrollToSection(el);
      }
      return;
    }

    const scrollLink = target.closest('[data-scroll-target]');
    if (scrollLink) {
      event.preventDefault();
      const el = document.getElementById(scrollLink.dataset.scrollTarget);
      if (el) scrollToSection(el);
      return;
    }

    const actionEl = target.closest('[data-action]');
    if (!actionEl) return;
    const action = actionEl.dataset.action;
    switch (action) {
      case 'open-about': openAbout(); break;
      case 'open-global-search': openGlobalSearch(); break;
      case 'toggle-skill-bookmark': {
        const name = actionEl.dataset.skill || '';
        const added = toggleBookmark({ key: `skill:${name}`, type: '技能', title: name, route: '#/tools', kind: 'skill', value: name });
        updateBookmarkButton(actionEl, added, '已收藏技能', '收藏技能');
        showToast(added ? `已收藏技能「${name}」` : `已移除技能「${name}」`);
        break;
      }
      case 'toggle-card-bookmark': {
        const id = actionEl.dataset.id || '';
        const card = CARD_BY_ID.get(id);
        if (card) {
          const added = toggleBookmark({ key: `card:${id}`, type: '牌名', title: card.name, route: `#/card/${id}`, kind: 'card', value: id });
          updateBookmarkButton(actionEl, added, '已收藏牌名', '收藏牌名');
          showToast(added ? `已收藏牌名「${card.name}」` : `已移除牌名「${card.name}」`);
        }
        break;
      }
      case 'toggle-general-bookmark': {
        const id = actionEl.dataset.id || '';
        const g = GENERAL_BY_ID.get(id);
        if (g) {
          const added = toggleBookmark({ key: `general:${id}`, type: '武将', title: g.name, route: `#/general/${id}`, kind: 'general', value: id });
          updateBookmarkButton(actionEl, added, '已收藏武将', '收藏武将');
          showToast(added ? `已收藏武将「${g.name}」` : `已移除武将「${g.name}」`);
        }
        break;
      }
      case 'remove-bookmark': {
        const key = actionEl.dataset.key || '';
        if (Array.isArray(study.bookmarks)) { study.bookmarks = study.bookmarks.filter((b) => b.key !== key); saveStudy(); rerenderPreserve(); showToast('已移除书签'); }
        break;
      }
      case 'export-study-markdown': exportStudyMarkdown(); break;
      case 'export-study-sheet': exportStudySheet(); break;
      case 'visitor-login': { const input = document.getElementById('visitorToken'); loadVisitorLog(input ? input.value : ''); break; }
      case 'visitor-refresh': loadVisitorLog(state.visitorToken); break;
      case 'visitor-logout': {
        state.visitorToken = ''; state.visitorData = null; state.visitorError = ''; state.visitorLoading = false;
        try { sessionStorage.removeItem('shalue.visitor.token'); } catch (err) { /* ignore */ }
        const input = document.getElementById('visitorToken'); if (input) input.value = '';
        updateVisitorsDom();
        break;
      }
      case 'visitor-export-csv': exportVisitorsCsv(); break;
      case 'random-breakthrough': {
        const pairs = getBreakthroughPairs();
        const other = pairs.filter((p) => p.key !== state.breakthroughPair);
        if (other.length) { state.breakthroughPair = other[Math.floor(Math.random() * other.length)].key; updateBreakthroughCompareDom(); }
        break;
      }
      case 'set-breakthrough-pair': state.breakthroughPair = actionEl.dataset.pair || state.breakthroughPair; updateBreakthroughCompareDom(); break;
      case 'open-breakthrough-tool': {
        state.breakthroughPair = actionEl.dataset.pair || state.breakthroughPair;
        if (currentRoute().name === 'tools') renderApp({ preserveScroll: true });
        else location.hash = '#/tools';
        scheduleGlobalScroll('breakthroughTool');
        break;
      }
      case 'open-cost-calculator': {
        if (currentRoute().name !== 'tools') location.hash = '#/tools';
        scheduleGlobalScroll('costCalculator');
        break;
      }
      case 'reset-cost-calc': state.costCalc = defaultCostCalcState(); if (currentRoute().name === 'tools') renderApp({ preserveScroll: true }); break;
      case 'close-modal': closeModal(); break;
      case 'scroll-top': window.scrollTo({ top: 0, behavior: 'smooth' }); break;
      case 'clear-culture-search': {
        state.cultureSearch = '';
        const input = document.getElementById('cultureSearch');
        if (input) { input.value = ''; input.focus({ preventScroll: true }); }
        const clear = document.getElementById('cultureSearchClear');
        if (clear) clear.hidden = true;
        renderCultureSearchResults('');
        break;
      }
      case 'close-culture-search': {
        const box = document.getElementById('cultureSearchResults');
        if (box) box.hidden = true;
        break;
      }
      case 'clear-tools-search': {
        state.toolsSearch = '';
        const input = document.getElementById('toolsQuickSearch');
        if (input) { input.value = ''; input.focus({ preventScroll: true }); }
        const clear = document.getElementById('toolsQuickSearchClear');
        if (clear) clear.hidden = true;
        renderToolsSearchResults('');
        break;
      }
      case 'close-tools-search': {
        const box = document.getElementById('toolsSearchResults');
        if (box) box.hidden = true;
        break;
      }
      case 'clear-skill-search': {
        state.skillSearch = ''; state.skillAtlasLimit = 12;
        const input = document.getElementById('skillSearch');
        if (input) { input.value = ''; input.focus({ preventScroll: true }); }
        updateSkillAtlasResultsDom();
        break;
      }
      case 'reset-skill-filters': {
        state.skillSearch = ''; state.skillKind = 'all'; state.skillTag = 'all'; state.skillAtlasLimit = 12;
        rerenderPreserve();
        break;
      }
      case 'load-more-skills': state.skillAtlasLimit += 12; updateSkillAtlasResultsDom(); break;
      case 'home-cta': doHomeAction(nextHomeAction().type); break;
      case 'home-quiz': startQuiz('mixed'); break;
      case 'anchor-prev': study.anchorIndex = (study.anchorIndex - 1 + ANCHORS.length) % ANCHORS.length; saveStudy(); rerenderPreserve(); break;
      case 'anchor-next': study.anchorIndex = (study.anchorIndex + 1) % ANCHORS.length; saveStudy(); rerenderPreserve(); break;
      case 'set-card-view': state.cardView = actionEl.dataset.view || 'grid'; rerenderPreserve(); break;
      case 'set-matrix-mode': state.cardMatrixMode = actionEl.dataset.value === 'by-card' ? 'by-card' : 'board'; updateCardResultsDom(); break;
      case 'set-skill-atlas-view': state.skillAtlasView = actionEl.dataset.view === 'matrix' ? 'matrix' : 'cards'; rerenderPreserve(); break;
      case 'skill-matrix-pick': {
        state.skillAtlasView = 'cards';
        state.skillKind = actionEl.dataset.kind || 'all';
        state.skillTag = actionEl.dataset.tag || 'all';
        state.skillSearch = ''; state.skillAtlasLimit = 12;
        renderApp({ preserveScroll: true });
        window.setTimeout(() => { const el = document.getElementById('skillAtlasResults'); if (el) scrollToSection(el); }, 50);
        break;
      }
      case 'set-card-category': state.cardCategory = actionEl.dataset.value || 'all'; state.cardGroup = 'all'; rerenderPreserve(); break;
      case 'set-card-group': state.cardGroup = actionEl.dataset.value || 'all'; rerenderPreserve(); break;
      case 'reset-card-filters': state.cardCategory = 'all'; state.cardGroup = 'all'; state.cardSearch = ''; rerenderPreserve(); break;
      case 'clear-card-search': {
        state.cardSearch = '';
        const input = document.getElementById('cardSearch');
        if (input) { input.value = ''; input.focus({ preventScroll: true }); }
        const clear = document.getElementById('cardSearchClear');
        if (clear) clear.hidden = true;
        updateCardResultsDom();
        break;
      }
      case 'set-general-faction': state.generalFaction = actionEl.dataset.value || 'all'; state.generalLimit = 24; rerenderPreserve(); break;
      case 'set-general-year': state.generalYear = actionEl.dataset.value || 'all'; state.generalLimit = 24; rerenderPreserve(); break;
      case 'set-general-scope': state.generalScope = actionEl.dataset.value || 'all'; state.generalLimit = 24; rerenderPreserve(); break;
      case 'peixiu-state': state.peixiu = { mapId: Number(actionEl.dataset.map), start: null, removed: [] }; rerenderPreserve(); break;
      case 'peixiu-geo': state.peixiu = { mapId: Number(actionEl.dataset.map), start: null, removed: [] }; rerenderPreserve(); window.setTimeout(() => { const el = document.getElementById('peixiuTool'); if (el) scrollToSection(el); }, 0); break;
      case 'set-concept-group': state.conceptGroup = actionEl.dataset.value || 'all'; rerenderPreserve(); break;
      case 'set-mode-tab': state.modeTab = actionEl.dataset.mode || 'identity'; rerenderPreserve(); break;
      case 'peixiu-reset': state.peixiu.start = null; state.peixiu.removed = []; rerenderPreserve(); break;
      case 'peixiu-cell': {
        const cell = Number(actionEl.dataset.cell);
        const map = pxPrepare(state.peixiu.mapId);
        if (!map || !map.cellSet.has(cell)) break;
        state.peixiu.start = cell;
        if (map.specialCells.some((s) => s.cellId === cell) && !state.peixiu.removed.includes(cell)) state.peixiu.removed.push(cell);
        rerenderPreserve();
        break;
      }
      case 'load-more-generals': state.generalLimit += 24; updateGeneralResultsDom(); break;
      case 'reset-general-filters': state.generalFaction = 'all'; state.generalYear = 'all'; state.generalFamily = 'all'; state.generalRole = 'all'; state.generalScope = 'all'; state.generalSearch = ''; state.generalLimit = 24; rerenderPreserve(); break;
      case 'clear-general-search': {
        state.generalSearch = '';
        state.generalLimit = 24;
        const input = document.getElementById('generalSearch');
        if (input) { input.value = ''; input.focus({ preventScroll: true }); }
        const clear = document.getElementById('generalSearchClear');
        if (clear) clear.hidden = true;
        updateGeneralResultsDom();
        break;
      }
      case 'toggle-mastered-card': {
        const id = actionEl.dataset.id; const c = CARD_BY_ID.get(id); if (!c) break;
        const now = toggleInList(study.masteredCards, id); saveStudy(); rerenderPreserve(); showToast(now ? `已熟记「${c.name}」` : `已取消「${c.name}」的熟记标记`); break;
      }
      case 'toggle-mastered-general': {
        const id = actionEl.dataset.id; const g = GENERAL_VIEW.get(id); if (!g) break;
        const now = toggleInList(study.masteredGenerals, id); saveStudy(); rerenderPreserve(); showToast(now ? `已掌握「${g.name}」` : `已取消「${g.name}」的掌握标记`); break;
      }
      case 'open-workshop': openWorkshop(actionEl.dataset.mode || 'import', actionEl.dataset.id || null); break;
      case 'open-skin': openLightbox(actionEl.dataset.general, Number(actionEl.dataset.index)); break;
      case 'delete-custom-general': {
        const id = actionEl.dataset.id; const g = GENERAL_VIEW.get(id);
        if (!g || !g.custom) break;
        if (!window.confirm(`确定删除自建武将「${g.name}」吗？\n它的总体心得、技能笔记、自建图片与原画都会一并从本机删除，且无法恢复。`)) break;
        study.customGenerals = study.customGenerals.filter((x) => x.id !== id);
        Object.keys(study.notes).forEach((k) => { if (k === `g:${id}` || k.startsWith(`s:${id}::`)) delete study.notes[k]; });
        study.viewedGenerals = study.viewedGenerals.filter((x) => x !== id);
        study.masteredGenerals = study.masteredGenerals.filter((x) => x !== id);
        if (study.lastVisited && study.lastVisited.type === 'general' && study.lastVisited.id === id) study.lastVisited = null;
        rebuildLibrary(); saveStudy();
        state.generalLimit = 24;
        showToast(`已删除「${g.name}」`);
        if (currentRoute().name === 'general') navigate('#/generals'); else rerenderPreserve();
        break;
      }
      case 'start-quiz': startQuiz(actionEl.dataset.mode || 'mixed'); break;
      case 'next-culture-idiom': encyclopediaIdiomOffset += 1; rerenderPreserve(); break;
      case 'search-skill-from-encyclopedia': {
        state.generalFaction = 'all'; state.generalYear = 'all'; state.generalFamily = 'all'; state.generalRole = 'all'; state.generalScope = 'all';
        state.generalSearch = String(actionEl.dataset.value || ''); state.generalLimit = 24;
        if (currentRoute().name === 'generals') rerenderTop(); else navigate('#/generals');
        break;
      }
      case 'answer-quiz': answerQuiz(Number(actionEl.dataset.choice)); break;
      case 'next-quiz': nextQuiz(); break;
      case 'restart-quiz': if (state.quizSession) startQuiz(state.quizSession.mode); break;
      case 'leave-quiz': state.quizSession = null; rerenderTop(); break;
      case 'clear-mistake-book':
        if (window.confirm('确定清空错题本？这不会清除自测统计、笔记或已掌握标记。')) {
          study.mistakeBook = {};
          saveStudy();
          rerenderTop();
          showToast('错题本已清空');
        }
        break;
      default: break;
    }
  });

  // 输入：搜索局部刷新；笔记实时保存、自动增高
  app.addEventListener('input', (event) => {
    const target = event.target;
    if (target instanceof HTMLTextAreaElement) {
      if (target.dataset.noteGeneral) {
        setStudyNote(`g:${target.dataset.noteGeneral}`, target.value);
        updateNoteUiForTextarea(target);
        autoGrowTextarea(target);
        return;
      }
      if (target.dataset.noteSkill) {
        const g = GENERAL_BY_ID.get(target.dataset.noteSkill);
        const idx = Number(target.dataset.skillIndex);
        if (g && g.skills[idx]) {
          setStudyNote(`s:${g.id}::${g.skills[idx].name}`, target.value);
          updateNoteUiForTextarea(target);
          autoGrowTextarea(target);
        }
        return;
      }
      return;
    }
    if (!(target instanceof HTMLInputElement)) return;
    if (target.dataset.cost) {
      const key = target.dataset.cost;
      if (/^tierMult\d+$/.test(key)) {
        const i = Number(key.slice(8));
        if (Number.isInteger(i) && i >= 0 && i < state.costCalc.tierMultipliers.length) state.costCalc.tierMultipliers[i] = Math.max(0, Number(target.value) || 0);
      } else if (/^tier\d+$/.test(key)) {
        const i = Number(key.slice(4));
        if (Number.isInteger(i) && i >= 0 && i < state.costCalc.tierCounts.length) state.costCalc.tierCounts[i] = Math.max(0, Math.floor(Number(target.value) || 0));
      } else if (key === 'monthlyCard') {
        state.costCalc.monthlyCard = target.checked;
      } else if (key === 'customName') {
        state.costCalc.customName = target.value.slice(0, 30);
      } else if (Object.prototype.hasOwnProperty.call(state.costCalc, key)) {
        state.costCalc[key] = Math.max(0, Number(target.value) || 0);
      }
      updateCostCalculatorResults();
      return;
    }
    if (target.id === 'cultureSearch') {
      state.cultureSearch = target.value;
      const clear = document.getElementById('cultureSearchClear');
      if (clear) clear.hidden = !target.value;
      renderCultureSearchResults(target.value);
    } else if (target.id === 'toolsQuickSearch') {
      state.toolsSearch = target.value;
      const clear = document.getElementById('toolsQuickSearchClear');
      if (clear) clear.hidden = !target.value;
      renderToolsSearchResults(target.value);
    } else if (target.id === 'skillSearch') {
      state.skillSearch = target.value;
      state.skillAtlasLimit = 12;
      updateSkillAtlasResultsDom();
    } else if (target.id === 'cardSearch') {
      state.cardSearch = target.value;
      const clear = document.getElementById('cardSearchClear');
      if (clear) clear.hidden = !target.value;
      updateCardResultsDom();
    } else if (target.id === 'generalSearch') {
      state.generalSearch = target.value;
      state.generalLimit = 24;
      const clear = document.getElementById('generalSearchClear');
      if (clear) clear.hidden = !target.value;
      updateGeneralResultsDom();
    } else if (target.id === 'culturePersonFilter') {
      const query = target.value.trim().toLowerCase();
      const cards = [...document.querySelectorAll('#cultureAllPeopleGrid [data-figure-card]')];
      let shown = 0;
      for (const card of cards) {
        const visible = !query || (card.dataset.figureSearch || '').includes(query);
        card.hidden = !visible;
        if (visible) shown += 1;
      }
      const count = document.getElementById('culturePersonCount');
      if (count) count.textContent = query ? `显示 ${shown} / ${cards.length} 组` : `显示 ${cards.length} 组`;
    } else if (target.id === 'glossarySearch') {
      state.glossarySearch = target.value;
      const list = document.getElementById('glossaryList');
      if (list) list.innerHTML = renderGlossaryList();
    } else if (target.id === 'conceptSearch') {
      state.conceptSearch = target.value;
      const list = document.getElementById('conceptList');
      if (list) list.innerHTML = renderConceptList();
    }
  });
  app.addEventListener('change', (event) => {
    const target = event.target;
    if (target instanceof HTMLSelectElement && target.id === 'generalFamily') {
      state.generalFamily = target.value || 'all'; state.generalLimit = 24; rerenderPreserve();
    } else if (target instanceof HTMLSelectElement && target.id === 'generalRole') {
      state.generalRole = target.value || 'all'; state.generalLimit = 24; rerenderPreserve();
    } else if (target instanceof HTMLSelectElement && target.id === 'skillKindFilter') {
      state.skillKind = target.value || 'all'; state.skillAtlasLimit = 12; updateSkillAtlasResultsDom();
    } else if (target instanceof HTMLSelectElement && target.id === 'skillTagFilter') {
      state.skillTag = target.value || 'all'; state.skillAtlasLimit = 12; updateSkillAtlasResultsDom();
    } else if (target instanceof HTMLSelectElement && target.id === 'breakthroughPairSelect') {
      state.breakthroughPair = target.value; updateBreakthroughCompareDom();
    }
  });

  // 搜索框内按 Esc 清空
  app.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      const input = event.target;
      if (input instanceof HTMLInputElement && input.id === 'cardSearch' && input.value) {
        state.cardSearch = ''; input.value = ''; const clear = document.getElementById('cardSearchClear'); if (clear) clear.hidden = true; updateCardResultsDom();
      } else if (input instanceof HTMLInputElement && input.id === 'generalSearch' && input.value) {
        state.generalSearch = ''; state.generalLimit = 24; input.value = ''; const clear = document.getElementById('generalSearchClear'); if (clear) clear.hidden = true; updateGeneralResultsDom();
      } else if (input instanceof HTMLInputElement && input.id === 'cultureSearch' && input.value) {
        state.cultureSearch = ''; input.value = ''; const clear = document.getElementById('cultureSearchClear'); if (clear) clear.hidden = true; renderCultureSearchResults('');
      } else if (input instanceof HTMLInputElement && input.id === 'toolsQuickSearch' && input.value) {
        state.toolsSearch = ''; input.value = ''; const clear = document.getElementById('toolsQuickSearchClear'); if (clear) clear.hidden = true; renderToolsSearchResults('');
      } else if (input instanceof HTMLInputElement && input.id === 'skillSearch' && input.value) {
        state.skillSearch = ''; state.skillAtlasLimit = 12; input.value = ''; updateSkillAtlasResultsDom();
      }
    } else if (event.key === 'Enter' && event.target instanceof HTMLInputElement && (event.target.id === 'cultureSearch' || event.target.id === 'toolsQuickSearch')) {
      const first = document.querySelector(event.target.id === 'cultureSearch' ? '#cultureSearchResults .search-result-item' : '#toolsSearchResults .search-result-item');
      if (first) { event.preventDefault(); first.click(); }
    } else if (event.key === 'Enter' && event.target instanceof HTMLInputElement && event.target.id === 'visitorToken') {
      event.preventDefault(); loadVisitorLog(event.target.value);
    }
  });

  // 弹窗：数据说明、武将工坊、皮肤大图；关闭与焦点循环
  modalRoot.addEventListener('click', (event) => {
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;
    if (target.matches('.modal-backdrop') || target.closest('[data-action="close-modal"]')) { closeModal(); return; }
    const actionEl = target.closest('[data-action]');
    if (!actionEl) return;
    const action = actionEl.dataset.action;
    if (action === 'global-pick') {
      openGlobalRecord(globalSearchRecords[Number(actionEl.dataset.index)]);
    } else if (action === 'global-suggest') {
      state.globalSearch = actionEl.dataset.query || '';
      const input = document.getElementById('globalSearch');
      if (input) { input.value = state.globalSearch; input.focus(); }
      updateGlobalSearchResultsDom();
    } else if (action === 'workshop-tab') {
      const editId = actionEl.dataset.editId || document.getElementById('manualEditId')?.value || null;
      const mode = actionEl.dataset.mode === 'manual' ? 'manual' : 'import';
      renderWorkshopModal(mode, mode === 'manual' ? editId : null);
    } else if (action === 'fill-import-template' || action === 'run-import') {
      handleImportClick(action, actionEl);
    } else if (action === 'download-backup') {
      downloadBackup();
    } else if (action === 'add-skill-row') {
      const wrap = document.getElementById('skillRows');
      if (wrap) { wrap.insertAdjacentHTML('beforeend', skillRowHtml({})); wrap.lastElementChild?.querySelector('input')?.focus(); }
    } else if (action === 'remove-skill-row') {
      const rows = modalRoot.querySelectorAll('#skillRows .skill-edit-row');
      if (rows.length <= 1) { showToast('至少保留一个技能'); return; }
      actionEl.closest('.skill-edit-row')?.remove();
    } else if (action === 'remove-draft-skin') {
      const i = Number(actionEl.dataset.index);
      if (Number.isInteger(i) && i >= 0) { workshopDraft.skins.splice(i, 1); refreshDraftSkinsUi(); }
    } else if (action === 'skin-prev') {
      stepLightbox(-1);
    } else if (action === 'skin-next') {
      stepLightbox(1);
    }
  });
  modalRoot.addEventListener('submit', updateManualSubmit);
  modalRoot.addEventListener('input', (event) => {
    const t = event.target;
    if (t instanceof HTMLInputElement && t.id === 'globalSearch') {
      state.globalSearch = t.value;
      updateGlobalSearchResultsDom();
    }
  });
  modalRoot.addEventListener('change', (event) => {
    const t = event.target;
    if (t instanceof HTMLSelectElement && t.id === 'globalSearchType') {
      state.globalType = t.value || 'all';
      updateGlobalSearchResultsDom();
    }
  });
  modalRoot.addEventListener('change', async (event) => {
    const t = event.target;
    if (!(t instanceof HTMLInputElement)) return;
    if (t.id === 'importFile') {
      const file = t.files && t.files[0]; if (!file) return;
      if (file.size > 20 * 1024 * 1024) { showToast('JSON 文件过大（最多 20 MB）；可以把图片改成链接或分批导入'); t.value = ''; return; }
      try {
        const text = await file.text();
        const ta = document.getElementById('importText'); if (ta) ta.value = text;
        const info = document.getElementById('importFileInfo'); if (info) info.textContent = `已读取 ${file.name} · ${(file.size / 1024).toFixed(1)} KB`;
      } catch (err) { showToast('读取文件失败：' + err.message); }
    } else if (t.id === 'manualPortrait') {
      const file = t.files && t.files[0]; if (!file) return;
      try {
        const res = await compressImageFile(file, 900, 0.8);
        workshopDraft.art = res.data; workshopDraft.portraitName = `${file.name}（已压缩保存）`;
        const info = document.getElementById('manualPortraitInfo'); if (info) info.textContent = workshopDraft.portraitName;
        const img = document.getElementById('manualPortraitPreview'); if (img) { img.src = res.data; img.hidden = false; }
        showToast('经典原画已压缩并放入草稿；提交表单后保存');
      } catch (err) { showToast('原画处理失败：' + err.message); t.value = ''; }
    } else if (t.id === 'manualSkins') {
      const files = [...(t.files || [])]; if (!files.length) return;
      const remain = 24 - workshopDraft.skins.length;
      if (remain <= 0) { showToast('最多添加 24 张皮肤'); t.value = ''; return; }
      let added = 0;
      for (const file of files.slice(0, remain)) {
        try { const res = await compressImageFile(file, 900, 0.8); workshopDraft.skins.push({ name: res.baseName, image: res.data }); added += 1; }
        catch (err) { showToast(`「${file.name}」未添加：${err.message}`); }
      }
      refreshDraftSkinsUi(); t.value = '';
      if (added) showToast(`已添加 ${added} 张皮肤到草稿；提交表单后保存`);
      if (files.length > remain) showToast('皮肤已达上限，只保留了前 24 张');
    }
  });
  document.addEventListener('keydown', (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault(); openGlobalSearch(); return;
    }
    if (event.key === 'Enter' && event.target instanceof HTMLInputElement && event.target.id === 'globalSearch') {
      event.preventDefault();
      const first = document.querySelector('#globalSearchResults [data-action="global-pick"]');
      if (first) first.click();
      return;
    }
    if (!modalRoot.innerHTML) return;
    if (lightboxState && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) { event.preventDefault(); stepLightbox(event.key === 'ArrowLeft' ? -1 : 1); return; }
    if (event.key === 'Escape') { event.preventDefault(); closeModal(); return; }
    if (event.key === 'Tab') {
      const focusables = [...modalRoot.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')].filter((el) => !el.disabled && el.offsetParent !== null);
      if (!focusables.length) return;
      const first = focusables[0], last = focusables[focusables.length - 1];
      const active = document.activeElement;
      if (!focusables.includes(active)) { event.preventDefault(); (event.shiftKey ? last : first).focus(); }
      else if (event.shiftKey && active === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && active === last) { event.preventDefault(); first.focus(); }
    }
  });

  window.addEventListener('scroll', queueTocUpdate, { passive: true });
  window.addEventListener('resize', () => { measureStickyChrome(); queueTocUpdate(); }, { passive: true });
  window.addEventListener('hashchange', () => { closeModal(); renderApp({ scrollTop: true }); });

  // 初次进入：没有 hash 时落在首页
  rebuildLibrary();
  ensureDaily();
  recordVisit();
  renderApp();
})();
