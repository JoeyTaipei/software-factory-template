/eli5 帶我學 CMU 17-313 的下一個 Project（P3）。先自己到 https://cmu-313.github.io/ 找到 P3 的作業頁面，把它和所有子頁面讀完，再開始教我。

## 我是誰／怎麼跟我說話
- 一律用繁體中文回覆。指令、檔名、程式碼維持英文。
- 使用 ELI5 風格：每個新概念配一個比喻，比較時用表格，流程用 Mermaid 圖。
- **我只想學概念，好用在自己的專案上。我不交作業，也不在這裡動手做。**純粹為了評分存在的東西都跳過，例如 Gradescope、簡報、課外聚會照片、團隊專屬的後勤事項。
- 我不想花太多時間，只講最重要的部分。
- 交付的東西寫成可重複使用的 playbook，存到 `C:\Users\JoeyWu\projects\Template`（WSL：`/mnt/c/Users/JoeyWu/projects/Template`），風格比照現有的 playbook：開頭放一句話版本和比喻，接著是 Mermaid 圖、「⚡ 快速版」步驟、勾選清單、踩過的坑。
- 如果值得自動化（GitHub Actions、範本），就做成檔案放進 Template，並說明哪些自動化了、哪些沒有、為什麼。

## 我已經學過的（照這個程度來講）
- **P1B 重構**：Qlty 找 smell → 用 `test.each` 搭安全網 → 重構 → 驗證。見 `refactoring-playbook.md`。
- **P2 團隊流程**：User Story、Impact/Effort 排序、看板、任務要寫驗收條件、branch → PR（`Closes #N`）→ CI → merge、兩個 Sprint、Keep/Start/Stop 回顧。見 `team-process-playbook.md`、`WORKING_AGREEMENT.md`，以及 `.github/` 裡的 issue 表單、PR 範本、`pr-check.yml`、`setup-labels.yml`。
- 熟悉：git branch/add/commit/push、在 GitHub 上看 diff、開 PR、grep/awk 基本用法。

## 我的環境（只在真的需要動手時才相關）
- Windows + WSL2 Ubuntu。opencode fork 在 `~/projects/opencode`，`origin` = https://github.com/PromptEngineeringAI01/opencode（預設分支是 `main`），`upstream` = CMU-313/opencode。
- 沒有安裝 `gh` CLI，PR、issue、看板都用網頁操作。push 要在 VS Code 終端機做。
- 絕對不要在 CMU-313/opencode 開 issue 或 PR。fork 的 PR 預設會送到 upstream，要用 `.../PromptEngineeringAI01/opencode/compare/main...<branch>` 開。
- 不要用 `git add .`，repo 根目錄有一個垃圾資料夾 `node_modules.incomplete-backup/`。
