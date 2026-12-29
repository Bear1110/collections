// 改用 reze-helper 共用的資料層之後，舊版收藏整理存的東西照樣能用（只用假資料）：
//   1. 舊版 localStorage：collection.db.v1 一大包＋collection.pending.v1（待同步）＋.sheetId、.token
//   2. 更舊的版本（可以自己加種類，有 collections 表）：js/legacy.js 先轉、db.load() 再拆
//   3. 舊版建的試算表：items（sheetId 3）、settings（1）、停用的 collections（2）、使用者自己加的欄位
//   4. 舊版的備份檔（collection-backup）
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fakeSite, memoryStorage, installStorage } from './helpers/fake-site.mjs';
import { fakeGoogle } from './helpers/fake-google.mjs';
import { migrateLocal, OLD_BLOB_KEY } from '../js/legacy.js';
import * as M from '../js/model.js';

const CONFIG = readFileSync(new URL('../js/config.js', import.meta.url), 'utf8');
const P = 'collection'; // localStorage 前綴（舊版就是 APP_ID）
const TOKEN = JSON.stringify({ token: 'tok', expiresAt: Date.now() + 3600_000 });

// ---- 假資料：舊版存的樣子
const item = (id, kind, name, data, note = '') => ({ id, kind, name, data: JSON.stringify(data), note, created_at: '2026-01-02 03:04:05' });
const ITEMS = [
  item(101, 'clothes', '測試短袖', { f1: '短袖', f3: '品牌甲', f7: { a: 390, c: 'TWD', r: 1 } }),
  item(102, 'goods', '測試模型', { f1: '作品甲', f2: '模型', f6: { a: 12000, c: 'JPY', r: 0.22 } }),
  item(103, 'proxy', '測試餅乾', { f1: '朋友甲', f2: '待買', f7: 2 }, '#測試之旅'),
  item(104, 'books', '測試書', { f1: '作者某' }), // 更舊的「書」：畫面開起來時 migrateOld 轉成收藏（不在資料層）
];
const SETTINGS = [{ id: 1, key: 'rate.JPY', value: '0.21' }, { id: 2, key: 'paid.proxy', value: '["#測試之旅|朋友乙"]' }];
const HEADER = ['id', 'kind', 'name', 'data', 'note', 'created_at'];
const asRow = (r) => HEADER.map((h) => r[h]);

/** 用網站真正的 config.js 載入共用的資料層 */
async function site(storage, g = null) {
  const ls = memoryStorage(storage);
  const uninstall = installStorage(ls);
  if (g) {
    globalThis.fetch = g.fetch;
    // 假的 Google 登入元件（config.js 有 CLIENT_ID，initAuth 會等它載入）
    const gis = { accounts: { oauth2: { initTokenClient: (cfg) => ({ requestAccessToken: () => cfg.callback({ access_token: 'tok', expires_in: 3600 }) }), hasGrantedAllScopes: () => true } } };
    globalThis.window.google = gis;
    globalThis.google = gis;
  }
  const s = await fakeSite(CONFIG);
  let sync = null;
  if (g) {
    (await s.load('cloud/sheets.js')).RETRY_DELAYS.fill(0);
    sync = await s.load('cloud/sync.js');
    await sync.auth.initAuth();
  }
  s.db.load();
  return {
    ...s, ls, sync,
    done: () => { if (sync) { sync.auth.invalidateToken(); sync.signOut(); } uninstall(); delete globalThis.fetch; delete globalThis.google; s.cleanup(); },
  };
}

test('舊版 localStorage（collection.db.v1 一大包＋待同步）：資料、待同步都接上，寫好新的鍵才刪舊的', async () => {
  const s = await site({
    [OLD_BLOB_KEY]: JSON.stringify({ items: ITEMS, settings: SETTINGS }),
    [`${P}.pending.v1`]: JSON.stringify({ items: { up: ['101'], del: ['99'] }, settings: { up: ['rate.JPY'], del: [] } }),
    [`${P}.sheetId`]: 'sheet-abc',
    [`${P}.filters.v2`]: '{"proxy":{"__batch":"#測試之旅"}}',
  });
  try {
    assert.deepEqual(s.db.all('items'), ITEMS);
    assert.deepEqual(s.db.all('settings'), SETTINGS);
    assert.equal(s.db.getSetting('rate.JPY'), '0.21');
    const p = s.db.takePending();
    assert.deepEqual([[...p.items.up], [...p.items.del]], [['101'], ['99']]); // 還沒上傳的修改、刪除都還在
    assert.deepEqual([...p.settings.up], ['rate.JPY']);
    s.db.restorePending();
    assert.equal(s.ls.getItem(OLD_BLOB_KEY), null);
    assert.deepEqual(JSON.parse(s.ls.getItem(`${P}.t.items.v1`)), ITEMS);
    assert.equal(s.ls.getItem(`${P}.sheetId`), 'sheet-abc'); // 同步用哪一份、篩選條件：鍵名沒變
    assert.ok(s.ls.getItem(`${P}.filters.v2`));
    // 重新打開：從新的鍵讀
    s.db.saveNow();
    s.db.load();
    assert.equal(s.db.count('items'), ITEMS.length);
    assert.equal(s.db.pendingCount(), 3);
  } finally { s.done(); }
});

test('舊版 localStorage 空間不夠搬：舊的一大包留著，這次照樣用', async () => {
  const blob = JSON.stringify({ items: ITEMS, settings: SETTINGS });
  const ls = memoryStorage({ [OLD_BLOB_KEY]: blob }, { full: (k) => k.includes('.t.') });
  const uninstall = installStorage(ls);
  const f = await fakeSite(CONFIG);
  try {
    f.db.load();
    assert.equal(f.db.count('items'), ITEMS.length);
    assert.equal(ls.getItem(OLD_BLOB_KEY), blob); // 沒刪
  } finally { uninstall(); f.cleanup(); }
});

test('更舊的版本（自己加的種類、collections 表）：legacy.js 先轉成三種收藏，db.load() 再拆，件數不少', async () => {
  const old = {
    collections: [{ id: 1, name: '衣服' }, { id: 2, name: '代購' }, { id: 3, name: '別的' }],
    items: [
      { id: 11, collection_id: 1, name: '測試外套', data: '{}', note: '' },
      { id: 12, collection_id: 2, name: '測試面膜', data: '{}', note: '#測試' },
      { id: 13, collection_id: 3, name: '不屬於三種', data: '{}', note: '' },
    ],
    settings: SETTINGS,
  };
  const expected = M.migrateTables(structuredClone(old));
  const ls = memoryStorage({ [OLD_BLOB_KEY]: JSON.stringify(old) });
  assert.equal(migrateLocal(ls), expected.dropped);
  assert.equal(migrateLocal(ls), null); // 轉過了就不再轉
  const uninstall = installStorage(ls);
  const f = await fakeSite(CONFIG);
  try {
    f.db.load();
    assert.deepEqual(f.db.all('items').map((i) => [i.id, i.kind, i.name]), expected.tables.items.map((i) => [i.id, i.kind, i.name]));
    assert.ok(f.db.all('items').every((i) => M.KIND_IDS.includes(i.kind)));
    assert.equal(f.db.count('settings'), SETTINGS.length);
    assert.equal(ls.getItem(OLD_BLOB_KEY), null);
  } finally { uninstall(); f.cleanup(); }
  // 壞掉的 JSON：不轉、不丟錯（db.load 也會留著它）
  assert.equal(migrateLocal(memoryStorage({ [OLD_BLOB_KEY]: '{"collections": [' })), null);
});

test('舊版建的試算表：分頁、欄位對得上；同步不刪也不重複任何一列；停用的 collections 分頁、使用者自己加的欄位照樣留著', async () => {
  const g = fakeGoogle();
  const extraHeader = [...HEADER, '我的備註'];
  const remoteItems = [ITEMS[0], ITEMS[1], ITEMS[2], item(105, 'clothes', '別台加的', { f1: '外套' })];
  const id = g.addFile({ name: '收藏整理 資料', appProperties: { collection: '1' }, sheets: [
    { sheetId: 2, title: 'collections', rows: [['id', 'name'], [1, '衣服']] }, // 停用的舊分頁
    { sheetId: 3, title: 'items', rows: [extraHeader, ...remoteItems.map((r) => [...asRow(r), r.id === 101 ? '自己寫的' : ''])] },
    { sheetId: 1, title: 'settings', rows: [['id', 'key', 'value'], ...SETTINGS.map((r) => [r.id, r.key, r.value])] },
  ] });
  // 這台：舊版的一大包（上次同步的樣子）＋改了 101、新增 106（還沒上傳）
  const local = [{ ...ITEMS[0], note: '這台改的' }, ITEMS[1], ITEMS[2], item(106, 'goods', '這台新增', { f2: '書' })];
  const s = await site({
    [`${P}.token`]: TOKEN, [`${P}.email`]: g.email, [`${P}.sheetId`]: id,
    [OLD_BLOB_KEY]: JSON.stringify({ items: local, settings: SETTINGS }),
    [`${P}.pending.v1`]: JSON.stringify({ items: { up: ['101', '106'], del: [] } }),
  }, g);
  try {
    await s.sync.syncNow();
    assert.equal(s.sync.state.status, 'synced', s.sync.state.error);
    assert.equal(s.sync.currentSheet().id, id); // 用原本那份，沒有另外建
    assert.equal(g.files.size, 1);
    const rows = g.tab(id, 3);
    assert.deepEqual(rows[0], extraHeader);
    const ids = rows.slice(1).map((r) => r[0]);
    assert.deepEqual([...ids].sort(), [101, 102, 103, 105, 106]); // 沒少、沒重複
    const r101 = rows.find((r) => r[0] === 101);
    assert.equal(r101[4], '這台改的');
    assert.equal(r101[6], '自己寫的'); // 使用者自己的欄位
    assert.equal(rows.find((r) => r[0] === 106)[2], '這台新增');
    assert.deepEqual(g.tab(id, 2), [['id', 'name'], [1, '衣服']]); // 停用的分頁沒動
    assert.deepEqual(g.titles(id), { 2: 'collections', 3: 'items', 1: 'settings' }); // 沒有多建分頁
    assert.deepEqual(s.db.all('items').map((i) => i.id).sort(), [101, 102, 103, 105, 106]);
    assert.equal(s.db.pendingCount(), 0);
    // 再同步一次：什麼都不變
    const before = JSON.stringify(g.tab(id, 3));
    await s.sync.syncNow();
    assert.equal(JSON.stringify(g.tab(id, 3)), before);
  } finally { s.done(); }
});

test('舊版的備份檔（collection-backup）匯入：整個取代、全部標成待同步；更舊的（collections 表）先轉', async () => {
  const s = await site({});
  try {
    const backup = { format: 'collection-backup', version: 1, exported_at: '2026-01-01 00:00:00', tables: { items: ITEMS, settings: SETTINGS } };
    s.db.insert('items', { kind: 'clothes', name: '會被取代的' });
    s.db.replaceAll(structuredClone(backup));
    assert.deepEqual(s.db.all('items'), ITEMS);
    assert.deepEqual(s.db.all('settings'), SETTINGS);
    assert.ok(s.db.pendingCount() >= ITEMS.length);
    // 匯出的格式跟舊版一樣，舊版網站也讀得懂
    const out = s.db.exportAll();
    assert.equal(out.format, 'collection-backup');
    assert.deepEqual(out.tables.items, ITEMS);
    // 更舊的備份：app.js 匯入前用 M.migrateTables 轉
    const older = { format: 'collection-backup', tables: { collections: [{ id: 1, name: '代購' }], items: [{ id: 7, collection_id: 1, name: '測試', data: '{}', note: '' }], settings: [] } };
    s.db.replaceAll({ ...older, tables: M.migrateTables(older.tables).tables });
    assert.deepEqual(s.db.all('items').map((i) => [i.id, i.kind]), [[7, 'proxy']]);
  } finally { s.done(); }
});
