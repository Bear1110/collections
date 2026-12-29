// ★ 開新專案時要改的設定都在這裡。

// 專案代號：英文小寫、不重複。用在 localStorage 的鍵、備份檔格式、AI 匯入格式、找回試算表的標記。
// 同一台電腦的不同專案靠它分開資料，所以每個專案都要不一樣。
export const APP_ID = 'collection';

// 顯示名稱：標題、試算表檔名
export const APP_NAME = '收藏整理';
export const SPREADSHEET_TITLE = `${APP_NAME} 資料`;
// 名稱改了的話，manifest.webmanifest 的 name／short_name 也要一起改。主題色在 css/site.css 的 :root

// Google 雲端同步（選用）。留空時網站照樣能用，資料只存在這台電腦的瀏覽器。
// 設定方式見 docs/cloud-sync.md。用戶端 ID 本來就會出現在前端，不是機密；
// 真正的保護是 Google Cloud「已授權的 JavaScript 來源」只允許你的網址。
// 共用的「只給自己用」用戶端（only-for-me 專案，見 reze-helper 的 CLAUDE.md）。client_secret 前端用不到，不要放進來。
export const CLIENT_ID = '53507935370-je6hmoco30706c47qrkagjc89t5e7964.apps.googleusercontent.com';

// drive.file：只能存取本網站建立的試算表、和使用者用檔案選擇器選過的試算表（非敏感權限）；openid email：顯示目前登入的帳號
export const SCOPES = 'https://www.googleapis.com/auth/drive.file openid email';

// ★ 同步到哪一份試算表（開新專案時決定，見 docs/cloud-sync.md）：
//   'own'  固定一份：網站自己建立、自己找回，使用者不用選
//   'pick' 自己選：這個網站建立過的表、用檔案選擇器選別份（要 PICKER_API_KEY），或建立新的；
//          一個 Google 帳號可以有好幾份（例如家裡一份、公司一份），每台電腦記住自己選的
export const SHEET_MODE = 'pick';

// Google 檔案選擇器（SHEET_MODE 'pick' 選別份、開別人分享的表）用的 API 金鑰。留空就不顯示「選別份」。
// 跟用戶端 ID 一樣會出現在前端，不是機密；保護靠 Google Cloud 裡的限制：只允許自己的網址、只能呼叫 Google Picker API
export const PICKER_API_KEY = '';

// 標記在試算表的 Drive appProperties 上，用來找回網站建立的那份檔案（已經建好的表都有這個標記，不要改）
export const APP_PROPERTY = { key: APP_ID, value: '1' };

// 紀錄分頁：沒有用
export const LOG_TABS = [];

// ★ 資料表（js/db.js 讀這裡）。欄位型別、選項見 reze-helper 的 docs/cloud-sync.md「新增資料表或欄位」。
// sheetId 是試算表分頁的固定編號：只能新增、不能改號、不能重用（已經建好的表靠它對上分頁，分頁名稱是 items、settings）。
export const TABLES = {
  // 所有物品都在這張表，kind 是 clothes／goods／proxy（舊的 books 開網站時轉成 goods）（欄位定義寫死在 js/model.js 的 KINDS）；data 是欄位值（JSON 字串）。
  // sheetId 3 沿用舊版的 items；2 是舊版的 collections（停用，見 RETIRED_SHEET_IDS）
  items: {
    synced: true, sheetId: 3,
    columns: { id: 'int', kind: 'text', name: 'text', data: 'text', note: 'text', created_at: 'text' },
    defaults: { data: '{}' },
  },
  settings: {
    synced: true, sheetId: 1, key: 'key',
    columns: { id: 'int', key: 'text', value: 'text' },
    defaults: {},
  },
};

// 停用的表用過的 sheetId：舊版的 collections 表（試算表裡可能還留著那個分頁當封存）
export const RETIRED_SHEET_IDS = [2];

// 設定還沒存過時的值（db.getSetting）
export const SETTING_DEFAULTS = {};

// 自訂清單：沒有（單選欄位的選項寫死在 js/model.js 的 KINDS，其他的是物品上出現過的值）
export const LISTS = {};

// localStorage 鍵的前綴：沿用 APP_ID（舊版的 collection.db.v1 一大包，db.js 第一次載入時拆成一表一個鍵；collection.pending.v1、.sheetId、.token 照舊）
export const STORAGE_PREFIX = APP_ID;
// 沒有一表一個鍵的更舊格式、也沒有舊的待送佇列（舊的 collection.pending.v1 格式跟共用的一樣，直接接上）
export const LEGACY_KEYS = {};
export const LEGACY_OUTBOX = null;
// 登入就同步（不用另外「開啟」）；只有自己用，不用版本號分頁
export const SYNC_OPT_IN = false;
export const SYNC_META_TAB = null;
// 新建試算表的語言、時區（跟舊版一樣）
export const SPREADSHEET_LOCALE = 'zh_TW';
export const SPREADSHEET_TIME_ZONE = 'Asia/Taipei';

// 網站自己的圖示（跟 js/ui.js 的共用圖示合併）
export const ICONS = {
  shirt: '<path d="M20.38 3.46 16 2a4 4 0 0 1-8 0L3.62 3.46a2 2 0 0 0-1.34 2.23l.58 3.47a1 1 0 0 0 .99.84H6v10c0 1.1.9 2 2 2h8a2 2 0 0 0 2-2V10h2.15a1 1 0 0 0 .99-.84l.58-3.47a2 2 0 0 0-1.34-2.23z"/>',
  bag: '<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18M16 10a4 4 0 0 1-8 0"/>',
  coins: '<circle cx="8" cy="8" r="6"/><path d="M18.09 10.37A6 6 0 1 1 10.34 18M7 6h1v4M16.71 13.88l.7.71-2.82 2.82"/>',
};
