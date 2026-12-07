# 技師破關（CivilPass）

專為**台灣土木技師在職／碎片時間考生**打造的個人備考 PWA 工作站，無縫串接 **NotebookLM ＋ Obsidian ＋ GoodNotes**，並支援 **iPhone、iPad、公務電腦瀏覽器** 免費跨裝置同步。

---

## 核心特色

1. **NotebookLM 一貼全自動轉化箱（免手打、免再叫 Gemini 轉檔）**
   - 內建一鍵複製「6 節萬用提示詞」。
   - 原文貼入後自動將 `\\(...\\)` / `\\[...\\]` 轉成 Obsidian 相容的 `$...$` / `$$...$$`，並一鍵呼叫 `obsidian://new` 直接寫入 Obsidian Vault（長文自動防截斷改複製剪貼簿）。
   - 同時 0.1 秒自動拆出：**必背公式與參數單位卡**、**題型 SOP 卡**、**考場避雷卡**、**GoodNotes 講義盲測例題**。
2. **GoodNotes 講義盲測（70/30 雙模式 ＋ 4 層漸進提示）**
   - **⚡ 步驟速刷（10 分鐘，不按計算機）**：平日碎片時間專練題型辨識與公式參數代換。
   - **🧮 實算到底（25 分鐘，按計算機驗單位）**：週末保持計算機手感與抓單位換算雷。
   - 刻意加權抽**後段章節與未熟題**，卡住時依序剝開 4 層提示，不再一卡住就偷看整份解答。
3. **10 分鐘觀念停損待補箱**
   - 遇到推導或觀念卡超過 10 分鐘，一鍵存進待補箱立刻跳下一題，週末再統一問 NotebookLM，不再耗光一整晚。
4. **今日三步交錯菜單 ＋ 預載施工法／測量搶分包**
   - 預設「營建管理免試」（五科實戰制，可在「五科診斷 / 免試」隨時切換）。
   - 內建施工法與工程測量高頻必考卡，太累時**只花 3 分鐘刷完 Step 1 就算達標不斷線**。
5. **KaTeX 離線公式渲染 ＋ 深夜護眼深色模式**

---

## 一、5 分鐘免費上線指南（Vercel ＋ Supabase）

### 步驟 1：免費部署到 Vercel（取得你的專屬網址）
1. 前往 [vercel.com](https://vercel.com) 並使用你的 **GitHub 帳號登入**。
2. 點選 **Add New → Project**，選擇你的 **`civil-pass`** Repository，點 **Import**。
3. 直接按 **Deploy**（Vite 會自動偵測設定，約 1 分鐘完成），就會拿到專屬網址（例如 `https://civil-pass.vercel.app`）。

### 步驟 2：加到 iPhone / iPad 主畫面（免安裝 App Store）
1. 用 **iPhone / iPad 的 Safari** 打開剛剛的 Vercel 網址。
2. 點底部工具列的 **「分享」圖示** → 往下滑選 **「加入主畫面」** → 確認名稱為 **「技師破關」** 並點新增。
3. 公務電腦免安裝任何軟體，午休直接用 Chrome / Edge 開同一個網址即可使用。

### 步驟 3：開通免費跨裝置雲端同步（Supabase）
1. 前往 [supabase.com](https://supabase.com) 用 GitHub 登入，點 **New Project** 建立免費專案（Region 可選 `Tokyo` 或 `Singapore`）。
2. 專案建立完成後，點左側 **SQL Editor → New query**，把本專案中 [`supabase/schema.sql`](./supabase/schema.sql) 的全部內容貼上並按 **Run**。
3. 點左側 **Project Settings → API**，複製兩段公開資訊：
   - **Project URL**（`https://xxxx.supabase.co`）
   - **anon public key**
4. **推薦作法（所有裝置自動連線）**：回到 Vercel 專案的 **Settings → Environment Variables**，新增兩組變數並重新部署（Redeploy）：
   - `VITE_SUPABASE_URL` = 你的 Project URL
   - `VITE_SUPABASE_ANON_KEY` = 你的 anon public key
   *(若不想在 Vercel 設定，也可以直接點 App 右上角「雲端同步」把這兩項貼進去！)*
5. 打開 App 右上角 **「雲端同步」** → 用你的 Email 註冊並登入，之後 iPhone、iPad、公務電腦登入同一個 Email 就會自動即時同步！

---

## 二、日常備考節奏建議

- **每週 1～2 次（整理新章節，只要 30 秒）**：
  1. 在「一貼全自動轉化箱」點「複製 NotebookLM 萬用提示詞」丟給 NotebookLM。
  2. 把 NotebookLM 的輸出貼回轉化箱 → 按「一鍵全部入庫」＋「一鍵直接寫入 Obsidian」。
- **平日碎片時間（通勤／等小孩／午休）**：
  - 打開首頁 **Step 1（3 分鐘）** 刷 3 張施工法／測量搶分卡 → 保底不斷線。
  - 午休有空刷 **Step 2（5 分鐘）** 必背公式與避雷卡。
- **深夜 / 週末（iPad 配 GoodNotes）**：
  - 平日用 **⚡ 步驟速刷（10 分鐘）** 練題型反射；週末挑 2～3 題切 **🧮 實算到底（25 分鐘）** 按計算機驗單位。
  - 觀念卡超過 10 分鐘立刻點「停損跳題」丟待補箱，維持前進動能！

---

## 本機開發指令

```bash
npm install
npm run dev
npm run build
```
