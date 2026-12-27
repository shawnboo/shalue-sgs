// 一键验证：重建数据 → 语法 → 全量 E2E → PWA/性能预算静态检查 → 写入最终 E2E 日志。
// 运行：node tools/verify.mjs（本地与 GitHub Actions 共用）
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const run = (args, { capture = false } = {}) => {
  const started = Date.now();
  const result = spawnSync(process.execPath, args, { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: capture ? 'pipe' : 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) { if (capture) { process.stdout.write(result.stdout || ''); process.stderr.write(result.stderr || ''); } process.exit(result.status || 1); }
  console.log(`\n✓ ${path.basename(args[0])} 用时 ${((Date.now() - started) / 1000).toFixed(1)}s`);
  return result;
};

console.log('1/3 数据构建与语法校验');
run([path.join(root, 'tools', 'build-data.mjs')]);
run(['--check', path.join(root, 'js', 'app.js')]);
run(['--check', path.join(root, 'tools', 'e2e.mjs')]);
run(['--check', path.join(root, 'sw.js')]);

console.log('\n2/3 全量端到端回归');
const e2e = run([path.join(root, 'tools', 'e2e.mjs')], { capture: true });
process.stdout.write(e2e.stdout);
process.stderr.write(e2e.stderr);
if (!/全部端到端检查通过/.test(e2e.stdout)) { console.error('E2E 未报告通过'); process.exit(1); }
fs.writeFileSync(path.join(root, 'docs', 'e2e-full.log'), e2e.stdout, 'utf8');

console.log('\n3/3 PWA / 可访问性 / 性能预算静态检查');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const index = read('index.html');
const css = read('css/styles.css');
const manifest = JSON.parse(read('manifest.webmanifest'));
const sw = read('sw.js');
const failures = [];
const assert = (ok, message) => { console.log(`  ${ok ? '✓' : '✗'} ${message}`); if (!ok) failures.push(message); };
assert(/<html lang="zh-CN">/.test(index), 'index 声明 lang=zh-CN');
assert(index.includes('class="skip-link" href="#main"'), '存在跳到主要内容的 skip-link');
assert(index.includes("register('./sw.js')") && index.includes('manifest.webmanifest'), '通过 HTTP 动态挂载 manifest，并注册 Service Worker');
assert(manifest.display === 'standalone' && manifest.icons.length === 2, 'manifest 为 standalone 且含两个图标');
for (const icon of manifest.icons) {
  const buf = fs.readFileSync(path.join(root, icon.src));
  const w = buf.readUInt32BE(16), h = buf.readUInt32BE(20);
  assert(buf.slice(1, 4).toString() === 'PNG' && `${w}x${h}` === icon.sizes, `${icon.src} 实际 PNG 尺寸 ${w}×${h} 与 manifest 一致`);
}
assert(sw.includes("shalue-sgs-v") && sw.includes('caches.match(request)') && sw.includes("request.mode === 'navigate'"), 'Service Worker 含版本缓存、缓存命中与导航离线回退');
const match = index.match(/styles\.css\?v=([\d.]+)/); const version = match ? match[1] : '';
assert(version && sw.includes(`shalue-sgs-v${version}`) && sw.includes(`app.js?v=${version}`) && sw.includes(`data.js?v=${version}`), `Service Worker 缓存版本与 index 资源戳一致（${version || '缺失'}）`);
assert(css.includes('prefers-reduced-motion: reduce') && css.includes(':focus-visible') && css.includes('.skip-link'), '样式包含减少动效、清晰键盘焦点和 skip-link');
for (const [rel, max] of [['js/app.js', 500], ['js/data.js', 2600], ['css/styles.css', 400]]) {
  const kb = fs.statSync(path.join(root, rel)).size / 1024;
  assert(kb <= max, `${rel} 体积 ${kb.toFixed(1)} KB ≤ 预算 ${max} KB`);
}
const assetBudget = 125 * 1024 * 1024; // 只统计关键 JS/CSS/图标，图片本站按需加载/缓存
const critical = ['index.html', 'css/styles.css', 'js/app.js', 'js/data.js', 'manifest.webmanifest', 'sw.js', 'assets/pwa/icon-192.png', 'assets/pwa/icon-512.png'];
const criticalKB = critical.reduce((n, rel) => n + fs.statSync(path.join(root, rel)).size, 0) / 1024;
assert(criticalKB < 3300, `首屏关键文件合计 ${criticalKB.toFixed(1)} KB（预算 3300 KB）`);
if (failures.length) { console.error(`\n静态检查失败 ${failures.length} 项`); process.exit(1); }
console.log('\n全部验证通过 ✓ 数据、E2E 日志与静态检查完成');
