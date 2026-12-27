// 發布的檔案（tools/build.mjs）：頁面和 sw.js 提到的檔案都在，版本對得上。
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from '../tools/build.mjs';

const out = mkdtempSync(join(tmpdir(), 'site-build-'));
after(() => rmSync(out, { recursive: true, force: true }));
const id = await build(out);
const built = (f) => readFileSync(join(out, f), 'utf8');
const has = (url) => existsSync(join(out, url.split('?')[0]));

test('發布的頁面：載入的檔案都在，程式和樣式都帶版本', () => {
  for (const page of readdirSync(out).filter((f) => f.endsWith('.html'))) {
    assert.match(built(page), new RegExp(`<html[^>]* data-build="${id}"`), page);
    for (const [, url] of built(page).matchAll(/(?:src|href)="(?!https?:|#|\.\/"|mailto:|data:)([^"$]+)"/g)) {
      assert.ok(has(url), `${page}: ${url}`);
      if (/^(js|css)\//.test(url)) assert.ok(url.endsWith(`?v=${id}`) && built(url.split('?')[0]).startsWith(`/* ${id} */`), `${page}: ${url}`);
    }
  }
});

test('js/app.js 包進所有模組，發布後不再另外載入', () => {
  assert.doesNotMatch(built('js/app.js'), /\bimport\s*\(|\bfrom\s*["']\.\//);
  assert.deepEqual(readdirSync(join(out, 'js')).sort(), ['app.js']);
});
