# 需求訪談工具包

用法見 `/mnt/c/Users/JoeyWu/projects/Template/kit/playbooks/requirements-playbook.md`。複製這份檔案，把 `<...>` 換成你的內容。

## 1. 目標功能

- **功能**：<例：opencode 權限規則（`opencode.json` → `{"permission": {"bash": {"*": "allow", "rm *": "deny"}}}`）>
- **程式碼位置**：<例：`packages/opencode/src/permission/index.ts`（`evaluate`、`fromConfig`）、`src/util/wildcard.ts`、預設規則 `src/agent/agent.ts`>
- **為什麼選它**：<同樣輸入 → 同樣輸出嗎？>

## 2. 訪談腳本（約 1 頁）

開場：說明目的（「我想知道這個功能應該怎麼運作」），問能不能錄音，然後**現場示範功能**。

| # | 類型 | 問題 | 準備的追問 |
|---|---|---|---|
| 1 | 暖身 | 你平常怎麼用 <功能>？ | 上次用是做什麼？ |
| 2 | Invariant | 用 <功能> 時，什麼事**絕對不能**發生？ | 可以給我一個具體例子嗎？你遇過嗎？ |
| 3 | Round-trip | 如果你做了 <X>，然後復原，你預期看到什麼？ | 有什麼東西應該留下來／消失？（功能沒有復原操作時，這題可能問不出東西，照實記錄） |
| 4 | Metamorphic | 如果輸入稍微改一下（<例：多一個空白、換順序>），什麼該不變？什麼該變？ | 你預期看到什麼？ |
| 5 | Oracle | 你**怎麼知道**它給了錯的答案？ | 你會拿什麼來對照？上次發現它錯是什麼情況？ |
| 6 | 收尾 | 有什麼我沒問到、但你覺得重要的？ | — |

萬用追問：「可以給我一個具體例子嗎？」「你上次遇到是什麼情況？」「你預期看到什麼？」「為什麼？」

假設題（「如果…你會希望…？」）的答案常常不準，盡量接一個問過去經驗的追問。

## 3. 訪談紀錄

| 代號 | 對象（角色） | 日期 | 時長 | 方式 |
|---|---|---|---|---|
| C | <同儕使用者> | | | 面對面／遠端 |
| S | <專家> | | | |
| O | <外行，例：後端工程師，每天用 Copilot> | | | |

## 4. 訪談筆記（每人一節，盡量寫原話）

### C：<對象>

問了：#1、#2、#4、#5　臨場追問：<…>

- C-1：
- C-2：
- C-3：

### S：<對象>

- S-1：

### O：<對象>

- O-1：

## 5. 需求表（5～8 條）

欄位依 CMU P3 工作簿：ID | Interview evidence | Requirement | Acceptance Criteria。後兩欄是自己加的：**現況？** 標「現況」或「期望，目前未實作」（先跑過程式確認），**測試** 填測試名稱。要接 P4 時改用 `templates/traceability-template.md`。

Requirement 寫成 `Requires:`（precondition，沒有就省略）＋ `Effects:`（回傳值、special result、狀態變化），寫完跑一次 `/mnt/c/Users/JoeyWu/projects/Template/kit/playbooks/requirements-playbook.md`〈規格寫法〉的檢查表。

| ID | Interview evidence | Requirement | Acceptance Criteria | 現況？ | 測試 |
|---|---|---|---|---|---|
| R1 | C-12、S-4 | Effects：回傳設定中最後一條符合的規則的 action；都不符合時回傳 `ask`（`evaluate` 函式層） | `{"bash": {"*": "allow", "rm *": "deny"}}`：`rm -rf /` → `deny`，`ls -la` → `allow` | 現況（已驗證） | <test name> |
| R2 | | | | | |

## 6. 回顧（3 個問題，各寫 2～3 句）

1. 哪些問題問出了好東西？哪些問不出東西？為什麼？
2. 下次腳本要改什麼？
3. 哪些需求只來自一種人？這代表下次要找誰？
