# P1B 入門任務：逐步指南（工作由你自己完成，這份指南只告訴你怎麼做）

作業頁面：https://cmu-313.github.io/assignments/P1/2_refactoring/
你電腦上的 repo（WSL）：`~/projects/opencode`
你的 fork：https://github.com/PromptEngineeringAI01/opencode
課程 repo（Issue 和 PR 都開在這裡）：https://github.com/CMU-313/opencode

> **關於截止日期：** 作業頁面寫的 1B 截止時間是 9 月 7 日（星期一）晚上 11:59，而且連結的是 s26 學期的 Slack，所以日期可能已經過時。請到 Canvas 確認你真正的截止日。

---

## 整體概念（用最簡單的話說）

想像你的房間很亂。**機器人檢查員（Qlty）** 走進來，給你一張便利貼：「這個抽屜有 12 個出口，裡面還有 5 層箱子套在一起。」

你的工作分成四部分：

| # | 內容 | 房間比喻 | 分數 |
|---|------|----------|------|
| 1 | TypeScript 測驗題 | 證明你懂抽屜是怎麼運作的 | 25 |
| 2 | GitHub **Issue** | 掛上牌子：「我負責整理**這個**抽屜，別人不要動」 | 25 |
| 3 | **重構 + 測試** | 把抽屜整理好，並證明東西都還能正常用 | 20 |
| 4 | GitHub **Pull Request** | 請房東驗收你整理好的抽屜 | 25 |

**重構（Refactoring）** 的意思是：改變程式碼的**組織方式**，但**不改變它做的事**。同樣的輸入會得到同樣的輸出，只是程式碼變得比較好讀。

---

## 一定要開 VS Code 嗎？

**簡短回答：1B 不需要。**

- 1A 要求一張 VS Code 執行 Dev Container 的截圖。如果你已經交了，VS Code 這項要求就完成了。
- 1B 需要的東西在你的 WSL 終端機都已經可以用。我檢查過：
  - `bun` 1.4.4 ✅（需要 1.3 以上）
  - `qlty` 0.668.0 ✅
  - `.devcontainer/` 已 commit ✅
- 你可以用任何編輯器改檔案：VS Code、Claude Code 的檔案面板、`nano` 等等。

**老實建議：** VS Code 還是會讓事情**比較輕鬆**。TypeScript 錯誤會有紅色波浪線，可以點一下跳到函式定義，commit 前也能並排看差異（diff）。從 WSL 打開只需要一行指令：

```bash
cd ~/projects/opencode && code .
```

喜歡就用，不喜歡就跳過。

### 🖥️ 每一步用什麼工具？（VS Code 什麼時候真的有幫助）

課程的三份資源頁面（Development Tools Guide、Git Commands Reference、Resources and Documentation）**都沒有**規定哪一步一定要在 VS Code 或 Dev Container 裡做。下面是我的建議：

| 步驟 | 用什麼 | VS Code？ |
|------|--------|-----------|
| 第 0 步：看舊改動 | 終端機 `git diff` | 👍 **建議**：左邊「Source Control」面板可以並排看改動，比終端機好讀很多 |
| 第一部分：TS 測驗題 | 瀏覽器 + 任何文字編輯器 | ❌ 不需要 |
| 2.1–2.3：跑 Qlty | 終端機 | ❌ 不需要（VS Code 內建終端機也可以） |
| 2.4–2.5：開 Issue、認領 | 瀏覽器（GitHub 網站） | ❌ 不需要 |
| 3.2：讀懂函式 | 編輯器 | ✅ **強烈建議**：按住 Ctrl 點函式名稱可以跳到定義，滑鼠移上去能看型別 |
| 3.3–3.4：寫測試、重構 | 編輯器 + 終端機 | ✅ **強烈建議**：TypeScript 錯誤會即時出現紅色波浪線，不用等到跑測試才發現 |
| 3.5–3.6：Qlty、lint、test、coverage | 終端機 | ❌ 不需要 |
| 3.7：改 `turbo.json` | 編輯器 | 👍 隨意 |
| 4.1：commit 前檢查 | 終端機 `git status` / `git diff` | 👍 **建議**：commit 前在 Source Control 面板確認只有你要的檔案 |
| 4.2–4.4：push、PR、Gradescope | 終端機 + 瀏覽器 | ❌ 不需要 |

**一句話：** 寫程式碼（第三部分）的時候開 VS Code，其他時候終端機加瀏覽器就夠了。

> 你之前已經在 WSL 裡設定好 bun 和 qlty，所以 `code .` 打開的 VS Code 會直接用 WSL 的環境，不一定要「Reopen in Container」。如果 VS Code 跳出「Reopen in Container」的提示，按不按都可以，只是在容器裡要確認 `qlty --version` 也能跑。

### 📚 課程資源頁的重點（我讀過了）

- **Git Commands Reference**：https://cmu-313.github.io/assignments/P1/git-commands-reference/
  - 每次開始工作前先同步課程 repo：`git checkout main` 然後 `git pull upstream main`。你的 `upstream` 已經設定好了（指向 CMU-313/opencode）。
  - commit 訊息：第一行 50 字以內、現在式、說明「做了什麼和為什麼」。
  - ⚠️ 頁面教你用 `git add .`，**在你的 repo 裡不要這樣做**，因為會把 `node_modules.incomplete-backup/` 一起加進去。改用指定檔名。
  - ⚠️ 頁面的「I Made a Mistake」區塊有 `git reset --hard`，那會**永久刪除**改動。不確定的時候先問。
  - 頁面用 `gh pr create` 開 PR，但你的電腦**沒有裝 `gh`**。直接用 GitHub 網站開 PR 就好（頁面也說可以）。
- **Development Tools Guide**：https://cmu-313.github.io/assignments/P1/development-tools-guide/
  - 第一次跑測試失敗時，先試 `bun install`。
  - 覆蓋率報告：綠色是有跑到的程式碼，紅色是沒跑到的。100% 也不代表程式碼完美。
  - 「如果任何一步花超過幾小時，就去求助！」
- **Resources and Documentation**：https://cmu-313.github.io/assignments/P1/documentation/
  - 如果還不熟 Git，課程**強烈建議**先做這個小練習：https://cmu-313.github.io/assignments/P1/github/
  - opencode 官方文件：https://opencode.ai/docs

---

## ⚠️ 第 0 步：先看看你的分支上已經有什麼（最先做這步）

你的 repo 現在**不是**乾淨的。你在 `p1b-refactor-windows-app-path` 分支上，而且已經有：

- `packages/desktop/src/main/apps.ts` **被修改過**：`resolveWindowsAppPath` 被 export 出來、多了一個 `where` 參數，還抽出了一個 `normalizeName()` 輔助函式
- `packages/desktop/src/main/apps.test.ts`：一個**新的、很長的測試檔**（還沒 commit）
- `node_modules.incomplete-backup/`：垃圾資料夾。**絕對不要 commit 它。**

誠實問自己：**這些改動是我寫的嗎？每一行我都懂嗎？**

- PR 範本寫著：「如果你在這裡貼上一大段明顯是 AI 產生的描述，你的 PR 可能會被**忽略或關閉**。」
- 評分標準也期望你理解自己的改動。

**選一條路。**

**路線 A（建議，才有練習效果）：先把它收起來，從頭開始。**

```bash
cd ~/projects/opencode
```

```bash
git stash push -u -m "old attempt" -- packages/desktop
```

這會把舊的嘗試收進抽屜。之後可以用 `git stash show -p` 查看。然後你自己重做，只有卡住的時候才拿它當提示。

**路線 B：保留它。**
把 diff（`git diff`）和測試檔的每一行都讀過，直到你能向助教解釋每一行為止。另外要注意：`normalizeName()` 修的是**重複程式碼（duplication）**，它**沒有**修好「many returns (count = 12)」這個問題。你修的問題必須和你 Issue 裡寫的問題一致。

---

## 第一部分：TypeScript 自主學習（25 分）

### 步驟 1.1：學習

閱讀 Recitation 1：https://cmu-313.github.io/recitations/reci1-typescript/

涵蓋這 4 個主題：

1. 基本型別與型別標註（`string`、`number`、陣列、函式型別）
2. 聯合型別（union）、字面值型別（literal）與**型別縮小（narrowing）**（`typeof`、`in`、`===` 判斷）
3. 物件形狀：`interface` 和 `type` 別名的差別
4. 工具設定：`tsconfig.json`、`strict`、`noImplicitAny` 等選項

### 步驟 1.2：自己出練習測驗（不用交）

每個主題至少寫 **3 題選擇題**，總共 12 題以上。可以用 AI 幫忙出題，但**先自己作答**再對答案。

### 步驟 1.3：挑最好的 2 題並修飾

每題需要：

- [ ] 題目
- [ ] A 到 D 四個選項
- [ ] **剛好一個**明確正確的答案
- [ ] 1～2 句話解釋為什麼正確

**怎麼寫好的錯誤選項**（這裡最容易得分或失分）：

- 每個錯誤選項都應該是「只懂一半的學生」會選的答案，不要放搞笑選項。
- 四個選項的長度和文法要差不多，讓正確答案「看起來」不會比較特別。
- 考的是**通用的 TypeScript 概念**，不是 opencode 的冷知識。

**自我檢查：** 把 2 題給朋友做，或給 AI 做（隱藏答案）。如果他們**只是因為**某個選項比較長或措辭不同就猜對，就重寫。

### 步驟 1.4：交到 Gradescope

把你的 2 題上傳到 Gradescope 的 1B 作業。

---

## 第二部分：GitHub Issue（25 分）

### 步驟 2.1：問檢查員哪裡亂

```bash
cd ~/projects/opencode
```

```bash
qlty smells --all --no-snippets
```

這會列出整個專案所有的程式碼異味（smell）。結果很長，可以捲動或用 `less` 看。只看單一檔案：

```bash
qlty smells --no-snippets packages/desktop/src/main/apps.ts
```

> 💡 Qlty 預設只檢查上次 commit 之後有改動的檔案。加 `--all` 才會檢查全部。

### 步驟 2.2：挑**一個**問題

規則：

- 必須是 `packages/` 底下的 `.ts` 檔案
- 必須需要真正的重構：複雜度過高、return 太多、巢狀太深、參數太多，或重複程式碼
- **不能已經有人認領。** 到 https://github.com/CMU-313/opencode/issues 搜尋檔名**和**問題名稱。

`apps.ts` 是作業頁面自己的範例，很可能很多同學已經選了。決定之前先搜尋。選一個**比較冷門的檔案**比較保險。

**選一個你真的看得懂的。** 先讀那個函式。如果你沒辦法用 2 句話解釋它在做什麼，就換一個。

### 步驟 2.3：保存「修改前」的證據 📸

在改任何程式碼之前，把你那個檔案的 Qlty 輸出截圖或複製下來。Issue **和** PR 都會用到。一旦改了程式碼，「修改前」的結果就沒了。

```bash
qlty smells --no-snippets packages/<你的/檔案>.ts > ~/qlty-before.txt
```

### 步驟 2.4：開 Issue

1. 到 https://github.com/CMU-313/opencode/issues，點 **New issue**，選 **「P1B Starter Task Issue」**。
2. **標題**格式：`P1B: Refactor (packages/完整/路徑/file.ts:行號): <Qlty 顯示的問題文字>`
   - 作業頁面的範例：`Refactor (packages/desktop/src/main/apps.ts:39): Function with many returns (count = 12)`
3. **每個**欄位都要填：
   - ☑ Uniqueness check（唯一性確認）
   - 完整路徑（必須在 `packages/` 底下，且以 `.ts` 結尾）
   - 目標函式，例如 `resolveWindowsAppPath()`
   - Qlty 輸出：**只貼**相關的幾行，不要整份貼上
   - 表單中其他剩下的欄位
4. 送出。

### 步驟 2.5：認領

留言內容**必須完全一樣**：

```
I would like to work on this please!
```

等 **github-actions 機器人**回覆並把你設為負責人。📸 截圖那則回覆。如果機器人沒反應，到 Slack 詢問。

**記下你的 Issue 編號。** PR 裡的 `Closes #___` 會用到。

---

## 第三部分：重構 + 驗證（20 分）

### 步驟 3.1：開一個新分支（如果你選路線 A）

分支名稱要短、用連字號、不要有斜線。

```bash
git checkout main
```

```bash
git pull
```

```bash
git checkout -b refactor-<簡短名稱>
```

（如果你做的是 apps.ts，也可以繼續用 `p1b-refactor-windows-app-path`。）

### 步驟 3.2：動手前先理解

打開那個函式，在紙上回答：

- 什麼東西**進去**？什麼東西**出來**？
- 為什麼有這麼多 `return` 或這麼深的巢狀？通常是因為好幾件*不同的工作*被塞進同一個函式。
- 這些「工作」是什麼？幫每一件取個名字，例如「解析包裝檔（wrapper）」或「用名稱比對」。

### 步驟 3.3：**先**搭好安全網（重構前先寫測試）

這是專業做法。在改任何東西之前：

1. 檢查這個檔案是否已經有測試（`ls` 那個資料夾，找 `*.test.ts`）。
2. 如果沒有，寫幾個測試把**目前的**行為固定下來。
3. 執行它們，確認它們在**舊程式碼上會通過**。

這樣重構時，只要有測試變紅，你就知道自己弄壞了東西。

執行測試的方法（一定要在**套件資料夾裡面**執行，不可以在 repo 根目錄）：

```bash
cd ~/projects/opencode/packages/<套件名稱>
```

```bash
bun test src/path/to/your-file.test.ts
```

> 💡 **apps.ts 專屬提示：** 原本的 `resolveWindowsAppPath` 會呼叫真正的 Windows `where` 指令，而且沒有 export，所以在 Linux 上很難測試。想想看你怎麼讓測試*傳入*一個假的「找這個程式」功能。去查「dependency injection（依賴注入）」。不過程式碼要你自己想出來。

### 步驟 3.4：小步重構

常見能降低複雜度、return 數量或巢狀深度的手法：

| 問題 | 常見解法 |
|------|----------|
| 函式太複雜／太長 | **抽出函式（Extract function）**：把每件「工作」拉出來變成有名字的小函式 |
| 巢狀太深（第 5 層） | **提早 return／`continue`**：把 `if` 反過來寫，提早離開，而不是越包越深 |
| return 太多 | 拆成幾個輔助函式，讓每個函式只有少數幾個出口 |
| 重複程式碼 | 把複製貼上的部分抽成一個輔助函式，呼叫兩次 |

**每**做一個小改動後：

```bash
bun test src/path/to/your-file.test.ts
```

綠色就繼續。紅色就復原上一步，重新想。🔁

也要遵守 `AGENTS.md` 裡的 repo 風格規則：優先用 `const`、避免 `else`、只用一次的輔助函式不要抽出來，除非它代表一個真正的概念。

### 步驟 3.5：取得「修改後」的證據 📸

```bash
cd ~/projects/opencode
```

```bash
qlty smells --no-snippets packages/<你的/檔案>.ts > ~/qlty-after.txt
```

```bash
diff ~/qlty-before.txt ~/qlty-after.txt
```

✅ 你的目標問題應該**消失或變小**。
❌ 你**不可以**製造新的問題。如果出現新的，要修掉。

### 步驟 3.6：Lint + 整個套件的測試 + 覆蓋率 📸

在 repo 根目錄：

```bash
bun lint
```

在你的套件資料夾：

```bash
bun test
```

```bash
bun test --coverage --coverage-dir=./coverage
```

截圖：

- 測試輸出顯示 ✅ 通過
- **你那個檔案**的覆蓋率那一行，要顯示你改過的程式碼有被執行到

### 步驟 3.7：讓 CI 跑你的測試

完整測試太大，所以 CI 只會跑*部分*套件。你必須把你的加進去。

🔎 **線索：** 打開 repo 根目錄的 `turbo.json`，讀第 11 行附近的註解。它會告訴你該加什麼。也檢查一下你的套件的 `package.json` 有沒有 `"test"` 腳本。（`packages/desktop` 目前**沒有**。）

自己想出要怎麼改，然後確認：在根目錄執行 `bun turbo test` 時，現在有沒有包含你的套件？

---

## 第四部分：Pull Request（25 分）

### 步驟 4.1：Commit（小步、訊息清楚）

課程要求訊息以動詞開頭。這個 repo 的 `AGENTS.md` 也使用 `type(scope): summary` 格式。兩者合併：

```
refactor(desktop): Extract wrapper parsing from resolveWindowsAppPath
test(desktop): Add tests for Windows app path resolution
chore: Run desktop tests in CI
```

**指定檔名**加入檔案。絕對不要用 `git add .`，因為它會把 `node_modules.incomplete-backup/` 也一起加進去：

```bash
git status
```

```bash
git add packages/<路徑>/file.ts packages/<路徑>/file.test.ts
```

```bash
git commit -m "refactor(desktop): ..."
```

多 commit 幾次。每個邏輯步驟一個 commit，在評分者眼中看起來比較好。

### 步驟 4.2：Push 到**你自己的** fork

```bash
git push -u origin <你的分支名稱>
```

然後到你的 fork → **Actions** 分頁看 CI。等到綠色 ✅。

- 如果某個檢查是紅的，但在本機會通過，就重跑一兩次（伺服器有時會不穩）。
- 如果還是紅的，在 PR 留言並 tag 助教。

### 步驟 4.3：對**課程** repo 開 PR

使用作業頁面上的 **「Create pull request with template」** 小工具。輸入你的 GitHub 使用者名稱和分支名稱，它會幫你打開正確的範本。

- **標題：** 必須包含完整路徑，例如 `Refactor (packages/desktop/src/main/apps.ts): Function with many returns`

範本的**每個**區塊都要填：

- [ ] `Closes #<你的 Issue 編號>`
- [ ] Type of change：☑ Refactor
- [ ] **What does this PR do?** 用**你自己的話**寫（記得要用英文）。說明原本的問題是什麼、你改了什麼、以及*為什麼*行為沒有改變。
- [ ] **How did you verify?** 列出涵蓋你改動的**具體測試名稱**，並用 1～2 句話說明為什麼這些測試能讓審查者相信沒有東西壞掉。
- [ ] **截圖：** Qlty 修改前、Qlty 修改後、測試通過、覆蓋率、lint 通過
- [ ] Checklist 勾選框，誠實地勾

### 步驟 4.4：交到 Gradescope

在 1B 作業提交你的 **Issue** 和 **PR** 連結。

---

## 最終檢查清單（對應評分標準）

**TypeScript（25 分）**
- [ ] 2 題選擇題，每題 4 個選項，只有 1 個正確
- [ ] 每題都有解釋
- [ ] 考核心 TS 概念，不是 opencode 冷知識

**Issue（25 分）**
- [ ] `packages/` 底下的 `.ts` 檔案
- [ ] 標題包含完整路徑 + 行號
- [ ] 範本所有欄位都有填，並附上 Qlty 證據
- [ ] 機器人已把你設為負責人

**重構 + 驗證（20 分）**
- [ ] 目標問題已減少或消除（有修改前和修改後的 Qlty 證據）
- [ ] `bun lint` 通過
- [ ] `bun test` 通過
- [ ] 覆蓋率顯示你改過的程式碼有被執行到
- [ ] 你的測試有在 CI 中執行

**PR（25 分）**
- [ ] 使用 P1B 範本，所有欄位都有填
- [ ] 標題包含完整路徑
- [ ] Commit 訊息有意義
- [ ] 所有 CI 檢查都是綠色

---

## 卡住了？問我**具體**的問題

好的問法範例：

- 「這是我的 Qlty 輸出。這個問題適合選嗎？」
- 「我寫了這 2 題測驗。錯誤選項夠有說服力嗎？」
- 「我的測試失敗，錯誤訊息是：……」
- 「可以幫我檢查我的重構有沒有改變行為嗎？」（我會指出問題，但不會幫你重寫。）
