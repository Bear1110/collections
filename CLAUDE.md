# collection（收藏整理）— 給 Claude 的工作準則

用 `E:\reze-helper` 的骨架開的純前端工具。骨架的規則照 `docs/`（UI 準則、同步、危險區…）。

## 架構

- 三種收藏寫死：衣櫃（clothes，以前叫衣服，`oldNames` 讓舊備份對得到）、收藏（goods：動漫周邊和書；以前的「書」books 由 `M.migrateBook` 在開網站、匯入、同步後轉過來，`books` 代號不要再用）、代購（proxy）。欄位定義在 `js/model.js` 的 `KINDS`，**要改欄位就改這裡**。
  欄位代號（f1、f2…）是舊資料的對應，不要改號、不要重用；拿掉欄位時舊值會留在 data 裡，不影響。
- `js/model.js`：資料規則（金額換算、日期、網址、篩選、分組、合計、整批改匯率、舊資料轉換）。**改規則一定補 `test/model.test.mjs`。**
- 手機（< 600px）的物品列表是卡片（`itemCards`），不是 reze-helper 準則的「表格左右滑」：每列有直接改的下拉、欄位多，表格在手機上看不到。表格和卡片共用 `listHTML`（分組、空白訊息），只畫用得到的那一種。
- `js/app.js`：只負責畫面。路由 `#clothes`、`#goods`（舊的 `#books` 也到這）、`#proxy`、`#settings`，分頁列固定。
- 資料表在 `js/config.js` 的 `TABLES`：`items`（kind、name、data JSON、note）和 `settings`。舊版的 `collections` 表已停用（sheetId 2 退休），
  開網站時 `js/legacy.js` 的 `migrateLocal()`（在 `db.load()` 之前）會把舊的本機資料轉成新版；匯入舊版備份也會轉。舊資料的相容測試在 `test/legacy.test.mjs`。
- 共用檔（`js/db.js`、`js/ui.js`、`js/cloud/*`、`css/style.css`、共用測試、`tools/build.mjs` 等）從 reze-helper 用 `tools/sync.mjs` 同步過來，**不要在這裡改**（`test/reze.test.mjs` 會擋）；
  網站自己的：`js/config.js`、`css/site.css`（顏色 token 和網站元件；色塊上的字的對比在 `test/colors.test.mjs`）、`js/app.js`、`js/model.js`、`js/legacy.js`、`sw.js`、`index.html`。
- 單選欄位：`fixed` 只能選；`chips` 是最近用過的快速按鈕（✕ 隱藏的記在 settings `hidden.<kind>.<key>`）；其他的選項＝寫死的基本選項＋物品上出現過的值。
- 代購的批次是備註裡的 #標籤；結清的批次記在 settings `closed.proxy`。
- 同步：共用的 only-for-me 用戶端、`SHEET_MODE: 'pick'`（自己選表），見 `docs/cloud-sync.md`。
- 金額存 `{ a: 原幣金額, c: 幣別, r: 匯率 }`，台幣由 `moneyTWD` 算；各幣別上次用的匯率存在 settings `rate.<幣別>`。
- `tools/convert-csv.mjs`：一次性把舊試算表的 CSV 轉成備份檔／加入檔（測試 `test/convert.test.mjs`）。

## 發布

- 推到 `main` 後 GitHub Actions（`.github/workflows/site.yml`）會跑測試、用 `tools/build.mjs` 合併壓縮、發布到 GitHub Pages；測試沒過就不發布。
- 發布的頁面有 `data-build`，共用的 `js/update.js` 會註冊 `sw.js`（打開先用裝置上存好的、新版在背景裝好再換）：頁面多載入新的 js／css 要加進 `sw.js` 的 `SHELL`（`test/build.test.mjs` 會擋）。
- 本機直接開原始檔，不用先建置；`node --test` 前要先 `npm ci`（只有 esbuild）。

## 一定要遵守

- 用繁體中文、白話；UI 照 `docs/ui-guidelines.md`；改完 `node --test` 全過，UI 改了跑 `tools/shot.mjs` 看電腦＋手機截圖。
- **真實資料不進 git**：CSV、轉出來的備份檔都在 `REALDATA/`（gitignore）。測試、範例、截圖腳本只用假資料。
- commit 前先問使用者。
