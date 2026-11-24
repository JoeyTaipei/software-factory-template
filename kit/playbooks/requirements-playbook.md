# 需求訪談手冊（可重複使用）

> 🤖 **Claude Code 版**：`.claude/skills/requirements-elicitation/SKILL.md`（給 Claude Code 照著做的精簡指令；這份是給人讀的完整說明）。

整理自 CMU 17-313 P3「Elicit」（Interviews & Requirements），改成一個人也能用的版本。下一步見 `kit/playbooks/property-testing-playbook.md`（P4：把需求寫成 property test）。

```
選功能 → 寫訪談腳本（4 種問題）→ 訪 3 種人 → 逐字筆記（編號）→ 5～8 條可測試的需求 → 變成測試
```

> **驗證說明**：本文所有 opencode 行為都在 2026-11-17 用 `packages/opencode/src/permission/index.ts` 的 `evaluate` / `fromConfig` / `merge` 實際執行過，結果整理在〈opencode 權限規則：已驗證的行為〉。沒驗證過、只是「期望」的需求會標 **（期望，目前未實作）**。

## 一句話版本

**不要問使用者「好不好用？」，而是問「什麼事絕對不能發生？」，把答案寫成一條條能用測試檢查的規則，每條都標出是誰說的。**

比喻：幫朋友訂做蛋糕。
| 流程 | 蛋糕比喻 |
|---|---|
| 一般問題（好不好用？） | 「你喜歡蛋糕嗎？」→ 得到「喜歡啊」，沒用 |
| Invariant（絕不能發生） | 「什麼東西絕對不能放？」→「花生，我會過敏」 |
| Round-trip（做了再復原） | 「如果加了糖霜又刮掉，蛋糕應該跟原本一樣嗎？」 |
| Metamorphic（輸入稍微變） | 「如果從 6 吋改成 8 吋，什麼要一樣？」→「口味一樣，只有大小變」 |
| Oracle（怎麼知道錯了） | 「你怎麼知道我做錯了？」→「跟食譜卡上寫的不一樣」 |
| 逐字筆記 + 編號 | 把朋友的原話寫在訂單上，第 3 行是「不要花生」 |
| 需求 + 驗收條件 | 「蛋糕不含花生」＋「成分表裡找不到花生」 |
| 追溯（Traceability） | 每條規則都能指回「這是朋友在第 3 行說的」 |

## 整體流程

```mermaid
flowchart LR
    A[選一個「確定性」功能] --> B[寫 1 頁訪談腳本<br/>4 種問題各至少 1 題]
    B --> C[訪 3 種人<br/>同儕·專家·外行]
    C --> D[逐字筆記<br/>C-1、S-1、O-1 編號]
    D --> E[寫 5～8 條需求<br/>證據·需求·驗收條件]
    E --> V[對照程式碼驗證<br/>現況 or 期望？]
    V --> F[驗收條件 → 自動化測試]
    F -. 發現漏洞 .-> B
```

## ⚡ 快速版（只做最重要的，約 1.5 小時）

1. **選功能**（5 分鐘）：挑一個**同樣輸入就有同樣輸出**的功能，並找到實作檔案。例：opencode 權限規則，設定寫在 `opencode.json` 的 `permission`（例：`{"permission": {"bash": {"*": "allow", "rm *": "deny"}}}`），邏輯在 `packages/opencode/src/permission/index.ts`（`evaluate`、`fromConfig`）、`src/util/wildcard.ts`，預設規則在 `src/agent/agent.ts`。避開 LLM 輸出、串流、計時、網路。
2. **今天就約人**（5 分鐘）：課程要求 3 人（同儕、專家、外行各 1）。這一步最慢，先做。
3. **寫腳本**（15 分鐘）：複製 `templates/interview-kit.md` 的腳本區，把 4 種問題改成你的功能。每題後面都接一個**問過去經驗**的追問（「你上次遇到是什麼情況？」）。
4. **訪談**（每人 10～15 分鐘）：**現場示範功能**，筆記寫原話，每行編號。
5. **寫需求**（20 分鐘）：填需求表（ID | Interview evidence | Requirement | Acceptance Criteria），每條引用筆記編號。Requirement 寫成 `Requires` / `Effects`，並跑一次〈規格寫法〉的檢查表。
6. **對照程式碼**（15 分鐘）：每條需求跑一次驗收條件的例子，標記「現況」或「期望，目前未實作」。不一致的地方就是 P4 要處理的需求修改。
7. **變成測試**（20 分鐘）：驗收條件寫成 `test.each`（P1B），進一步寫成 property test 見 `kit/playbooks/property-testing-playbook.md`。

可以跳過：Google Docs 工作簿格式、Gradescope 繳交與反思題、訪談紀錄的日期時長（自己用的話，記在筆記開頭一行就好）。

## 4 種問題 = 4 種 property

這是 P3 最值得帶走的一點：**每種訪談問題都對應一種測試寫法**（與 P4 `kit/playbooks/property-testing-playbook.md` 第 2 步一致）。下表的需求例子都已實際驗證。

| 問題類型 | 問法 | 得到的需求（opencode 權限規則） | 驗收條件（已驗證） | 對應的 property |
|---|---|---|---|---|
| Invariant | 「用這個功能時，什麼事**絕對不能**發生？」 | 一個指令的最後一條符合規則是 `deny` 時，結果一定是 `deny`（指令不會執行） | `{"bash": {"*": "allow", "rm *": "deny"}}`：`rm -rf /` → `deny` | Invariant：對任何指令和設定都成立的條件 |
| Round-trip | 「做了 X 再復原，你預期看到什麼？」 | 權限規則本身**沒有**天然的「做了再復原」操作；這題可能問不出需求 | — | Round-trip：`decode(encode(x)) == x`。問不出東西就照實記錄（反思題正好要寫哪題沒用） |
| Metamorphic | 「輸入**稍微改一下**，什麼該不變？什麼該變？」 | 指令中間多一個空白，結果不變 | `rm  -rf /`（兩個空白）→ `deny`，與 `rm -rf /` 相同 | Metamorphic：比較 `f(x)` 和 `f(x')`，不需要知道正確答案 |
| Oracle | 「你**怎麼知道**它給了錯的答案？」 | `<cmd> *` 只符合單獨的 `<cmd>` 和「`<cmd>` + 空白 + 參數」 | `{"bash": {"ls *": "deny"}}`：`ls` → `deny`、`ls -la` → `deny`、`lsof` → `ask` | Model / Oracle：跟一個一看就對的參考版本比（`c === cmd \|\| c.startsWith(cmd + " ")`） |

```mermaid
flowchart LR
    Q1[Invariant 問題] --> T1[Invariant<br/>每個輸入都成立]
    Q2[Round-trip 問題] --> T2[Round-trip<br/>decode·encode·x == x]
    Q3[Metamorphic 問題] --> T3[Metamorphic<br/>f·x 和 f·x' 的關係]
    Q4[Oracle 問題] --> T4[Model / Oracle<br/>跟參考版本比]
```

**Oracle** 不只是一行 `expect`：它是「判斷輸出對不對的任何方法」，可以是手寫的標準答案、一個簡單的參考實作（model），或一條規則。

## 為什麼要訪 3 種人

每種人看到的東西不一樣，只問一種人一定會漏。

| 對象 | 比喻 | 通常會說出 |
|---|---|---|
| 同儕使用者（會用、但不懂內部） | 常客 | 日常會踩到的坑、預期的行為 |
| 專家（懂內部的人） | 主廚 | 邊界情況、規則衝突怎麼處理 |
| 外行（用過類似工具的人） | 第一次來的客人 | 安全感、看不懂的訊息、「我以為它會…」 |

只出現在一種人口中的需求最值得注意：它代表你下次**一定要再找同一種人**。

## 好需求 vs 壞需求

| ❌ 壞（測不了） | ✅ 好（測得了） |
|---|---|
| 權限規則要直覺 | 一個指令符合多條規則時，**設定中最後一條**符合的規則決定結果（不是最具體的那條） |
| 危險指令要安全 | `{"bash": {"*": "allow", "rm *": "deny"}}`：`rm -rf /` → `deny`，`ls -la` → `allow` |
| 錯誤訊息要清楚 | **（期望，目前未實作）** 被 `deny` 時，訊息要指出擋下它的那**一條**規則。現況：`DeniedError` 列出該工具的**所有**規則 |

判斷方法：**換一個人來看，能不能毫無爭議地說「這條有做到」或「沒做到」？** 不能的話就再追問「可以給我一個具體例子嗎？」

## 規格寫法：Requires / Effects（MIT 6.102 Readings 4–5）

Requirement 欄寫成 declarative spec：`Requires`（precondition，呼叫端的義務）＋ `Effects`（postcondition：回傳值、special result、狀態變化）。只描述結束時的狀態，不寫操作步驟（operational）。Precondition 不成立時，實作可以有任何行為，所以 spec 只約束合法呼叫。

| 例子 | Requires | Effects |
|---|---|---|
| opencode R1（已驗證） | — | 回傳設定中最後一條符合 `(permission, pattern)` 的規則的 action；都不符合時回傳 `ask`（`evaluate` 函式層） |
| B2B 預約代理：送出預約（示範寫法，未對實際系統驗證） | — | 嘗試建立預約。成功：恰好存在 1 筆對應這張訂單的預約，並回傳其編號。前置檢查未全部通過：回傳 `skipped(原因)`，外部系統不做任何變更。送出後狀態不明：先查詢，再回傳 `created` 或 `not_created`，不重送 |

每條需求寫完後逐項檢查：

| 檢查 | 問題 | 不通過時 |
|---|---|---|
| Precondition or checked failure | 對外或安全邊界上用了 precondition？ | 移到 Effects，改成 fail-fast 的明確失敗；只有檢查成本太高（例：binary search 的 sorted input）或內部 helper 才保留 |
| Special results | 呼叫端必須處理的結果（找不到、略過、不確定）有寫進 Effects 嗎？ | 寫成明確的回傳值；代表 bug 的 exception 不寫進 spec |
| Strong enough | 每條失敗路徑都說明了哪些狀態被改了？ | 排除部分寫入（「不做任何變更」），或精確寫出改了什麼 |
| Weak enough | 承諾了取決於外部系統（網路、第三方網站、權限）的結果？ | 改成「嘗試 X；成功時…；失敗時…」 |
| Defaults | 會不會修改輸入？空值、`null`/`None` 允許嗎？ | 預設：不修改輸入、允許空值、不允許 `null`/`None`；例外要寫出來 |
| Underdetermined | 有好幾個合法輸出時，測試是否只接受其中一個？ | 斷言性質（`arr[i] === val`），不斷言某個實作的選擇（`i === 0`）；不測 precondition 之外的行為 |
| Coherent | 名字需要用「和」串起來嗎？ | 拆成多條需求 |
| Changing a requirement | 改寫後 precondition 變弱、postcondition 變強嗎？ | 是：既有呼叫端和測試都安全。否（變弱或 incomparable）：逐一重新檢查依賴它的呼叫端和測試（P4 Requirement changes） |

### 套用範圍

| 概念 | 每個專案都用 | 只用在關鍵地方 | 小團隊太過頭 |
|---|---|---|---|
| Requires / Effects、declarative 寫法 | ✅ 每條需求 | | |
| Special results、Defaults（不修改輸入、空值） | ✅ | | |
| Strong enough：失敗路徑的狀態變化 | | ✅ 會寫入外部系統的操作（預約、付款、寄信） | |
| Weak enough：依賴外部系統的承諾 | | ✅ 呼叫第三方網站或 API 的需求 | |
| Precondition vs checked failure | | ✅ 安全邊界、對外 API；內部 helper 可以用 precondition | |
| Underdetermined spec 與測試只斷言性質 | | ✅ 有多個合法輸出的功能 | |
| 用 stronger / weaker 判斷需求修改 | | ✅ 改寫已有呼叫端或測試的需求 | |
| 畫 spec-space 圖、為每個函式寫正式 spec | | | ⚠️ 只在有多個實作或對外發佈的 library 才值得 |

## 專案 spec：`docs/spec.md`（MIT 6.102 Readings 4、5、18）

上面的寫法用在一條一條需求；整個專案的 spec 用 `templates/SPEC.md` 當範本，新專案複製成 `docs/spec.md`。

- **什麼時候寫**：開專案後、第一次 `/agent-skills:plan` 之前（`START-NEW-PROJECT.html` 第 5 節）。計畫裡每個任務引用 spec 的哪一段。
- **寫什麼**：Goals／Non-goals；domain types（每個型別代表什麼、哪些值合法，能用型別擋就用型別擋）；每個公開操作的 Requires／Effects（declarative，只寫結束時的狀態）；每個 web route 一段（method、參數、status codes、GET 沒有副作用、錯誤回應不帶 stack trace）；外部邊界和誰可信；Commands。
- **和 `docs/decisions.md` 的關係**：兩邊不一致時 log 贏。改 spec 的那幾行和改程式放在同一個 commit；由決定引起的修改，decisions 的 entry 也在同一個 commit。
- **每個 PR 的 Intent 說 spec 變強、變弱、incomparable 或沒變**：變強（precondition 變弱或 postcondition 變強）時既有呼叫端和測試都安全；變弱或 incomparable 時，逐一檢查依賴它的呼叫端和測試。
- 只寫公開的操作；內部 helper 的 spec 寫在程式的 TSDoc 裡。

## 需求要寫在哪一層？

同一句需求，在**函式層**和**整個 app 層**可能結果不同。寫需求時要講清楚是哪一層。

| 情況 | 函式層：只用使用者設定呼叫 `evaluate` | App 層：`build` agent（`merge(defaults, …, user)`） |
|---|---|---|
| 使用者設定 `{"bash": {"ls *": "ask"}}`，執行 `git push`（沒有任何使用者規則符合） | `ask` | `allow`（`agent.ts` 的預設規則有 `"*": "allow"`） |

所以「沒有規則符合的指令一定先問使用者」只在函式層成立；對真正使用 opencode 的人來說是錯的。

## opencode 權限規則：已驗證的行為

以 `evaluate("bash", cmd, fromConfig(config))` 執行（2026-11-17）：

| config | 指令 | 結果 | 說明 |
|---|---|---|---|
| `{"bash": {"*": "allow"}}` | `rm -rf /` | `allow` | 使用者允許全部時，沒有任何底線會擋 `rm` |
| `{"bash": {"*": "allow", "rm *": "deny"}}` | `rm -rf /` | `deny` | 最後一條符合的規則勝出 |
| 同上 | `ls -la` | `allow` | |
| 同上 | `rm  -rf /`（兩個空白） | `deny` | |
| 同上 | `find . -delete` | `allow` | 比對的是字串，換個指令就繞過 `rm *` |
| `{"bash": {"rm *": "deny", "*": "allow"}}` | `rm -rf /` | `allow` | 看順序不看具體程度 |
| `{"bash": {"ls *": "deny"}}` | `ls` / `lsof` | `deny` / `ask` | 結尾的 ` *` 可有可無；`lsof` 不符合 |
| `{}` | `git push` | `ask` | 函式層預設；App 層見上一節 |
| `{"*": "allow", "rm *": "deny"}`（扁平寫法） | `rm -rf /` | `allow` | `rm *` 被當成**工具名稱**，不是指令 pattern |
| App 層：`{"bash": {"*": "ask", "rm *": "deny"}}` | `find . -delete` | `ask` | 建議設定：catch-all 設 `ask`，繞過 `rm *` 的刪除也要使用者核准 |

## 對照：Claude Code 的權限規則

同一類功能在另一個工具上怎麼設計，可以拿來寫 Metamorphic／Conflicting 類的需求，也能檢查自己的需求是不是只是某個實作的偶然行為。以下依 Claude Code 官方文件（2026-11-17 查閱，**未在本機實測**）：[permissions](https://code.claude.com/docs/en/permissions.md)、[sandboxing](https://code.claude.com/docs/en/sandboxing.md)。

| 面向 | opencode（已實測） | Claude Code（依文件） |
|---|---|---|
| 規則寫法 | `{"permission": {"bash": {"rm *": "deny"}}}` | `settings.json` → `{"permissions": {"deny": ["Bash(rm *)"]}}` |
| 比對方式 | 指令字串 wildcard（`wildcard.ts`） | 指令字串 wildcard；`Bash(ls *)` 不符合 `lsof`，`Bash(ls*)` 會符合 |
| 多條規則都符合 | 設定中**最後一條**勝出（`findLast`），看順序 | **deny → ask → allow**，第一個符合的類別勝出；順序和具體程度都不影響 |
| 「全部允許」寫在 deny 後面 | `rm -rf /` → `allow` | `rm -rf /` 仍被 deny |
| 複合指令（`a && b`、`;`、`\|`） | 整串當一個字串比對 | 拆成子指令，每一段都要被允許；deny／ask 只要任一段符合就生效 |
| 沒有規則符合 | App 層 `allow`（預設 `"*": "allow"`） | `default` 模式下需要核准；內建的唯讀指令（`ls`、`cat`、`grep` 等）除外 |
| 換個寫法繞過 | `find . -delete` 繞過 `rm *` | 文件明說會繞過：`/bin/rm`、`bash -c 'rm …'` 都不符合 `Bash(rm *)`；deny 規則「isn't a security boundary around the program」 |
| 更強的保證 | 無 | Sandbox：作業系統層的檔案／網路隔離（Linux／WSL2 用 bubblewrap），不依賴指令字串；只涵蓋 Bash，不涵蓋檔案工具、MCP、hooks；平台不支援時預設不開沙盒照樣執行 |

可以從這張表得到的需求寫法：

- **可以要求的保證**：「deny 規則永遠優先於 allow，與順序無關」（Claude Code 成立；opencode 不成立，屬於 Conflicting，見 P4）。
- **不能要求規則做到的事**：「AI 絕對不會刪掉檔案」。兩個工具都只比對字串，要靠 sandbox 這類作業系統層機制，需求要寫成「sandbox 開啟時，Bash 指令無法寫入工作目錄以外的路徑」。

## 訪談現場怎麼跑

```mermaid
sequenceDiagram
    participant 我
    participant 受訪者
    我->>受訪者: 說明目的、問能不能錄音
    我->>受訪者: 現場示範功能
    我->>受訪者: 暖身題（你平常怎麼用？上次用是做什麼？）
    我->>受訪者: 4 種核心問題
    受訪者-->>我: 模糊的回答（「要安全」）
    我->>受訪者: 追問：「上次遇到是什麼情況？你預期看到什麼？」
    受訪者-->>我: 具體例子 → 逐字記下，編號 C-7
```

## 課程做法 vs 業界常見做法

| 課程（P3）怎麼做 | 業界常見做法 | 自己用時的建議 |
|---|---|---|
| 4 種問題：Invariant／Round-trip／Metamorphic／Oracle | 這是課程為了接 property-based testing 設計的分類，不是通用的訪談術語。業界訪談（例：*The Mom Test*）強調**問過去真的發生的事**，少問假設題，因為人對假設的回答常常不準 | 保留 4 種問題，但每題都接「你上次遇到是什麼情況？」，把假設拉回真實經驗 |
| 訪 3 人（每種 1 人） | 每種使用者通常訪到開始聽到重複的答案為止，常見 5～8 人 | 3 人是起點；需求只來自 1 人時，再找同類型的人確認 |
| 需求表放在 Google Docs 工作簿 | 需求寫在規格文件（PRD / spec）；驗收條件寫進工單，常用 Given/When/Then 格式 | 用 `templates/traceability-template.md` 當規格表；驗收條件寫進 `task.yml` 的欄位 |
| 每條需求引用筆記行號（`C-3`） | 醫療、航空這類受法規管的產業會嚴格做追溯（traceability matrix）；一般團隊附上訪談筆記連結就夠 | 自己用時保留行號，成本很低，之後回頭查很有用 |
| 驗收條件 = 具體輸入 + 預期結果 | 相同（Given/When/Then、BDD） | 直接照用 |

## 哪些自動化了，哪些沒有

| 項目 | 自動化？ | 檔案 | 原因 |
|---|---|---|---|
| 訪談腳本、筆記、需求表的格式 | ✅ 範本 | `templates/interview-kit.md` | 每次都一樣，複製就能用 |
| 需求表（規格）與追溯欄位 | ✅ 範本 | `templates/traceability-template.md` | 業界常見做法是一份集中的規格表 |
| 每條需求都有證據、驗收條件、property 種類、對應測試 | ✅ 表單（選用） | `.github/ISSUE_TEMPLATE/requirement.yml` | 想在看板上追蹤單條需求時才用；一般把需求集中在規格表就好 |
| 需求做完後 issue 自動關閉 | ✅ | GitHub 內建（PR 寫 `Closes #N`，見 `kit/playbooks/team-process-playbook.md`） | 不用寫程式 |
| 訪談本身、寫問題、判斷需求好不好 | ❌ | — | 這是跟人對話和思考，自動化就沒意義 |
| 對照程式碼驗證需求（現況 or 期望） | ❌ | — | 要讀程式碼、跑例子、判斷是哪一層 |
| 用 Action 檢查「每條需求都有對應測試」 | ❌ | — | 要解析表格和測試檔名，規則很脆弱；需求一次只有 5～8 條，人工對一下更快 |

## 新專案套用步驟（約 10 分鐘）

1. 把 `templates/interview-kit.md` 和 `templates/traceability-template.md` 複製到專案的 `docs/`。
2. （選用）把 `.github/ISSUE_TEMPLATE/requirement.yml` 複製進專案的 `.github/ISSUE_TEMPLATE/`（用 `install -m 644`），commit、push，再跑一次 Actions → `setup-labels` 建立 `requirement` label。
3. 照上面的 ⚡ 快速版跑。

## 檢查清單

- [ ] 選的功能是確定性的（同樣輸入 → 同樣輸出），而且知道實作在哪個檔案
- [ ] 腳本裡 4 種問題各至少 1 題，每題都準備了追問（具體例子 + 過去經驗）
- [ ] 訪了 3 種人：同儕使用者、專家、外行
- [ ] 訪談時現場示範了功能
- [ ] 筆記是原話，每行有編號（`C-1`、`S-1`、`O-1`）
- [ ] 5～8 條需求，每條都引用了筆記編號
- [ ] 每條需求都有具體的驗收條件（具體輸入 + 預期結果）
- [ ] 每條需求都寫成 `Requires` / `Effects`，並通過〈規格寫法〉的檢查表
- [ ] 每條需求都對照過程式碼，標了「現況」或「期望，目前未實作」，並寫清楚是函式層還是 App 層
- [ ] 每條驗收條件都對應到一個測試
- [ ] 回頭想：哪些問題問得好、哪些問不出東西？下次換掉

## 踩過的坑

- **只問「好不好用？」**：只會得到「還不錯」。一定要問 4 種核心問題。
- **只問假設題**：「如果…你會希望…？」得到的是猜測。追問「你上次遇到是什麼情況？」
- **筆記只寫自己的理解**：之後回頭看不知道對方真正說了什麼。寫原話。
- **選了不確定的功能**：例如「AI 回答要準確」。寫不出明確的驗收條件，也寫不出穩定的測試。
- **太晚約人**：專家和外行最難約，第一天就約。
- **需求寫成解法**：「加一個確認視窗」是解法，「刪除前使用者一定要看到要刪哪些檔案」才是需求。
- **沒驗證就寫例子**：這份手冊第一版寫了「`rm -rf /` 在任何設定下都不能被自動允許」，實際上 `{"bash": {"*": "allow"}}` 就會允許。需求可以是「期望」，但要標清楚，並且先跑過程式確認現況。
- **函式層 vs App 層**：只看 `evaluate` 會以為「沒規則符合 → `ask`」，但 App 層的預設規則 `"*": "allow"` 會讓它變成 `allow`。
- **設定寫成扁平的**：`{"*": "allow", "rm *": "deny"}` 裡的 `rm *` 會被當成工具名稱，`rm -rf /` 結果是 `allow`。指令 pattern 要包在工具名稱底下：`{"bash": {...}}`。
- **`"ls *"` 也會符合單獨的 `ls`**：`wildcard.ts` 把結尾的 ` *` 當成可有可無。這種地方最容易冒出需求和實作不一致。

## 跟其他手冊的關係

```mermaid
flowchart LR
    P3[P3 需求訪談<br/>知道要做什麼] --> P2[P2 團隊流程<br/>User Story → 任務 → PR]
    P3 --> P4[P4 Property testing<br/>需求 → property test]
    P2 --> P1[P1B 重構<br/>test.each 安全網]
    P3 -. 驗收條件 .-> P1
```

P3 的需求是 P2 User Story 的「升級版」：User Story 說**誰想要什麼**，需求加上**怎麼證明做到了**。驗收條件先變成 P1B 的 `test.each` 測試，再在 P4 擴大成 property test。

## References

- MIT 6.102 Reading 4, Specifications: https://web.mit.edu/6.102/www/sp26/classes/04-specifications/
- MIT 6.102 Reading 5, Designing Specifications: https://web.mit.edu/6.102/www/sp26/classes/05-designing-specs/
