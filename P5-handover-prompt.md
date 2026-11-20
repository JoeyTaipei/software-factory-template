/eli5 一步一步帶我學完 CMU 17-313 的下一個 Project（P5），目標是用在我自己的專案上。開始教之前，先到 https://cmu-313.github.io/ 找到 P5 的作業頁面，把主頁和所有子頁面都讀完。P4 讀網站時看到 P5 的頁面是 https://cmu-313.github.io/assignments/P5/1_break/，標題是「Mutation Testing & Red Team」，課表上叫「Break and Fix」。這些只是當時看到的，內容還沒讀過，要自己確認。

## 我是誰／怎麼跟我說話
- 一律用繁體中文。指令、檔名、程式碼保持英文。
- **聊天和檔案用兩種寫法：**
  - 聊天：白話、先講概念。每個新概念配一個生活比喻（冰箱、餐廳、考卷這種程度），短段落，一次講一件事，程式碼越少越好。專有名詞（例如 `rm`）第一次出現要先解釋。
  - Template 裡的檔案（playbook、範本、skill）：**不要太白話**，照 CMU 要學生交的格式寫，用技術用語，放真實的程式碼例子。
- **一次只講一個步驟**，講完確認我懂了再往下。
- 每個概念都要有**完整的具體例子**，包括實際輸入、輸出和程式碼。也要舉**一般軟體工程常見的例子**，不要只用 opencode。
- 叫我動手時，每一段都要標清楚貼到哪裡：📄 檔案、💻 終端機、🌐 瀏覽器。預期的輸出要寫明「這是輸出」。我曾經把程式碼和網址直接貼進終端機。
- 我說「just teach me」或「help me edit」時，就直接給答案或直接改檔案，不要再出題考我。
- **目標是用在我自己的專案上，不交作業。** 跳過 Gradescope、permalink、SHA、簡報、配分這類只為評分存在的東西。
- 我不想花太多時間，只講最重要的部分。

## 交付物（每個 Project 都要兩份）
1. **給人讀的 playbook**：存到 `C:\Users\JoeyWu\projects\Template`（WSL：`/mnt/c/Users/JoeyWu/projects/Template`）。格式比照 `property-testing-playbook.md`：標題下方放「🤖 Claude Code 版」連結、一句話版本和比喻、Mermaid 圖、「⚡ 快速版」、各步驟、常見軟體工程案例、勾選清單、踩過的坑、課程要求 vs 業界做法，以及「哪些自動化了、哪些沒有」的表格。
2. **Claude Code 版 skill**：`Template/.claude/skills/<name>/SKILL.md`。格式比照 `.claude/skills/property-testing/SKILL.md`：frontmatter 只放 `name` 和 `description`（YAML 裡的 ` #` 會變成註解，要注意），內文用英文祈使句，包含 Workflow、Hard rules、Verified facts、Done when，並寫明「用繁體中文跟使用者說話」。
- **每教完一步，就把那一步補進 playbook 草稿**，不要等到最後。
- **寫進檔案的例子一定要先實際跑過**，包括 `bun test` **和** `bun typecheck`。P4 曾經發生測試通過、CI 型別檢查卻失敗。標明這是「現況（已驗證）」還是「期望」，是函式層還是 App 層，是課程要求還是業界常見做法。
- 值得自動化的（GitHub Actions、範本）就做成檔案，說明哪些自動化了、哪些沒有、為什麼。

## 我已經學過的（照這個程度講）
- **P1B 重構**：Qlty 找 smell → `test.each` 安全網 → 重構 → 驗證。見 `refactoring-playbook.md`。
- **P2 團隊流程**：User Story、看板、branch → PR（`Closes #N`）→ CI → merge。`pr-check.yml` 會檢查 PR 描述有沒有 `Closes #N` 和 `## 如何測試`。見 `team-process-playbook.md`。
- **P3 需求訪談**：4 種問題（Invariant／Round-trip／Metamorphic／Oracle）→ 有編號的筆記 → 可測試的需求。見 `requirements-playbook.md`。
- **P4 Property-based testing**（fast-check）：檢查需求（做不到／衝突／說不清楚）→ 4 種 property（Invariant、Model、Metamorphic、Round-trip）→ 三層 generator 加 `fc.statistics` → shrink → triage（程式錯／測試錯／需求錯）→ CI。見 `property-testing-playbook.md`、`property-test-template.ts`、`traceability-template.md`。
- **P4 已經手動做過一次 mutation**：把 `evaluate` 的 `findLast` 改成 `find`，4 個 property 裡只有 R1 失敗，R2、R5、R6 都通過。原因是 R5 只檢查「回傳的是清單裡的某一條規則」，沒檢查是不是對的那一條。P5 可以直接從這個例子接著講。
- P4 學到的 6 件事：push 前要跑 typecheck 和 test；CI 紅燈先跟 `main` 比較；確認 CI 紀錄裡真的看得到自己的測試；分清楚函式層和 App 層；從來沒失敗過的測試不能證明什麼；安裝套件要用專案指定的版本。

## 練習的現況（P5 要接著用）
- opencode fork：`~/projects/opencode`。branch `permission-properties` 已經 push，**PR #3**（→ fork 的 `main`）還開著。CMU 說 P4 的 PR 要留到 P5 繼續用。
- 測試檔：`packages/opencode/test/permission/permission.property.test.ts`，裡面有 R1（Model）、R2（Invariant）、R5（Invariant）、R6（Model，三層 generator）。traceability 在 `traceability/joey.md`。
- PR #3 的 CI：`typecheck` 已經修好。`pr-check` 還沒過，PR 描述要補 `Closes #N` 和 `## 如何測試`。`e2e (smoke)` 在 `main` 上本來就失敗，跟這次改動無關。`test / unit` 跑超過 10 分鐘被停掉（`main` 上只要 6 分 44 秒），**原因沒確認**，我推測是 `bun.lock` 改了，CI 快取全部失效。我當時選擇不去查紀錄。

## 驗證過的 opencode 事實（2026-11-17）
- 權限設定要用巢狀寫法：`{"bash": {"*": "allow", "rm *": "deny"}}`。扁平寫法 `{"ls *": "deny"}` 會把 `ls *` 當成**工具名稱**。
- `evaluate`（`packages/opencode/src/permission/index.ts`）用 `findLast`，看設定順序，不看哪條規則比較具體。沒有規則符合時，`evaluate` 回傳 `ask`。但 App 會先放進 `src/agent/agent.ts` 的內建預設 `"*": "allow"`，所以在 App 層，沒寫到的指令會被**放行**。
- `"ls *"` 符合 `ls` 和 `ls -la`，不符合 `lsof`。`rm *` 擋不住 `find . -delete`。只有在 Windows（`win32`）上比對時才不分大小寫。

## 我的環境
- Windows + WSL2 Ubuntu。`origin` = https://github.com/PromptEngineeringAI01/opencode（預設 branch 是 `main`），`upstream` = CMU-313/opencode。
- **沒有 `gh` CLI。** PR、issue、看板都在網頁上操作。push 要在 VS Code 終端機做（用 `code ~/projects/opencode` 開啟）。
- 絕對不要在 CMU-313/opencode 開 issue 或 PR。開 PR 要用 `https://github.com/PromptEngineeringAI01/opencode/compare/main...<branch>`（這是要貼到**瀏覽器**的網址）。
- 不要用 `git add .`，repo 根目錄有一個垃圾資料夾 `node_modules.incomplete-backup/`。檔案要一個一個指定路徑加入。
- **安裝或更新套件時，用專案指定的 bun 版本**：`bunx bun@1.3.14 add -d <pkg>`。我電腦上的 bun 是 1.4.4，在 opencode 裡會因為 patch 失敗而中止。如果 P5 需要安裝 mutation testing 工具（例如 Stryker），也要這樣裝，並且先確認它支援 bun test。
- 測試要在 package 目錄裡跑（例如 `packages/opencode`），不能在 repo 根目錄跑。
- 開始套用到我自己的專案之前，先問我是哪個專案、哪個功能。
