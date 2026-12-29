// 收藏整理自己的顏色組合（css/site.css 的 :root）：色塊上的字也要過 WCAG AA 4.5:1。
// 共用的 test/contrast.test.mjs 只檢查共用 token（卡片、底色、輸入框、按鈕），這裡補網站自己的元件。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = ['style.css', 'site.css'].map((f) => readFileSync(new URL(`../css/${f}`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, ''));
const root = css.flatMap((c) => [...c.matchAll(/(?:^|[}\s]):root\s*\{([^}]*)\}/g)].map((m) => m[1])).join('\n');
function token(name, seen = []) {
  const all = [...root.matchAll(new RegExp(`--${name}:\\s*(#[0-9a-f]{6}\\b|var\\(--([\\w-]+)\\))`, 'gi'))];
  assert.ok(all.length, `找不到 --${name}`);
  const [, value, ref] = all.at(-1);
  assert.ok(!seen.includes(name));
  return ref ? token(ref, [...seen, name]) : value;
}
const lum = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

/** [字, 底]：畫面上真的這樣疊的 */
const PAIRS = [
  ['green', 'green-bg'], ['red', 'red-bg'], ['yellow-ink', 'yellow-bg'], ['info', 'info-bg'], // 狀態色塊（.tone-*、.kpi-*、.pay-done）
  ...['green-bg', 'red-bg', 'yellow-bg', 'info-bg'].map((bg) => ['text-secondary', bg]), // 數字卡的小字
  ['on-accent', 'pill-active'], // 選著的篩選膠囊
  ['soft-ink', 'avatar-bg'], ['soft-ink', 'soft-bg'], ['soft-ink', 'soft-bg-hover'], // 頭像、「標記已收款」
  ['text-secondary', 'row-head'], ['text-muted', 'row-head'], // 商品表的表頭
  ['accent', 'accent-subtle'], ['accent-hover', 'accent-subtle'], // 選著的快速按鈕
  ['text-secondary', 'bg-secondary'], ['text-muted', 'bg-secondary'], ['accent', 'bg-secondary'], // 導覽列
];

test('網站自己的色塊：上面的字都過 4.5:1', () => {
  const bad = PAIRS.map(([fg, bg]) => [fg, bg, ratio(token(fg), token(bg))]).filter(([, , r]) => !(r >= 4.5))
    .map(([fg, bg, r]) => `--${fg} 在 --${bg} 上只有 ${r.toFixed(2)}:1`);
  assert.deepEqual(bad, []);
});

test('app.js 用到的色系方塊都有 token（--swatch-*）', () => {
  const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
  const names = [...app.match(/const SWATCH = \{([^}]*)\}/)[1].matchAll(/:\s*'([\w-]+)'/g)].map((m) => m[1]);
  assert.ok(names.length >= 14);
  for (const n of names) assert.match(root, new RegExp(`--swatch-${n}:`), `少了 --swatch-${n}`);
});
