# Agent 流程套件：為什麼這樣設計（教學）

> 這份是**給人讀的教學**：解釋 Template 裡從 PO Agent 搬過來的 agent 流程套件，每一件「為什麼」長這樣。操作步驟在 `agent-workflow-playbook.md`；這份只講道理。最後有自我檢查題。

---

## 0. 先回答：每個檔案是給誰看的？

套件裡的東西分成四種讀者。分清楚很重要，因為**寫給 Claude 的東西越短越好，寫給人的東西可以長**；而**交給機器執行的規則，誰都不必記**。

```mermaid
flowchart TB
    subgraph AUTO["Claude 每次對話自動載入"]
        direction LR
        A1["CLAUDE.md<br/>（從 templates/CLAUDE.md 複製）"]
    end
    subgraph ONDEMAND["Claude 需要時才讀"]
        direction LR
        B1["/verify-pr"] ~~~ B2["/quick-check"] ~~~ B3["pr-reviewer agent"] ~~~ B4["/refactor-with-safety-net"]
    end
    subgraph MACHINE["機器執行（不靠誰記得）"]
        direction LR
        C1["settings.json"] ~~~ C2["hooks"] ~~~ C3["bun run check"] ~~~ C4["risk.ts"] ~~~ C5["CI workflows"]
    end
    subgraph HUMAN["給人讀"]
        direction LR
        D1["工作流程手冊"] ~~~ D2["production 階段 11"] ~~~ D3["這份教學"] ~~~ D4["Python xdist_guard"]
    end
    subgraph BOTH["人和 Claude 都用"]
        direction LR
        E1["docs/decisions.md"] ~~~ E2["PR 範本"]
    end
    AUTO ~~~ ONDEMAND ~~~ MACHINE ~~~ HUMAN ~~~ BOTH
```

| 檔案 | 讀者 | 什麼時候被讀或執行 |
|---|---|---|
| `templates/CLAUDE.md`（複製成專案根目錄的 `CLAUDE.md`） | **Claude** | 每次對話開始自動載入 |
| `docs/decisions.md` | **人 + Claude** | 人做決定時寫；Claude 遇到規則衝突時查 |
| `.claude/settings.json` | **機器**（Claude Code 本身） | 每個工具呼叫之前 |
| `.claude/hooks/guard-bash.mjs`、`protect-paths.mjs` | **機器** | 每個 Bash／Edit／Write 之前 |
| `.claude/skills/verify-pr/` | **Claude** | 你說「verify PR 12」或 `/verify-pr 12` 時 |
| `.claude/skills/quick-check/` | **Claude** | 寫程式中途、`/quick-check` 時 |
| `.claude/skills/start-task/`、`handover/`、`cleanup-worktrees/` | **Claude**（advisor）；`/handover` 只有**人**能打 | 開下一個任務、換 advisor 對話、清掉 merge 完的 worktree 時（哪個階段用哪個 skill：playbook 第 7 節 Lifecycle map） |
| `.claude/agents/pr-reviewer.md` | **Claude**（另一個乾淨的 sub-agent） | 只有 high risk 的 PR |
| `scripts/check.ts`（`bun run check`） | **機器**（人和 Claude 都會叫它） | 開 PR 前、CI 每個 commit |
| `scripts/risk.ts` + `risk-paths.json` | **機器**；`risk-paths.json` 由**人**每個專案改一次 | 開 PR 前、`/verify-pr` 裡 |
| `scripts/metrics.ts` | **機器**算，**人**看 | 每週一次，貼進回顧 |
| `.github/workflows/ci.yml`、`pr-check.yml` | **機器**（GitHub） | 每個 PR |
| `.github/pull_request_template.md` | **人／Claude 填**，`pr-check` 和 `/verify-pr` 檢查 | 開 PR 時 |
| `agent-workflow-playbook.md` | **人** | 想知道「一個任務怎麼從計畫走到 merge」 |
| `kit/playbooks/production-playbook.md` 階段 11 | **人** | 只有無人值守的排程工作才需要 |
| `templates/friction-log.md`（複製成 `tasks/friction-log.md`） | **Claude 寫**，**人**看 | 卡住或同一個錯犯第二次時記一行；之後照糾正階梯升級成 hook／測試 |
| `templates/python/xdist_guard.py` | **人**（複製到 Python 專案） | 開 Python 專案、要平行跑測試時 |
| `START-NEW-PROJECT.html` | **人** | 用 Template 開一個新專案時，從頭照著做 |
| `kit/new-project-handbook.md` | **人**；第 6、7、8 節 **Claude** 也讀 | 設定新專案和它的 Claude Project 時；上傳到 Project 的 Context 後，Claude 在每個 thread 開始時讀 |
| 這份教學 | **人** | 現在 |

**一句話**：Claude 只被「強迫」讀一份短的 `CLAUDE.md`；其他規則要嘛是 Claude 需要時叫出來的 skill，要嘛根本不用讀，因為機器會擋。

---

## 1. 整套設計的核心：倒金字塔

PO Agent 學到的最重要一件事（來自 Lauren Tan 的 Software Factory 演講）：

> **只存在於文字裡的規則，遲早會被打破。**

Agent 的 context 越長，越會偏離 `CLAUDE.md`。所以規則要盡量往「硬」的那一層放：

```mermaid
flowchart TB
    L1["1. 程式碼結構<br/>錯的寫法根本寫不出來"]
    L2["2. 靜態檢查和 CI<br/>寫錯 CI 會紅：lint、tsc、bun run check、hooks、gitleaks"]
    L3["3. 驗證<br/>測試、mutation、讓 agent 自己跑 app"]
    L4["4. 文字<br/>CLAUDE.md、skills、review 意見"]
    L1 --> L2 --> L3 --> L4
    style L1 fill:#2e7d32,color:#fff
    style L2 fill:#558b2f,color:#fff
    style L3 fill:#9e9d24,color:#fff
    style L4 fill:#bf360c,color:#fff
```

綠色＝硬（機器保證），紅色＝軟（靠記得）。**力氣多花在上面，最下面刻意做薄。**

這就解釋了套件裡大部分的設計：

- `CLAUDE.md` 的 **Must never** 每一條都寫「是誰在執行它」（例如「enforced: `protect-paths.mjs`」）。文字只是說明，真正擋人的是機器。
- 「同一個錯犯兩次」→ 不是多寫一行 `CLAUDE.md`，而是走**糾正階梯**：

```mermaid
flowchart TD
    M["Agent 犯了同一個錯第二次"] --> Q1{"能改結構讓錯的寫法<br/>寫不出來嗎？"}
    Q1 -->|能| R1["改 API／結構"]
    Q1 -->|不能| Q2{"能讓 CI 因它失敗嗎？"}
    Q2 -->|能| R2["加 lint、測試或 check 步驟<br/>錯誤訊息要叫 agent 修根本原因"]
    R2 --> R3["清掉 codebase 裡的舊寫法<br/>（agent 會照抄）"]
    Q2 -->|不能，需要判斷力| R4["才寫成 CLAUDE.md 或 skill 的一行"]
```

---

## 2. 一個任務的一生

你只和一個 advisor 對話；任務 session 在自己的 worktree 裡做。每一關都有機器在看：

```mermaid
sequenceDiagram
    actor Joey
    participant Adv as Advisor 對話
    participant Task as 任務 session（worktree）
    participant Hook as Hooks + settings
    participant CI as GitHub CI
    Joey->>Adv: 開始下一個任務
    Adv->>Joey: 決策批次（一次問完，附建議）
    Joey-->>Adv: 回答（寫進 decisions.md）
    Adv->>Task: 開 session，帶著「已決定」的答案
    loop 寫程式
        Task->>Hook: 每個指令／每次改檔
        Hook-->>Task: 允許，或擋下並說原因
        Task->>Task: /quick-check（幾秒）
    end
    Task->>Task: bun run check（= CI）
    Task->>Task: bun scripts/risk.ts → 決定 review 深度
    Task->>CI: push，開 PR（Intent / Risk / 如何測試）
    CI-->>Adv: check + pr-check 結果
    Adv->>Adv: /verify-pr
    alt 全部通過且沒有 protected 檔案
        Adv->>CI: 釘住 commit 的 merge（--match-head-commit）
        Adv->>Joey: 一行：已 merge
    else 有問題或碰到 protected 檔案
        Adv->>Joey: 停下來問你
    end
```

**為什麼要決策批次（第 0 步）？** 整個流程最慢的不是機器，而是等你回答。一次問完，任務 session 就不會一個個停下來等。

**為什麼一個任務一個 worktree？** 兩個 session 共用一個資料夾，一個切 branch 另一個就壞了。WIP 上限是：你手上 1 張卡，agent session 最多同時 2 個，而且不碰同一組檔案。

---

## 3. 權限：為什麼危險指令放 deny，不放 ask

`settings.json` 有三個清單：allow（直接做）、ask（先問你）、deny（不准）。照文件，ask 應該會跳出確認。

但 2026-11-19 在 PO Agent 實測：**在 Desktop 的 auto mode 下，ask 規則沒有跳出確認，直接放行了**；deny 規則則有效。

```mermaid
flowchart LR
    C["Claude 想跑一個指令"] --> D{"在 deny？"}
    D -->|是| X["擋下"]
    D -->|否| H{"Hook 說不行？"}
    H -->|是| X
    H -->|否| A{"在 allow？"}
    A -->|是| R["執行"]
    A -->|否| K{"在 ask？"}
    K -->|是| W["應該問你……<br/>但 auto mode 實測直接放行"]
    W --> R
    K -->|否| M["由 auto mode 判斷"]
```

所以結論：**會刪資料或繞過 review 的指令（`git reset --hard`、`clean`、`rebase`、force push、push 到 main、`gh api` 寫入、`rm -rf`）一律放 deny。** ask 只放「做錯也救得回來」的事。

順便兩條：

- **規則要 commit 在 `settings.json`**，不是 `settings.local.json`：後者不會跟到 worktree 裡的任務 session（PO Agent 44 個 worktree 只有 7 個有它）。
- **每條規則都要親眼看它生效**：一個被拒絕、一個被允許。每次 Claude Code 更新後再試一次。

---

## 4. Hooks：為什麼是 `.mjs`、為什麼 node 優先、為什麼看檔名

Hook 是 Claude 每次動手前，Claude Code 先跑的一支小程式。它擋下時 exit 2。這裡最重要的觀念是 **fail closed vs fail open**：

- **Fail closed**：hook 自己壞了 → 擋下一切。安全，但會卡住你。
- **Fail open**：hook 自己壞了 → 什麼都不擋。看起來一切正常，其實沒有守衛。**這是最危險的狀態，因為你不會發現。**

建這個 Template 時，三個問題都碰到了：

```mermaid
flowchart TD
    S["settings.json 叫 hook 執行"] --> P1{"機器上有 node 或 bun 嗎？"}
    P1 -->|都沒有| F1["指令找不到 → onFailure: block<br/>全部被擋（fail closed）<br/>建 Template 時真的把自己鎖在外面"]
    P1 -->|有| P2{"它能跑這個檔案嗎？"}
    P2 -->|"不能：Ubuntu 的 Node 22<br/>完全不能跑 .ts"| F1
    P2 -->|能| P3{"Hook 知道自己<br/>是被當成 hook 執行嗎？"}
    P3 -->|"用 import.meta.main：<br/>Node 22 沒有它 → undefined"| F2["Hook 什麼都不做就 exit 0<br/>全部放行（fail open）"]
    P3 -->|"看 process.argv[1] 的檔名"| OK["正常判斷：擋或放"]
    style F2 fill:#b71c1c,color:#fff
    style F1 fill:#e65100,color:#fff
    style OK fill:#2e7d32,color:#fff
```

所以設計是：

| 設計 | 為什麼 |
|---|---|
| Hook 寫成 `.mjs`（純 JavaScript，型別寫在 JSDoc，`tsc` 照樣檢查） | 任何 Node ≥ 18 或 bun 都能跑，不必賭 TypeScript 支援 |
| 有 node 用 node，沒有才用 bun | Windows 上 bun 1.3.14 每跑一個腳本要約 31 秒，node 0.2 秒；每個指令都要過 hook，31 秒會讓人受不了 |
| 用檔名判斷「我是 hook」 | 避免 fail open |
| Hook 的測試直接跑 `settings.json` 裡**那一整條指令** | 只測函式不夠：PO Agent 的教訓是「在假專案裡全過，真的 repo 裡沒接上」 |

**兩支 hook 各擋什麼？**

- `guard-bash.mjs`：只允許**釘住 commit 的 merge**（`gh pr merge <n> --merge --match-head-commit <40 位 sha>`，而且整條指令只有它）；擋 `gh alias`（可以藏一個 merge）、走 API 的 merge、印出環境變數（`printenv`、`$env:`）、指令裡出現 key。
- `protect-paths.mjs`：Claude 不能改 `.claude/`（`skills/` 除外，但 `skills/verify-pr/` 不行），不能寫 `.env*`、`secrets/`；改 CI 檔要先問。路徑先**解析**（`..`、symlink 都展開）再**整個資料夾比對**，所以 `.claude/skills/../settings.json` 和 `plans-evil/` 都騙不過它。

**為什麼 hook 也是「後盾」而不是主要防線？** 它只比對文字，一定有繞法。主要防線是 deny 規則、GitHub 的 branch protection 和 CI 裡的 gitleaks。多層的意思是：任何一層漏了，下一層還在。

---

## 5. 一個指令 = CI：`bun run check`

```mermaid
flowchart LR
    Dev["你或 Claude 在本機<br/>bun run check"] --> CHK["scripts/check.ts"]
    CI["GitHub CI<br/>ci.yml"] --> CHK
    CHK --> S1["versions"] --> S2["repo data<br/>不准 .env、logs/、private/、*.har"] --> S3["lint"] --> S4["typecheck"] --> S5["test"] --> S6["build"]
    S6 --> OK["check: all passed"]
```

**為什麼本機和 CI 要跑同一個指令？** 如果兩邊各寫一份步驟清單，遲早會不一樣，然後就會出現「我本機過了，CI 卻紅」或更糟的「CI 過了，但少跑了一步」。只有一個入口，就只有一份真相。

- `--quick <測試路徑>`：寫程式時的快速版，只跑改到的測試。**不是 gate**，開 PR 前還是要跑完整版。
- **repo data** 這一步是機器版的「不要 commit 秘密和真實資料」。它也親眼紅過一次：故意 commit 一個 `.env`，它擋下了。

---

## 6. 風險是算出來的，不是自己說的

讓 agent 自己寫「這個 PR 是 low risk」，它很容易低估。所以 `scripts/risk.ts` 看**改到哪些檔案**來算：

```mermaid
flowchart TD
    D["git diff 改到的檔案"] --> T["比對 risk-paths.json"]
    T --> H["high：auth、payments、billing、<br/>migrations、CI、.claude/、check/risk 本身"]
    T --> M["medium：src/、scripts/、package.json、bun.lock"]
    T --> L["low：文件、測試、其他"]
    H & M & L --> MAX["最高的那個檔案決定整個 PR"]
    MAX --> RL{"等級"}
    RL -->|low| V0["不另外 review<br/>只靠 check + /verify-pr"]
    RL -->|medium| V1["code-review-and-quality skill<br/>+ Spec pass + MIT 6.102 檢查清單"]
    RL -->|high| V2["pr-reviewer：乾淨的 sub-agent<br/>做一次 second-model review"]
    T --> P{"有 protected 檔案？<br/>hooks、settings、verify-pr、CI"}
    P -->|有| J["只有你能 merge"]
```

設計重點：

- **路徑表是設定檔**（`risk-paths.json`），每個專案開始時改一次，不用改程式。
- **Review 只做一輪。** 被要求找 bug 的 reviewer 一定找得到東西，多輪只會增加雜訊。每個 finding 寫的人回一行「must-fix 或想太多」。
- **High risk 用一個沒看過這段程式的新 sub-agent**：寫程式那個 session 的 context 很長，盲點也一起帶著。PO Agent 裡，這個 review 抓到過一個 session 自己的測試全過、卻真實存在的安全漏洞。同一個 PR 碰到 auth、付款或對外部系統的寫入時，再加跑一次 Claude Code 內建的 `/security-review`：它專找安全問題，看的角度和 `pr-reviewer` 不同，成本又低。
- **Protected 檔案只有你能 merge**：這些檔案決定「Claude 能做什麼」，讓 Claude 自己 merge 等於讓它改自己的權限。

---

## 7. `/verify-pr`：merge 前最後一關

```mermaid
flowchart TD
    S["/verify-pr 12"] --> C1["1. 抓 PR 和 head commit"]
    C1 --> C2["2. Commits：測試只能在 test: commit 裡改"]
    C2 --> C3["3. Protected 檔案：放寬還是收緊？"]
    C3 --> C4["4. 範圍：每個檔案都在任務清單裡<br/>或在 What changed 說明了原因"]
    C4 --> C5["5. 風險：寫的等級 ≥ risk.ts 算的"]
    C5 --> C6["6. CI 在 head commit 上全綠"]
    C6 --> Q{"沒有 Important、<br/>沒有 protected 檔案？"}
    Q -->|是| MG["gh pr merge 12 --merge<br/>--match-head-commit 完整 sha"]
    Q -->|否| ASK["停下來，回報給你"]
```

兩個值得記住的設計：

- **「測試只能在 `test:` commit 裡改」**：agent 讓測試通過最快的方法是改測試。分開 commit，改了測試一眼就看得到，而且要附 `docs/decisions.md` 的紀錄。
- **`--match-head-commit <sha>`**：CI 驗的是某一個 commit。如果驗完之後有人又 push，GitHub 會拒絕 merge。這就是「merge 的一定是驗過的那個版本」。

**範圍檢查**是最便宜的「LLM judge」：不需要另一個模型判斷好壞，只要問「這個檔案是任務要求改的嗎？」順手重構、改名、修無關的 bug，都算 Important。

---

## 8. `CLAUDE.md` 為什麼要短，`decisions.md` 為什麼可以長

```mermaid
flowchart LR
    DEC["發生一個決定"] --> LOG["docs/decisions.md<br/>Found / Decided / Loosens? / Carried in"]
    LOG -->|"同一個 commit"| SPEC["spec 對應的那幾行"]
    LOG -->|"規則改變了 CLAUDE.md 寫的事"| CM["CLAUDE.md 那一行"]
    CM -.->|"只有指標，沒有歷史"| LOG
```

- `CLAUDE.md` **每次對話都會載入**，佔 context。規則越少，Claude 對每一條遵守得越好。所以它只放幾乎每個任務都需要的事，其他用「需要時讀 X」的指標。**版本歷史絕不放進去。**
- `decisions.md` **只有需要時才讀**，所以可以完整。它的地位最高：**和 spec 衝突時，以它為準。**
- **改變行為、或放寬任何管控**，都要在**同一個 commit** 寫一筆紀錄。「放寬」特別要寫，因為放寬是最容易悄悄發生、事後又最難追查的事。

---

## 9. 讓 agent 少靠你的五個補強（Lauren Tan）

第二輪讀 Lauren Tan 的材料後補進手冊的五件事。共同的想法是：**你不該是 agent 和真實世界之間的傳話人**。如果每次都要你把錯誤訊息、截圖或「那個畫面在哪」貼給 agent，你就是瓶頸。

| 補強 | 解決什麼 | 為什麼這樣做 |
|---|---|---|
| **merge 後抽查** | low 風險的 PR 由 `/verify-pr` 自動 merge，沒有人讀過 diff | 每個階段從 `main` 挑 1–2 個已 merge 的讀。發現問題不手改，而是走糾正階梯變成檢查，這樣同一類錯以後都不會再出現。抽到的都沒問題，才考慮再放寬自動 merge |
| **照步驟做的事交給腳本** | skill 裡每次都一樣的步驟，讓 agent 一步步做，又慢又佔 context | 寫成 `scripts/` 裡的腳本：結果每次一樣、有測試、不佔 context。agent 只負責判斷。`check.ts` 和 `risk.ts` 就是例子 |
| **一個功能一個資料夾** | agent 改一個功能時要到處找檔案 | 畫面、邏輯、測試放一起，agent 大多只讀一個資料夾。這是倒金字塔第 1 層：結構本身讓對的做法最省力 |
| **Feature map** | 使用者回報「側邊欄那個按鈕壞了」，agent 不知道那是哪個畫面、怎麼走過去 | 每個畫面一列：大家叫它什麼、怎麼到達、`data-testid`、觸發動作。agent 就能自己用 Playwright 走過去重現。只有 UI 的專案需要 |
| **Skill 的測試情境存成檔案** | 模型或 Claude Code 更新後，skill 可能悄悄變差 | 情境放在 skill 資料夾（`evals.md`），更新後重跑。跑的時候不讓子 agent 知道是在測試，因為模型知道自己被評分時行為會不一樣 |

**刻意沒收的**：全面禁止程式碼註解（和 hooks 靠註解說明原因衝突；真正有用的部分，也就是替繞路辯護的註解要當成 finding，手冊第 3 節已經有）、只適用 React 的規則（禁 `useEffect`），以及一個月上千個 PR、從 Slack 自動接件這類對一個人太重的規模。

---

## 10. 外部的「軟體工廠」產品：能拿來用嗎？

2026-11 看過的五個。結論：**產品本身都不需要**，Claude Code 的 worktree session 加上這套 Template 已經涵蓋一個人需要的部分；但有三個做法值得借，已經收進手冊。

| 名稱 | 它是什麼 | 能直接用嗎 | 借了什麼 |
|---|---|---|---|
| Warp Factories 範例（issue → PR） | 用設定檔和 Markdown 定義的 agent 流水線：foreman 分派、implementer 寫、另一個模型 review，人 merge | 要 Warp 帳號和雲端 runner；和 Claude Code 重疊 | 沒有新東西：review 只回報不留言、findings 分「明確」和「需判斷」、人或 `/verify-pr` 才 merge，這裡都有了 |
| Software Factory（Ona） | 一個完全由 agent 寫的筆記 app 的公開案例，有 17 個自動化和公開儀表板 | 只能看，不是工具 | **每週工廠指標**（手冊第 10 節）；它的 Post-Merge Verifier 對應我們的 merge 後抽查 |
| OpenInspect | 開源（MIT）、可自架的背景 agent 平台，跑在雲端 sandbox | 可以，但要 Cloudflare + Modal，對一個人太重 | **setup／start／reset 分開**的環境腳本（手冊第 11 節） |
| Warpbench | Warp 拿過去的任務重播，比較不同模型的正確率和成本 | 要申請；一次完整執行花了兩千多美元 | 只在換模型或大改 skills 時，挑 10 個舊 PR 做迷你版（手冊第 12 節，先不做） |
| Replit Agent | 從對話直接做出並部署 app 的平台，會自己開瀏覽器測 | 適合快速做原型，不適合這套 repo 流程 | 「agent 自己開瀏覽器驗證」已經在倒金字塔第 3 層和 feature map |

## 11. 原本缺的兩件事，現在怎麼補

```mermaid
flowchart LR
    subgraph M["每週工廠指標"]
        direction TB
        M1["bun scripts/metrics.ts"] --> M2["每週一列：merged、cycle time、<br/>touches/PR、no-touch、fix PRs"]
        M2 --> M3["貼進回顧，看趨勢"]
        M3 --> M4["touches/PR 沒降？<br/>糾正還停在文字層 → 糾正階梯"]
    end
    subgraph R["Agent 自己重置測試環境"]
        direction TB
        R1["bun run reset"] --> R2{"目標是 localhost<br/>而且名稱含 test？"}
        R2 -->|否| R3["拒絕，說為什麼"]
        R2 -->|是| R4["從 commit 的種子資料還原"]
        R4 --> R5["agent 自己跑 e2e 到底"]
    end
```

- **每週指標**：`scripts/metrics.ts` 用 `gh` 算。最重要的一欄是 **touches/PR**（每個 PR 被人碰幾次）。它能算得準，靠的是這套設計本來就有的兩件事：agent 從不在 PR 上留言，agent 的 commit 都帶 Claude 的 co-author 行。所以 PR 上任何留言、review 或沒帶那一行的 commit，都是人做的。在 PO Agent 實際跑過：4 週 115 個 PR，每週有 66–90% 完全沒人碰就 merge。
- **可重置的測試環境**：一個 `bun run reset`。關鍵的設計是**先檢查目標再動手**：只要連線不是本機、或資料庫名稱不含 `test`，就拒絕。agent 可以隨時清資料，但永遠清不到正式資料。每個 worktree 自己一套資料庫，兩個 session 不會互相清掉。
- **不能重置的外部系統**（共用測試站）還是靠原本的「不平行跑 + 跨 session lock」，再加上每個測試自己建、自己清它的資料。

## 12. 這套設計還沒做的事

誠實列出來，免得以為它很完整：

- 可重置測試環境目前只是約定和範例做法，Template 本身沒有資料庫，所以沒有一支真的 `reset` 腳本；每個專案要自己寫，而且要有一個「拒絕非測試目標」的測試。
- 在 Windows 上，bun 啟動慢 31 秒的原因還沒找到；hooks 用 node 繞過了，但 `bun run check` 本身在這台電腦上仍要約 5 分鐘（Linux 上幾秒）。
- Hook 只比對文字，一定繞得過；它是後盾，不是保證。

---

## 自我檢查

不看上面，試著回答。答得出來，就代表你懂了設計，而不只是知道有這些檔案。

1. 如果把 `git reset --hard` 從 deny 搬到 ask，在 Desktop auto mode 下會發生什麼事？為什麼？
2. 一個 hook 不小心變成 fail open，跟變成 fail closed，哪一個比較危險？你會怎麼發現它？
3. 一個 PR 只改了 `README.md` 和 `.claude/skills/quick-check/SKILL.md`。`risk.ts` 會說什麼等級？Claude 能自己 merge 嗎？（提示：看 `risk-paths.json` 的 high 和 protected 兩個清單。）
4. 為什麼「本機 check」和「CI」要跑同一個指令，而不是各自寫一份步驟？
5. Claude 第二次忘記某條規則。你的第一個反應應該是在 `CLAUDE.md` 加一行嗎？如果不是，應該先問什麼？
6. `--match-head-commit` 防的是哪一種情況？
7. low 風險的 PR 自動 merge 之後，誰在看它？抽查時發現一段寫得不好的程式，為什麼不直接手改就好？
8. `metrics.ts` 為什麼能分辨「人碰過」和「agent 自己做的」？如果 advisor 開始在 PR 上留言，這個指標會怎樣？
