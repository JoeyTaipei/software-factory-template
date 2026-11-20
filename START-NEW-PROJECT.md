# 用 Template 開一個全新專案

> 照順序做。指令都是 Windows PowerShell 5（不用 `&&`），一行一行貼上執行。
> Template 本身留在這台電腦（`C:\Users\JoeyWu\projects\Template`），不 push 到 GitHub；新專案才是要開 repo 的那一個。

## 0. 先想清楚三件事（5 分鐘）

1. **專案名稱和資料夾**：例如 `my-new-app`，放在 `C:\Users\JoeyWu\projects\` 底下。
2. **語言**：TypeScript/Bun（Template 預設）或 Python。Python 專案只拿流程（CLAUDE.md、decisions、skills、hooks 的觀念），工具鏈要換成 uv/pytest，見第 7 節。
3. **會不會碰外部系統**（第三方網站、付款、寄信、別人的 API）？會的話，第 4 步一定要把這些路徑寫進 `scripts/risk-paths.json` 的 high / protected，並在 CLAUDE.md 的 Must never 寫清楚由什麼機制擋。

## 1. 複製 Template（只複製 git 追蹤的檔案）

用 `git archive`：只拿已 commit 的檔案，不會帶到 `node_modules`、`dist`、`.git` 歷史或沒 commit 的東西。

```powershell
$Template = 'C:\Users\JoeyWu\projects\Template'
```
```powershell
$New = 'C:\Users\JoeyWu\projects\my-new-app'
```
```powershell
New-Item -ItemType Directory $New
```
```powershell
git -C $Template archive --format=zip -o "$New.zip" HEAD; Expand-Archive "$New.zip" $New; Remove-Item "$New.zip"
```
```powershell
Set-Location $New
```

## 2. 拿掉只屬於 Template 的教材

手冊、教學、面試資料、P1B-P5 的交接 prompt 留在 Template 當參考就好，新專案不需要（skills 會直接指向 Template 裡的手冊）。`agent-workflow-playbook.md` 要留：`CLAUDE.md` 和 `WORKING_AGREEMENT.md` 都指向它，每個任務都照它走。

```powershell
Get-ChildItem -Filter *.md | Where-Object Name -notin 'WORKING_AGREEMENT.md', 'agent-workflow-playbook.md' | Remove-Item
```
```powershell
Remove-Item -Recurse -Force .backup-*, interview-prep-kit, interview-prep-kit.zip, p1b-screenshots, property-test-template.ts, traceability-template.md
```
```powershell
Move-Item templates\CLAUDE.md CLAUDE.md
```

不是 Python 專案的話，`templates\python`（平行測試保護）也拿掉；是 Python 專案就留著，第 7 節會用到：

```powershell
Remove-Item -Recurse -Force templates
```

`WORKING_AGREEMENT.md` 是團隊約定：一個人做可以刪，有隊友就留著改。

## 3. 建 git、安裝、跑一次 check

```powershell
git init -b main
```
```powershell
bun install --frozen-lockfile
```
```powershell
bun run check
```

健康的結果：最後一行 `check: all passed`、exit 0。Windows 上 Bun 每次啟動約 30 秒，整個 check 會跑幾分鐘，正常。

如果失敗，先看「插頭」再看程式：`bun --version` 要等於 `package.json` 的 `packageManager`（1.3.14）；版本不同就改用 `bunx bun@1.3.14 install --frozen-lockfile`。

## 4. 讓 Claude 把專案資訊填進去

在 Claude 桌面版開一個新的 Code session，資料夾選新專案，貼：

```text
這是用我的 Template（C:\Users\JoeyWu\projects\Template）開的新專案。用 /project-setup 做 audit，然後幫我填：
1. CLAUDE.md 每個 <...>（Now、Commands、Must never 各寫由什麼機制擋、Done means、How we work、Read before you start），用不到的行刪掉。
2. package.json 的 "name"。
3. scripts/risk-paths.json：把這個專案的 auth、付款、資料庫 migration、會寫到外部系統的資料夾放進 high / protected。
4. docs/decisions.md 第一條：專案目的、技術選擇（為什麼用 Bun/TS）、我已經知道的 Must never。
專案是：<一段話說明要做什麼、給誰用、會碰哪些外部系統>。
回覆用繁體中文。改完跑 bun run check，給我看結果，再 commit（Conventional Commits，不要 git add .）。
```

注意：`/project-setup` skill 裡的路徑寫成 WSL 的 `/mnt/c/...`；在 Windows 上它會用 `C:\Users\JoeyWu\projects\Template`，告訴它一聲就好。

## 5. 第一個 commit

如果第 4 步 Claude 已經 commit 就跳過。自己做的話，檔案逐一加，不要 `git add .`：

```powershell
git status
```
```powershell
git add CLAUDE.md agent-workflow-playbook.md docs package.json bun.lock bunfig.toml tsconfig.json scripts src .claude .github .devcontainer .gitignore .env.example stryker.config.json
```

留著 `WORKING_AGREEMENT.md` 或 `templates\python` 的話，也逐一加上（`git add WORKING_AGREEMENT.md`、`git add templates`）。加完再跑一次 `git status`，不應該還有 untracked 的檔案。
```powershell
git commit -m "chore: start from Template"
```

## 6. 放上 GitHub（新專案要，Template 不要）

```powershell
gh repo create my-new-app --private --source . --push
```

然後在 GitHub 網頁上（Claude 做不到）：

1. Settings → Branches → 保護 `main`：要求 PR、要求 `check` 這個 status 通過、禁止 force push。
2. Actions 分頁確認 workflows 有啟用；跑一次 `setup-labels` workflow 建好 labels。
3. 需要 secret 的話放在 Settings → Secrets，絕不寫進檔案。

之後每個改動都走 PR：`/verify-pr <n>` 驗證後用鎖定 commit 的 merge；改到 hooks、`.claude/settings.json`、`.github/workflows/` 的 PR 由你自己 merge。

## 7. Python 專案的差別

Template 的工具鏈是 Bun/TS。Python 專案：

- **照搬**：`CLAUDE.md` 的結構、`docs/decisions.md`、PR 範本、`/verify-pr` 和 `pr-reviewer` 的流程、`.claude/settings.json` 的 deny 清單（會刪資料的 git 指令和 `gh api` 寫入）。
- **要改**：`settings.json` 裡 `bun` 的 allow 換成 `uv run ...`；`bun run check` 換成 `uv run scripts/check.py`（ruff、mypy、pytest、repo-data 規則，參考 PO Agent 的 `scripts/check.py`）；`risk.ts` 改寫成 Python 或直接參考 PO Agent 的 `scripts/risk.py`。
- **平行測試保護**：用 pytest-xdist 平行跑測試、又有測試會碰真實外部系統時，把 `templates\python\xdist_guard.py` 和 `test_xdist_guard.py` 複製到 `tests\`，碰外部系統的測試標上 `shared_external`，在 `tests\conftest.py` 寫 `pytest_plugins = ("xdist_guard",)`，並在 `pyproject.toml` 的 `[tool.pytest.ini_options]` 加 `pythonpath = ["tests"]`。`test_xdist_guard.py` 最後一個測試會證明 repo 真的有接上；拔掉註冊時它要會失敗。

## 8. 之後的日常

- 怎麼做事：新專案裡的 `agent-workflow-playbook.md`（build loop、依風險 review、PR 格式）。為什麼這樣設計：`C:\Users\JoeyWu\projects\Template\agent-kit-explained.md`。
- 寫程式時：`/quick-check` 跑快速檢查；正式的 gate 是 `bun run check`（= CI）。
- PR：Intent、What changed、Risk（`bun scripts/risk.ts` 算的等級）、如何測試。高風險加 `pr-reviewer` 第二模型 review；碰到 auth、付款或對外部系統的寫入時，再加跑內建的 `/security-review`。
- 重構：`/refactor-with-safety-net`（先手寫 1-2 個 mutant 確認測試抓得到）。
- 每週：`bun scripts/metrics.ts` 看 cycle time 和每個 PR 你介入幾次。
- 同一個錯犯兩次：加 hook、測試或 skill 擋住；真的沒辦法才在 CLAUDE.md 加一行。
- 學到通用的教訓：回頭更新 Template（在 Template 資料夾 commit），下一個專案就自動帶著。

## 9. Template 裡沒有、需要時再拿

- **advisor + 多個任務 session 的做法**（`/start-task`、`/cleanup-worktrees`）：只在同時開好幾個 Claude session 做不同任務時才需要。到時候從 PO Agent 的 `.claude\skills\start-task` 和 `.claude\skills\cleanup-worktrees` 複製，把 B1、MySys、test site 相關的行拿掉。
- **無人值守的排程工作**（cron、launchd）：看 `C:\Users\JoeyWu\projects\Template\production-playbook.md` 第 11 階段（Healthchecks.io ping、ops runbook 骨架）。一般 web app 用 uptime monitor 就好。
