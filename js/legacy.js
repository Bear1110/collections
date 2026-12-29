// 舊版存在這台裝置的資料轉成新版（有測試：test/legacy.test.mjs）。
//
// 最舊的版本可以自己加種類：localStorage 的 collection.db.v1 一大包裡有 collections 表，items 沒有 kind。
// 這裡把那一包轉成三種寫死的收藏（M.migrateTables），寫回同一個鍵；接著 db.load()（reze-helper 共用的）
// 會把 collection.db.v1 拆成一表一個鍵（collection.t.items.v1、collection.t.settings.v1）。所以一定要在 db.load() 之前跑。

import { APP_ID } from './config.js';
import * as M from './model.js';

/** 舊的一大包（db.js 拆開之前的格式）：鍵名寫死，共用的 db.js 搬完就刪掉它 */
export const OLD_BLOB_KEY = `${APP_ID}.db.v1`;

/** ls：測試傳假的 localStorage（沒給用瀏覽器的）。回傳沒轉的件數（不屬於衣櫃、收藏、代購的），沒轉換回傳 null */
export function migrateLocal(ls) {
  try {
    ls ??= globalThis.localStorage; // 放在 try 裡：瀏覽器擋 localStorage 時讀它就會丟錯
    const text = ls.getItem(OLD_BLOB_KEY);
    if (!text?.includes('"collections"')) return null; // 新版沒有這張表，不用整份解析
    const raw = JSON.parse(text);
    if (!Array.isArray(raw.collections)) return null;
    const { tables, dropped } = M.migrateTables(raw);
    ls.setItem(OLD_BLOB_KEY, JSON.stringify(tables));
    if (dropped) console.warn(`舊資料有 ${dropped} 件不屬於衣櫃、書、代購，沒有轉`);
    return dropped;
  } catch (e) {
    console.error('舊資料轉換失敗', e);
    return null;
  }
}
