# 導師班級管理

給國小班級導師使用的班級管理網頁 app，電腦和手機都能用，用 Google 帳號登入後資料存在雲端（Firebase），自動同步。

## 第一版功能

- **首頁**：今日點名狀況、今日代辦、過期事項、輔導追蹤提醒、今日行為紀錄
- **出缺席**：每日點名（預設全部出席，點選學生標記遲到、早退、病假、事假、公假、喪假、曠課並可加備註）、每月與全部統計
- **代辦與行事曆**：月曆檢視、代辦清單、輔導追蹤日期自動顯示在行事曆上
- **成績**：自行增減科目、設定每科各項目（平時測驗、作業、期中、期末…）的占比；逐次登記評量分數，自動換算總成績、平均與名次，可看個人明細，依學期分開
- **輔導紀錄**：日期、學生（可多選）、類別、方式、內容、後續處理、追蹤日期、結案；內容預設模糊顯示保護隱私；內容欄位可用語音輸入，也可拍照或選圖片轉成文字（在裝置上辨識，可插入欄位或下載成文字檔）
- **行為管理**：點選學生（可多選）一鍵加減分、自訂常用行為按鈕、紀錄明細、統計
- **學生名單**：可一次貼上全班名單（可含家長電話），家長電話在手機上點一下就能撥打
- **設定**：登出、下載與還原備份

之後會陸續加入：作業繳交訂正、得獎紀錄等。

## 第一次設定 Firebase（約 10 分鐘，只要做一次）

還沒設定前，網站會以「示範模式」執行，資料只存在當下那台裝置。

1. 到 <https://console.firebase.google.com/> 用 Google 帳號登入，按「建立專案」，名稱例如 `class-manager`（Google Analytics 可以關掉）。
2. 左側選單「建構」→ **Authentication** → 開始使用 → 登入方式選 **Google** → 啟用 → 儲存。
3. Authentication →「設定」→ **授權網域** → 新增網域：`你的帳號.github.io`。
4. 左側「建構」→ **Firestore Database** → 建立資料庫 → 位置選 `asia-east1（台灣）` → 選「正式版模式」。
5. Firestore →「規則」分頁 → 把內容換成本專案的 [`firestore.rules`](firestore.rules) → 發布。
6. 專案總覽旁的齒輪 →「專案設定」→ 下方「你的應用程式」→ 點 `</>`（網頁）→ 取個名字 → 註冊。畫面會出現一段 `firebaseConfig = {...}`。
7. 把那段設定值貼到 [`js/config.js`](js/config.js)，存檔後推送到 GitHub。

## 資料安全

- 資料存在 Firebase Firestore，傳輸與儲存都有加密。
- `firestore.rules` 規定每個帳號只能讀寫自己的資料，別人就算知道網址也看不到。
- `js/config.js` 裡的設定值不是密碼，放在公開網站上是正常做法。
- 輔導紀錄內容預設模糊，點一下才顯示，適合投影或旁人在場時使用。

## 技術說明

純前端（HTML、CSS、JavaScript 模組），不需要編譯，直接由 GitHub Pages 提供。

```
index.html
css/style.css
js/app.js          進入點、導覽、設定頁
js/store.js        資料層（Firebase / 示範模式）
js/ui.js           共用介面工具（表單對話框等）
js/home.js         首頁
js/attendance.js   出缺席
js/grades.js       成績
js/todos.js        代辦與行事曆
js/counseling.js   輔導紀錄
js/behavior.js     行為管理
js/students.js     學生名單
js/textTools.js    語音輸入、圖片轉文字
js/vendor/firebase.js  Firebase SDK 13.5.1（打包版）
js/vendor/tesseract/   Tesseract.js 7.0.0 與繁體中文辨識資料（圖片轉文字用）
.claude/skills/frontend-design/  Anthropic 的 frontend-design skill（調整畫面時使用）
```

新增功能：寫一個新的 view 模組，在 `js/app.js` 的 `VIEWS` 加入，並在 `js/store.js` 的 `COLLECTIONS` 加上資料集合名稱。

本機測試：在專案資料夾執行 `python3 -m http.server`，開啟 <http://localhost:8000>。
