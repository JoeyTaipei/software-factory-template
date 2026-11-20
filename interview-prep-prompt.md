# 開新 session 用：替我的專案準備需求訪談

> 用法：開一個新的 Claude Code session（建議在你的專案資料夾裡開），把同一個資料夾裡的 4 個檔案也放進專案，填好下方 `<...>`，再把「Prompt」整段貼上。

需要的檔案（都在 `/mnt/c/Users/JoeyWu/projects/Template`）：

| 檔案 | 用途 |
|---|---|
| `.claude/skills/requirements-elicitation/SKILL.md` | 給 Claude Code 照著做的流程。放到專案的 `.claude/skills/requirements-elicitation/SKILL.md`，或 `~/.claude/skills/requirements-elicitation/SKILL.md` |
| `requirements-playbook.md` | 給人讀的完整說明：4 種問題、Requires / Effects、檢查表、踩過的坑 |
| `interview-kit.md` | 要填的範本：目標功能、訪談腳本、紀錄、筆記、需求表、回顧 |
| `traceability-template.md` | 之後接 P4（需求 → property test）時用；訪談準備階段可以先不用 |

---

## Prompt

```
用 requirements-elicitation skill，幫我替自己的專案準備需求訪談。先讀 requirements-playbook.md 和 interview-kit.md。

## 我的專案
- 專案：<名稱、一句話說明它做什麼>
- 程式碼位置：<repo 路徑>
- 想訪談的功能：<一個功能；不確定就請你從程式碼裡建議 2～3 個「確定性」的候選>
- 使用者是誰：<例：辦公室行政人員、外部客戶>
- 我能找到的受訪者：<同儕使用者 / 專家 / 外行，各是誰（角色就好，不要寫名字）>

## 要你做的
1. 讀程式碼，確認功能的實作檔案和預設行為（函式層 vs App 層）。寫進 interview-kit.md 第 1 節，並說明這個功能是不是確定性的。
2. 寫訪談腳本（interview-kit.md 第 2 節）：暖身、Invariant、Round-trip、Metamorphic、Oracle 各至少 1 題，每題接一個問過去經驗的追問（「你上次遇到是什麼情況？」）。問題要用受訪者聽得懂的話，不要用術語。
3. 針對這個功能，列出你從程式碼看到、最可能冒出需求和實作不一致的 3 個地方，當作訪談時的追問重點。每一點都要實際跑過確認現況。
4. 先不要寫需求表。等我訪談完、把筆記帶回來，再一起寫 Requires / Effects 和驗收條件。

## 規則
- 用繁體中文、白話跟我說明，技術名詞保留英文。
- 寫進檔案的程式行為都要先實際跑過，沒驗證的標「未驗證」。
- 不要 commit 或 push。
- 客戶資料、密碼、真實人名不要寫進任何檔案。
```
