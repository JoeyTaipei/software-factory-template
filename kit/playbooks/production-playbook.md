# 從 P1A 到 Production：可重複套用的專案設定指南

> 🤖 **Claude Code 版**：`.claude/skills/project-setup/SKILL.md`（給 Claude Code 照著做的精簡指令；這份是給人讀的完整說明）。

> 設計層檢查清單（模組邊界、介面、設計審查、STRIDE、技術債）見 `kit/design-checklist.md`。

> 整理自 CMU 17-313 P1A 練習，以 opencode repo 的實際設定為證據。
> 每個階段都分三部分：**目的**、**opencode 實際怎麼做**（附 repo 證據），以及**你的專案怎麼套用**。
> 最後一節列出在 opencode 裡找到的設定陷阱，那是最值得學的部分。

---

## 階段 0：Repo 基本盤

**目的**：讓人和 AI agent 一打開 repo 就知道規則。

**opencode 怎麼做**

- `AGENTS.md`：寫給 AI agent 看的規則，包括 branch 命名、commit 格式、style guide、測試規則和禁止事項。
- `CONTRIBUTING.md` 和 `TESTING.md`：寫給人看的流程。
- `.github/ISSUE_TEMPLATE/` 和 `pull_request_template.md`：讓 issue 和 PR 的格式一致。
- 預設分支是單一的 `dev`（fork 是 `main`），所有改動都走 PR。

**你的專案怎麼套用**

- Repo 根目錄放一個 `CLAUDE.md`。用 Claude Code 開發時，這份檔案每次對話都會自動載入。**直接複製 `templates/CLAUDE.md`**，把 `<...>` 填好、用不到的行刪掉。它的段落固定是：Now、Commands、Must never（每條規則寫出是誰在執行它：hook、permission 或 check）、Done means、How we work、Read before you start。版本歷史不放這裡，放 `docs/decisions.md` 和 git。
- 同時複製 `docs/decisions.md`（決策紀錄）。規則：紀錄和 spec 衝突時，**以紀錄為準**；改變行為或放寬任何管控（hook、permission、check、review 步驟），要在**同一個 commit** 寫一筆紀錄（Found／Decided／Loosens?／Carried in）。
- `main` 永遠保持可部署。功能都開短命的 branch，命名短一點，例如 `booking-retry`。
- Commit 用 conventional 格式：`feat(booking): ...`、`fix(chat): ...`。
- WSL 使用者：專案一定要放在 `/home/...`，不要放在 `/mnt/c`。檔案系統效能差很多，file watcher 也常會失效。

---

## 階段 1：Dev Container，讓環境可重現

**目的**：讓「我電腦上可以跑」不再是問題。新人、CI 和你自己的另一台電腦，用的都是完全相同的環境。

**opencode 怎麼做**

- 只有一個版本來源：`package.json` 的 `"packageManager": "bun@1.3.14"`。CI 的 `setup-bun` 讀的就是這個欄位（`.github/actions/setup-bun/action.yml`）。
- `.devcontainer/Dockerfile` 用的是 `FROM oven/bun:1.3.14`，跟上面的版本一致。

**你的專案怎麼套用（範本）**

`.devcontainer/devcontainer.json`：

```json
{
  "name": "my-startup-app",
  "build": { "dockerfile": "Dockerfile" },
  "remoteUser": "bun",
  "postCreateCommand": "bun install --frozen-lockfile",
  "forwardPorts": [3000],
  "customizations": {
    "vscode": {
      "extensions": ["oxc.oxc-vscode", "esbenp.prettier-vscode", "ms-playwright.playwright"]
    }
  }
}
```

`.devcontainer/Dockerfile`：

```dockerfile
FROM oven/bun:1.3.14
USER root
RUN apt-get update && apt-get install -y --no-install-recommends \
    git curl ca-certificates python3 build-essential lcov \
    && rm -rf /var/lib/apt/lists/*
# Booking agent 需要 Playwright 瀏覽器和系統依賴
# 裝在共用路徑，非 root 的 bun user 才找得到
ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright
RUN bunx playwright@1.59.1 install --with-deps chromium \
    && chmod -R a+rx /ms-playwright
USER bun
# Qlty（static analysis）
RUN curl -fsSL https://qlty.sh | bash
ENV PATH="/home/bun/.qlty/bin:${PATH}"
```

**重點**

- **Image 一定要 pin 到確切版本**，不要用 `latest` 或只寫 `1.3`。
- `postCreateCommand` 讓 container 建好後自動安裝依賴，新人就不需要記這一步。
- **Secrets 不要寫進 Dockerfile**。用 `.env` 加上 `.env.example`，詳見階段 3。
- Chatbot 如果有 Python 的部分（計算、RAG），一起裝進同一個 container，用 `uv` 管理並 pin 版本。

---

## 階段 2：`bun install`，鎖死依賴

**目的**：確保 production 跑的套件和你測過的套件，連一個 byte 都相同。

**opencode 怎麼做（`bunfig.toml`）**

```toml
[install]
exact = true                 # 新加的套件寫 1.2.3，不寫 ^1.2.3
minimumReleaseAge = 259200   # 只安裝發佈滿 3 天的版本
```

- `minimumReleaseAge` 是對抗 **supply-chain attack** 的設定。惡意版本通常在幾小時到幾天內就會被發現並撤下，等 3 天可以避開大部分。
- `trustedDependencies`（在 `package.json` 裡）：只有白名單上的套件可以執行 install script，其他一律擋掉。
- `patchedDependencies` 加上 `patches/` 目錄：第三方套件有 bug 時，修正寫成 patch 並納入版本控制，而不是直接改 `node_modules`。
- `bun.lock` 一定要 commit。

**你的專案怎麼套用**

- 直接複製上面的 `[install]` 設定。
- CI 一律跑 `bun install --frozen-lockfile`：lockfile 和 `package.json` 對不上就直接失敗，不會偷偷升級。
- 本機出現奇怪的錯誤時，先懷疑 `node_modules` 不完整（例如缺 `effect` 的情況）。刪掉 `node_modules` 重新安裝，比花時間 debug 快得多。

---

## 階段 3：`bun dev`，本機開發和 production 要分開

**目的**：開發要快（hot reload），production 要穩（build 過、最佳化過）。兩條路要分清楚。

**opencode 怎麼做**：根目錄的 `package.json` 把各種 dev 入口分開，例如 `dev`、`dev:web`、`dev:desktop`，每個 package 也有自己的 `build`。

**你的專案怎麼套用（`package.json` scripts 範本）**

```json
"scripts": {
  "dev": "bun --watch src/server.ts",
  "build": "bun build src/server.ts --outdir dist --target bun",
  "start": "bun dist/server.js",
  "lint": "oxlint",
  "format": "prettier --write .",
  "typecheck": "tsc --noEmit",
  "test": "bun test",
  "test:e2e": "playwright test",
  "prepare": "husky"
}
```

如果用 Next.js 或 Vite 之類的框架，`dev`、`build`、`start` 就換成框架自己的指令。

**環境變數**

- Bun 會自動載入 `.env`。
- **Commit `.env.example`**：列出所有需要的變數名稱，值用假的。
- **`.env` 放進 `.gitignore`**。
- 程式啟動時就驗證必要的變數，缺少就直接報錯退出。不要等到第一個使用者預約時才發現 API key 沒設定。

---

## 階段 4：`bun lint` 和 formatting

**目的**：把風格爭論交給機器，code review 只討論邏輯。

**opencode 怎麼做**

- Lint 用 `oxlint`，用 Rust 寫的，很快。Prettier 的設定直接寫在 `package.json` 裡（`semi: false`、`printWidth: 120`）。
- 實際狀態：全 repo 有 **698 個 warnings、2 個 errors**，而且 CI 沒有擋 lint。這是反面教材：沒被 gate 的 lint 會無限累積。

**你的專案怎麼套用**

- **專案第一天就把 lint 設成 CI gate，維持 0 errors。** 從乾淨的狀態開始，遠比事後清理幾百個 warning 容易。
- 編輯器開啟 format on save。
- Pre-commit hook 只跑快的檢查（lint、format），慢的（test、typecheck）交給 CI：

  ```bash
  # .husky/pre-commit
  bun run lint
  ```

---

## 階段 5：Typecheck

**目的**：型別錯誤在 commit 之前就被抓到，不要等到 runtime 才發現。

**opencode 怎麼做**

- 每個 package 都有自己的 `typecheck` script，跑 `tsgo --noEmit`（TypeScript 的 native 版本，比較快）。全部由 `bun turbo typecheck` 一起跑。
- CI 用 `--concurrency=4`，避免 OOM（`typecheck.yml`）。

**你的專案怎麼套用**

- `typecheck` 和 `build` 分開。很多 bundler 在 build 時**不檢查型別**，型別錯了照樣能 build 成功，所以一定要有獨立的 typecheck 步驟。
- `tsconfig.json` 開 `"strict": true`。AGENTS.md 也禁止用 `any`，這條規則值得照搬。

---

## 階段 6：`bun test`，測試策略

**目的**：讓你敢改程式。

**opencode 怎麼做**

- `bunfig.toml` 裡設定 `[test] root = "./do-not-run-tests-from-root"`，故意讓測試沒辦法在 repo 根目錄跑，必須進到 package 目錄。這是一個很巧妙的護欄。
- `packages/opencode/bunfig.toml` 用 `preload` 載入共用的測試設定。
- Timeout 寫在 script 裡（`bun test --timeout 30000`），因為 bunfig 裡的 timeout 不會被讀取，註解裡附了 bun 的 issue 連結。
- AGENTS.md 的測試規則：**盡量不用 mock**、測試真正的實作、不要在測試裡複製一份邏輯。
- E2E 分層（`packages/app/e2e/`）：
  - `smoke/` 和 `user-story/`：每次 push 都跑，要快。
  - `regression/`：每晚跑一次。
  - `performance/`：手動跑。

**你的專案怎麼套用**

| 層級 | Booking Agent | Engineering Chatbot |
|---|---|---|
| Unit（大量、快速） | Retry 分類、狀態機、日期和時段計算 | 數值計算（附單位和容差）、citation 格式驗證 |
| Integration | 用 Playwright 對**本機的假第三方網站 HTML 頁面**測試，不打真實網站 | RAG 檢索：用固定的文件集，驗證找到的段落正確 |
| E2E smoke | 一條主流程：登入 → 預約 → 確認 | 一個問題 → 有引用 → 數值正確 |
| Regression | 重複預約、送出後 timeout、頁面結構改變 | Golden Q&A 集、standards 版本切換、routing 到正確的 specialist |

最關鍵的一點：**booking agent 的測試絕對不能碰真實的第三方網站**。把真實頁面存成 HTML fixture，用 Playwright 的 `page.route()` 攔截網路請求。「送出後 timeout，結果不確定」這種情況，就靠 fixture 模擬出來。

---

## 階段 7：Coverage

**目的**：找出完全沒被測到的地方，不是用來追求數字。

```bash
bun test --coverage --coverage-reporter=lcov --coverage-dir=./coverage
```

```bash
genhtml coverage/lcov.info -o coverage-html
```

- `coverage/` 和 `coverage-html/` 要放進 `.gitignore`，opencode 有這樣做。
- **不要設 100% 目標**。只要求關鍵路徑（付款、預約送出、權限、計算）全覆蓋。設硬性門檻常會換來一堆沒有意義的測試。

---

## 階段 8：CI，把以上全部自動化

**目的**：前面每一步都由機器在每個 PR 自動執行，人不需要記得。

**opencode 的 CI 有很多值得照抄的強化細節**（`.github/workflows/test.yml`）：

- **Action 用 commit SHA 鎖定**，不用 tag：`actions/checkout@34e1148...  # v4.3.1`。tag 可以被移動，SHA 不能，這是 supply-chain 防護。
- `permissions: contents: read`：最小權限。
- `concurrency` 搭配 `cancel-in-progress`：同一個 PR 有新的 push 時，自動取消舊的 run。
- `timeout-minutes`：防止 job 卡住，最長可能卡 6 小時燒錢。註解裡記錄了真的發生過的事故。
- 快取 turbo 和依賴。
- `check:generated`：檢查自動生成的 code 有沒有跟原始來源脫節。
- 慢的測試搬到 nightly（`e2e-regression.yml`），讓每次 push 的 CI 維持在 5 分鐘左右。

**你的專案怎麼套用（`.github/workflows/ci.yml` 範本）**

```yaml
name: ci
on:
  push:
    branches: [main]
  pull_request:
concurrency:
  group: ci-${{ github.event.pull_request.number || github.ref }}
  cancel-in-progress: true
permissions:
  contents: read
jobs:
  check:
    runs-on: ubuntu-latest
    timeout-minutes: 20
    steps:
      - uses: actions/checkout@34e114876b0b11c390a56381ad16ebd13914f8d5 # v4.3.1
      - uses: oven-sh/setup-bun@0c5077e51419868618aeaa5fe8019c62421857d6 # v2.2.0
        with:
          bun-version-file: package.json
      - run: bun install --frozen-lockfile
      - run: bun run check # = 本機的 bun run check：versions、repo data、lint、typecheck、test、build
```

完整版（含 gitleaks、`persist-credentials: false`）在 Template 的 `.github/workflows/ci.yml`。重點是 **CI 只呼叫一個指令 `bun run check`**，本機跑的和 CI 跑的完全一樣；要換工具時改 `package.json` 的 script，check 和 CI 自動跟著改。`bun run check --quick <測試路徑>` 是寫程式時的快速版（不是 gate）。

最後到 GitHub 的 Settings → Branches 設定 **branch protection**：`main` 必須通過 `check` 才能 merge，而且不能直接 push。

---

## 階段 9：Static analysis（Qlty）

**目的**：在 code smell 變成技術債之前抓到它。

- 只檢查這次改到的檔案：Qlty 預設就只分析上次 commit 以來有改動的檔案。
- 單一檔案：`qlty smells path/to/file.ts`。
- 全 repo：`qlty smells --all`。
- PR 前跑一次。如果你改到的函式 complexity 變高了，先重構再開 PR。

---

## 階段 10：Issue → Branch → PR → Review

**目的**：每個改動都有原因、有證據、有人看過。

1. 開 **Issue**：寫問題、影響範圍，以及**不在範圍內**的事。
2. 開 **branch**：短名稱，對應這個 issue。
3. **先寫測試**：要改行為就先寫會失敗的測試；要重構就先寫鎖住現有行為的 characterization tests。
4. 改程式碼，每一步都跑測試。
5. 開 **PR**：用 template，寫 Why、What、驗證證據（before/after 數字），以及**沒有驗證到的部分**。
6. **Review checklist**：測試的斷言有沒有被改？錯誤處理有沒有改變？有沒有 secrets？
7. CI 全綠才 merge。

**重構和修 bug 要分成不同的 PR。** 這是 P1 最重要的一課。

用 Claude Code 的 agent 來做時，完整的流程（決策批次、依風險分級的 review、`/verify-pr` 和釘住 commit 的 merge）在 `agent-workflow-playbook.md`。PR 的風險等級用 `bun scripts/risk.ts` 算，不要自己估。

---

## 階段 11（選配，只給無人值守的排程工作）：知道它「沒跑」

**只有**專案裡有無人值守、定時執行的工作（cron、Windows 工作排程器、GitHub Actions schedule）才需要這一節。一般的 web app 跳過。

**目的**：失敗會留下錯誤訊息，但「根本沒跑」不會留下任何東西。比喻：煙霧偵測器響了你會知道，但電池沒電時它什麼都不會說。所以要反過來，讓工作每次跑完都「報平安」，沒報就通知你。

**做法：Healthchecks.io**（免費方案就夠一個人用）

1. 在 Healthchecks.io 建一個 check，Schedule 設成和排程一樣（例如每小時），Grace time 設成一次執行的最長時間。通知設成 email。
2. Ping URL 是 secret：放在環境變數（例如 `HEALTHCHECKS_PING_URL`），不要寫進 repo。
3. 每次執行結束，不管成功或失敗都 ping 一次（失敗已經有自己的警報；這裡只管「有沒有跑」）。Ping 失敗只記一行 log，**絕不改變工作本身的結束碼**：

```ts
// 放在排程工作的最後（finally 裡）
async function pingHealthchecks(): Promise<void> {
  const url = process.env.HEALTHCHECKS_PING_URL
  if (!url?.startsWith("https://")) return console.log("healthchecks: ping not configured")
  try {
    await fetch(url, { signal: AbortSignal.timeout(20_000) })
  } catch {
    console.log("healthchecks: ping not sent") // 不印 URL：它是 secret
  }
}
```

4. 親眼確認它真的會叫：暫停排程一個週期，等 email 寄到，再恢復。

**PO Agent 學到的（2026-11）**：

- 一次作業系統更新把執行排程的服務帳號登出，工作因此靜靜停了大約 15 個工作小時，沒有任何錯誤。規則：只有服務帳號保持登入；任何重開機後，用那個帳號解鎖一次。
- 監控必須在機器**外面**（Healthchecks.io 這種），機器自己停了就沒辦法自己回報。
- GitHub Actions 的 `schedule` 只是盡力而為（實測大約一天一次），而且 repo 60 天沒有活動就會被停用，所以只能當備援，不能當主要的心跳。
- 換手時寫一份 handover（現況、最近的停機、警報、下一步、還沒回答的問題），給下一個 advisor 或下一個人。

**Ops runbook 骨架**（`docs/ops-runbook.md`，出事時照著做，不是平常讀的）：

```markdown
# Ops runbook - <project>

## 1. Before you need this (once)
- Where it runs, who can log in, where the logs are, how alerts reach you.

## 2. How an alert reaches you
- Each alert source (failed-run issue, Healthchecks.io email, error tracker) and what it means.

## 3. Common tasks
### 3.1 Stop the job        <exact steps; how to confirm it stopped>
### 3.2 Restart the job     <exact steps; how to confirm the next run worked>
### 3.3 Rotate a secret     <where it lives, who sets it>
### 3.4 Who is told         <who, how, when>

## 4. The alerts
### <ALERT_NAME> (exit <code>)
- What it means, what the job already did, what to check first, how to finish by hand.

### Missed run (Healthchecks.io email)
- Check the host is up and the scheduler entry is loaded; a loaded job doesn't mean the run worked: read the last log lines.
```

**移動 production tag 之前：先寫 release summary**（排程工作從 `production` tag 跑時）

0. 先跑 `/agent-skills:ship`（owner 自己打；model 用 `shipping-and-launch` skill）做 go/no-go：對照 `docs/spec.md` 的 Goals 和 plan 的 Checkpoint 列 checklist、rollback 步驟、第一次 run 要看什麼。no-go 就停，不寫 summary。
1. 列出上次 tag 之後 merge 的每個 PR：`git log --merges --oneline production..origin/main`。
2. 每個 PR 一行：PR body 寫的 **Risk 等級**（`/verify-pr` 當時查過它不低於 `risk.ts` 算的；merge 之後就沒辦法重算了），以及**還沒證明的部分**（例如某個 client 的 integration seam 沒跑、只在 test site 跑過）。high risk 的 PR 再加上：它的安全建立在哪一個事實上、證明到哪一級，以及它的 must-fix triage。Owner 就是在這裡看到 Claude 自己 merge 的 high-risk 改動。summary 寫在 chat 裡，不 commit。
3. **概念檔（teach-back）**：每份 summary 同時把 high-risk PR 背後的軟體概念寫成一個檔案，放在 git-ignored 的 `learning/`，給 owner 讀，不考試。它不擋 tag：owner 自己決定現在移，還是讀完某個 PR 的 diff 再移。（PO Agent，2026-11-25 / 11-27 決策）
4. Owner 讀完這份 summary 才移動 tag；先記下舊的 SHA（`git rev-parse production`）。Rollback：`git tag -f production <舊 SHA> && git push -f origin production`（只有 owner 做）。

---

## 在 opencode 裡找到的設定陷阱

這些都是實際查證過的，下次在自己的專案裡要避開：

| 陷阱 | 證據 | 教訓 |
|---|---|---|
| 測試存在，但 CI 沒跑 | `turbo.json` 只列出 5 個 package；`packages/desktop` 連 `test` script 都沒有 | 新增測試後，**去 CI 的 log 確認它真的有被執行** |
| `.qlty` 整個資料夾被 gitignore | `.gitignore` 第 7 行（`git check-ignore -v .qlty/qlty.toml` 驗證） | Qlty 的設定檔 `qlty.toml` 也一起被忽略了。只 ignore cache，設定檔要 commit |
| Husky 有安裝，但沒有任何 hook | `.husky/` 裡只有 `_/`，`prepare: husky` 實際上什麼都沒做 | 加上 hook 後，**實際 commit 一次**確認它會觸發 |
| bunfig 裡的 timeout 不會被讀取 | `packages/opencode/bunfig.toml` 的註解 | 設定沒報錯，不代表有生效 |
| 開發者本機路徑寫死在設定檔 | `core/drizzle.config.ts` 寫了 `/home/thdxr/...` | 路徑一律用環境變數 |
| Devcontainer 的 extension 跟專案工具不一致 | devcontainer 裝了 ESLint，但 repo 用的是 oxlint | 工具清單要以 `package.json` 為準 |
| Lint 沒有 gate | 累積了 698 個 warnings | 第一天就把 lint 設成 CI gate |

這些陷阱的共同點是：**設定看起來存在，但實際上沒有作用。** 所以每加一個自動化，都要親眼確認它真的失敗過一次、也真的成功過一次。

### MIT 6.102 延伸：Audit 時多看四件事

| 概念（出處） | 做法 | 驗證 |
|---|---|---|
| Checking level：static、dynamic 或 no checking（Reading 1） | Audit 時把每種失敗分成三類，「no checking」的地方列為風險。`tsconfig` 開 `noUncheckedIndexedAccess`；跨系統邊界的資料（env、HTTP body、第三方網站頁面、LLM 輸出）要在 runtime 驗證，因為 TypeScript 的型別在 compile 後就消失了 | `pos[0].length` 有開這個選項會報 TS2532，沒開不報；runtime 時 `[1][5]` 是 `undefined`，`1/0` 是 `Infinity` |
| Rep exposure（Reading 6） | 列出核心型別（例如 `PurchaseOrder`）的 mutator；getter 要回傳複本，不要把內部的 array 或 map 直接交出去 | 只用在核心 domain 型別，不需要每個型別都這樣分析 |
| Check the plug（Reading 13） | Baseline 失敗時，先比對 `bun --version` 和 `packageManager`、看有沒有 `Cannot find package`，用 pin 住的 Bun 重裝後再跑一次，才當成程式的 bug | 2026-11-13 host 上的 Bun 1.4.4 加上缺少 `effect`，讓 desktop typecheck 出現 TS2307，原因在環境，不在程式 |
| 不掩蓋症狀（Reading 13） | 不要寫空的 `catch {}`；`assert` 只用來檢查內部 invariant，外部失敗用 exception 處理 | opencode `src` 有 111 處吞掉錯誤（2026-11-17 用 grep 計算） |

### MIT 6.102 延伸：並行和 web route

`fc.scheduler()` 只抓得到同一個行程裡的 `await` 交錯；兩個 request、兩個 worker 或兩台機器同時改同一筆資料時，要靠資料所在的地方（資料庫、外部 API）保證不可分割。

| 概念（出處） | 做法 | 怎麼確認 |
|---|---|---|
| Check-then-act 要在資料那一端做成不可分割（Reading 14） | 不要「先讀、判斷、再寫」。改用一個條件式更新（`UPDATE po SET status='booked' WHERE id=? AND status='open'`，看受影響的列數）、unique constraint（重複的那筆直接被拒絕），或對外部 API 送 idempotency key | 一個測試同時送兩個一樣的 request，斷言只有一筆成功、另一筆得到明確的 409 或 `already booked` |
| 不可被打斷的區塊裡沒有 `await`（Reading 16） | 每個 `await` 都會讓別的程式先跑。「讀、改、寫」必須連續完成的區塊，中間不放 `await`，並加註 `// no await here`；必須等待時，等完**重新讀取並重新檢查**，再一次改完 | `fc.scheduler()` 測試（`kit/playbooks/mutation-testing-playbook.md`）；review 時看註解 |
| Handler 裡沒有吃 CPU 的同步工作（Reading 17） | 一個 event loop：一個 request 算 2 秒，其他 request 全部等 2 秒。大的計算、壓縮、解析移到 worker 或背景工作，或切成小段 | 對那個 route 量回應時間，同時打一個 `/health` 看會不會被卡住 |
| GET 沒有副作用，POST 不盲目重送（Reading 18） | GET 只讀，重複呼叫結果一樣；會改外部狀態的 POST 帶 idempotency key，送出後狀態不明時先查詢再決定要不要重送 | 每個 route 在 `docs/spec.md` 有一段（method、參數、status codes） |
| 乾淨的 500（Reading 18） | Handler 最外層接住錯誤，回一個通用訊息加 request id；stack trace、內部路徑、secret 只進 log，不進回應 | 一個測試讓 handler 丟錯，斷言回應是 500、body 不含 `at ` 或檔案路徑 |

參考：[Reading 14](https://web.mit.edu/6.102/www/sp26/classes/14-concurrency/)、[Reading 16](https://web.mit.edu/6.102/www/sp26/classes/16-mutual-exclusion/)、[Reading 17](https://web.mit.edu/6.102/www/sp26/classes/17-callbacks-guis/)、[Reading 18](https://web.mit.edu/6.102/www/sp26/classes/18-message-passing-networking/)

參考：[Reading 1](https://web.mit.edu/6.102/www/sp26/classes/01-static-checking/)、[Reading 6](https://web.mit.edu/6.102/www/sp26/classes/06-abstract-data-types/)（最後的 testing 一節只讀到摘要）、[Reading 13](https://web.mit.edu/6.102/www/sp26/classes/13-debugging/)

---

## 新專案 Day 1 Checklist

- [ ] `CLAUDE.md`：從 `templates/CLAUDE.md` 複製後填好；`docs/decisions.md` 一起複製
- [ ] `packageManager` pin 好版本；Dev Container 用相同版本，並設定 `postCreateCommand`
- [ ] `bunfig.toml`：`exact = true`、`minimumReleaseAge`
- [ ] Commit `bun.lock` 和 `.env.example`；`.env` 放進 gitignore
- [ ] Scripts：`dev`、`build`、`start`、`lint`、`typecheck`、`test`、`test:e2e`
- [ ] Pre-commit 跑 lint，並實際 commit 一次確認會觸發
- [ ] Lint 用 `oxlint --type-aware`（加 `oxlint-tsgolint`）開 `no-floating-promises`、`no-misused-promises`：故意寫一個沒 await 的 promise，看它失敗一次（MIT 6.102 Reading 15：`tsc` 抓不到被丟掉的 promise）
- [ ] CI：frozen install → lint → typecheck → test → build；action 用 SHA 鎖定；有 timeout；最小權限
- [ ] `main` 設定 branch protection
- [ ] 第一個 E2E smoke test（對 fixture，不對真實系統）
- [ ] 錯誤追蹤（例如 Sentry）和結構化 log
- [ ] 共用資料的 check-then-act 在資料庫做（條件式更新或 unique constraint），有一個同時送兩次的測試；handler 最外層回乾淨的 500
- [ ] Booking：每筆預約有 idempotency key；retry 有次數上限；送出後狀態不明時，先查詢再決定要不要重試
- [ ] Chatbot：Golden Q&A 測試集；standards 版本寫在 metadata；計算用 pure function 並附單位
