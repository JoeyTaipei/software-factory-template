# Agent 工作流程手冊（可重複使用）

> 📖 **為什麼這樣設計**（每個檔案給誰看、附圖解）：`/mnt/c/Users/JoeyWu/projects/Template/kit/agent-kit-explained.md`。
> 🤖 **Claude Code 版**：`.claude/skills/verify-pr/`、`.claude/skills/quick-check/`、`.claude/agents/pr-reviewer.md`、`scripts/risk.ts`。這份是給人讀的完整說明。

> 整理自 PO Agent 專案（2026 年 10–11 月）實際跑過的流程，以及 Stanford CS146S「Software Factory」一講（Lauren Tan 的三段演講）。客戶與網站相關的部分都已拿掉，只留可以套到任何新專案的做法。
> 規則的優先順序：專案的 `CLAUDE.md` 和 `docs/decisions.md` 永遠贏過這份手冊。

---

## 1. 核心觀念（一段話）

你能把多少工作交給 agent，取決於你多信任它；信任不是靠逐行讀程式碼換來的，而是靠投資 agent 的工作環境。投資的優先順序是：**程式碼結構本身 → 靜態檢查和 CI → 驗證 → 最後才是文字規則**（`CLAUDE.md`、skills）。每次糾正 agent，就想辦法把那次糾正變成機器會檢查的東西，讓它不必再被糾正第二次。當 review 已經抓不到新問題時，review 就可以縮小成「看驗證證據」。

比喻：與其每天站在新人旁邊盯他寫字，不如把表單設計成只能填對的格式。

## 2. 力氣花在哪裡：倒金字塔

越上面的層越值得花力氣；最下面那層刻意做薄。

| 層 | 強度 | 範例（本 Template） |
|---|---|---|
| 1. 程式碼結構：API 設計、架構、慣例 | 硬（寫錯就寫不出來） | 對外部系統的寫入只放在一個模組；印出只在最上層；一個功能一個資料夾（畫面、邏輯、測試放在一起，agent 改一個功能時大多只需要讀那個資料夾；Lauren Tan） |
| 2. 靜態分析和 CI | 硬（CI 會紅） | oxlint、`tsc`、`bun run check`、gitleaks、hooks（`protect-paths`、`guard-bash`）、`scripts/risk.ts` |
| 3. 驗證（runtime 或 formal） | 實證 | 單元測試、property tests、e2e smoke、讓 agent 自己把 app 跑起來看 |
| 4. 文字 | 軟（agent 會忘） | `CLAUDE.md`、skills、review 意見 |

經驗法則：**只存在於文字或 review 留言裡的規則，遲早會被打破。** 如果你發現自己一直在 review 裡抓同一種錯，那就是警訊。

## 3. 糾正階梯（Correction ladder）

每次你（或 reviewer、或 `/verify-pr`）糾正 agent，從上往下找，停在第一個做得到的那一階：

1. **從設計上消除問題**：改 API 或結構，讓錯的寫法根本寫不出來。
2. **讓 CI 因它失敗**，錯誤訊息要叫 agent 修根本原因，而不是繞過去：一條 lint 規則、一個 import 檢查、一個測試、`scripts/check.ts` 裡的一步。
3. **清掉舊的同類寫法**：agent 會照抄 codebase 裡已經有的寫法，雜草會擴散。
4. **最後才寫成文字**：`CLAUDE.md` 或 skill 裡的一行，只用在需要判斷力的事。

**規則對照表：每條規則寫出由什麼擋**（Lauren Tan pstack correct）。專案 `CLAUDE.md` 的每條規則（Must never、How we work）後面寫 `enforced: <hook／lint 規則／測試／check 步驟>`，什麼都沒有就寫 `review only`。

| 規則 | 由什麼擋 | 證明它擋得住 |
|---|---|---|
| 例：不丟掉 promise | `.oxlintrc.json` `typescript/no-floating-promises` | 2026-11-20 故意寫一個沒 await 的 `save()`，lint 失敗 |
| 例：<一條判斷題規則> | review only | — |

- **糾正打到已經寫下、但只靠 review 的規則**，就是重犯：在同一個改動裡把它往上推一階（設計、型別、lint、測試），不是再寫一次。
- **每個新檢查都要在一個真的、過去犯過的錯上失敗一次**（貼出那個 commit 或 PR，和檢查失敗的輸出），再在修好的版本上通過。在假例子上失敗不算。
- **例外寫在出問題的那一行或那份設定旁**，附原因和到期條件（日期或「下次改這個檔案時」），例如 `.oxlintrc.json` 對 `hook-command.ts` 的 override。沒有原因或到期的例外當成 finding。
- 錯誤已經不可能發生的規則（被設計或型別消除了），從表裡刪掉。

**照步驟做的事交給腳本，判斷才交給 agent**：skill 裡不需要判斷、每次都一樣的步驟（建置、啟動瀏覽器、抓 log 或 trace、跑 codemod、算風險），寫成 `scripts/` 裡的腳本，skill 只說「跑這個腳本，讀它的輸出」。腳本每次結果一樣、有測試，也不佔 agent 的 context。`scripts/check.ts` 和 `scripts/risk.ts` 就是這樣來的。（Lauren Tan）

注意 agent 的「逃生門」：一段替繞路辯護的註解（「這裡這樣做是因為……」），或把一次性的糾正變成永久規則。把這種註解當成 finding，而不是文件。

改 hooks、settings 或 CI 屬於第 1、2 階，但這些檔案是 owner 才能 merge 的（`scripts/risk-paths.json` → protected），所以 session 只提出 patch，由 owner 套用。

## 4. 權限與 hooks（`.claude/settings.json`）

- **allow**：例行的 git、gh 讀取、`bun run check` 等，讓 agent 不用一直問。
- **ask**：開 issue、改 PR、`git checkout`／`reset`／`stash`、`bun add` 這類有副作用但可復原的動作。
- **deny**：會刪資料或繞過 review 的動作：`git reset --hard`、`clean`、`restore`、`rebase`、`branch -D`、force push、push 到 `main`、`gh api` 寫入、`rm -rf`、讀 `.env`。
- ⚠️ **ask 規則在 Desktop 的 auto mode 下不會跳出確認（2026-11-19 在 PO Agent 實測）**，等於直接放行。所以**真正危險的指令一律放 deny，不要放 ask**。
- 每條規則都要親眼看它生效一次：一個被拒絕、一個被允許（P1A 的「先紅再綠」）。
- 允許規則要 commit 在 `.claude/settings.json`：`settings.local.json` 不會跟到 worktree 裡的任務 session。
- `PowerShell` 整個 deny：`guard-bash` 只看 Bash 指令，若允許 PowerShell，等於多一條沒有守衛的路。
- Hooks 是純 JavaScript（`.mjs`，型別寫在 JSDoc，`tsc` 會檢查），有 node 就用 node，沒有才用 bun。原因（2026-11-20 實測）：Windows 上 bun 1.3.14 每跑一個腳本要約 31 秒，node 只要 0.2 秒；而 Ubuntu 套件庫的 Node 22 完全不能跑 `.ts`，所以 hook 不能寫成 TypeScript。兩者都 fail closed（hook 跑不起來就擋下）。
- 需要 Node ≥ 18 或 bun。兩者都沒有時，這個 repo 裡的每個 Bash 和 Edit 都會被擋下，這是刻意的。
- Hook 只在「以 hook 檔名被執行」時才動作，不靠 `import.meta.main`：Node 22 沒有它，會讓 hook 什麼都不做（fail open）。Hook 的測試直接跑 `settings.json` 裡的那條指令，所以 node 和 bun 兩條路都有測到。
- 改 `.claude/settings.json` 會**立刻**對正在跑的 session 生效。在沒有 node 也沒有 bun 的機器上建立它，會把自己鎖在外面（2026-11-20 建這個 Template 時就發生過）。

## 5. 任務來源：個人專案 vs 團隊專案

| | 個人（solo） | 團隊 |
|---|---|---|
| 任務清單 | `tasks/plan.md`（每個任務的檔案、驗收條件）+ `tasks/todo.md`（勾選清單） | GitHub Issues + Project 看板（見 `/mnt/c/Users/JoeyWu/projects/Template/kit/playbooks/team-process-playbook.md`） |
| PR 連結 | PR 的 Intent 寫任務編號；`Closes #N` 可省略 | PR 寫 `Closes #N` |
| `/verify-pr` 的範圍檢查對照 | `tasks/plan.md` 的 Files | Issue 的驗收條件 |

## 6. WIP 上限

- **人**：一次只做一張 In Progress 的卡（`WORKING_AGREEMENT.md` 第 4 節；選用，範本在 `templates/WORKING_AGREEMENT.md`）。
- **Agent sessions**：最多同時 2 個任務 session，各自在自己的 worktree（自己的資料夾和 branch），而且改的檔案不重疊。兩個 session 不碰同一組檔案。
- 這兩條不衝突：你「手上」那張卡是你在 review 或回答問題的那一張；另一個 session 在背景跑，等它回報時你才切過去。

## 7. Build loop（每個任務都照這個跑）

你只和一個對話（advisor）講話。它負責開任務 session、轉達你的回答、跑 `/verify-pr`，並記下等你決定的事。你不需要讀任務 session 的每個 tool call，只讀它的回報和 PR。

0. **決策批次（每個階段或每週開始時）**：等你回答是整個流程最慢的一段，所以 advisor 先把接下來幾個任務裡「要問 owner」的點一次問完（一個 AskUserQuestion，最多四題，每題附建議），寫進 `docs/decisions.md`，再開工。每個任務的說明帶著 **已決定** 的答案，session 就不用再停下來問。真的遇到沒人預料到的選擇時才問，那是例外。
1. **開始**：advisor 從最新的 `main` 開一個任務 session，**在自己的 worktree**。一個 session 一個任務；同一批檔案的小修可以合併，無關的工作不行。寫程式時跑 `/quick-check`（幾秒內，只跑改到的檔案；不是 gate）。
2. **先研究、先計畫，再寫程式**：session 讀任務、相關程式碼和 spec，用幾行說明要改什麼、怎麼證明。設計上的選擇**一次問一題**，附建議。計畫有好幾個互相牽動的決定時，用 `/grilling` 一輪一輪問完；要決定模組的介面或測試接縫（seam）時，用 `/codebase-design` 的詞彙（deep module、seam、adapter）。（Matt Pocock）決定寫進 PR 的 Intent，不只留在聊天裡。設計討論很長時，先 compact，並說明要保留什麼（「保留：決定、檔案、測試計畫」）。
3. **先寫測試**，有預算：
   - 用最少的測試釘住驗收條件和 Must-never 的點。不寫重述實作的測試，不 mock 自己的程式碼；假物件只用在邊界（外部網站、時鐘、網路）。
   - **照 spec 切 partition**（MIT 6.102 Reading 2）：每個輸入依 spec 分成互不重疊、合起來完整的幾塊，每塊加上邊界值各至少一個測試；不做所有組合。測試檔開頭一段 `// Testing strategy` 列出 partition，每個測試名稱寫它涵蓋哪一塊（`covers: empty list`、`covers: amount at the limit`）。
   - **不寫套套邏輯的測試**：期望值用和程式一樣的算法算出來，程式錯它也跟著錯，永遠綠燈。期望值寫死成字面值，或用另一個獨立的方法得到。（Matt Pocock tdd）
   - **測試裡盡量不用 `as`**：`as` 會讓型別錯的假資料過關。先用完整的型別值；只需要部分欄位時，真的需要才加 `@total-typescript/shoehorn` 的 `fromPartial`。（Matt Pocock migrate-to-shoehorn）
   - 測試 commit 成 `test:` 就繼續，不停下來等 review。只有測試逼出一個屬於 owner 的行為選擇時才停下來問。
   - **修 bug 照 `/diagnosing-bugs`**（不只是測試抓到的 bug，也包括使用者或 production 回報的）：先做出一個會在這個 bug 上變紅的指令（測試、curl、腳本），縮到最小，列 3–5 個可證偽的假設再動手；修好之前不改程式。那個最小重現變成以 bug 命名的 regression test，**自己一個 `test:` commit**，在 fix 之前；修完 grep 同樣的寫法，找類似的 bug，在 PR 裡列出（這次修或開後續任務）。
   - **兩次修正都失敗、而且它們有同一個前提時**：先停。把那個前提寫成一句話，直接測它（找一個前提錯了結果就會不同的觀察），再寫下一個修正。（Lauren Tan，pstack attack-the-premise）
   - 重構先證明測試真的守得住：用 1–2 個手寫 mutant（`/refactor-with-safety-net` 第 3 步）。重構一律先走 `/refactor-with-safety-net`（證明覆蓋、Qlty 前後對照、測試和重構分開 commit）；`agent-skills:code-simplification`（指令 `/agent-skills:code-simplify`）只在安全網已經證明之後，用來做小的清理，不取代它。
4. **寫程式**直到 `bun run check` 印出 `check: all passed`、任務的測試通過，而且 `test:` commit 之後沒有再改過任何測試。
   - **模型自己跑的步驟寫 skill 名稱，不寫指令**：agent-skills 0.6.14 起，`/agent-skills:build`、`/agent-skills:review` 等指令設了 `disable-model-invocation`，只有人打得出來；session 照著文件「跑 /build」會被拒絕。所以寫程式用 `agent-skills:incremental-implementation` + `agent-skills:test-driven-development`，review 用 `agent-skills:code-review-and-quality`，清理用 `agent-skills:code-simplification`。你自己在對話框打指令照舊可以。
   - **`test:` commit 一定在 `feat:`／`fix:` 之前，各自分開**。這條蓋過 `/build`（incremental-implementation）把測試和程式放進同一個 commit 的做法，因為 `/verify-pr` 會擋測試不在 `test:` commit 裡的 PR。
5. **證據和風險**：開 PR 前寫好四段：
   - **Intent**：任務、spec 的哪一段、和 owner 做的決定。開頭三到五行白話：改了什麼、測試證明了什麼。再寫一行 spec 變化：沒變、變強、變弱或 incomparable（`docs/spec.md` 的哪幾行）；變弱或 incomparable 時列出重新檢查過的呼叫端和測試。
   - **What changed**：每個檔案和原因；哪些 commit 碰測試（只能是 `test:`）；任何接近 Must-never 的地方。
   - **Risk：low／medium／high**，一行理由。跑 `bun scripts/risk.ts`（最高的檔案決定等級，超過 400 行會警告）；寫的等級至少要和它算的一樣。不確定就選高的。再寫兩行：**這個改動之所以安全，靠的是哪一個事實**，以及它被證明到哪一級（只是說了／指出程式行／一步步走過失敗路徑／跑過：指令和輸出／在 app 裡重現）；還有它是**單向門**（很難復原：migration、已寄出的訊息、公開的 API）還是**雙向門**（revert 就復原）。單向門的那個事實至少要「跑過」。（Lauren Tan pstack blast-radius；Matt Pocock pr）
   - **如何測試（Testing）**：貼上證據：`bun run check` 的最後幾行、相關的測試輸出。不要貼截圖、真實資料或 secrets。
6. **Review，一次，依風險分級**：

   | Risk | Review |
   |---|---|
   | Low（文件、只有測試、不碰管控的工具） | `bun run check` 和 `/verify-pr` 以外不再 review |
   | Medium（`src/`、`scripts/` 的其他改動） | session 裡用 `agent-skills:code-review-and-quality` skill review 一次（你自己打的話是 `/agent-skills:review`），再做一次 **Spec pass**（下面），並對照 `/mnt/c/Users/JoeyWu/projects/Template/kit/playbooks/team-process-playbook.md` 的 **MIT 6.102 PR review 檢查清單**，這就是 medium 的 review |
   | High（auth、付款、migration、CI、`.claude/`、對外部系統的寫入） | 寫程式前，對關鍵決定（資料怎麼寫、失敗時怎麼辦、能不能復原）用 `agent-skills:doubt-driven-development` 在乾淨的 context 裡挑戰一次；PR 時一次 **second-model review**（下面附錄），加上 MIT 檢查清單；碰到 auth、付款或對外部系統的寫入時，再加跑一次內建的 `/security-review` |

   - **Spec pass**（medium 和 high 都做，和找 bug 分開做）：拿 diff 對照任務引用的 spec 行（`docs/spec.md`、驗收條件），每個落差標成**缺少**（spec 要、diff 沒做）、**沒人要求**（diff 做了、沒有 spec 行或任務要求）或**做錯**（和 spec 相反），並引用那一行 spec。Intent 沒寫出的 spec 變化也算一個 finding。（Matt Pocock code-review）
   - **Finding 要有證據才算**：session 裡的 review 每個 finding 附一個指令和它的輸出（會失敗的測試、重現腳本），沒跑過的不算。`pr-reviewer` 不能跑程式，它的 finding 標「一步步走過」或「懷疑」，懷疑的由寫程式的 session 用測試證明或丟掉。例外：可能打破 Must-never 的，照下一條，不必先證明。（Lauren Tan pstack interrogate）
   - Reviewer 對每個 finding 用兩個 1–5 分評分：**傷害**和**可能性**。任何可能打破 Must-never 規則的，不管多不可能，都是 must-fix。
   - 寫程式的 session 對每個 finding 回一行：**must-fix 或想太多**，以及理由。must-fix 修一次，把分類表貼進 PR。
   - 除非修正很大，不做第二輪 review。被要求找 bug 的 reviewer 一定找得到東西，多輪只會增加雜訊。
   - 每個 must-fix 也問：它能不能變成一個檢查，而不只是一次修正（第 3 節糾正階梯）？可以的話，session 在回報裡列為後續任務。
   - Second-model review 在乾淨、短的 context 裡跑（advisor 的 sub-agent），不繼承寫程式那個 session 的長 context 和盲點。
7. **PR，然後 `/verify-pr <n>`**（在 advisor 對話裡）：檢查 commits、測試只在 `test:` commit、protected 檔案、repo 衛生、範圍、風險、head commit 上的 CI。全部通過、沒有 Important、CI 綠燈時，advisor 用 `gh pr merge <n> --merge --match-head-commit <sha>` merge（merge commit，釘住檢查過的那個 commit），並用一行告訴你。有 Important、CI 紅燈，或 PR 碰到 protected 檔案（`risk.ts` 的 `protected:` 不是 none）：advisor 停下來問你。最後這一條不只靠 advisor 自律：required check `protected-paths`（`.github/workflows/protected-paths.yml`，用 `main` 上的清單和腳本）會失敗，GitHub 拒絕 merge，只有 owner 能在網頁上 bypass。
8. **回報給 owner**：用 owner 的語言（程式碼和 repo 文字維持英文），開頭一行說這個 session 在做什麼，用白話（不用程式深處的縮寫），**一次問一題**，最後寫下一步。你問「現在進度？」時，advisor 列出進行中的 sessions、等 merge 的 PRs 和等你決定的事。
9. **重要的規則要被強制，而不只是寫下來**：context 越長，agent 越會偏離 `CLAUDE.md`。同一個錯犯兩次，就照糾正階梯處理；涉及安全的，加 hook、check 或 `/verify-pr` 步驟（由 owner 改 `.claude/`）。

### 什麼時候清 context

- **清**：每個任務的 PR 開好之後；讀過真實資料之後；做 doubt review 之前（需要一個沒寫過這個設計的 context）。
- **不清**：任務做到一半、正在等測試確認時。
- **換新的 advisor 對話**：一個大目標完成時；對話被 compact 過一次或超過一天；或它開始重問已決定的事、搞混 PR 編號。換之前請它寫 handover（已 merge、進行中、下一個任務、等你決定的事），貼到新對話。

## 8. Review 要做到多深

- **把 review 的力氣往金字塔上層推**：codebase 本身就是記憶；寫成 lint 的規則下一個 PR 不花 token，留在 reviewer 腦中的規則每次都要花。
- **多模型對抗式 review 有用，但會 overfit**：reviewer 不知道你的目標和計畫，分不出好壞建議，你會花時間打磨之後要丟掉的程式碼。「must-fix 或想太多」的分類就是防這個。
- **敏感的部分留人在迴圈裡**（基礎設施、資料庫、部署、CI、權限）；其他有好約束的產品程式碼，靠檢查就可以 merge。
- **小而原子的 PR**：git 歷史是下一個 agent 的 context，小 PR 也容易 revert。

## 9. 檢查清單

在對應的步驟用：

- [ ] **糾正 session 或分類 review finding 時**（步驟 6、9）：能不能做成糾正階梯的第 1 或 2 階？可以就列為後續任務；碰到 hooks、settings 或 CI 的，做成 patch 給 owner。
- [ ] **Diff 裡有替繞路辯護的註解**：問它掩蓋了什麼根本原因。
- [ ] **新增或修改 skill**：先寫兩三個它必須處理的情境，跑過再依賴它。情境存成檔案放在 skill 資料夾裡（例如 `evals.md`：輸入、預期結果、不可以出現的做法），每次 Claude Code 或模型更新後重跑一次。用子 agent 跑時，資料夾和 prompt 都不要寫出「這是測試」：模型知道自己在被評分時，行為會不一樣。（Lauren Tan）
- [ ] **專案有使用者看得到的介面（網頁、CLI、API）時，建一個 `verify-<app>` skill**：從 Template 的 `templates/verify-app/` 複製到專案的 `.claude/skills/verify-<app>/`，把每個 `<...>` 換成 repo 裡真的指令。五段：**Launch**（從空資料加種子資料啟動，「能用」才算 ready）、**Doctor**（一個唯讀檢查：是不是這次啟動的那個、版本對不對）、**Drive**（用真的 `data-testid`、ARIA 名稱、route 或 CLI 提示操作，不用座標）、**Evidence**（動作和結果都留證據，放在 repo 外，cleanup 之後還在）、**Cleanup**（只停自己啟動的行程）。再加一份 **feature map**（`features/`，每個功能一個檔：大家怎麼稱呼它、怎麼到達、怎麼操作、會踩的坑），agent 拿到一句模糊的 bug 回報也能自己走到那個畫面重現。**交出去之前完整跑一次**（啟動、Doctor、操作一個功能、留證據、清掉，再確認證據還在）；沒跑過的只是草稿。新畫面或新流程在同一個任務裡更新 feature map。之後每個使用者看得到的改動，交接前跑它一次。（Lauren Tan pstack create-verification-skill）
- [ ] **要擴大自動化之前**（更寬的 auto-merge、新的無人值守排程）：內圈是否已經乾淨，沒有任何問題還只能靠讀 diff 抓到？
- [ ] **每個階段一次**：列出出現超過一次的 review finding，每一個都變成一個檢查。
- [ ] **merge 後抽查（每個階段一次）**：low 風險的 PR 由 `/verify-pr` 自動 merge，沒有人讀過 diff。從 `main` 上已 merge 的 low 風險 PR 挑 1–2 個讀。每個發現都走糾正階梯（第 3 節），變成檢查或 skill 的修改，而不是直接手改那段程式；這樣同一類錯以後的 PR 都不會再出現。抽到的都沒問題，才考慮再放寬自動 merge。（Lauren Tan：人從 merge 前逐行 review，改成 merge 後抽查。）
- [ ] **要讓測試變快之前**：先量（`bun test` 每個檔案的時間），找出真正慢的原因再動手。PO Agent 以為是瀏覽器啟動慢，量了才發現是失敗路徑的真實 timeout；真正有效的是平行化（19.5 分 → 約 4 分）。
- [ ] **會操作真實共用外部系統的測試（一個測試站、一個帳號）絕不平行跑**：用程式強制，不靠文字規則；而且要測「這個防護在真正的 repo 裡有接上」，不只在假專案裡測。（PO Agent PR 136：防護在假專案裡全過，但 repo 裡根本沒註冊，是 second-model review 抓到的。）`bun test` 預設一次跑一個檔案，所以 TS 專案只要別對這些測試開 `test.concurrent`；Python 專案用 pytest-xdist 時，複製 `templates/python/xdist_guard.py` 和它的測試。
- [ ] **每個用 tuple／allowlist／denylist 表達的安全不變式**：對清單裡每個成員各有一列 table-driven 測試，再加一個測試確認清單本身的成員剛好是預期的那些（刪掉一個成員也會被抓到）。Mutation testing 在 PO Agent 找到兩個 line coverage 看不到的洞，都是這種清單。
- [ ] **同一個共用帳號／測試站，不同 session 也只能一次一個**：測試開始時取一個跨行程的 lock（lock 檔放在 repo 外），拿不到就立刻失敗並說是誰拿著，過期的 lock 自動清掉。這補的是平行化防護管不到的「兩個 worktree 同時跑」。
- [ ] **為了讓測試變快，不改正式的程式或腳本**；先看平行化是不是已經把那個慢檔案藏起來了。
- [ ] **低急迫的強化**（例如把某個保留檔案改成 strict）：記在待辦，等下一個本來就要改那個檔案的任務順便做，owner 只需要 review 一次。
- [ ] **Memory 瘦身**：跨專案的偏好放全域 `CLAUDE.md`；專案 memory 只留不明顯、而且仍然正確的事；兩條重疊或一條過時就合併或刪掉，刪之前先問（memory 沒有 git 歷史）。
- [ ] **禁用名稱的建置檢查**（例如「某些 API 只能在一個模組裡呼叫」的掃描）：每個禁用名稱各有一個測試，而測試用的名單是另外手寫的一份，和模組裡的名單取聯集；這樣從模組名單刪掉一個名字也會被抓到。
- [ ] **Equivalent mutant**（改了但行為看不出差別）：記一行「為什麼等價」，不要追。
- [ ] **外部系統的假物件只放一處**（例如 `src/testing/fakes/`），不要每個測試檔各寫一份。
- [ ] **型別**：`tsc --noEmit` 開 strict；`@ts-ignore`／`@ts-expect-error` 一定要附原因，新程式碼從 strict 開始。
- [ ] **平行的 PR 改到同一份文件**（`docs/decisions.md`、這份手冊）：一次 merge 一個，後面的先合併 `main` 再驗。
- [ ] **每次 Claude Code 更新後**：各跑一個應被 deny 和應被 allow 的指令，確認權限還照設定運作。
- [ ] **平行的 PR 常互相衝突的地方**：每個檔案開頭的「updated <日期>」行、spec 的版本號行。不要放這種行，歷史交給 git 和 `docs/decisions.md`。

## 10. 量工廠：每週的工廠指標

`bun scripts/metrics.ts [週數]`（預設 4 週）用 `gh` 讀已 merge 的 PR，每週印一列：

| 欄位 | 意思 | 希望的走向 |
|---|---|---|
| merged | 那週 merge 幾個 PR | 穩定就好，不是越多越好 |
| median h | PR 從開到 merge 的時間中位數（cycle time） | 下降 |
| touches/PR | 每個 PR 平均被人碰幾次：留言、review，或沒有 `Co-Authored-By: Claude` 的 commit | 下降 |
| no-touch | 完全沒有人碰就 merge 的比例 | 上升 |
| fix PRs | 標題是 `fix:` 的 PR 數，粗略代表事後修補 | 下降 |

- **看趨勢，不看單週**。touches/PR 沒有降，代表糾正還停在文字層，沒有變成檢查（第 3 節）。
- **刻意不算程式行數和 token**：它們獎勵的是量，不是流程順不順。
- 「人碰」的定義靠兩件事成立：agent 從不在 PR 上留言或 review（`/verify-pr` 是唯讀的），agent 的 commit 都有 Claude 的 co-author 行。你手動 merge `main` 進 branch 產生的 commit 也會算一次人碰，這是刻意的。
- 每週跑一次，把表貼進回顧（`WORKING_AGREEMENT.md` 的 Sprint 回顧範本；選用，範本在 `templates/WORKING_AGREEMENT.md`）。腳本對每個 PR 各叫一次 `gh`，PO Agent 4 週 115 個 PR 約 2.5 分鐘，放背景跑。
- 想自動化時：一個每週的 GitHub Actions `schedule` 跑它並開一個 issue。記得 `schedule` 只是盡力而為（production 手冊階段 11），漏一週不要緊。

（做法參考 Ona 的 Software Factory 公開儀表板和 Warp 的 Warpbench：它們都量 merge 率、cycle time 和自主程度。）

## 11. 讓 agent 自己重置測試環境

目標：agent 在任何時候都能把測試環境變回一個已知狀態，自己跑到底，不必等人幫它清資料。

**約定：一個 `bun run reset` 指令**，寫在專案 `CLAUDE.md` 的 Commands 裡。

1. **分成三支**（OpenInspect 的 setup／start 分法）：`setup` 安裝和建置，只在新 worktree 跑一次；`start` 啟動服務，跑幾次都一樣（idempotent）；`reset` 把資料變回種子資料。
2. **種子資料 commit 在 repo**（`tests/fixtures/` 的 SQL 或 JSON），reset 從它還原，所以每次結果一樣，而且不含真實資料。
3. **依技術選最便宜的還原方式**：SQLite 就複製一份乾淨的 `.db` 檔；Postgres 用 template database 或 `docker compose down -v && up -d` 再 migrate、seed；純檔案就刪掉暫存資料夾重建。
4. **每個 worktree 自己一套**：資料庫名稱和 port 從 branch 名稱算出來，兩個任務 session 不會互相清掉對方的資料（第 6 節 WIP 上限）。
5. **reset 先檢查目標**：連線字串的 host 不是 `localhost`／`127.0.0.1`，或資料庫名稱不含 `test`，就拒絕並結束，錯誤訊息說為什麼。這一行守的是「agent 把正式資料清掉」，要有一個測試證明它會拒絕。
6. **Playwright 的 `webServer` 和 e2e 都先跑 reset**，所以 e2e 永遠從同一個起點開始。
7. **讓 agent 不用問就能跑**：owner 在 `.claude/settings.json` 的 allow 加上 `Bash(bun run reset)`（hooks 和 settings 由 owner 改）。

**不能重置的外部系統**（共用的測試站、一個共用帳號）：agent 沒辦法 reset 別人的系統。改用第 9 節的兩條：絕不平行跑，以及跨 session 的 lock；再加一條，每個測試自己建立、自己清掉它用到的資料（名稱帶唯一前綴），不依賴上一個測試留下的狀態。

## 12. 下一步（還沒做，等真的需要時再做）

和 Software Factory 一講比較後找到的缺口，依值得程度排：

- **把警報變成提案的任務**：失敗的排程工作開出的 issue，自動變成一張待辦卡。
- **流程規則放在 repo 裡**，不要只放在 Claude 的 memory 檔。

對一個人來說太重、先不做：用 PR 歷史當 benchmark 重播（Warpbench 的做法，一次完整執行要花上千美元；只有在換模型或大改 skills 時，才值得挑 10 個舊 PR 做迷你版）、會自己改工廠的 observer agent、Slack／Linear 進件、每次執行都跑 LLM judge、自架背景 agent 平台（OpenInspect、Warp Factories：Claude Code 的 worktree session 已經涵蓋一個人需要的部分）。

---

## 附錄：Second-model reviewer（high risk 的 PR）

任務 session 用 Opus 寫程式；second review 在**全新的 sub-agent** 裡用 Opus 跑，所以不共用寫程式那邊的 context 和假設。不需要別的帳號，程式碼也不離開 Anthropic。換成不同家族的模型能抓到更多盲點，有額外的方案時再加。

**怎麼跑**：advisor 啟動 `pr-reviewer` sub-agent（`.claude/agents/pr-reviewer.md`：model `opus`，工具只有 Read、Grep、Glob，加上 prompt 限定只能跑 `git diff` 和 `git log` 的 Bash，`guard-bash` 是後盾；沒有 Edit 或 Write），給它任務的 worktree 路徑和任務編號。它把 findings 交回 advisor，advisor 轉給任務 session 分類。

**資料規則**：reviewer **只讀任務的 worktree**（worktree 只有被追蹤的檔案，所以沒有 `.env`、`private/`、`logs/`）。不要把它指向 main checkout 或 log，也不要在 prompt 裡貼真實資料。

寫程式的 session 接著把每個 finding 分類成「must-fix 或想太多」（步驟 6），把 reviewer 的清單和分類貼進 PR。

## 參考資料

- PO Agent `docs/workflow.md`（build loop、附錄 C）和 `docs/factory-handbook.md`（第 1、3、4、8、11 節），2026-11-20 讀取。
- Lauren Tan，「All Code Is Slop (Except Mine)」（[影片](https://www.youtube.com/watch?v=O_zcc6Xl12g)）、workshop Q&A、YC Lightcone「The Rise Of AI Coworkers」（[影片](https://www.youtube.com/watch?v=y1-9yeYLJUo)），Stanford CS146S Software Factory 一講。
- Review 和測試規則：David Ondrej（second-model review、傷害 × 可能性、must-fix 分類、測試預算）、Kun Chen（一個 orchestrator 對話、依風險決定 review、PR 的 risk 和 testing 證據）、Brendan O'Leary（研究、計畫、實作；context 衛生）、Jason Ku（寫程式前先追問、回報格式、instruction drift）。
