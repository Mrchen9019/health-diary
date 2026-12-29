# 健康日記

記錄每天飲水、飲食熱量、體重和運動的網頁 App。可以加到 iPhone 主畫面，離線也能記，登入後在手機和電腦之間同步。

- `docs/`：App 本身，GitHub Pages 直接發布這個資料夾
- `docs/config.js`：你的 Firebase 設定
- `src/`：原始碼
- `src/foods.js`：內建食物的約略熱量，可以自己增減
- `tools/font.sh`：改了畫面文字後，重做標題字型（霞鶩文楷 LXGW WenKai TC，SIL Open Font License 1.1）
- `firestore.rules`：資料庫規則，每個帳號只能讀寫自己的紀錄

## 1. 放上 GitHub

1. 登入 GitHub，按右上角 **+** → **New repository**，名稱填 `health-diary`，選 **Public**，按 **Create repository**。免費方案的 GitHub Pages 需要公開的 repository。
2. 在新頁面點 **uploading an existing file**，把這個資料夾**裡面**的所有檔案和資料夾拖進去，按 **Commit changes**。
3. 到 **Settings** → **Pages**，Source 選 **Deploy from a branch**，Branch 選 **main**、資料夾選 **/docs**，按 **Save**。
4. 等幾分鐘，網址會是 `https://你的帳號.github.io/health-diary/`。

這時 App 已經能用，但紀錄只存在那台裝置。

## 2. 開啟雲端同步（Firebase）

1. 到 https://console.firebase.google.com 建立專案，不需要 Google Analytics。
2. 在專案首頁點網頁圖示 `</>` 新增網頁 App，複製畫面上的 `const firebaseConfig = { ... };`。
3. **Security** → **Authentication** → **Sign-in method**，啟用 **Email/Password**。
4. 開啟 **Firestore Database** 並建立資料庫，選正式版（Production）模式。位置可選 `asia-east1`（台灣），選了不能改。
5. 到 Firestore 的 **Rules** 分頁，貼上 `firestore.rules` 的全部內容，按 **Publish**。這一步不能省。
6. 回到 GitHub，打開 `docs/config.js`，按鉛筆圖示編輯，把 `firebaseConfig` 換成你複製的那段，按 **Commit changes**。

`firebaseConfig` 裡的 `apiKey` 只用來識別專案，本來就會公開在網頁裡，不是密碼。GitHub 可能會寄信提醒偵測到 Google API key。保護資料的是登入和 `firestore.rules`。**服務帳號金鑰（service account JSON）則是機密，絕對不要放進來。**

建好自己的帳號後，建議到 Firebase **Authentication** → **Settings** → **User actions** 關閉建立帳號，別人就不能註冊。

## 3. 裝到 iPhone

用 Safari 打開網址 → **分享** → **加入主畫面**，再從主畫面開啟並登入。

## 修改程式

```
npm install
npm run build
```

`npm start` 可以在電腦上預覽。改完把 `docs/app.js` 一起 commit。
