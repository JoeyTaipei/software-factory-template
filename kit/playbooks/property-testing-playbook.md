# Property-based testing 手冊（可重複使用）

> 🤖 **Claude Code 版**：`.claude/skills/property-testing/SKILL.md`（給 Claude Code 照著做的精簡指令；這份是給人讀的完整說明）。

整理自 CMU 17-313 P4「Specify and Fix」（Properties & Fixes），改成一個人也能用的版本。接在 P3 `kit/playbooks/requirements-playbook.md` 後面：P3 寫出需求，P4 讓電腦自動檢查這些需求。

```
P3 需求 → 選 property 種類 → 寫 generator → fast-check 跑幾百組輸入 → 看最小反例 → 修程式/測試/需求 → 進 CI
```

## 一句話版本

**P3 你寫出了「什麼事絕對不能發生」，P4 就是讓電腦自己產生幾百組隨機輸入，一個一個去檢查那條規則有沒有被打破。**

比喻：檢查一台冰箱。
| 做法 | 冰箱比喻 |
|---|---|
| 一般測試（P1B 的 `test.each`） | 你放 3 樣東西進去，確認 3 樣都有變冷 |
| Property-based test | 請一個調皮的小孩塞 500 樣怪東西進去（空盒子、整顆西瓜、什麼都不放），每次都檢查「關上門以後裡面是冷的」 |
| Shrinking（縮小反例） | 小孩發現冰箱壞了，還會幫你縮小問題：「不是西瓜的問題，是**只要門縫夾到一張紙**就不冷」 |

## 整體流程

```mermaid
flowchart LR
    A[1. PBT 是什麼] --> B[2. 選 property 種類]
    B --> C[3. 設計 generator]
    C --> D[4. 檢查需求做不做得到]
    D --> E[5. 跑 → 看反例 → triage]
    E --> F[6. 放進 CI + PR]
    E -. 需求有問題 .-> D
```

## ⚡ 快速版

1. **裝 fast-check**（1 分鐘）：在功能所在的 package 裡執行 `bun add -d fast-check`。多人專案只讓**一個人**裝，用一個小 PR 合進去，其他人再 pull，避免 `package.json` 和 `bun.lock` 衝突。
2. **建測試檔**（2 分鐘）：複製 `templates/property-test-template.ts`，放在既有測試旁邊，取名 `<feature>.property.test.ts`。
3. **每條需求挑一種 property**（見下方決策圖），在測試上面寫註解：需求編號、需求原文、`Kind:`。
4. **跑** `bun test`，失敗時讀 `Counterexample`。
5. **寫 generator**（10 分鐘）：用三層混合（`fc.oneof`：手挑邊界值 + 照結構組 + 完全隨機），再用 `fc.statistics` 確認重要的情況至少佔 5%。
6. **Review 需求**（15 分鐘）：複製 `templates/traceability-template.md`，把 P3 需求表貼進 `## Requirements`。逐條判斷 keep / revise（infeasible、conflicting、uncheckable），改過的寫進 `## Requirement changes`。實際上第 4 步通常要**先做**，再寫 property（見第 4 步）。
7. **Run & triage**（每個失敗 5～15 分鐘）：讀 shrunk counterexample，用「三個問題」判斷是 code、test 還是 requirement 錯，各自修正；requirement 錯就回第 4 步並補一列 Requirement changes。
8. **本機檢查**（2 分鐘）：在 package 目錄跑 `bun typecheck` 和 `bun test`，兩個都要過才 push。
9. **CI + PR**（10～20 分鐘）：push → PR（描述含 `Closes #N` 和 `## 如何測試`）→ 打開 `test` job 的 log，搜尋 `.property.test` 確認 property 真的有跑；紅燈先和 `main` 的同一個 workflow 比對。

## 第 1 步：Property-based test 是什麼

| | 一般測試（example-based） | Property-based test |
|---|---|---|
| 輸入 | 你自己想 3～5 個 | 電腦隨機產生（預設 100 個） |
| 檢查什麼 | 「這個輸入應該得到這個答案」 | 「**不管輸入是什麼**，這條規則都要成立」 |
| 失敗時給你什麼 | 你寫的那個輸入 | 電腦縮到最小的反例 |

```mermaid
flowchart LR
    G[Generator<br/>產生隨機輸入] --> P[Property<br/>每個輸入都檢查規則]
    P -->|全部通過| OK[✅ 通過 100 次]
    P -->|有一個失敗| S[Shrink<br/>縮成最小的反例]
    S --> R[❌ 回報最小反例]
```

### 最小範例（opencode 權限規則：最後一條符合的規則贏）

```ts
import { test, expect } from "bun:test"
import fc from "fast-check"

const action = fc.constantFrom("allow", "deny", "ask")          // 從 3 個值裡抽一個
const rule = fc.record({                                        // 隨機組一條規則
  permission: fc.constantFrom("bash", "edit", "*"),
  pattern: fc.constantFrom("rm *", "git *", "*"),
  action,
})

// R1: 最後一條是 "* *" 規則時，它一定贏
// Kind: invariant
test("R1: 最後一條萬用規則一定贏", () => {
  fc.assert(                                                    // 預設跑 100 次
    fc.property(fc.array(rule), action, fc.string(), (rules, last, cmd) => {
      const all = [...rules, { permission: "*", pattern: "*", action: last }]
      expect(evaluate("bash", cmd, all).action).toBe(last)
    }),
  )
})
```

常用 generator：
| 寫法 | 產生什麼 |
|---|---|
| `fc.constantFrom(a, b, c)` | 從固定幾個值裡抽一個 |
| `fc.string()` / `fc.integer()` | 任意字串／整數（包括 `""`、`0`、負數） |
| `fc.array(x)` | 長度隨機的陣列（可能是空的） |
| `fc.record({ k: x })` | 每個欄位各自隨機的物件 |
| `fc.dictionary(key, value)` | key 也隨機的物件（像設定檔） |
| `fc.oneof(a, b)` | 有時用 a、有時用 b |
| `fc.pre(條件)` | 前提條件，不符合的輸入直接丟掉，不算失敗 |

### 為什麼要 Shrink

隨機產生的反例通常又長又亂，shrink 會一直試「更小的版本」，只有**縮小後還是失敗**的才保留，所以最後剩下的都是造成失敗一定要有的部分。

實際對照（同一個 `seed: 42`、同一個寫錯的 property「只要有 deny 規則，結果就一定是 deny」）：

| | 沒有 shrink（`endOnFailure: true`） | 有 shrink（預設） |
|---|---|---|
| 反例 | 11 條規則 + 指令 `"A$(;2O"` | 2 條規則 + 指令 `""` |
| 找原因要多久 | 好幾分鐘，還要手算 | 幾秒：`""` 不符合 `rm *` → 沒有規則符合 → `ask` |

縮出來的通常是「夠小」，不一定是理論上最小。

### 常見軟體工程案例

以下結果都在 fast-check 實際跑過（counterexample 為 shrink 後的輸出）。

| 功能 | Example test 常寫的 | Property | fast-check 找到的反例 | 根因 |
|---|---|---|---|---|
| 數字排序 `xs.sort()` | `[3, 1, 2]` → `[1, 2, 3]` ✅ 通過 | 輸出每一項 `<=` 下一項 | `[1000000000, 2]`（第 1 組輸入就失敗） | JS 預設 `sort()` 是字串排序，`"1000000000" < "2"`；個位數的範例永遠測不到 |
| 帶負數的排序 | 同上 | 同上，generator 換成 `fc.integer()` | `[-10000000, -10000001]`，shrink 41 次 | 同上；shrink 不一定縮到「最好看」，但一定保留失敗的必要條件 |

要點：example test 通過是因為**你挑的例子剛好避開了 bug**；property 不依賴你挑的例子。

## 第 2 步：選 property 種類

**P3 的 4 種訪談問題，剛好對應 4 種 property。**

| P3 訪談問題 | Property 種類 | 檢查什麼 | 比喻：檢查一家餐廳 |
|---|---|---|---|
| 「什麼**絕對不能**發生？」 | **Invariant** | 每個輸入都要符合的規則 | 不管點什麼菜，盤子裡都不能有頭髮 |
| 「你**怎麼知道**它錯了？」 | **Model / Oracle** | 跟一個很簡單、一看就對的版本比，答案要一樣 | 主廚做的菜要跟食譜卡上寫的一樣 |
| 「輸入**稍微改一下**，什麼該不變？」 | **Metamorphic** | 輸入照某種方式改了，輸出要照預期的方式變（或不變） | 隔壁桌加點了菜，你這桌的帳單不該變 |
| 「做了再**復原**，會怎樣？」 | **Round-trip** | 做一次再反過來做一次，要回到原本的樣子 | 打包帶走再拿出來，還是同一道菜 |

```mermaid
flowchart TD
    A[我的需求] --> B{有一對互相反過來的函式？<br/>存/讀、編碼/解碼、undo}
    B -->|有| RT[Round-trip]
    B -->|沒有| C{能寫出一個很笨但一看就對的版本？}
    C -->|能| M[Model]
    C -->|不能| D{知道改輸入以後<br/>輸出該怎麼變？}
    D -->|知道| MM[Metamorphic]
    D -->|不知道| I[Invariant<br/>至少找一條永遠成立的規則]
```

### 範例（都對 opencode 真正的 `evaluate`／`fromConfig` 跑過，全部通過）

**Model**：跟一個「很笨但一看就對」的版本比。
```ts
const table: Record<string, string[]> = {                // 人工寫好的對照表
  "rm *": ["rm -rf /"],
  "git *": ["git push"],
  "*": ["rm -rf /", "git push", "ls", ""],
}
const cmd = fc.constantFrom("rm -rf /", "git push", "ls", "")

test("model: 跟「從後面往前找」的簡單版本一樣", () => {
  fc.assert(
    fc.property(fc.array(rule), cmd, (rules, c) => {
      const model = [...rules]
        .reverse()                                        // 倒過來找第一條 = 原本的最後一條
        .find((r) => r.permission !== "edit" && table[r.pattern].includes(c))
      expect(evaluate("bash", c, rules).action).toBe(model?.action ?? "ask")
    }),
  )
})
```
驗證過：把程式故意改成 `find`（第一條贏），第 3 組輸入就失敗，反例縮成 2 條規則。

**Metamorphic**：不用知道正確答案，只要知道改了輸入以後，輸出該怎麼變。
```ts
test("metamorphic: 多加一條 edit 規則，bash 的結果不變", () => {
  fc.assert(
    fc.property(fc.array(rule), cmd, rule, (rules, c, extra) => {
      const before = evaluate("bash", c, rules).action
      const after = evaluate("bash", c, [...rules, { ...extra, permission: "edit" }]).action
      expect(after).toBe(before)
    }),
  )
})
```

**Round-trip**：存成 JSON 再讀回來。
```ts
test("round-trip: 設定存成 JSON 再讀回來，規則一樣", () => {
  const config = fc.dictionary(
    fc.constantFrom("bash", "edit", "read"),
    fc.oneof(action, fc.dictionary(fc.constantFrom("rm *", "git *", "*"), action)),
  )
  fc.assert(
    fc.property(config, (c) => {
      expect(fromConfig(JSON.parse(JSON.stringify(c)))).toEqual(fromConfig(c))
    }),
  )
})
```
⚠️ 權限功能沒有真正的 `toConfig`，所以這個例子比較弱。Round-trip 最適合 parse/serialize、encode/decode、壓縮/解壓縮、undo/redo。

**不是每個功能都適合 4 種。** 挑最自然的寫法就好，不要硬湊（課程要求是至少 4 條需求、至少 2 種寫法）。

### 常見軟體工程案例（4 種 property）

都在 fast-check 實際跑過，每一個都抓到故意放的或真實的 bug。

| 種類 | 功能 | Property | 反例 | 根因 |
|---|---|---|---|---|
| Round-trip | 設定存檔再讀回 `JSON.parse(JSON.stringify(s))` | 讀回來 `toEqual` 原本的物件 | `{ name: "", createdAt: new Date("1970-01-01") }` | `Date` 經過 JSON 變成字串，讀回來不是 `Date` |
| Invariant | 銀行轉帳 `transfer(a, b, amount)` | 轉帳後兩邊總額不變，且餘額不為負 | （通過） | — |
| Model | 有快取的計算 `fast(n)`，cache key 寫成 `n % 100` | 結果與沒有快取的 `slow(n)` 相同 | `[365, 165]` | 兩個不同的 `n` 共用同一個 cache key `65` |
| Metamorphic | 結帳：滿 1000 折 150、未滿運費 100 | 多買一件，總額不會變少 | 購物車 `[76, 184, 500]` 再加 `240` | 760 + 運費 100 = 860；加購後 1000 − 150 = 850，**多買反而便宜**（price cliff） |

其他常見對應：
- **Round-trip**：URL encode/decode、base64、Markdown ↔ AST、DB save/load、undo/redo、序列化格式轉換。
- **Invariant**：庫存永不為負、轉帳總額守恆、排序後長度不變、ID 唯一。
- **Model**：快取 vs 直接計算、優化過的搜尋 vs 線性搜尋、新版實作 vs 舊版實作（重構時特別好用，P1B 的安全網可以用這招）。
- **Metamorphic**：搜尋加篩選後是原結果的子集、輸入順序打亂結果不變、價格加倍稅額也加倍。

注意：Model 的 property 第一次寫時，cache 放在 `fc.property` 外面，會在不同次執行之間共用狀態，導致反例變成單一元素 `[517]`，看不出原因。**每次執行需要的狀態要在 property 裡面建立**。

## 第 3 步：設計 generator

**一句話：generator 決定電腦「去哪裡找 bug」。太隨機會一直找不到重點，太窄只會測你已經想到的情況。**

比喻：在海灘找遺失的戒指。
| 找法 | 結果 |
|---|---|
| 整片海灘隨便挖（`fc.string()`） | 挖了 1000 個洞，都沒挖到毛巾附近 |
| 只挖你記得坐過的那一點（只用 `constantFrom`） | 戒指如果滾遠了一點，你就找不到 |
| 毛巾附近密集挖，再到處隨便挖幾個（`fc.oneof` 混合） | ✅ 重點區域一定挖到，也保留意外驚喜 |

### 先切 partition，再寫 generator（MIT 6.102 Reading 2）

寫 generator 前，先在 `describe` 上方寫 `// Testing strategy` 註解，列出輸入的 partition。每組 partition 要 disjoint、complete、nonempty，再另外列出 boundary（空值、0、最大值、差一）。

```ts
// Testing strategy (R6: "ls *" matches ls and ls + args only)
// partition on cmd: exactly "ls" | "ls " + args | starts with "ls" but no space ("lsof") | other
// boundaries: "", "ls ", "LS" (case, platform-dependent)
```

`fc.statistics` 的分類名稱直接用這些 partition 名稱。這樣「每類 ≥ 5 %」的檢查就等於在證明每個 partition 都有被測到。Generator 可以是 glass box（參考程式碼裡的特殊處理來挑輸入），但 `expect` 必須是 black box，只檢查需求承諾的行為。

### Stateful 物件：invariant property = 外部的 `checkRep()`（MIT 6.102 Reading 7）

被測對象如果有內部狀態（cache、訂單狀態、ADT），先把 rep invariant（RI）寫成一個明確的 predicate。接著產生一串隨機操作，每做完一個操作就 assert 一次 RI。RI 只描述「什麼內部狀態是合法的」，不提對外的意義（那是 abstraction function 負責的）。

### 實際對照：同一個 bug，兩種 generator

Bug：一個簡化版 matcher 用 `/^rm .*$/` 檢查 `rm *`，忘了 opencode 的規則「結尾的 ` *` 可有可無」，所以單獨的 `rm` 沒被擋到。

```ts
const expected = (cmd: string) => cmd === "rm" || cmd.startsWith("rm ")

// ❌ 弱：完全隨機
const weak = fc.string()

// ✅ 混合：三層
const smart = fc.oneof(
  fc.constantFrom("", "rm", "rm ", "rmdir", "rm -rf /", "RM -rf"),      // ① 手挑邊界值
  fc.tuple(                                                             // ② 照結構組：指令 + 參數 + 隨機尾巴
    fc.constantFrom("rm", "ls", "git"),
    fc.constantFrom("", " ", " -rf", " -la /"),
    fc.string(),
  ).map(([c, flag, rest]) => c + flag + rest),
  fc.string(),                                                          // ③ 完全隨機，保留意外
)
```

| | `weak` | `smart` |
|---|---|---|
| 結果 | 跑 **1000** 次都 ✅ 通過，**bug 沒被抓到** | 第 **21** 次就 ❌ 失敗，反例 `"rm"` |
| `fc.statistics`：剛好是 `rm` | 0% | 6.0% |
| `fc.statistics`：`rm` 加參數 | 0% | 19.9% |
| `fc.statistics`：其他 | 100% | 74.1% |

用同一個 `smart` 測 opencode 真正的 `Wildcard.match`：跑 1000 次全部通過。

### 用 `fc.statistics` 檢查 generator 有沒有打到重點

```ts
fc.statistics(
  smart,
  (c) => (c === "rm" ? "剛好是 rm" : c.startsWith("rm ") ? "rm 加參數" : "其他"),
  { numRuns: 1000 },
)
// 輸出：
// 其他......74.10%
// rm 加參數..19.90%
// 剛好是 rm...6.00%
```
分類函式由你寫，回傳的字串就是分類名稱。**經驗法則：每個重要的分類至少 5%**，0% 就代表那個情況永遠不會被測到。

### 邊界值去哪裡找

| 來源 | 例子 |
|---|---|
| P3 訪談筆記裡受訪者擔心的情況 | 「`ls *` 會不會擋到單獨的 `ls`？」→ 加 `"ls"` |
| 程式碼裡的特殊處理（`if`、`replace`、`endsWith`） | `wildcard.ts` 處理了 `\` → 加 `"rm C:\\x"` |
| 空的、最小的 | `""`、`[]`、`0` |
| 差一點點就符合 | `"rmdir"`（開頭是 rm 但不是 `rm `）、`"RM"`（大小寫） |

### 常見軟體工程案例：日期

功能：`addOneYear(date)`，用 `setUTCFullYear(year + 1)` 實作。Property：加一年後月份不變。Bug：`2024-02-29` + 1 年 → `2025-03-01`。

| Generator | 結果 |
|---|---|
| `fc.date({ min: 2000-01-01, max: 2030-12-31 })`（完全隨機） | 5 個 seed 裡只有 **1 個**抓到（第 70 次輸入才碰到 `2000-02-29`）；`fc.statistics` 顯示 1000 個樣本中 2/29 佔 **0%** |
| 三層混合：① 手挑 `2024-02-29`、`01-31`、`12-31`、`03-31` ② 任意年月 × 日期 `28～31` ③ 完全隨機 | 第 **3** 次輸入就抓到 `2024-02-29` |

同一類問題（關鍵值在隨機空間中佔比極低）：
| 領域 | 該手挑的邊界值 |
|---|---|
| 日期／時間 | 2/29、月底（30、31 日）、12/31 → 1/1、DST 切換日、時區（UTC+14、UTC−12） |
| 金額 | `0`、負數、門檻值（剛好 1000、999）、`0.1 + 0.2` 浮點誤差、極大值 |
| 字串 | `""`、只有空白、emoji／中文（多位元組）、超長字串、含 `\n`、`"`、`<script>` |
| Email／URL | 用 `fc.emailAddress()`、`fc.webUrl()`；`fc.string()` 幾乎不會產生合法 email |
| 陣列／集合 | `[]`、單一元素、重複元素、已排序、反向排序 |

## 第 4 步：Review requirements（feasibility、conflict、checkability）

**目的：在寫 property 之前，確認每條 P3 需求都能被實作、彼此不衝突、而且能被機器判定。** 有問題的需求要改寫，但要保留使用者的 underlying need，只改「做不到／測不了」的部分，而且改寫後仍要能追溯到訪談證據（`C-n`、`S-n`、`O-n`）。

產出：`templates/traceability-template.md`（結構依 CMU 的 `traceability/<andrewid>.md`），兩張表：
- `## Requirements`：`ID | Interview evidence | Requirement | Acceptance Criteria | Changed in P4? | Property (kind) | Test`
- `## Requirement changes`：`ID | Original requirement (P3) | Revised requirement | Why it changed`

### 三種要改寫的情況

| 問題 | 判斷方式 | 處理 |
|---|---|---|
| **Infeasible** | 實作的機制本身做不到（資訊不足、需要讀心、需要無限資源） | 縮小承諾到機制做得到的範圍，用其他手段（預設值、提示使用者）補回 underlying need |
| **Conflicting** | 兩條需求（或兩位受訪者）對同一輸入要求不同輸出 | 選一條，寫出依據（符合現有實作／可測性／受訪者角色），另一方的 need 轉成新需求或 follow-up |
| **Uncheckable** | 無法寫出 `expect(...)`；不同人會對「有沒有做到」有爭議 | 改成具體輸入 → 預期輸出；回頭查訪談筆記找具體例子 |

```mermaid
flowchart TD
    R[P3 requirement] --> Q1{能寫出 expect？}
    Q1 -->|不能| U[Uncheckable → 改成具體輸入/輸出]
    Q1 -->|能| Q2{機制做得到？}
    Q2 -->|做不到| F[Infeasible → 縮小承諾，保留 need]
    Q2 -->|做得到| Q3{跟其他需求衝突？}
    Q3 -->|是| C[Conflicting → 選一條，寫出依據]
    Q3 -->|否| K[Keep：Changed in P4? = No]
    U --> T[寫進 Requirement changes<br/>證據編號沿用]
    F --> T
    C --> T
```

### 實例：opencode 權限規則（行為都用真實程式碼驗證過）

**Infeasible：「AI 永遠不能刪掉重要檔案」**（S-2）
- 機制：`evaluate` 只比對**指令字串**（`Wildcard.match`），不知道指令實際做什麼，也不知道哪些檔案「重要」。
- 驗證：設定 `{"bash": {"*": "allow", "rm *": "deny"}}` 時，`find . -delete` → `allow`。同樣是刪除，換個指令就繞過了。
- 改寫：「最後一條符合規則是 `deny` 的指令一定不會被執行；`bash` 的 catch-all `"*"` 設為 `ask` 時，沒被更具體規則允許的指令都要使用者核准後才執行。」
- 保留的 need：S-2 的「沒經過我同意不能刪東西」，由**建議設定** `{"bash": {"*": "ask", "rm *": "deny"}}` 保證（App 層驗證：`find . -delete` → `ask`、`rm -rf /` → `deny`）。注意 opencode 內建預設是 `"*": "allow"`（`src/agent/agent.ts`），使用者沒寫 catch-all 時 `find . -delete` → `allow`，所以這是設定建議，不是預設保證。

**Conflicting：「越具體的規則越優先」（C-3） vs 「最後一條規則贏」（S-6）**
- 驗證：`{"bash": {"rm *": "deny", "*": "allow"}}` 時，`rm -rf /` → `allow`。實作用 `findLast`，看的是順序不是具體程度。
- 決定：採用 S-6（與實作一致、可測）。C-3 的 need（「我寫的 deny 不該被默默蓋掉」）轉成 follow-up 需求：設定中有被後面規則完全覆蓋的 deny 時，要給警告。

**Kept（範例）：「`ls *` 同時符合 `ls` 和 `ls -la`，但不符合 `lsof`」**
- 驗證：`ls` → `deny`、`ls -la` → `deny`、`lsof` → `ask`（設定 `{"bash": {"ls *": "deny"}}`。注意：扁平寫法 `{"ls *": "deny"}` 會把 `ls *` 當成工具名稱，`ls` → `ask`）。
- 已經是具體的輸入/輸出，`Changed in P4?` 填 `No`。

### 常見軟體工程案例（跨專案通用）

| 類型 | 原始需求（典型說法） | 問題 | 改寫（保留 need） | 適合的 property |
|---|---|---|---|---|
| Infeasible | 「使用者的 request 永遠不會被延遲」（CMU P4 rate limiter 範例） | Rate limiter 的目的就是限制；超量時必須延遲或拒絕其一 | 超量的 request 延遲時間不超過目前 window 的剩餘時間，不會被拒絕，且使用者會看到要等多久 | Invariant：任意 request 序列，`delay <= windowRemaining` 且 `status !== 429` |
| Infeasible | 「系統 100% 不會掛」 | 硬體、網路、相依服務都可能失敗，無法保證 | 每月可用率 ≥ 99.9%；相依服務失敗時回傳明確錯誤，不回傳錯誤資料 | Invariant：注入失敗時，回應只會是「正確結果」或「明確錯誤」，不會是錯誤資料 |
| Conflicting | 使用者：「刪除帳號要刪掉我所有資料」；財務／法遵：「交易紀錄要保留 7 年」 | 同一筆交易資料，一方要求刪除，一方要求保留 | 刪除帳號時移除個人資料（姓名、email、地址）；交易紀錄匿名化後保留 | Invariant：刪除後任意查詢都找不到該使用者的 PII；交易總額不變（metamorphic） |
| Conflicting | 「購物車在不同裝置間即時同步」 vs 「離線也能加購物車」 | 離線時無法即時同步；兩邊同時修改會衝突 | 離線修改在連線後合併；同一商品數量取最後一次修改（last-write-wins），且不會遺失任何商品 | Model：合併結果與「依時間戳逐筆套用」的參考實作相同 |
| Uncheckable | 「頁面要很快」 | 「快」沒有門檻，無法判定 | 95% 的頁面在 2 秒內完成載入（p95 < 2s，在指定網路條件下） | 非 PBT：效能測試／監控；PBT 不適合 |
| Uncheckable | 「搜尋結果要相關」 | 「相關」因人而異 | 標題完全符合關鍵字的結果排在第一頁；加上無關的篩選條件不會讓已出現的結果消失 | Metamorphic：加條件後結果是原結果的子集 |

觀察：
- **Infeasible 通常是「永遠」「100%」「絕不」這類絕對用語**，加上機制本身有物理或邏輯限制。改寫方式是縮小承諾並把失敗模式變得可預期、可見。
- **Conflicting 通常來自不同角色**（使用者 vs 法遵、使用者 vs 維運）。這也是 P3 要訪 3 種人的原因。改寫方式是把資料或情境切開，讓兩邊都部分成立。
- **Uncheckable 通常是形容詞**（快、好用、相關、直覺）。改寫方式是要一個數字或一個具體輸入/輸出。有些（例如效能）改寫後適合用監控或 benchmark，而不是 property test。

### 順序建議

CMU 的步驟順序是 Review → Properties → Triage，但 triage 時發現需求有問題，要**回到這一步**改寫並補一列 Requirement changes。所以這張表會在第 5 步持續更新，不是寫一次就結束。

如果所有需求都保留，在 `## Requirement changes` 寫 1～2 句說明為什麼（例如：全部都已有具體輸入/輸出，且與實作一致）。

## 第 5 步：Run, triage, and fix

CMU 的要求：每個失敗的 property 都要有 **code fix、corrected property，或 recorded requirement change** 其中之一，重複到全部通過。若第一次就全部通過，這一步就算完成，但建議先做 mutation 檢查（故意改壞程式，確認 property 會失敗）。

### Triage 決策

```mermaid
flowchart TD
    F[Property 失敗<br/>讀 shrunk counterexample] --> Q1{用反例手動算：<br/>需求原文說的答案是什麼？}
    Q1 --> Q2{程式的輸出<br/>符合需求原文？}
    Q2 -->|不符合| CODE[Code bug<br/>修程式，property 不動]
    Q2 -->|符合| Q3{property 的 expect<br/>符合需求原文？}
    Q3 -->|不符合| TEST[Test bug<br/>修 property，程式不動]
    Q3 -->|符合，但需求本身<br/>做不到/衝突/因環境而異| REQ[Requirement problem<br/>回第 4 步改寫需求<br/>補 Requirement changes<br/>再更新 property]
```

關鍵：**拿反例直接對照需求原文**，不要對照程式或 property，兩者都可能是錯的那一方。

### 三種結果的實例（opencode 權限規則，皆實際跑過）

| 情境 | 改了什麼 | 反例 | 對照需求原文 | 判定 | 修正 |
|---|---|---|---|---|---|
| A | `src/permission/index.ts`：`findLast` → `find` | `[{bash, "rm *", allow}, {bash, "rm *", deny}]`, `"rm -rf /"` | R1：最後一條符合的規則決定 → 應為 `deny`；程式回 `allow` | **Code bug** | 改回 `findLast` |
| B | R6 的 model 寫成 `cmd.startsWith("ls")`（少了空白） | `"ls!"` | R6：只符合 `ls` 和 `ls ` 加參數 → `ls!` 應為 `ask`；程式回 `ask`（正確） | **Test bug** | model 改回 `cmd === "ls" \|\| cmd.startsWith("ls ")` |
| C | 新需求 R7「規則比對不分大小寫」，model 先 `toLowerCase()` | `"LS"` | R7 期望 `deny`；Linux 上程式回 `ask`。查 `wildcard.ts`：regex flag 在 `win32` 是 `"si"`（不分大小寫），其他平台是 `"s"`（分大小寫） | **Requirement problem**（行為因平台而異，需求未考慮） | 回第 4 步：改寫為「Linux/macOS 分大小寫，Windows 不分」，或決定統一行為並開 issue 改程式；記錄於 Requirement changes |

### 讀 counterexample 的技巧

- 反例已經 shrink 過，先**手動代入需求原文算一次答案**，通常一分鐘內就能判定。
- 反例看不懂時，用 `fc.assert(..., { verbose: 2 })` 看所有失敗過的輸入，或用 `{ seed, path }`（錯誤訊息裡有）重跑同一個反例。
- 把反例加成一個固定的 example test（`test("regression: ls!", ...)`），修好之後就不會再壞回去。

### 反例 10 分鐘內看不懂：改用科學方法（MIT 6.102 Reading 13）

| 步驟 | 做法 |
|---|---|
| Study the data | 讀 shrunk counterexample 和 stack trace。找出最後一行屬於自己程式碼的位置 |
| Hypothesize | 沿 data flow 縮小範圍；也可以拿一個會過、一個會失敗、只差一點點的輸入比較（delta debugging）。先懷疑自己的程式，再懷疑框架，最後才懷疑環境 |
| Experiment | 加 probe（log、assert）。Probe 不能有副作用，例如不能為了印出結果而多呼叫一次函式 |
| Record | 寫下每輪的 hypothesis → prediction → observation |
| Fix | 修 root cause，不要用 `try`/`catch` 把失敗蓋掉；commit 前確認 `git diff` 裡沒有殘留 probe，並補上 regression test |

## 第 6 步：Land through CI

CMU 的要求：PR 的 `test` check 必須通過，而且 **log 要顯示你的 property 有被執行**，不能只有既有測試。本機通過但 PR 上失敗的 property，要跟其他失敗一樣 triage。

### Push 前（本機）

```bash
cd <package>
bun typecheck                         # bun test 不做型別檢查
bun test <path>/<feature>.property.test.ts
```

### 確認 property 真的在 CI 上跑

| 專案類型 | 測試怎麼被找到 | 會靜默跳過的情況 | 檢查方法 |
|---|---|---|---|
| opencode（monorepo + turbo） | `test` workflow 跑 `bun turbo test`，只跑 `turbo.json` 有列 `<pkg>#test` 的 package | 你的 package 不在 `turbo.json` | 看 `turbo.json`；CI log 搜尋 `.property.test` |
| Template 專案 | `ci.yml` 跑 `bun test`；`bunfig.toml` 設 `[test] root = "./src"` | 測試檔放在 `src/` 以外（例如 `test/`） | 已驗證：`test/b.property.test.ts` 不會被執行，只有 `src/` 裡的被跑到；檔案放 `src/**/<feature>.property.test.ts` |

### CI 紅燈 triage（先比對 baseline）

```mermaid
flowchart TD
    R[PR 上某個 check 紅燈] --> M{main 最近一次<br/>同一個 workflow？}
    M -->|main 也紅| PRE[既有問題<br/>不是你造成的，記錄即可]
    M -->|main 是綠的| OURS[你的改動造成<br/>看 annotation / log]
    OURS --> T{哪一種？}
    T -->|typecheck| TY[型別錯誤<br/>本機 bun typecheck 重現]
    T -->|test 失敗| TR[照第 5 步 triage]
    T -->|timeout| TO[比較耗時；看 log 最後在跑哪個 package]
    T -->|PR 規則檢查| PR[補 PR 描述<br/>Closes #N、如何測試]
```

### 實例（opencode fork，PR 上的 6 個紅燈）

| Check | main 上 | 原因 | 判定 |
|---|---|---|---|
| `typecheck` | ✅ 綠 | `action: "deny"` 推論成 `string`；`rules.includes(result)` 參數型別過寬 | 自己造成 → 改 `as const`、`rules.some((r) => r === result)` |
| `pr-check` | — | PR 描述缺 `## Intent`、`## Risk` 或 `## 如何測試`（P2 的 `pr-check.yml`） | 自己造成 → 開 issue、補描述 |
| `e2e (smoke)` | ❌ 紅 | `Install Playwright browsers` 步驟失敗 | 既有問題，與改動無關 |
| `unit` | ✅ 綠（6 分 44 秒） | 兩次都在 10 分鐘 timeout 被中止 | 自己造成（**原因未確認**；推測是 `bun.lock` 變動讓 turbo cache 全部失效，所有 package 重跑。要看 log 最後一段才能確認） |

讀 CI 資訊的方法：PR 頁面的 check → **Details**。log 需要登入才能看；annotation（錯誤摘要）在 **Summary** 頁就有，通常已足夠判斷 typecheck 錯誤。

## 第 7 步：套用到自己的專案

```mermaid
flowchart LR
    A[選確定性功能<br/>P3 需求表] --> B[複製 templates/traceability-template.md<br/>review 需求]
    B --> C[裝 fast-check<br/>用 packageManager 指定的 bun]
    C --> D[複製 templates/property-test-template.ts<br/>放進 src/]
    D --> E[每條需求 1 個 property<br/>先 invariant，再 model/metamorphic]
    E --> F[mutation 檢查<br/>故意改壞程式]
    F --> G[typecheck + test → PR → 看 CI log]
```

新專案的最小組合：4 條需求、至少 2 種 property、每個都做過一次 mutation 檢查、CI log 裡看得到它們。

### 課程要求 vs 業界常見做法

| 項目 | CMU P4 | 業界常見 |
|---|---|---|
| 數量 | 至少 4 條需求、2 種 property | 只為「規則多、邊界多、出錯代價高」的函式寫（解析器、權限、金額、日期、序列化） |
| Traceability 檔 | 必交 | 通常寫在 PR 描述或測試註解裡；法規、安全相關專案才維護獨立表格 |
| 測試放哪 | 既有測試旁邊 | 同左；常見命名 `*.property.test.ts` 或和 example test 放同一檔 |
| 跑的次數 | 預設 100 | CI 用預設；夜間排程或本機調高 `numRuns` 找罕見 bug |
| LLM agent | — | 不對 model 輸出寫 property；只對 model 與真實系統之間的確定性 guardrail 寫（例：下單金額 ≤ PO 上限、已取消的訂單不能變成已確認） |
| 失敗反例 | triage 後修 | 同左，並把反例加成固定的 regression test |

## 檢查清單

- [ ] fast-check 只由一個人加進 devDependencies，其他人 pull 之後才開始寫
- [ ] 每個 property 上面都有註解：需求編號 + 需求原文 + `Kind:`
- [ ] 每個 property 檢查的是**所有**產生出來的輸入，不是單一例子
- [ ] 至少用了 2 種 property 種類
- [ ] 用 AI 寫的 property 有記下來，自己確認過是對的
- [ ] Generator 是三層混合：手挑邊界值 + 照結構組 + 完全隨機
- [ ] 邊界值有從 P3 訪談筆記和程式碼的特殊處理裡挑
- [ ] 用 `fc.statistics` 看過分布，每個重要分類至少 5%
- [ ] Generator 上面有註解說明為什麼這樣設計
- [ ] 每條 P3 需求都判斷過 keep / revise，`Changed in P4?` 都有填
- [ ] 每條改寫都有原文、新版本、原因（infeasible / conflicting / uncheckable）
- [ ] 改寫後的需求仍引用原本的訪談證據編號
- [ ] 改寫保留了 underlying need，沒有只是把需求刪弱
- [ ] Traceability 表的 Property (kind) 和 Test 欄都連到實際的測試
- [ ] 每個 property 都做過 mutation 檢查（故意改壞，確認會失敗）
- [ ] 每個失敗都有判定（code / test / requirement）和對應修正
- [ ] Requirement problem 都補了 Requirement changes 的一列，並更新 property
- [ ] 重要的反例加成固定的 regression test
- [ ] Push 前本機跑過 `bun typecheck` 和 `bun test`
- [ ] 測試檔放在 test runner 找得到的位置（Template 專案：`src/` 裡）
- [ ] CI log 搜尋得到 `.property.test`，而且每個 property 名稱都出現
- [ ] CI 紅燈都先和 `main` 比對過，分出「既有問題」和「自己造成」
- [ ] PR 描述有 `Closes #N` 和 `## 如何測試`

## 踩過的坑

- **只跑 `bun test` 沒跑 `bun typecheck`**（opencode 實際遇到）：`bun test` 不做型別檢查，本機 4 pass，CI 的 `typecheck` 卻失敗。兩個典型錯誤：(1) 物件字面值的 `action: "deny"` 被推論成 `string`，不符合 `"allow" | "ask" | "deny"` → 用 `"deny" as const`；(2) `rules.includes(result)` 的參數型別比陣列元素寬（`string` vs generator 產生的 literal union）→ 改用 `rules.some((r) => r === result)`。**Push 前在 package 目錄跑 `bun typecheck`。**
- **CI 一片紅就以為全是自己的錯**：先比對 `main` 最近一次的同一個 workflow。opencode fork 上 `e2e (smoke)` 在 `main` 本來就失敗（`Install Playwright browsers`），跟你的改動無關；`typecheck` 在 `main` 是綠的，在你的 branch 是紅的，才是你造成的。
- **`bun add` 時 patch 失敗**（opencode 實際遇到）：本機 bun 1.4.4，repo 的 `package.json` 指定 `"packageManager": "bun@1.3.14"`（CI 也用這個版本）。用 1.4.4 會出現 `failed applying patch file: hunk #10 does not apply to photon_rs.js`，安裝中止、檔案沒被修改。改用 repo 指定的版本就成功：`bunx bun@1.3.14 add -d fast-check`（已驗證：裝到 `fast-check@4.10.2`，只改 `package.json` 和 `bun.lock`）。**原則：安裝或更新依賴時，一律用 `packageManager` 指定的 bun 版本。**
- **以為 property 錯就是程式錯**：上面「有 deny 就一定 deny」是**測試**寫錯，程式沒錯（最後一條符合的規則贏；在 `evaluate` 函式層，都沒符合時回傳 `ask`。App 層有預設 `"*": "allow"`，結果會是 `allow`）。
- **Model 寫得跟原本的程式一樣複雜**：那它也可能有同樣的 bug。Model 要用笨方法：手寫對照表、暴力搜尋、倒著跑的 `for` 迴圈。
- **全部通過就以為沒 bug**：`fc.string()` 跑 1000 次都通過，其實是因為它從來沒產生過 `"rm"`。測試通過前，先用 `fc.statistics` 確認有打到重點。
- **改寫需求時把 need 一起丟掉**：把「不能刪重要檔案」直接改成「`rm *` 會被擋」是變弱，不是改寫。要說明原本的 need 由什麼機制保留（例如 catch-all 設為 `ask` 的建議設定），並確認那個機制在 App 層真的成立。
- **用規則字串擋危險操作**：pattern 只看指令字串，`find . -delete`、`python -c` 都能繞過 `rm *`。需求和文件都不要承諾字串比對做不到的事。
- **只用 `constantFrom`**：等於回到 `test.each`，只測你已經想到的情況。至少混一層 `fc.string()` 或照結構組的隨機輸入。

## 哪些自動化了，哪些沒有

| 項目 | 自動化？ | 檔案 | 原因 |
|---|---|---|---|
| 4 種 property 的測試骨架 | ✅ 範本 | `templates/property-test-template.ts` | 結構每次都一樣，只換函式和 generator |
| 跑幾百組輸入、縮小反例 | ✅ | fast-check | 這就是工具本身在做的事 |
| 三層混合 generator 的寫法 | ✅ 範本 | `templates/property-test-template.ts`（`cmd` generator） | 結構固定，只換邊界值和片段 |
| 檢查 generator 分布 | ✅ 半自動 | `fc.statistics` | 分類函式要自己寫，但一行就好 |
| Traceability 表格結構（兩張表、欄位） | ✅ 範本 | `templates/traceability-template.md` | 欄位固定，依 CMU 格式 |
| 需求修改紀錄的必填欄位（原文、新版、原因、證據、保留的 need） | ✅ 表單 | `.github/ISSUE_TEMPLATE/requirement-change.yml` | 必填欄位強制寫出原因和保留的 need，漏了不能送出 |
| 每條需求標記 property 種類 | ✅ 表單欄位 | `.github/ISSUE_TEMPLATE/requirement.yml`（`Property 種類` 下拉選單） | 開需求時就決定測法；不確定可以選「待定」 |
| 判斷需求 infeasible / conflicting / uncheckable | ❌ | — | 要讀程式碼、驗證行為、權衡受訪者意見 |
| 檢查每條需求都有對應測試 | ❌ | — | 需求通常 5～8 條，人工對表比寫解析腳本快 |
| 挑哪種 property、挑邊界值 | ❌ | — | 要理解需求和訪談內容，是思考的部分 |
| Push 前跑 typecheck + test | ✅ CI | Template `ci.yml`（`bun run typecheck`、`bun test`） | CI 一定會跑；本機先跑只是省時間 |
| PR 描述格式 | ✅ CI | `.github/workflows/pr-check.yml` | P2 已建立 |
| 確認 property 真的在 CI 上被執行 | ❌ | — | 要看 log；可用 `bun test` 的 reporter 輸出檢查，但規則因專案而異，人工搜尋一次就好 |
| CI 紅燈和 `main` 比對 | ❌ | — | 判斷題，需要看 annotation 和歷史紀錄 |
| Mutation 檢查 | ❌ | — | 目前手動改壞一次；自動化工具（mutation testing）是 P5 的主題 |

## 延伸閱讀

- MIT 6.102 Sp26 Reading 2: Testing（partition、boundary、black/glass box、property-based testing）：https://web.mit.edu/6.102/www/sp26/classes/02-testing/
- MIT 6.102 Sp26 Reading 7: Abstraction Functions & Rep Invariants（RI、`checkRep`）：https://web.mit.edu/6.102/www/sp26/classes/07-abstraction-functions-rep-invariants/
- MIT 6.102 Sp26 Reading 13: (Avoiding) Debugging（reproduce、minimize、scientific method、delta debugging）：https://web.mit.edu/6.102/www/sp26/classes/13-debugging/
