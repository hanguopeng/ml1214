// 体积预算门禁：node scripts/check-budget.mjs [--strict]
// 读取 dist/ 产物与 budget.json 对照；W1 阶段 enforce=false 只警告（warn），W2 D5 起 budget.json enforce=true 转 fail（或传 --strict）。
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const budget = JSON.parse(fs.readFileSync(path.join(ROOT, 'budget.json'), 'utf8'));
const strict = process.argv.includes('--strict') || budget.enforce === true;

if (!fs.existsSync(path.join(DIST, 'index.html'))) {
  console.error('[budget] 未找到 dist/index.html，请先执行 npm run build');
  process.exit(1);
}

const kb = (n) => Math.round((n / 1024) * 10) / 10;
const gzipSize = (buf) => zlib.gzipSync(buf, { level: 9 }).length;
const rawSize = (p) => fs.statSync(p).size;

const html = fs.readFileSync(path.join(DIST, 'index.html'), 'utf8');
const normalize = (p) => p.replace(/^\.\//, '').replace(/^\//, '');
const firstJs = new Set();
for (const m of html.matchAll(/<script[^>]+src="([^"]+)"/g)) firstJs.add(normalize(m[1]));
for (const m of html.matchAll(/<link[^>]+rel="modulepreload"[^>]+href="([^"]+)"/g)) firstJs.add(normalize(m[1]));
const firstCss = new Set();
for (const m of html.matchAll(/<link[^>]+rel="stylesheet"[^>]+href="([^"]+)"/g)) firstCss.add(normalize(m[1]));

const assetsDir = path.join(DIST, 'assets');
const files = fs
  .readdirSync(assetsDir)
  .map((name) => ({ name, full: path.join(assetsDir, name) }))
  .filter((f) => fs.statSync(f.full).isFile());

const firstJsFiles = [...firstJs].map((rel) => path.join(DIST, rel)).filter((p) => fs.existsSync(p));
const firstCssFiles = [...firstCss].map((rel) => path.join(DIST, rel)).filter((p) => fs.existsSync(p));
const firstSet = new Set([...firstJsFiles, ...firstCssFiles]);

const jsFiles = files.filter((f) => f.name.endsWith('.js'));
const cssFiles = files.filter((f) => f.name.endsWith('.css'));
const imageFiles = files.filter((f) => /\.(webp|png|jpe?g|gif|svg)$/i.test(f.name));
const woff2Files = files.filter((f) => f.name.endsWith('.woff2'));
const woffFiles = files.filter((f) => f.name.endsWith('.woff'));
const lazyJs = jsFiles.filter((f) => !firstSet.has(f.full));

const sum = (arr, fn) => arr.reduce((a, x) => a + fn(x), 0);

const metrics = {
  firstScreenJsGzipKb: kb(sum(firstJsFiles, (p) => gzipSize(fs.readFileSync(p)))),
  firstScreenTotalGzipKb: kb(sum([...firstJsFiles, ...firstCssFiles], (p) => gzipSize(fs.readFileSync(p)))),
  allJsGzipKb: kb(sum(jsFiles, (f) => gzipSize(fs.readFileSync(f.full)))),
  cssGzipKb: kb(sum(cssFiles, (f) => gzipSize(fs.readFileSync(f.full)))),
  maxLazyChunkGzipKb: kb(lazyJs.length ? Math.max(...lazyJs.map((f) => gzipSize(fs.readFileSync(f.full)))) : 0),
  singleImageKb: kb(imageFiles.length ? Math.max(...imageFiles.map((f) => rawSize(f.full))) : 0),
  imagesTotalKb: kb(sum(imageFiles, (f) => rawSize(f.full))),
  spritesJsonKb: kb(rawSize(path.join(ROOT, 'src', 'art', 'sprites.json'))),
  fontWoff2Kb: kb(sum(woff2Files, (f) => rawSize(f.full))),
};

const checks = [
  ['firstScreenJsGzipKb', '首屏 JS（gzip）', budget.firstScreenJsGzipKb],
  ['firstScreenTotalGzipKb', '首屏 JS+CSS（gzip）', budget.firstScreenTotalGzipKb],
  ['allJsGzipKb', '全部 JS（gzip）', budget.allJsGzipKb],
  ['cssGzipKb', 'CSS（gzip）', budget.cssGzipKb],
  ['maxLazyChunkGzipKb', '最大懒加载 chunk（gzip）', budget.maxLazyChunkGzipKb],
  ['singleImageKb', '单张图片（raw）', budget.singleImageKb],
  ['imagesTotalKb', '图片总量（raw）', budget.imagesTotalKb],
  ['spritesJsonKb', 'sprites.json（raw）', budget.spritesJsonKb],
  ['fontWoff2Kb', '字体 woff2 总量（raw）', budget.fontWoff2Kb],
];

console.log('\n== 体积预算检查 ==');
let failed = 0;
for (const [key, label, limit] of checks) {
  if (typeof limit !== 'number') continue;
  const actual = metrics[key];
  const ok = actual <= limit;
  if (!ok) failed++;
  console.log(`  ${ok ? 'PASS' : 'OVER'}  ${label}: ${actual}KB / 上限 ${limit}KB`);
}
if (woffFiles.length > 0) {
  console.log(`  WARN  发现 ${woffFiles.length} 个冗余 .woff 字体文件（应只保留 woff2）：${woffFiles.map((f) => f.name).join(', ')}`);
}
console.log(`  明细：首屏 JS ${firstJsFiles.length} 个文件 / 懒加载 JS ${lazyJs.length} 个 / 图片 ${imageFiles.length} 张 / woff2 ${woff2Files.length} 个`);

if (failed > 0) {
  if (strict) {
    console.error(`\n[budget] ${failed} 项超出预算，构建失败（strict 模式）`);
    process.exit(1);
  }
  console.warn(`\n[budget] ${failed} 项超出预算 —— 当前为 warn 模式（budget.json enforce=false），不阻断构建`);
} else {
  console.log('\n[budget] 全部指标在预算内 ✅');
}
