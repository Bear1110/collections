// 骨架的測試：資料層、備份、同步合併、AI 匯入解析。開新專案後保留，再加你自己的規則測試。
import test from 'node:test';
import assert from 'node:assert/strict';
import * as db from '../js/db.js';
import { APP_ID } from '../js/config.js';
import { SHEET_IDS } from '../js/cloud/sheets.js';
import { extractJSON, buildPrompt, num, date, bool, FORMAT } from '../js/aiimport.js';

test('型別整理：文字的空白保留、選填 id 不是正整數就是 null、缺值套預設', () => {
  assert.equal(db.coerce('text', '', 'kg'), ''); // 空白是真的空白
  assert.equal(db.coerce('text', undefined, 'kg'), 'kg'); // 欄位不存在才套預設
  assert.equal(db.coerce('nint', '', undefined), null);
  assert.equal(db.coerce('nint', 0, undefined), null);
  assert.equal(db.coerce('nint', '12', undefined), 12);
  assert.equal(db.coerce('real', '3.5', undefined), 3.5);
  assert.equal(db.coerce('int', true, undefined), 1);
});

test('新增、修改、刪除都記進待同步；id 用時間產生不會撞號', () => {
  db._reset({});
  const a = db.insert('items', { name: 'A' });
  const b = db.insert('items', { name: 'B' });
  assert.ok(b.id > a.id);
  assert.equal(a.data, '{}'); // 預設值
  db.update('items', a.id, { note: '改' });
  db.remove('items', b.id);
  assert.equal(db.count('items'), 1);
  assert.equal(db.pendingCount(), 2); // a 改過、b 刪了
});

test('同步合併：試算表的內容＋這台裝置的修改（以列為單位，最後寫入者勝）', () => {
  db._reset({ items: [{ id: 1, name: '本機改過' }, { id: 3, name: '本機新增' }] });
  const taken = { items: { up: new Set(['1', '3']), del: new Set(['4']) } };
  const remote = [{ id: 1, name: '舊的' }, { id: 2, name: '別台新增' }, { id: 4, name: '本機刪掉的' }];
  const m = db.mergeTable('items', remote, taken.items);
  const names = db.all('items').map((r) => r.name).sort();
  assert.deepEqual(names, ['別台新增', '本機改過', '本機新增']);
  assert.ok(m.remoteDirty); // 要寫回試算表
  assert.ok(m.localChanged); // 本機多了「別台新增」
});

test('備份：匯出再匯入整個取代，格式不對拒絕', () => {
  db._reset({ items: [{ id: 1, name: 'A' }] });
  const backup = JSON.parse(JSON.stringify(db.exportAll()));
  db._reset({ items: [{ id: 9, name: 'X' }, { id: 10, name: 'Y' }] });
  db.replaceAll(backup);
  assert.deepEqual(db.all('items').map((r) => r.name), ['A']);
  assert.throws(() => db.replaceAll({ format: 'other', tables: {} }), /備份/);
});

test('分頁編號：每張 synced 的表都有，而且不重複', () => {
  const ids = Object.values(SHEET_IDS);
  assert.ok(ids.length >= 1);
  assert.equal(new Set(ids).size, ids.length);
});

test('AI 匯入：容許外框與前後說明文字、寬鬆轉換數字日期', () => {
  assert.deepEqual(extractJSON('好的！\n```json\n{"items":[1]}\n```\n以上'), { items: [1] });
  assert.deepEqual(extractJSON('前言 [1,2] 後記'), [1, 2]);
  assert.throws(() => extractJSON('沒有 JSON'), /找不到/);
  assert.throws(() => extractJSON('{"a": 1'), /不完整/);
  assert.equal(num('1,250'), 1250);
  assert.equal(num('$3.5'), 3.5);
  assert.equal(num(''), null);
  assert.equal(date('2026/3/5'), '2026-03-05');
  assert.equal(date('2026年3月5日'), '2026-03-05');
  assert.equal(date('不知道', '2026-01-01'), '2026-01-01');
  assert.equal(bool('是'), true);
  const p = buildPrompt({ intro: '整理資料', kinds: { items: '一筆一個' } });
  assert.match(p, new RegExp(FORMAT));
  assert.match(p, /「items」：一筆一個/);
});

test('欄位規則：showIf、hideIf 決定要不要出現，labelIf 換標題', async () => {
  const { fieldVisible, fieldLabel } = await import('../js/fields.js');
  const f = { label: '價值', showIf: { kind: ['car', 'house'] }, hideIf: { owner: ['other'] }, labelIf: { kind: { debt: '還欠多少' } } };
  assert.equal(fieldVisible(f, { kind: 'car' }), true);
  assert.equal(fieldVisible(f, {}), false); // 沒選＝''
  assert.equal(fieldVisible(f, { kind: 'car', owner: 'other' }), false);
  assert.equal(fieldVisible({ label: 'x' }, {}), true);
  assert.equal(fieldLabel(f, { kind: 'debt' }), '還欠多少');
  assert.equal(fieldLabel(f, { kind: 'car' }), '價值');
});

test('一張表一個 localStorage key：舊版的兩大包會搬過來；一張存不進去不拖累別張', () => {
  const store = new Map();
  let full = '';
  const ls = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => { if (full && k.includes(`.t.${full}.`)) throw new Error('QuotaExceededError'); store.set(k, String(v)); },
    removeItem: (k) => store.delete(k),
  };
  globalThis.window = { localStorage: ls };
  try {
    store.set(`${APP_ID}.db.v1`, JSON.stringify({ items: [{ id: 1, name: 'A' }] }));
    db.load();
    assert.equal(db.count('items'), 1);
    assert.ok(!store.has(`${APP_ID}.db.v1`)); // 舊的刪掉了
    assert.ok(store.has(`${APP_ID}.t.items.v1`));
    full = 'settings';
    db.setSetting('x', 'y');
    db.insert('items', { name: 'B' });
    db.saveNow();
    assert.equal(JSON.parse(store.get(`${APP_ID}.t.items.v1`)).length, 2); // settings 存不進去，items 照樣存
    db.load();
    assert.equal(db.count('items'), 2);
  } finally {
    delete globalThis.window;
    db._reset({});
  }
});

test('同步途中關掉頁面：拿走的修改還是待同步；寫完才清掉', () => {
  const store = new Map();
  globalThis.window = { localStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) } };
  try {
    db._reset({ items: [{ id: 1, name: 'A' }, { id: 2, name: 'B' }] });
    db.update('items', 1, { name: 'A2' });
    db.update('items', 2, { name: 'B2' });
    db.takePending();
    db.remove('items', 2); // 同步開始後才刪的
    db.saveNow();
    db.load(); // 試算表還沒寫完，頁面就重新打開
    const taken = db.takePending().items;
    assert.deepEqual([[...taken.up], [...taken.del]], [['1'], ['2']]);
    db.settlePending();
    db.saveNow();
    db.load();
    assert.equal(db.hasPending(), false);
  } finally {
    delete globalThis.window;
    db._reset({});
  }
});

test('紀錄分頁：很多列切成好幾包，每包放得進一格（5 萬字）', async () => {
  const { chunks } = await import('../js/logs.js');
  const rows = Array.from({ length: 600 }, (_, i) => [`第 ${i} 列`, ...Array(66).fill(123)]);
  const out = chunks(rows);
  assert.ok(out.length > 1);
  assert.ok(out.every((c) => JSON.stringify(c).length <= 40000));
  assert.equal(out.flat().length, 600);
  assert.deepEqual(chunks([]), []);
});

test('版本欄位（version）：別人同時改了同一列不會被蓋掉，這台的版本交給 onConflict；沒衝突照常寫上去', () => {
  // 範例表沒有版本欄位，測試時暫時加上（自己的表在 SCHEMA 寫 version: 'rev'、columns 加 rev: 'int'）
  db.SCHEMA.items.version = 'rev';
  db.SCHEMA.items.columns.rev = 'int';
  try {
    db._reset({});
    const a = db.insert('items', { name: 'A', rev: db.nextVersion() });
    const b = db.insert('items', { name: 'B', rev: db.nextVersion() });
    db.mergeTable('items', [], db.takePending().items); // 第一次同步：記下試算表上的版本
    db.settlePending();
    const mineA = db.update('items', a.id, { name: 'A 這台改的', rev: db.nextVersion(a.rev) });
    db.update('items', b.id, { name: 'B 這台改的', rev: db.nextVersion(b.rev) });
    const remote = [{ ...a, name: 'A 別台改的', rev: 1 }, { ...b }]; // A 別台也改了（版本變了）；B 別台沒動
    const got = [];
    const off = db.onConflict((table, list) => got.push([table, list.map((c) => c.local.name)]));
    const m = db.mergeTable('items', remote, db.takePending().items);
    db.emitConflicts('items', m.conflicts);
    off();
    assert.deepEqual(got, [['items', ['A 這台改的']]]);
    assert.equal(m.toWrite.find((r) => r.id === a.id).name, 'A 別台改的'); // 試算表的留著
    assert.equal(m.toWrite.find((r) => r.id === b.id).name, 'B 這台改的'); // 沒衝突照常寫
    assert.ok(mineA.rev > a.rev);
  } finally {
    delete db.SCHEMA.items.version;
    delete db.SCHEMA.items.columns.rev;
    db._reset({});
  }
});

test('這台存不進去（空間滿了）時通知 onSaveError，畫面才能說「還沒存好」', () => {
  const store = new Map();
  globalThis.window = { localStorage: { getItem: (k) => store.get(k) ?? null, setItem: () => { throw new Error('QuotaExceededError'); }, removeItem: (k) => store.delete(k) } };
  const got = [];
  const off = db.onSaveError((e) => got.push(e.message));
  try {
    db._reset({});
    db.insert('items', { name: 'A' });
    db.saveNow();
    assert.ok(got.includes('QuotaExceededError'));
  } finally {
    off();
    delete globalThis.window;
    db._reset({});
  }
});
