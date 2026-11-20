# 重構流程手冊（可重複使用）

> 🤖 **Claude Code 版**：`.claude/skills/refactor-with-safety-net/SKILL.md`（給 Claude Code 照著做的精簡指令；這份是給人讀的完整說明）。

這份手冊整理自 opencode 的 `unwrapErrorMessage` 重構練習，可以直接套用到你自己的專案。

```
找問題 → 搭安全網 → 重構 → 驗證 → 存檔
```

---

## 1. 找問題（Qlty）

```bash
qlty smells --all --no-snippets > ~/qlty-all.txt
```

把每一行加上檔名，方便用 grep 篩選：

```bash
awk '/^[^ ]/ {file=$0; next} /^ *[0-9]+ / {print file ":" $0}' ~/qlty-all.txt > ~/qlty-flat.txt
```

```bash
grep "high complexity" ~/qlty-flat.txt | grep '^packages/' | less
```

> ⚠️ `--all` 也會掃到 `.claude/worktrees/` 裡的副本。在 opencode 裡，這些副本大約佔了 2/3 的結果。`grep '^packages/'` 只留下真正的原始碼。（2026-11-17 實測）

**怎麼挑：**
- 複雜度大約 18～40。太大的第一次做會太難。
- 選「果汁機」型函式：名字以 `parse`、`normalize`、`unwrap`、`to`、`from`、`build`、`is` 開頭，給輸入就拿輸出，不碰網路或檔案。
- 先讀 30 秒。如果沒辦法用兩句話說出它在做什麼，就換一個。

**改程式碼之前**，先保存「修改前」的證據：

```bash
qlty smells --quiet --no-snippets --no-duplication path/to/file.ts > ~/qlty-before.txt
```

`--quiet` 會拿掉進度訊息。`--no-duplication` 讓前後比較更穩定，因為「重複程式碼」的結果會隨著電腦上有哪些副本而改變。如果你要修的問題**就是**重複程式碼，就不要加這個參數。

---

## 2. 搭安全網（測試）

1. 找現有的測試檔，**看它的 `import`**，確認它真的在測你的檔案。檔名相同不代表是同一個檔案。
2. 跑覆蓋率：`bun test --coverage path/to/file.test.ts`
3. **「Uncovered Line #s」就是你的待辦清單。** 你要重構的函式，每一行都要被測到。
4. 盡量測**外面看得到的行為**（公開函式），不要測內部零件。這樣重構時，安全網才不會跟著一起被拆掉。
5. 同一個測試要跑很多種輸入時，用 `test.each([...])` 加一張表格，不要複製貼上。
6. 測試記錄的是程式**現在**怎麼做，不是它**應該**怎麼做。就算行為看起來怪怪的，也先保留。
7. 表格要加入 JS/TS 在執行時**不會檢查**的值：缺少的 key、`undefined`、`""`、`[]`、`NaN`。這些值不會報錯，只會一路往下傳。另外要看 tsconfig：如果沒開 `noUncheckedIndexedAccess`，`record[key]` 會被當成一定有值（實測：`packages/app` 沒開，`packages/core` 有開）。[R1]

---

## 3. 重構

| 問題 | 常見解法 |
|------|----------|
| 函式太複雜 | 把每件「工作」抽成一個有名字的小函式。主函式應該讀起來像一句話。 |
| return 太多 | 把候選值按優先順序排成陣列，用 `.find(Boolean)` 找出第一個有值的 |
| 巢狀太深 | 提早 `return` 或 `continue`，不要一層包一層 |
| 重複程式碼 | 抽成一個小工具函式，例如 `asString(value)` |

**陷阱：** `||` 和 `??` 遇到空字串、`0`、`false` 時行為不同。換寫法之前，先確認原本的程式碼是怎麼判斷的。

**每改一小步，就跑一次測試。** 綠色就繼續。紅色就復原上一步。

**檢查規則：**
- 要改函式簽名時，先改定義，再跑 `bun typecheck`，照著報錯一個一個修呼叫的地方。不要自己手動搜尋呼叫處（實測：少一個參數會報 TS2554）。[R1, R3]
- 如果一個 `let` 被重新賦值、前後代表不同的東西（P1B 的 `let json`），就改成一個會提早 return 的小函式。參數永遠不要重新賦值。[R3]
- 抽出來的小函式不能修改傳進來的參數，也不能回傳內部可變的物件。參數型別寫成 `Readonly<...>` 或 `ReadonlyArray<...>`，這樣修改參數會直接編譯失敗（實測：TS2542、TS2339）。注意 `Readonly` 不是複本：它只擋住「這個參照」去改，別的 alias 仍然可以改同一個 array，而且可變的 array 可以直接傳給 readonly 參數；呼叫端不該看到之後的修改時，回傳或保存一份複本（`[...items]`）。[R7；MIT 6.102 Readings 5、8]
- 看起來「多餘」的特殊情況，只有在測試表格證明拿掉後輸出完全一樣時才能刪。如果輸出不一樣，它就是行為的一部分，要保留，另外記成待辦。[R3]
- 如果要重構的是 class 或有狀態的模組，先把它的 rep invariant 寫成欄位旁的註解，並在測試裡 assert。純函式不需要。[R7]

---

## 4. 驗證

```bash
bun test --coverage path/to/file.test.ts
```

```bash
bun typecheck
```

```bash
qlty smells --quiet --no-snippets --no-duplication path/to/file.ts > ~/qlty-after.txt
```

```bash
diff ~/qlty-before.txt ~/qlty-after.txt
```

- ✅ 目標問題消失，或數字變小
- ❌ **不能冒出新問題**。例如一行串太多 `||`，Qlty 會報「Complex binary expression」
- 🔍 **自己檢查 diff**，找 Qlty 量不到的問題：magic number、模糊或縮寫的名稱（`tmp`、`data`、`msg`）、一個變數有好幾種用途、用 print 而不是 return、只是把程式碼翻成文字的註解。不在這次重構範圍內的問題，記下來回報就好，不要順手改。[R3]

---

## 5. 存檔（Git）

```bash
git checkout -b short-branch-name
```

```bash
git add path/to/file.test.ts
```

```bash
git commit -m "test(scope): cover ..."
```

```bash
git add path/to/file.ts
```

```bash
git commit -m "refactor(scope): split ... into focused helpers"
```

- 先 commit 測試。之後每完成一個綠燈的小步驟，就 commit 一次 `refactor(scope): ...`。每個 commit 都要能通過測試。[R3]
- **永遠指定檔名**，不要用 `git add .`。
- 每台電腦第一次 commit 前，要先設定 `git config --global user.name` 和 `user.email`。email 可以用 GitHub 的 noreply 地址。
- `| less` 是把結果交給 `less` 顯示；`> less` 會建立一個叫 `less` 的檔案。

---

## 參考資料

- [R1] MIT 6.102 Reading 1, Static Checking：https://web.mit.edu/6.102/www/sp26/classes/01-static-checking/
- [R3] MIT 6.102 Reading 3, Code Review（含「Refactoring」一節）：https://web.mit.edu/6.102/www/sp26/classes/03-code-review/
- [R7] MIT 6.102 Reading 7, Abstraction Functions & Rep Invariants：https://web.mit.edu/6.102/www/sp26/classes/07-abstraction-functions-rep-invariants/
