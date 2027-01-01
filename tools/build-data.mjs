// 合并并校验 data-src/*.json，生成浏览器可直接加载的 js/data.js。
// 运行：node tools/build-data.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const readJSON = (name) => JSON.parse(fs.readFileSync(path.join(root, 'data-src', name), 'utf8'));
const cardsSrc = readJSON('cards.json');
const generalsSrc = readJSON('generals.json');
const quizzesSrc = readJSON('quizzes.json');
const peixiuSrc = readJSON('peixiu.json');
const rulesSrc = readJSON('rules.json');
const conceptsSrc = readJSON('concepts.json');
const chinaMapSrc = readJSON('china-map.json');
const pinyinMap = readJSON('pinyin-map.json');
const cultureSrc = readJSON('culture.json');
const rhymesSrc = readJSON('rhymes.json');
const acquisitionsSrc = readJSON('acquisitions.json');

const SUITS = ['heart', 'diamond', 'club', 'spade'];
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const CATEGORY_ORDER = ['basic', 'trick', 'equip'];

const fail = (message) => { throw new Error(`[数据校验失败] ${message}`); };
const assert = (condition, message) => { if (!condition) fail(message); };
const assetExists = (rel) => fs.existsSync(path.join(root, ...rel.split('/')));

// ---------- 卡牌与牌堆 ----------
assert(cardsSrc.cards.length === 43, `牌名数量应为 43，实际 ${cardsSrc.cards.length}`);
const cardByName = new Map();
for (const card of cardsSrc.cards) {
  assert(card.id && card.name && card.glyph, `卡牌缺少基础字段：${JSON.stringify(card)}`);
  assert(!cardByName.has(card.name), `卡名重复：${card.name}`);
  cardByName.set(card.name, card);
  assert(cardsSrc.groups[card.group], `${card.name} 的 group 不存在：${card.group}`);
  assert(cardsSrc.groups[card.group].category === card.category, `${card.name} 的 category 与 group 不一致`);
  assert(Number.isInteger(card.count) && card.count > 0, `${card.name} 的 count 无效`);
  assert(Array.isArray(card.keyPoints) && card.keyPoints.length >= 2, `${card.name} 缺少记忆要点`);
  assert(card.memory && card.desc, `${card.name} 缺少描述或记忆句`);
  const art = `assets/cards/${card.id}.webp`;
  assert(assetExists(art), `${card.name} 缺少牌面原画 ${art}`);
  card.art = `assets/cards/${card.id}.webp`;
}
const deck = [];
for (const rank of RANKS) {
  const row = cardsSrc.deckRows[rank];
  assert(row, `牌阵缺少点数行 ${rank}`);
  for (const suit of SUITS) {
    const names = (row[suit] || '').split(',').map((s) => s.trim()).filter(Boolean);
    for (const name of names) {
      const card = cardByName.get(name);
      assert(card, `牌阵里的牌名不存在：${name}（${rank}/${suit}）`);
      deck.push({ suit, rank, name, cardId: card.id });
    }
  }
}
assert(deck.length === 160, `牌堆应为 160 张，实际 ${deck.length}`);
const actualCounts = new Map();
const bySuit = Object.fromEntries(SUITS.map((s) => [s, 0]));
const byRank = Object.fromEntries(RANKS.map((r) => [r, 0]));
const byCategory = Object.fromEntries(CATEGORY_ORDER.map((c) => [c, 0]));
for (const d of deck) {
  actualCounts.set(d.name, (actualCounts.get(d.name) || 0) + 1);
  bySuit[d.suit] += 1;
  byRank[d.rank] += 1;
  byCategory[cardByName.get(d.name).category] += 1;
}
for (const card of cardsSrc.cards) {
  assert((actualCounts.get(card.name) || 0) === card.count, `${card.name} 的 count=${card.count}，牌阵中实际 ${actualCounts.get(card.name) || 0}`);
}
for (const suit of SUITS) assert(bySuit[suit] === 40, `${suit} 花色应 40 张，实际 ${bySuit[suit]}`);
for (const rank of RANKS) assert(byRank[rank] === (rank === '2' || rank === 'Q' ? 14 : 12), `点数 ${rank} 数量异常：${byRank[rank]}`);
assert(byCategory.basic === 85 && byCategory.trick === 50 && byCategory.equip === 25, `大类数量异常：${JSON.stringify(byCategory)}`);

// ---------- 武将（全量已上线武将库，含经典旧将） ----------
assert(generalsSrc.meta.count === generalsSrc.generals.length, `meta.count 与武将数量不一致：${generalsSrc.meta.count} / ${generalsSrc.generals.length}`);
assert(generalsSrc.generals.length >= 600, `全量武将过少：${generalsSrc.generals.length}`);
const generalIds = new Set();
const generalNames = new Set();
let skillCount = 0;
const skillNames = new Set();
const generals = generalsSrc.generals;
const yearCount = new Map();
for (const g of generals) {
  assert(g.id && g.name && g.tagline && g.summary && g.bio, `武将基础信息缺失：${g.id}`);
  assert(!generalIds.has(g.id), `武将 id 重复：${g.id}`);
  generalIds.add(g.id);
  assert(!generalNames.has(g.name), `武将名重复：${g.name}`);
  generalNames.add(g.name);
  assert(generalsSrc.factions[g.faction], `${g.name} 的势力不存在：${g.faction}`);
  assert(Number.isInteger(g.hp) && g.hp > 0, `${g.name} 的体力无效`);
  assert(typeof g.releaseDate === 'string', `${g.name} 的 releaseDate 不是字符串`);
  assert(g.releaseDate === '' || /^\d{4}-\d{2}-\d{2}$/.test(g.releaseDate), `${g.name} 的 releaseDate 无效`);
  if (g.releaseDate) {
    assert(g.releaseDate >= generalsSrc.meta.dateFrom && g.releaseDate <= generalsSrc.meta.dateTo, `${g.name} 上线日期超出范围：${g.releaseDate}`);
    assert(Number(g.releaseDate.slice(0, 4)) === g.year, `${g.name} 的 year 与 releaseDate 不一致`);
  } else {
    assert(g.year === 0, `${g.name} 无 releaseDate 时 year 应为 0`);
  }
  assert(g.quality && g.pack && g.family, `${g.name} 缺少品质或扩展系列`);
  assert(Array.isArray(g.roles), `${g.name} 的 roles 不是数组`);
  assert(typeof g.honor === 'string' && typeof g.quote === 'string' && g.wikiTitle, `${g.name} 缺少社区元数据字段`);
  assert(g.artist, `${g.name} 缺少画师署名（可用“未署名”）`);
  yearCount.set(g.year, (yearCount.get(g.year) || 0) + 1);
  assert(assetExists(g.art), `${g.name} 缺少原画 ${g.art}`);
  assert(Array.isArray(g.skills) && g.skills.length > 0, `${g.name} 没有技能`);
  assert(Array.isArray(g.guide) && g.guide.length >= 2, `${g.name} 缺少上手速览`);
  for (const s of g.skills) {
    assert(s.id && s.name && s.kind && s.timing && s.rule, `${g.name}/${s.name || '?'} 字段不全`);
    assert(Array.isArray(s.tags) && s.tags.length > 0, `${g.name}/${s.name} 缺少标签`);
    assert(Array.isArray(s.mechanics), `${g.name}/${s.name} 的 mechanics 不是数组`);
    skillNames.add(s.name);
    skillCount += 1;
  }
  assert(Array.isArray(g.skins), `${g.name} 的 skins 不是数组`);
  for (const skin of g.skins) {
    assert(skin.id && skin.name && skin.file, `${g.name} 的皮肤字段不全`);
    assert(assetExists(skin.file), `${g.name} 缺少皮肤图 ${skin.file}`);
  }
}
assert(skillCount === generalsSrc.meta.skillCount, `技能词条与 meta.skillCount 不一致：${skillCount} / ${generalsSrc.meta.skillCount}`);
assert(skillNames.size === generalsSrc.meta.uniqueSkillCount, `不重复技能名与 meta.uniqueSkillCount 不一致：${skillNames.size} / ${generalsSrc.meta.uniqueSkillCount}`);
assert(generalsSrc.mechanics.length >= 20, `机制词典条目过少：${generalsSrc.mechanics.length}`);
assert(new Set(generalsSrc.mechanics.map((x) => x.name)).size === generalsSrc.mechanics.length, '机制词典名称重复');
for (const g of generals) for (const s of g.skills) for (const m of s.mechanics) {
  assert(generalsSrc.mechanics.some((x) => x.name === m), `${g.name}/${s.name} 引用了未知机制 ${m}`);
}

// 技能原文占位符 / 清理残留 与“技能里提到的技能”引用解释
const RESIDUAL_SKILL_TEXT = /\{[^{}]*\}|<[^>]+>|&nbsp;|&[a-z]+;|[“「『（【《]\s+|\s+[”」』）】》]|\s+[，。；：、！？]|"|[\u4e00-\u9fff]:\s*/i;
let skillRefCount = 0, skillsWithRefs = 0;
let skillVariantCount = 0, skillsWithVariants = 0;
let skillGrantGroupCount = 0, skillGrantItemCount = 0, skillsWithGrantGroups = 0;
for (const g of generals) for (const s of g.skills) {
  assert(!RESIDUAL_SKILL_TEXT.test(s.rule), `${g.name}/${s.name} 的原文仍有占位符或 HTML 残留：${s.rule}`);
  assert(Array.isArray(s.references), `${g.name}/${s.name} 缺少 references 数组`);
  assert(Array.isArray(s.variants), `${g.name}/${s.name} 缺少 variants 数组`);
  const seenVariantLabels = new Set();
  for (const variant of s.variants) {
    assert(variant.key && variant.label && variant.condition && variant.rule && variant.sourceName && Number.isInteger(variant.sourceId), `${g.name}/${s.name} 的修改后描述字段不全`);
    assert(['ap', 'aq', 'ar', 'derived'].includes(variant.key), `${g.name}/${s.name} 的修改后描述 key 无效：${variant.key}`);
    assert(!RESIDUAL_SKILL_TEXT.test(variant.rule), `${g.name}/${s.name} → ${variant.label} 的修改后描述仍有占位符或排版残留`);
    assert(variant.rule !== s.rule, `${g.name}/${s.name} → ${variant.label} 的修改后描述与原文相同`);
    assert(!seenVariantLabels.has(variant.label), `${g.name}/${s.name} 的修改后描述 label 重复：${variant.label}`);
    seenVariantLabels.add(variant.label);
    skillVariantCount += 1;
  }
  if (s.variants.length) skillsWithVariants += 1;
  assert(Array.isArray(s.grantGroups), `${g.name}/${s.name} 缺少 grantGroups 数组`);
  for (const group of s.grantGroups) {
    assert(group.key && group.title && group.summary && group.source && typeof group.collapsible === 'boolean' && Array.isArray(group.items) && group.items.length > 0, `${g.name}/${s.name} 的可获得技能组字段不全`);
    assert(group.sourceUrl === undefined || typeof group.sourceUrl === 'string', `${g.name}/${s.name} 的可获得技能组 sourceUrl 无效`);
    for (const item of group.items) {
      assert(item.trigger && Number.isInteger(item.id) && item.id > 0 && item.name && item.rule, `${g.name}/${s.name} → ${group.title} 的技能项字段不全`);
      assert(typeof item.ownerId === 'string' && typeof item.ownerName === 'string', `${g.name}/${s.name} → ${item.name} 的归属字段类型错误`);
      assert(!RESIDUAL_SKILL_TEXT.test(item.rule), `${g.name}/${s.name} → ${group.title}/${item.name} 的原文仍有占位符或排版残留`);
      if (item.ownerId) assert(generals.some((x) => x.id === item.ownerId && x.name === item.ownerName), `${g.name}/${s.name} → ${item.name} 的归属武将不存在`);
      skillGrantItemCount += 1;
    }
    skillGrantGroupCount += 1;
  }
  if (s.grantGroups.length) skillsWithGrantGroups += 1;
  const seenRefIds = new Set();
  for (const ref of s.references) {
    assert(Number.isInteger(ref.id) && ref.id > 0 && ref.name && ref.rule, `${g.name}/${s.name} 的技能引用字段不全`);
    assert(typeof ref.ownerId === 'string' && typeof ref.ownerName === 'string', `${g.name}/${s.name} → ${ref.name} 的归属字段类型错误`);
    assert(['official-link', 'quote', 'rule-text'].includes(ref.via), `${g.name}/${s.name} → ${ref.name} 的 via 无效`);
    assert(ref.id !== s.id && ref.name !== s.name, `${g.name}/${s.name} 的引用指回了自己`);
    assert(!seenRefIds.has(ref.id), `${g.name}/${s.name} 重复引用 ${ref.name}`);
    assert(!RESIDUAL_SKILL_TEXT.test(ref.rule), `${g.name}/${s.name} → ${ref.name} 的解释仍有占位符或 HTML 残留`);
    if (ref.ownerId) assert(generals.some((x) => x.id === ref.ownerId && x.name === ref.ownerName), `${g.name}/${s.name} → ${ref.name} 的归属武将不存在`);
    if (ref.modifies) {
      assert(Array.isArray(ref.modifies) && ref.modifies.length > 0, `${g.name}/${s.name} → ${ref.name} 的 modifies 不是非空数组`);
      for (const modified of ref.modifies) {
        assert(generals.some((x) => x.skills.some((s2) => s2.id === modified.id && s2.name === modified.name && s2.variants.length)), `${g.name}/${s.name} → ${ref.name} 的 modifies 目标不存在或无修改后描述：${modified.name}`);
      }
    }
    seenRefIds.add(ref.id);
    skillRefCount += 1;
  }
  if (s.references.length) skillsWithRefs += 1;
}
assert(skillRefCount > 0 && skillsWithRefs > 0, `技能引用统计异常：${skillRefCount} 条 / ${skillsWithRefs} 个技能`);
assert(generalsSrc.meta.skillReferenceCount === skillRefCount && generalsSrc.meta.withSkillReferences === skillsWithRefs, '技能引用 meta 统计与数据不一致');
assert(skillVariantCount > 0 && skillsWithVariants > 0, `技能修改后描述统计异常：${skillVariantCount} 条 / ${skillsWithVariants} 个技能`);
assert(generalsSrc.meta.skillVariantCount === skillVariantCount && generalsSrc.meta.withSkillVariants === skillsWithVariants, '技能修改后描述 meta 统计与数据不一致');
assert(skillGrantGroupCount > 0 && skillGrantItemCount > 0 && skillsWithGrantGroups > 0, `未点名可获得技能统计异常：${skillGrantGroupCount} 组 / ${skillGrantItemCount} 项 / ${skillsWithGrantGroups} 个技能`);
assert(generalsSrc.meta.skillGrantGroupCount === skillGrantGroupCount && generalsSrc.meta.skillGrantItemCount === skillGrantItemCount && generalsSrc.meta.withSkillGrantGroups === skillsWithGrantGroups, '未点名可获得技能 meta 统计与数据不一致');
const skillByGeneral = (gid, sname) => {
  const g = generals.find((x) => x.id === gid); assert(g, `找不到武将 ${gid}`);
  const s = g.skills.find((x) => x.name === sname); assert(s, `找不到技能 ${gid}/${sname}`);
  return s;
};
assert(skillByGeneral('g769', '元嫡').rule.includes('杀、闪、桃'), '元嫡的 {0} 未修复为“杀、闪、桃”');
assert(skillByGeneral('g646', '矜名').rule.includes('1.回复过1点体力；2.弃置过两张牌；3.使用过三种类别的牌；4.造成过4点伤害'), '矜名的条件列表未补全');
assert(skillByGeneral('g653', '思泣').rule.includes('至多3张连续的红色牌') && skillByGeneral('g653', '思泣').rule.includes('【无中生有】'), '思泣的 {0} 未修复为 3，或牌名被旧版本覆盖');
assert(!skillByGeneral('g622', '理贤').rule.includes('{') && skillByGeneral('g622', '理贤').rule.includes('当你受到伤害后，你可将一张牌当【无中生有】使用。'), '理贤的 {0}/{1} 未正确清除');
const xingzhaoRefs = skillByGeneral('g422', '兴棹').references;
assert(xingzhaoRefs.some((r) => r.name === '恂恂' && r.rule.includes('观看牌堆顶的四张牌')), '唐咨·兴棹缺少“恂恂”的技能解释');
assert(skillByGeneral('g646', '枭噬').references.some((r) => r.name === '矜名' && !r.rule.includes('{0}')), '谋袁术·枭噬引用的“矜名”解释不完整');
assert(skillByGeneral('g495', '旋回').references.some((r) => r.name === '丰积' && r.via === 'rule-text' && r.rule.includes('摸牌阶段摸牌数') && r.ownerName === '陈登'), '陈登·旋回缺少同将未加引号的“丰积”技能解释');
assert(skillByGeneral('g507', '鬻爵').rule.includes('获得“执笏”。') && skillByGeneral('g742', '天启').rule.includes('获得“震寰”。'), 'font 标签剥离后丢失的技能名引号未补回');
assert(skillByGeneral('g697', '赂存').rule.includes('随机移去一张“赂”，') && !skillByGeneral('g354', '诏颂').rule.includes('"') && !skillByGeneral('g662', '内训').rule.includes('"'), 'ASCII 引号与混用引号未统一为中文引号');
assert(skillByGeneral('g648', '保京').rule.includes('（最多减为1）') && skillByGeneral('g756', '镇军').rule.includes('至少为1）') && skillByGeneral('g755', '泽光').rule.includes('全部重铸）'), '三条混用/半角括号未统一为中文括号');
assert(skillByGeneral('g774', '玄白').rule.includes('武器—荡魔；防具—济惠；宝物—霞举。') && skillByGeneral('g719', '驭势').rule.includes('（X为你的体力上限）'), '富文本剥离后的格式残留未清理干净');
const jiyu = skillByGeneral('g742', '济宇');
assert(jiyu.variants.length === 1 && jiyu.variants[0].sourceName === '震寰' && jiyu.variants[0].rule.includes('防止此伤害，进行一次【闪电】判定。') && !jiyu.rule.includes('防止此伤害'), '魔张角·济宇缺少震寰修改后的描述');
const jizhao = skillByGeneral('g726', '矫诏');
assert(jizhao.variants.length === 2 && jizhao.variants[0].rule.includes('任意基本牌或普通锦囊牌') && jizhao.variants[1].rule.includes('视为使用一张基本牌或普通锦囊'), '界郭皇后·矫诏缺少殚心两次修改后的描述');
const biXin = skillByGeneral('g516', '笔心');
assert(biXin.variants.length === 3 && biXin.variants[2].rule.includes('每种类型限3次') && biXin.variants[2].rule.includes('并摸1张牌'), '张芝·笔心缺少洗墨三次修改后的描述');
assert(skillByGeneral('g517', '膂力').variants.length === 2 && skillByGeneral('g517', '膂力').variants[1].rule.includes('造成或受到伤害后'), '文鸯·膂力缺少仇决/背水修改后的描述');
assert(skillByGeneral('g487', '诗怨').variants.length === 1 && skillByGeneral('g487', '诗怨').variants[0].rule.startsWith('每回合每项限两次'), '刘辩·诗怨缺少余威修改后的描述');
assert(skillByGeneral('g7011', '才望').variants.length === 1 && skillByGeneral('g7011', '才望').variants[0].rule.includes('你可以获得其一张牌'), '司马伷·才望缺少纳降修改后的描述');
assert(skillByGeneral('g740', '春晖').variants[0].rule.includes('成为黑色牌的目标') && skillByGeneral('g740', '夏晟').variants[0].rule.includes('黑色牌较多') && skillByGeneral('g740', '秋暮').variants[0].rule.includes('成为过你的黑色牌目标'), '曹金玉三项技能缺少秋暮改色后的描述');
assert(skillByGeneral('g750', '灼魂').variants[0].rule.includes('绿色，其本回合摸牌改为从牌堆获得等量【杀】') && skillByGeneral('g474', '募兵').variants[0].rule.includes('亮出牌堆顶四张牌') && skillByGeneral('g394', '复难').variants[0].rule.includes('你可以获得其使用或打出的牌'), '灼魂/募兵/复难缺少修改后的描述');
assert(skillByGeneral('g742', '天启').references.some((r) => r.name === '震寰' && r.modifies?.some((m) => m.name === '济宇')), '天启的震寰引用缺少到济宇修改后描述的跳转线索');
assert(skillByGeneral('g517', '仇决').references.some((r) => r.name === '背水' && r.modifies?.some((m) => m.name === '膂力')), '仇决的背水引用缺少到膂力修改后描述的跳转线索');
const tianqiGrants = skillByGeneral('g742', '天启').grantGroups[0].items;
assert(tianqiGrants.length === 5 && tianqiGrants.map((x) => `${x.trigger}:${x.name}:${x.id}`).join(',') === '火【杀】:疠火:3470,雷【杀】:佐练:3488,【火攻】:火计:3260,【闪电】:雷击:882,冰【杀】:清冷:7022', '天启缺少五种属性伤害牌对应技能');
assert(tianqiGrants.every((x) => x.rule && x.rule.length > 20 && x.ownerName), '天启对应技能缺少完整原文或归属');
const pingjian = skillByGeneral('g757', '世论').grantGroups[0];
assert(pingjian.items.length === 62 && pingjian.items.filter((x) => x.trigger === '出牌阶段').length === 29 && pingjian.items.filter((x) => x.trigger === '受到伤害后').length === 16 && pingjian.items.filter((x) => x.trigger === '结束阶段').length === 17, '许劭·评鉴技能池数量或时机分组异常');
assert(new Set(pingjian.items.map((x) => x.name)).size === 62 && ['制衡', '散谣', '奸雄', '理贤', '闭月', '避乱'].every((n) => pingjian.items.some((x) => x.name === n && x.rule)), '许劭·评鉴技能池缺少技能名或原文');
assert(skillByGeneral('g757', '濯名').grantGroups[0].items.length === 62, '许劭·濯名缺少同一评鉴技能池');
assert([...yearCount.keys()].every((year) => Number.isInteger(year) && year >= 0), `年份键异常：${[...yearCount.keys()]}`);
for (const year of [2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026]) assert(yearCount.has(year), `缺少近十年武将年份 ${year}`);
assert(yearCount.has(0), '缺少“经典旧将”分组（year=0）');
assert(generals.filter((g) => g.skins.length > 0).length === generalsSrc.meta.withSkins, '有额外皮肤的武将数与 meta.withSkins 不一致');
assert(generals.reduce((n, g) => n + g.skins.length, 0) === generalsSrc.meta.skinImageCount, '额外皮肤张数与 meta.skinImageCount 不一致');

// ---------- 裴秀十六州地图（来自官方 cha_spellextend.sgs 的 PXcell / PXreward） ----------
assert(peixiuSrc.cells.length === 16, `裴秀地图应有 16 州，实际 ${peixiuSrc.cells.length}`);
assert(peixiuSrc.rewards.length === 80, `裴秀城市技能应有 80 条，实际 ${peixiuSrc.rewards.length}`);
assert(new Set(peixiuSrc.cells.map((c) => c.cellID)).size === 16, '裴秀州 cellID 重复');
assert(new Set(peixiuSrc.rewards.map((r) => r.id)).size === 80, '裴秀奖励 id 重复');
const pxRewardIds = new Set(peixiuSrc.rewards.map((r) => r.id));
for (const c of peixiuSrc.cells) {
  assert(c.name && Array.isArray(c.cells) && c.cells.length > 0, `裴秀州字段缺失：${c.cellID}`);
  assert(c.cells.every((n) => Number.isInteger(n) && n >= 1 && n <= 25), `${c.name} 的格子越界`);
  assert(c.cells.includes(c.preCell), `${c.name} 的初始格 ${c.preCell} 不在州内`);
  assert(Array.isArray(c.specialCells) && c.specialCells.length >= 3, `${c.name} 特殊格缺失`);
  for (const s of c.specialCells) {
    assert(s.cellId >= 1 && s.cellId <= 25 && [1, 2, 3].includes(s.effectId), `${c.name} 特殊格无效`);
  }
  for (const r of c.rewards) {
    assert((r.cellId === 26 || c.cells.includes(r.cellId)) && pxRewardIds.has(r.rewardId), `${c.name} 的奖励引用无效`);
  }
}
for (const r of peixiuSrc.rewards) assert(r.name && r.desc, `裴秀城市技能 ${r.id} 缺少名称或效果`);

// ---------- 规则 / 数值百科、社区概念与十六州方位图 ----------
assert(Array.isArray(rulesSrc.values) && rulesSrc.values.length >= 4, '数值百科分组不足');
for (const group of rulesSrc.values) {
  assert(group.group && group.icon && Array.isArray(group.items) && group.items.length > 0, `数值百科分组无效：${group.group}`);
  for (const item of group.items) assert(item.label && item.value && item.note, `数值百科条目缺少字段：${group.group}/${item.label}`);
}
assert(Array.isArray(rulesSrc.modes) && rulesSrc.modes.length === 8, `模式规则应为 8 条，实际 ${rulesSrc.modes && rulesSrc.modes.length}`);
assert(new Set(rulesSrc.modes.map((m) => m.id)).size === 8, '模式 id 重复');
const modeSourceIds = new Set(rulesSrc.sources.map((s) => s.id));
for (const m of rulesSrc.modes) {
  assert(m.name && m.badge && m.subtitle && m.intro && Array.isArray(m.rules) && m.rules.length >= 2, `模式字段不全：${m.id}`);
  assert(Array.isArray(m.sourceIds) && m.sourceIds.length > 0 && m.sourceIds.every((id) => modeSourceIds.has(id)), `${m.name} 的来源 id 无效`);
}
for (const id of ['identity', 'ranked', 'doudizhu', 'danqi', 'guozhan', 'joy', 'tongshuai', 'shanhétu']) assert(rulesSrc.modes.some((m) => m.id === id), `缺少模式规则 ${id}`);
for (const s of rulesSrc.sources) assert(s.id && s.label && typeof s.note === 'string' && (typeof s.url === 'string'), `模式来源字段无效：${s.id}`);
assert(conceptsSrc.concepts.length === 49 && conceptsSrc.groups.length === 4, `机制概念应为 49 条 / 4 类，实际 ${conceptsSrc.concepts.length}`);
assert(new Set(conceptsSrc.concepts.map((c) => c.name)).size === 49, '机制概念名称重复');
for (const c of conceptsSrc.concepts) {
  assert(c.name && c.group && c.explain && c.url && c.source, `机制概念字段不全：${c.name}`);
  assert(conceptsSrc.groups.includes(c.group), `${c.name} 的分组无效`);
}
const [cmW, cmH] = (chinaMapSrc.viewBox || '').split(/\s+/).slice(2).map(Number);
assert(chinaMapSrc.provinces.length === 34 && chinaMapSrc.provinces.every((p) => p.name && p.d && p.d.length > 30), `中国示意图数据异常：${chinaMapSrc.provinces.length} 多边形`);
assert(chinaMapSrc.states.length === 16, `十六州方位点数量异常：${chinaMapSrc.states.length}`);
assert(cmW === 900 && cmH === 642, `方位图画布尺寸应为 900×642，实际 ${cmW}×${cmH}`);
assert(chinaMapSrc.inset && chinaMapSrc.inset.viewBox === '0 0 170 214' && chinaMapSrc.inset.paths.some((p) => p.kind === 'boundary') && chinaMapSrc.inset.paths.length >= 10, '方位图缺少南海诸岛插图数据');
for (const s of chinaMapSrc.states) {
  const px = peixiuSrc.cells.find((c) => c.cellID === s.cellID);
  assert(px && px.name === s.name, `十六州方位图与裴秀地图不一致：${s.name}`);
  assert(s.modern && s.desc && s.x >= 0 && s.x <= cmW && s.y >= 0 && s.y <= cmH, `十六州方位点异常：${s.name}`);
  assert(Math.abs(s.xp - s.x / cmW * 100) < 0.1 && Math.abs(s.yp - s.y / cmH * 100) < 0.1, `${s.name} 的百分比坐标与 x/y 不一致`);
}

// ---------- 三国百科全书 · 文史卷（人工整理；与游戏数据分层的真实史传 / 文学知识） ----------
assert(Array.isArray(cultureSrc.sources) && cultureSrc.sources.length >= 6, '文史数据缺少书籍来源');
assert(Array.isArray(cultureSrc.timeline) && cultureSrc.timeline.length >= 18, '文史时间轴节点不足');
assert(Array.isArray(cultureSrc.themes) && cultureSrc.themes.length >= 8, '文史深度专题不足');
assert(Array.isArray(cultureSrc.idioms) && cultureSrc.idioms.length >= 14, '典故 / 演义辨析不足');
assert(Array.isArray(cultureSrc.institutions) && cultureSrc.institutions.length >= 8, '制度词条不足');
assert(Array.isArray(cultureSrc.authors) && cultureSrc.authors.length >= 6, '史家 / 作者小传不足');
assert(Array.isArray(cultureSrc.profiles) && cultureSrc.profiles.length >= 24, '人物文史名片不足');
const cultureSourceIds = new Set();
for (const s of cultureSrc.sources) {
  assert(s.id && s.title && s.author && s.era && s.kind && s.note && s.url, `史料来源字段不全：${s.title || s.id}`);
  assert(!cultureSourceIds.has(s.id), `史料来源 id 重复：${s.id}`);
  assert(/^https:\/\//.test(s.url), `史料来源链接无效：${s.title}`);
  cultureSourceIds.add(s.id);
}
const cultureSeenIds = { timeline: new Set(), themes: new Set(), idioms: new Set(), institutions: new Set(), authors: new Set(), profiles: new Set() };
const citeCulture = (owner, ids) => {
  assert(Array.isArray(ids) && ids.length > 0, `文史条目缺来源：${owner}`);
  for (const id of ids) assert(cultureSourceIds.has(id), `文史条目引用未知来源 ${id}：${owner}`);
};
let previousYear = 0;
for (const e of cultureSrc.timeline) {
  assert(/^\d{3,4}$/.test(e.year) && Number(e.year) > previousYear && Number(e.year) <= 280, `时间轴年份无效或未升序：${e.year}`);
  previousYear = Number(e.year);
  assert(e.era && e.title && e.summary && e.lesson && Array.isArray(e.figures), `时间轴字段不全：${e.year}`);
  assert(!cultureSeenIds.timeline.has(e.title), `时间轴标题重复：${e.title}`);
  cultureSeenIds.timeline.add(e.title);
  citeCulture(e.title, e.sources);
}
for (const e of cultureSrc.themes) {
  assert(e.id && e.kicker && e.title && e.lead && Array.isArray(e.body) && e.body.length >= 3, `文史专题不完整：${e.title || e.id}`);
  assert(!cultureSeenIds.themes.has(e.id), `文史专题 id 重复：${e.id}`);
  cultureSeenIds.themes.add(e.id);
  citeCulture(e.title, e.sources);
}
for (const e of cultureSrc.idioms) {
  assert(e.id && e.term && e.label && e.story && e.history && e.novel && Array.isArray(e.people), `典故字段不全：${e.term || e.id}`);
  assert(!cultureSeenIds.idioms.has(e.id), `典故 id 重复：${e.id}`);
  cultureSeenIds.idioms.add(e.id);
  citeCulture(e.term, e.sources);
}
for (const e of cultureSrc.institutions) {
  assert(e.term && e.kicker && e.text, `制度词条字段不全：${e.term || '?'}`);
  assert(!cultureSeenIds.institutions.has(e.term), `制度词条重复：${e.term}`);
  cultureSeenIds.institutions.add(e.term);
  citeCulture(e.term, e.sources);
}
for (const e of cultureSrc.authors) {
  assert(e.name && e.era && e.role && e.note, `史家 / 作者字段不全：${e.name || '?'}`);
  assert(!cultureSeenIds.authors.has(e.name), `史家 / 作者重复：${e.name}`);
  cultureSeenIds.authors.add(e.name);
  citeCulture(e.name, e.sources);
}
for (const e of cultureSrc.profiles) {
  assert(e.name && e.life && e.identity && e.history && e.literature, `人物文史名片不全：${e.name || '?'}`);
  assert(!cultureSeenIds.profiles.has(e.name), `人物文史名片重复：${e.name}`);
  cultureSeenIds.profiles.add(e.name);
  citeCulture(e.name, e.sources);
}
assert(Array.isArray(cultureSrc.modernWorks) && cultureSrc.modernWorks.length >= 10, '当代三国重述书目不足');
for (const e of cultureSrc.modernWorks) {
  assert(e.id && e.title && e.creator && e.year && e.kind && e.summary && e.note, `当代重述条目字段不全：${e.title || e.id}`);
  assert(!cultureSeenIds.themes.has(`modern:${e.id}`), `当代重述 id 重复：${e.id}`);
  cultureSeenIds.themes.add(`modern:${e.id}`);
}
const gameCultureBase = (name) => String(name).replace(/^(?:SP|界|谋|神|族|魔|闪|晋|将)/, '');
const gameCultureBases = new Set(generals.map((g) => gameCultureBase(g.name)));
const detailedCultureBases = new Set(cultureSrc.profiles.map((p) => p.historicalName || p.name));
assert(gameCultureBases.size >= 400, `全量人物志分组异常：${gameCultureBases.size}`);
const missingCultureBases = [...gameCultureBases].filter((base) => !detailedCultureBases.has(base));
assert(missingCultureBases.length > 0, '全量人物志需要覆盖未进入深度名片的其余人物');

// ---------- 记忆顺口溜（用户提供的 Markdown → tools/build_rhymes.py → rhymes.json） ----------
assert(rhymesSrc.cards && rhymesSrc.cards.title && Array.isArray(rhymesSrc.cards.blocks) && rhymesSrc.cards.blocks.length >= 5, '牌堆顺口溜不足 5 组');
for (const b of rhymesSrc.cards.blocks) {
  assert(b.title && Array.isArray(b.lines) && b.lines.length >= 2, `牌堆顺口溜分组不完整：${b.title || '?'}`);
  for (const child of b.children || []) assert(child.title && Array.isArray(child.lines) && child.lines.length >= 1, `牌堆顺口溜补充不完整：${child.title || '?'}`);
}
assert(rhymesSrc.peixiu && Array.isArray(rhymesSrc.peixiu.rhymeLines) && rhymesSrc.peixiu.rhymeLines.length === 3, '裴秀顺口溜应为 3 行');
assert(rhymesSrc.peixiu.mapping.length >= 9 && rhymesSrc.peixiu.mapping.some((m) => m.state === '扬州') && rhymesSrc.peixiu.mapping.some((m) => m.state === '益州'), '裴秀顺口溜缺少州名对照');
assert(assetExists(rhymesSrc.peixiu.image), `裴秀助记图缺失：${rhymesSrc.peixiu.image}`);

// ---------- 固定题库（卡牌识记；技能题由运行时按当前武将库生成） ----------
const questions = [];
const allQuestionIds = new Set();
const addQuestions = (list, label) => {
  assert(Array.isArray(list), `题库 ${label} 不是数组`);
  for (const q of list) {
    assert(q.id && q.prompt && q.explain && q.topic, `题库 ${label} 缺字段：${JSON.stringify(q).slice(0, 80)}`);
    assert(q.domain === 'cards' || q.domain === 'skills', `${q.id} 的 domain 无效`);
    assert(!allQuestionIds.has(q.id), `题目 id 重复：${q.id}`);
    allQuestionIds.add(q.id);
    assert(Array.isArray(q.options) && q.options.length === 4, `${q.id} 应有 4 个选项`);
    assert(new Set(q.options).size === 4, `${q.id} 选项有重复`);
    assert(q.answer >= 0 && q.answer < 4, `${q.id} 答案下标无效`);
    assert(q.options.every((o) => typeof o === 'string' && o.trim()), `${q.id} 有空选项`);
    questions.push({ ...q });
  }
};
addQuestions(quizzesSrc.card, 'card');
addQuestions(quizzesSrc.skill || [], 'skill');
assert(questions.filter((q) => q.domain === 'cards').length >= 24, '卡牌固定题不足 24 道');

// ---------- 写出浏览器数据 ----------
// ---------- 获取途径（BWIKI）与当前名册对齐 ----------
{
  const knownIds = new Set(generals.map((g) => g.id));
  const rows = acquisitionsSrc.generals || {};
  for (const [gid, row] of Object.entries(rows)) {
    assert(knownIds.has(gid), `获取途径引用了不存在的武将：${gid}`);
    assert(typeof row.raw === 'string' && (row.raw.trim() || (row.overlayOnly && (row.currentOffers || []).length)), `获取途径为空：${gid}`);
    const validFields = row.overlayOnly ? ['当期活动公告'] : ['经典获取方式', '国战获取方式'];
    assert(validFields.includes(row.field), `获取途径字段异常：${gid} ${row.field}`);
    assert(!row.raw.includes('如意节'), `获取方式仍有 BWIKI 错字“如意节”：${gid}（应归一为如意结）`);
    for (const offer of row.currentOffers || []) {
    assert(['玉玺', '结', '活动'].includes(offer.family), `当期活动货币族异常：${gid} ${offer.family}`);
    if (offer.family !== '活动') assert(Number.isFinite(offer.amount) && offer.amount > 0, `当期活动数量无效：${gid} ${offer.text}`);
      assert(offer.text && offer.validFrom && offer.validTo && offer.sourceId, `当期活动条目缺字段：${gid}`);
      const source = acquisitionsSrc.current && acquisitionsSrc.current.sources && acquisitionsSrc.current.sources[offer.sourceId];
      assert(source && source.url && source.label, `当期活动来源未登记：${gid} ${offer.sourceId}`);
    }
  }
  assert(acquisitionsSrc.meta && acquisitionsSrc.meta.totalGenerals === generals.length, '获取途径的 general 总数与当前名册不一致');
  assert(acquisitionsSrc.meta.withAcquisition === Object.keys(rows).length, '获取途径覆盖数与实际条目不一致');
  assert(acquisitionsSrc.current && acquisitionsSrc.current.offerCount === Object.values(rows).reduce((n, row) => n + (row.currentOffers || []).length, 0), '当期活动条目计数不一致');
}

const data = {
  meta: {
    title: '杀略 · 三国百科全书 · 三国杀OL研习台',
    updatedAt: generalsSrc.meta.updatedAt,
    deckName: cardsSrc.meta.deckName,
    deckShortName: cardsSrc.meta.deckShortName,
    deckTotal: deck.length,
    deckUniqueNames: cardsSrc.cards.length,
    deckScopeNote: cardsSrc.meta.scopeNote,
    generalCount: generals.length,
    skillCount,
    uniqueSkillCount: skillNames.size,
    skinImageCount: generals.reduce((sum, g) => sum + g.skins.length, 0),
    withSkins: generals.filter((g) => g.skins.length > 0).length,
    recentWithSkins: generals.filter((g) => g.skins.length > 0).length,
    questionCount: questions.length,
    libraryTitle: generalsSrc.meta.libraryTitle,
    dateFrom: generalsSrc.meta.dateFrom,
    dateTo: generalsSrc.meta.dateTo,
    lastUpdateReport: generalsSrc.meta.lastUpdateReport || null,
    sourceNote: generalsSrc.meta.sourceNote,
    scopeNote: generalsSrc.meta.scopeNote,
    skillReferenceUpdatedAt: generalsSrc.meta.skillReferenceUpdatedAt,
    skillReferenceNote: generalsSrc.meta.skillReferenceNote,
    skillReferenceCount: skillRefCount,
    withSkillReferences: skillsWithRefs,
    skillVariantUpdatedAt: generalsSrc.meta.skillVariantUpdatedAt,
    skillVariantNote: generalsSrc.meta.skillVariantNote,
    skillVariantCount,
    withSkillVariants: skillsWithVariants,
    skillGrantUpdatedAt: generalsSrc.meta.skillGrantUpdatedAt,
    skillGrantNote: generalsSrc.meta.skillGrantNote,
    skillGrantGroupCount,
    skillGrantItemCount,
    withSkillGrantGroups: skillsWithGrantGroups,
    excludedCount: generalsSrc.meta.excluded.length,
    acquisitionUpdatedAt: acquisitionsSrc.meta.fetchedAt,
    acquisitionCount: Object.keys(acquisitionsSrc.generals || {}).length,
    acquisitionMissingCount: acquisitionsSrc.meta.missingCount,
    yearCounts: Object.fromEntries(yearCount)
  },
  groups: cardsSrc.groups,
  cards: cardsSrc.cards,
  deck,
  factions: generalsSrc.factions,
  mechanics: generalsSrc.mechanics,
  generals,
  questions,
  peixiu: peixiuSrc,
  rules: rulesSrc,
  concepts: conceptsSrc,
  chinaMap: chinaMapSrc,
  pinyinMap,
  culture: cultureSrc,
  rhymes: rhymesSrc,
  acquisitions: acquisitionsSrc
};
assert(data.meta.skillReferenceCount === skillRefCount && data.meta.withSkillReferences === skillsWithRefs && data.meta.skillVariantCount === skillVariantCount && data.meta.withSkillVariants === skillsWithVariants, '输出 data.js 的 skillReference / skillVariant meta 统计异常');
assert(data.meta.skillGrantGroupCount === skillGrantGroupCount && data.meta.skillGrantItemCount === skillGrantItemCount && data.meta.withSkillGrantGroups === skillsWithGrantGroups, '输出 data.js 的未点名可获得技能 meta 统计异常');
const output = [
  '/* 本文件由 tools/build-data.mjs 从 data-src/*.json 自动生成，请勿直接手改。 */',
  `window.SGS_DATA = ${JSON.stringify(data, null, 2)};`,
  ''
].join('\n');
fs.writeFileSync(path.join(root, 'js', 'data.js'), output, 'utf8');

console.log(`✓ 牌堆 ${deck.length} 张 / ${cardsSrc.cards.length} 种牌名；大类 ${JSON.stringify(byCategory)}；43 张牌面原画齐全`);
console.log(`✓ 武将 ${generals.length} 位 / ${skillCount} 个技能词条（不重复技能名 ${skillNames.size} 个）`);
console.log(`✓ 年份分布 ${JSON.stringify(Object.fromEntries([...yearCount].sort()))}；额外皮肤 ${generals.reduce((sum, g) => sum + g.skins.length, 0)} 张（${generals.filter((g) => g.skins.length > 0).length} 位有）`);
console.log(`✓ 机制词典 ${generalsSrc.mechanics.length} 条；固定题库 ${questions.length} 道（${questions.filter((q) => q.domain === 'cards').length} 卡牌 / ${questions.filter((q) => q.domain === 'skills').length} 技能）；技能归属与原文题运行时生成`);
console.log(`✓ 技能原文占位符修复 4 条（矜名 / 思泣 / 理贤 / 元嫡）+ 排版清洗；技能引用解释 ${skillRefCount} 条，覆盖 ${skillsWithRefs} 个技能；技能修改后描述 ${skillVariantCount} 条，覆盖 ${skillsWithVariants} 个技能；未点名可获得技能 ${skillGrantGroupCount} 组 / ${skillGrantItemCount} 项`);
console.log(`✓ 裴秀十六州地图 ${peixiuSrc.cells.length} 州 / ${peixiuSrc.rewards.length} 条城市技能（官方 PXcell / PXreward）`);
console.log(`✓ 规则数值百科 ${rulesSrc.values.reduce((n, g) => n + g.items.length, 0)} 条数值 / ${rulesSrc.modes.length} 个模式；社区概念 ${conceptsSrc.concepts.length} 条；方位图 ${chinaMapSrc.provinces.length} 个省级轮廓 + ${chinaMapSrc.inset.paths.length} 个插图要素 / ${chinaMapSrc.states.length} 个点位`);
console.log(`✓ 文史百科 ${cultureSrc.timeline.length} 个时间节点 / ${cultureSrc.themes.length} 篇专题 / ${cultureSrc.idioms.length} 个典故辨析 / ${cultureSrc.institutions.length} 个制度词条 / ${cultureSrc.authors.length} 位史家作者 / ${cultureSrc.profiles.length} 张人物文史名片`);
console.log(`✓ 文史扩展：${cultureSrc.modernWorks.length} 项当代重述 / 全量人物志 ${gameCultureBases.size} 组（深度名片 ${detailedCultureBases.size} 组，其余 ${missingCultureBases.length} 组由游戏人物小传补全）/ ${generals.length} 位已发布武将全覆盖`);
console.log(`✓ 顺口溜 牌堆 ${rhymesSrc.cards.blocks.length} 组 / 裴秀 ${rhymesSrc.peixiu.rhymeLines.length} 行与 ${rhymesSrc.peixiu.mapping.length} 个州名对照；助记图 ${rhymesSrc.peixiu.image}`);
console.log(`✓ 已写出 ${path.relative(root, path.join(root, 'js', 'data.js'))}（${(Buffer.byteLength(output) / 1024).toFixed(1)} KB）`);
