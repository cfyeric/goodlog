# 好記（GoodLog）

個人記帳網頁，功能參考 MOZE。由舊版單檔 HTML（`legacy/goodlog-legacy.html`）改寫成 Vite + React + TypeScript。
正式版：https://cfyeric.github.io/goodlog/ （GitHub Pages，資料存在 Supabase）。舊版 claude.ai 網頁（https://claude.ai/artifact/9tyWbyLWo9iohnp4LCq9S6）已停用，不要動它。

## 溝通

- 跟使用者（Eric，台灣）一律用**台灣用語的繁體中文**回覆。介面文字、程式註解、commit 訊息也用繁體中文。
- 只根據確定的事實回答；沒有把握（信心低於 90%）就直接說「【資料不足，無法確認】」，不要用「可能、應該」帶過。牽涉數據或規定時附上來源或推論依據。
- 使用者不一定看得懂程式細節，說明改了什麼時講「畫面上會看到什麼不同」。

## 指令

```bash
npm install
npm run dev        # 本機開發，使用範例資料（不會連到真實帳本）
npm test           # 單元測試 + 新舊版比對
npm run typecheck
npm run build      # 輸出到 dist/（claude.ai 測試版用，全部包成一個檔）
npm run build:web  # 正式版（Supabase），不常用的畫面拆成另外的檔案
npm run dev:web    # 本機開發 Supabase 版（這個環境連不到 supabase.co）
```

## 架構

```
src/core/     純邏輯，不碰畫面、不碰資料庫、沒有全域狀態。「今天」一律由參數傳入。
  types.ts        資料格式（等於雲端資料庫裡的格式，改之前看下方「資料不能破壞」）
  dates.ts money.ts ids.ts
  ledger.ts       查找、付款方式、儲值卡（悠遊卡）判斷與餘額
  recurrence.ts   週期／分期／單次規則：日期、金額計畫、補產生到期記錄（runRecurs）
  recurrenceText.ts 規則的文字說明
  budget.ts       預算計算
  reminders.ts    到期提醒
  alias.ts        帳單說明 → 類別的商家對照
  statement.ts    信用卡帳單解析與比對
  defaults.ts     新帳本預設值、舊格式設定轉換
  editor.ts       記帳畫面的邏輯：算式、數字鍵盤、草稿、儲存（含週期記錄的修改範圍）、刪除
  report.ts       報表期間（週／月／年）
  backup.ts       備份 JSON、還原、匯出 CSV
  moze.ts         從 MOZE 的 CSV 匯入
src/data/     資料存取
  store.ts        LedgerStore 介面（畫面只透過它讀寫）
  claudeStore.ts  claude.ai 雲端資料庫（window.claude.use("db")）
  demoStore.ts    本機範例資料
  merge.ts        多裝置同時寫入同一個月的合併邏輯
  supabaseStore.ts Supabase 版的讀寫（版本號 rev 防止多裝置互相覆蓋）
  supabaseClient.ts 連線與登入（只用 @supabase/auth-js 和 postgrest-js，不用整包 supabase-js）
  localCache.ts   IndexedDB 本機副本
src/app/      React 畫面
  state.tsx       帳本狀態與寫入（AppProvider）；nav.tsx 目前在哪一頁
  shell/          頁首提醒、底部選單、提示訊息
  pages/          首頁、帳戶、專案、報表、設定、類別管理
  editor/         記帳畫面（EditorSheet）、數字鍵盤（Keypad）、標籤（TagsInput）、日期、排程、加值對話框
  import/         信用卡帳單比對（ImportSheet、readRows 讀檔）、MOZE 匯入
  ui/             圖示（Icon，含多類別資料夾圖示）、記錄列（TxRow、GroupRow）、拖曳排序（drag）、載入外部程式（loadScript）
  changelog.ts    設定 → 更新紀錄的內容
  legacy.css      直接沿用舊版的樣式（class 名稱跟舊版相同）
legacy/       舊版完整原始碼，是所有行為的標準答案
scripts/legacy-snapshot.mjs  用舊版算出結果，給新舊版比對測試用
fixtures/     比對用資料；fixtures/private/ 是真實帳本，已在 .gitignore，絕對不要提交
```

## 資料不能破壞（最重要）

使用者的真實帳本已經在雲端，有好幾年、約 6,000 筆記錄。新版必須直接讀得懂現有資料：

- 資料庫路徑：`data/users/<uid>/settings`（設定）、`data/users/<uid>/settings/months/<YYYY-MM>`（每月 `{ items: Tx[] }`）。
- **不要改欄位名稱或結構**。要加欄位就設成選填，舊資料沒有這個欄位也要正常。
- 週期產生的記錄 id 是 `規則id-期數`（很早期轉換來的規則用 `規則id-j`）。改了會造成重複記錄。
- 備份檔裡 `app: "ririzhang"` 是格式辨識用，不要改（舊名稱）。
- 雲端快照的物件是唯讀的，要修改前一定先複製（claudeStore 已處理）。
- 寫入某個月只送出差異，寫入前重新讀雲端再合併（merge.ts），不要整個月覆蓋。

## Supabase 版（一般網站）

除了 claude.ai，新版也可以放在一般網站，資料存在 Supabase（專案 `goodlog`，亞太區）。

- `npm run build:web` / `npm run dev:web` 讀 `.env.web`（Project URL、publishable key，可以公開）。沒有這兩個值的建置照舊走 claude.ai 或範例資料。
- **service_role / secret key 絕對不要放進專案或網頁。**
- 資料表與權限：`supabase/schema.sql`（使用者在 Supabase 後台的 SQL Editor 執行）。格式跟 claude.ai 版一樣：`ledger_settings.data` = 設定，`ledger_months.items` = 每月記錄。每列只有本人讀寫得到（RLS）。
- 登入：Google 帳號（主要），或信箱登入連結（備用）。Supabase 內建寄信不能改信件範本（要自己的 SMTP 才能改），所以信裡只有連結、沒有數字碼。
- 打開時先顯示 IndexedDB 裡的本機副本（`src/data/localCache.ts`，每個帳號一份，登出時刪除），同時向雲端讀設定和各月份的版本號；副本裡版本號一樣的月份直接用副本，只下載有變動的月份（舊副本沒有版本號就整本下載）。本機改過還沒確定寫進雲端的月份（dirty）不記版本號，下次一定重新下載。副本顯示期間不補產生週期記錄（monthsReady 為 false）。
- 測試用 `tests/supabase-store.test.ts`；要測登入和網路請求，在瀏覽器裡攔截 `*.supabase.co` 的請求模擬回應（localStorage 的 `goodlog-auth` 放 session 就是已登入）。
- 從 claude.ai 搬資料：舊版「完整備份」下載 JSON → 新版「從備份檔還原」。

## 新舊版比對測試

`tests/legacy-diff.test.ts` 會把新版模組的結果跟舊版逐項比較（預算、儲值卡餘額、提醒、每條規則 40 期、runRecurs、帳單比對、日期解析、分期計畫、文字）。

- 改 `src/core` 之後一定要跑 `npm test`。比對失敗代表行為變了；除非使用者要求改行為，否則要修到一致。
- 如果是刻意改行為：先改舊版沒有的地方不需要比對；真的要改既有行為，跟使用者確認後，重跑 `scripts/legacy-snapshot.mjs` 更新 fixture，並在 commit 說明。
- 重新產生 fixture（需要 Playwright + Chromium）：`TZ=Asia/Taipei node scripts/legacy-snapshot.mjs`。
- 測試固定用台灣時區（vitest.config.ts）。

## 發佈

- 正式版：push 到 `main` 後，GitHub Actions（`.github/workflows/pages.yml`）會跑測試、`npm run build:web`，通過才發佈到 GitHub Pages。
- 大改動先開分支，`npm run build:artifact` 發佈到測試網址讓使用者用手機試，確認後再合併到 main；小改動可以直接改 main。推到 main 之前要使用者同意。
- 測試網址：https://claude.ai/artifact/5ZSvAJCpfiehvWoWQq13mu（「好記 測試版」，只有範例資料，連不到 Supabase）。發佈前把 `dist-artifact/index.html` 的 `<title>` 改成「好記 測試版」。
- `build:artifact` 會把 JS、CSS 內嵌成單一檔案（`vite.config.ts` 在非 web 模式用 inlineDynamicImports，不拆檔）。
- 合併完的分支，遠端分支這個環境刪不掉，請使用者到 GitHub 的 branches 頁面刪。

`vite.config.ts` 的 `base: "./"` 是為了讓打包後用相對路徑引用檔案，不要改。

## 改寫進度

第一階段（已完成）：專案架構、核心邏輯模組、資料層、新舊版比對測試。

第二階段（畫面，一頁一頁做，每頁都要跟舊版對照）：以下都已完成，並在手機寬度、淺色／深色下跟舊版截圖逐像素比對過。之後的新功能記在 `src/app/changelog.ts`。

1. 日曆首頁：月曆、本月收支、預算提醒卡片（左右滑動）、待入帳、當日記錄、頁首到期提醒列
2. 記帳畫面：支出／收入、數字鍵盤與算式、手續費與折扣、類別（主類別＋子類別、拖曳排序）、付款方式與卡片、專案、名稱與商家建議（兩邊連動）、日期時間、標籤、備註、排程（週期／分期／單次、立即／延後／提醒入帳）、編輯週期記錄的範圍（只改這筆／這筆和之後／全部）、刪除、確認入帳
3. 帳戶頁：現金／信用卡統計、各卡刷卡金額與預算、儲值卡（悠遊卡）餘額與加值、帳戶設定頁、新增卡片、封存區、帳單匯入比對、週期與分期排程清單
4. 專案頁：清單、預算、專案設定頁、新增、封存區
5. 報表：總覽、類別（圓餅、下鑽）、帳戶、專案，月／年等期間
6. 設定：類別管理（新增、改名、圖示與顏色、隱藏、排序）、商家對照、備份與匯出（JSON、CSV）、還原、從 MOZE 匯入
7. 跨過午夜自動更新今天並補跑週期規則

多筆群組（一次記多個類別，像 MOZE）：每筆是獨立記錄，共用選填欄位 `grp`（群組 id）；日期、時間、商家整組共用，其他欄位各自填。日曆當日記錄合成一列（`groupDay`、`GroupRow`，名稱用商家 → 第一筆名稱 → 第一筆類別），點開編輯整組（`saveGroup`）。報表、預算照各筆計算。群組不能搭配週期／分期／儲蓄。

信用卡對帳（statement.ts）：記錄的選填欄位 `rc` = 已對上哪份帳單的哪一行（`stmtKey` + `#行號`），或 `"next"`＝使用者標成下期入帳。比對時：先套用 rc 和手動對應（links）→ 多筆群組合計當成一個單位比 → 漏記的行找同一天 2～6 筆加總相等的建議（combo，仍算漏記，確認後 `mergeGroup`）。已對上別份帳單的記錄不再拿來比；"next" 不受日期範圍限制。沒有 rc／grp 的舊資料比對結果跟舊版一樣（legacy-diff 測試）。

悠遊卡算法：`settings.svMode` 不填＝舊版（悠遊卡消費算支出、加值不算）；`"topup"`＝加值時算支出（類別用悠遊卡的 `svCat`），悠遊卡消費只記錄。報表、首頁、專案、搜尋的支出一律先過 `expenseView`（ledger.ts），記錄列用 `countsAsExpense` 判斷顯示。刷卡金額、帳單比對、悠遊卡餘額兩種算法相同。

## 慣例

- 每次 push 有使用者看得到的改動，就在 `src/app/changelog.ts`（設定 → 更新紀錄）最上面加一筆，用「畫面上有什麼不同」的說法寫。

- 外觀沿用舊版：shadcn/ui neutral 風格、淺色與深色模式、手機寬度優先。
- 介面上的返回按鈕是黑底白字（深色模式反轉），放在卡片內左上角，不放在頁首。
- 底部選單：帳戶、專案、中間圓形按鈕（在日曆頁是「記一筆」，其他頁是「回到日曆」）、報表、設定。
- 刪除這類不能復原的操作要按兩次確認。
