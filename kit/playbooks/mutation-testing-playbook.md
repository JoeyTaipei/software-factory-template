# Mutation testing 手冊（可重複使用）

> 🤖 **Claude Code 版**：`.claude/skills/mutation-testing/SKILL.md`（給 Claude Code 照著做的精簡指令；這份是給人讀的完整說明）。

整理自 CMU 17-313 P5「Break and Fix」（Mutation Testing & Red Team），改成一個人也能用的版本。接在 P4 `kit/playbooks/property-testing-playbook.md` 後面：P4 把需求寫成 property 並放進 CI，P5 檢查這些 property **在程式寫錯時會不會真的失敗**。

```
P4 property（CI 綠燈）→ 故意埋 bug（mutant）→ 跑測試 → killed / survived → 強化 property → 再跑
```

## 一句話版本

**在程式裡故意放一個小 bug，看測試會不會失敗；測試沒抓到，就代表測試有洞。**

比喻：測試是煙霧偵測器。
| 做法 | 比喻 |
|---|---|
| 測試全綠 | 偵測器沒響。可能真的沒火，也可能偵測器根本沒裝電池 |
| Mutation testing | 拿一根點著的火柴靠近偵測器，看它會不會響 |
| Killed mutant | 偵測器響了 ✅ |
| Survived mutant | 火柴點著了，偵測器沒反應 ❌ → 要修的是偵測器（測試），不是房子（程式） |

## 整體流程

```mermaid
flowchart LR
    A[1. Mutation testing 是什麼] --> B[2. 手寫 mutant + 預測]
    B --> C[3. Stryker 自動產生 mutant]
    C --> D[4. 比較 + 強化 property]
    D --> E[5. AI 寫的測試失敗案例]
    E --> F[6. Land through CI]
    D -. 還有 survivor .-> D
```

## ⚡ 快速版

1. **前置**（1 分鐘）：`node --version` 要有 `v22.x`（Stryker 不能用 bun runtime 跑）。
2. **讀程式和測試**（10 分鐘）：列出被測函式做的每件事；對每個 property 問「generator 從來不產生什麼？」「`expect` 沒檢查什麼？」。
3. **手寫 3～5 個 mutant**（每個 5 分鐘）：每個對準一條 R#，先寫預測，再 `git diff > mutants/<name>/H<n>.patch`、`git checkout`、`git apply`、跑測試、`git apply -R`。
4. **Stryker**（10 分鐘）：`bunx bun@<pinned> add -d @stryker-mutator/core`；固定 fast-check seed；從 `stryker.config.json` 範本複製，`command` 只跑 property 檔、`mutate` 只放需求涵蓋的行；`bunx stryker run <config>`。
5. **比較**（5 分鐘）：哪些手寫 mutant Stryker 沒產生、哪些 Stryker survivor 你想不到。
6. **補洞**（每個 survivor 10 分鐘）：判斷是 generator 碰不到、assertion 太弱，還是需求沒涵蓋；只改 property，不加 example test；重放 patch 證明 killed。
7. **AI 測試檢查**（15 分鐘）：請新的 AI 對話針對一條需求寫 property，先在原始程式上跑，再跑全部 mutant。
8. **Push 前**：`bun test <property 檔>` 和 `bun typecheck` 都要過；`git status` 確認沒有 Stryker 留下的變更；檔案逐一 `git add`。

## 第 1 步：Mutation testing 是什麼

### 名詞

| 名詞 | 意思 |
|---|---|
| Mutant | 原始程式的一份副本，只改了**一個**小地方（例如 `>=` 改成 `>`） |
| Mutation operator | 產生 mutant 的規則，例如：比較運算子換掉、條件取反、刪掉一行、`findLast` 換成 `find` |
| Killed | 至少一個測試在這個 mutant 上失敗 → 測試抓得到這種 bug |
| Survived | 所有測試在這個 mutant 上都通過 → 測試有洞 |
| Mutation score | killed ÷ 全部 mutant。越高代表測試越能抓 bug |
| Equivalent mutant | 改了程式但外部行為完全沒變（例如改的是不會被執行到的分支），任何測試都殺不死，要另外寫理由排除 |

覆蓋率（coverage）只回答「這行有沒有被執行到」；mutation score 回答「這行寫錯時，測試會不會發現」。一行程式可以 100% 被執行，但測試完全沒檢查它的結果。

### 背景：測試是 dynamic analysis（CMU lecture 20「Shifting Left with Static Analysis」）

| | Static analysis（`bun typecheck`、ESLint、Qlty） | Dynamic analysis（`bun test`、coverage） |
|---|---|---|
| 需要什麼 | 只要原始碼 | 能 build，**加上測試輸入** |
| 看什麼 | 推論所有可能的輸入與路徑 | 只看實際跑過的那幾次執行 |
| 回報的問題 | 可能有 false positive（誤報） | 一定是真的（有 witness input） |
| 弱點 | 只能抓有規則的問題（型別、pattern） | **只能抓到輸入有碰到的問題 → false negative（漏報）** |

Mutation testing 量的就是 dynamic analysis 的漏報：故意放進 bug，看測試輸入有沒有碰到它。兩者互補，CI 裡兩種都要跑（P4 的教訓：`bun test` 綠燈、`bun typecheck` 紅燈）。

### 常見軟體工程案例：邊界值（現況，已驗證，函式層）

```ts
// 原始程式
const isAdult = (age: number) => age >= 18
// Mutant：>= 改成 >
const isAdult = (age: number) => age > 18
```

| 測試 | 原始程式 | Mutant | 結果 |
|---|---|---|---|
| `isAdult(30) === true`、`isAdult(10) === false` | pass | pass | **Survived**：沒測到邊界 |
| `isAdult(18) === true`、`isAdult(17) === false` | pass | **fail** | **Killed** |

兩組測試的 line coverage 都是 100%，但只有第二組抓得到 off-by-one。

### 實例：opencode 權限規則（現況，已驗證 2026-11-17，函式層）

`packages/opencode/src/permission/index.ts` 第 32 行，`evaluate` 用 `findLast` 找「最後一條符合的規則」。Mutant：`findLast` → `find`。

```bash
# 💻 在 packages/opencode 執行
sed -i '32s/\.findLast(/.find(/' src/permission/index.ts
bun test test/permission/permission.property.test.ts
git checkout -- src/permission/index.ts   # 還原
```

輸出：

```
(fail) R1: the last matching rule decides
 3 pass
 1 fail
```

| Property | Kind | 結果 | 原因 |
|---|---|---|---|
| R1 | Model | **Killed** | 跟「從後往前找」的簡單模型比對，第一條和最後一條不同就會失敗 |
| R2 | Invariant | Survived | 規則清單永遠是空的 `[]`，沒有順序可言 |
| R5 | Invariant | Survived | 只檢查「回傳的是清單裡的**某一條**規則」，`find` 回傳的也是清單裡的規則（weak oracle） |
| R6 | Model | Survived | 規則清單永遠只有一條 `ls *`，第一條就是最後一條 |

結論：mutation score 1/1 看起來很好，但 4 個 property 只有 1 個能抓到「規則順序」這類 bug。R1 被刪掉或改壞，順序 bug 就會無聲無息通過 CI。

## 第 2 步：手寫 mutant + 預測

先手寫，再用工具（第 3 步）。工具只會做機械式的替換（`>=` → `>`），人才會根據**需求**想出「開發者真的可能犯的錯」。

### 規則

1. 約 5 個 mutant，每個都對準 traceability 表裡的**一條需求**（R#）。
2. 要**看起來合理**：放進 PR，reviewer 可能不會發現。`return null` 這種一眼就看出來的不算。
3. **跑之前先寫預測**：哪個 property 會 kill 它、為什麼。預測錯的地方，就是你對測試的誤解。
4. 每個 mutant 存成一個 patch 檔，之後隨時可以重放。

### 常見的合理 mutant（一般軟體工程）

| 類型 | 例子 |
|---|---|
| Off-by-one（邊界差一） | `if (now - windowStart >= limit)` → `>` |
| 漏一個欄位 | undo 還原所有欄位，只漏了 `updatedAt` |
| 吞掉錯誤 | `catch (e) { throw e }` → `catch (e) { return [] }` |
| 迴圈提早停 | `for (i < rules.length)` → `for (i < rules.length - 1)` |
| 只處理第一個來源 | `[...defaults, ...user].find(...)` → `user.find(...)` |
| 方向反了 | `find` ↔ `findLast`、`sort` 升冪 ↔ 降冪 |
| Code clone（只改了其中一份） | 同一段邏輯有兩份副本，修 bug 只修了一份（opencode 的兩份 `wildcard.ts`） |
| Aliasing／邊迭代邊修改 | 回傳內部陣列讓呼叫端改到；`for (x of set) set.delete(x)` |
| Async：狀態宣告移到 `await` 之後 | `po.status = "booked"` 從 `await carrier()` 前面移到後面（見第 4 步 race 實例） |
| Async：`await` 後少了重新檢查 | 等待後直接用等待前檢查過的條件 |

（分類來源：MIT 6.102 Reading 2 的 boundary、Reading 13 的 rogue's gallery of bugs、Reading 16 的 race condition。）

### 製作與重放 patch

```bash
# 💻 repo 根目錄。1) 在編輯器裡改 source（只改一個地方）
mkdir -p mutants/<name>
git diff -- packages/opencode/src/permission/index.ts > mutants/<name>/H1.patch   # 2) 存成 patch
git checkout -- packages/opencode/src/permission/index.ts                       # 3) 還原

# 之後要重放：
git apply mutants/<name>/H1.patch
(cd packages/opencode && bun test test/permission/permission.property.test.ts)
git apply -R mutants/<name>/H1.patch                                            # 還原
```

### 實例：opencode 權限規則（現況，已驗證 2026-11-17，函式層）

> ⚠️ 先確認被測函式**真的 import 哪個檔案**。opencode 有兩份 `wildcard.ts`：`evaluate` 用的是 `packages/core/src/util/wildcard.ts`；`packages/opencode/src/util/wildcard.ts` 是另一份（給 `session/llm.ts` 用）。改錯那一份，H2、H3 會假性 survive。

traceability 檔加一節 `## H1nd-written mutants`：

| ID | Requirement targeted | Change | Predicted killer | Actual result |
|---|---|---|---|---|
| H1 | R1 | `rulesets.flat()` → `(rulesets[0] ?? [])`：只看第一組規則 | R1 | **Survived**（4 個 property 全過） |
| H2 | R6 | `core/src/util/wildcard.ts`：`"( .*)?"` → `"(.*)?"`（少了空格） | R6（手挑的 `"lsof"` 會變成符合） | Killed by R6 |
| H3 | R6 | 同檔：拿掉 `" *"` 結尾變成選填的處理（`if (false && escaped.endsWith(" .*"))`） | R6（手挑的 `"ls"` 不再符合 `ls *`） | Killed by R6 |
| H4 | R5 | `evaluate` 沒有規則符合時，回傳 `pattern`（使用者的指令）而不是 `"*"` | R5（R2 只檢查 `action`，抓不到） | Killed by R5 |
| H5 | R1 | `evaluate` 不再比對 `rule.permission`，只比對 pattern | R1（generator 會產生 `edit` 規則） | Killed by R1 |

H1 的 patch：

```diff
 export function evaluate(permission: string, pattern: string, ...rulesets: PermissionV1.Ruleset[]): PermissionV1.Rule {
   return (
-    rulesets
-      .flat()
+    (rulesets[0] ?? [])
       .findLast((rule) => Wildcard.match(permission, rule.permission) && Wildcard.match(pattern, rule.pattern)) ?? {
```

**為什麼 H1 是真的 bug**：App 呼叫的是 `evaluate(request.permission, pattern, ruleset, approved)`（`src/permission/index.ts:73`），第二組是使用者在對話中按過「always allow」的規則。H1 會讓這些核准全部失效。

**為什麼 survive**：所有 property 都只傳**一組** ruleset（`evaluate("bash", cmd, rules)`），generator 從來沒產生過多組規則的情況。預測錯在：以為 R1 測的是「設定裡的規則」，其實它只測了「一個陣列裡的規則」。

主 traceability 表加一欄 `Mutants it kills`：R1 → H5（H1 要等第 4 步加強後）；R5 → H4；R6 → H2, H3；R2 → —。

## 第 3 步：Stryker 自動產生 mutant

[Stryker](https://stryker-mutator.io/) 依 mutation operator 自動產生 mutant，每個 mutant 各跑一次測試，最後輸出 mutation score。

### 前置：Node.js

Stryker 必須用 Node.js 跑（見「踩過的坑」）。WSL：`sudo apt install -y nodejs`，`node --version` 應為 `v22.x`。

### 安裝（多人專案只讓一個人裝，用小 PR 合進去）

```bash
# 💻 packages/opencode
bunx bun@1.3.14 add -d @stryker-mutator/core
```

### 固定 fast-check seed

Property 每次跑的輸入都不同，同一個 mutant 可能這次 killed、下次 survived。跑 Stryker 前把 seed 固定，並把 seed 記在 traceability 的 Stryker 一節。

```ts
// 📄 test/permission/permission.property.test.ts，import 下面
fc.configureGlobal({ seed: 42 })
```

### 設定檔 `stryker.<name>.config.json`（放在 package 根目錄）

```json
{
  "testRunner": "command",
  "commandRunner": { "command": "bun test test/permission/permission.property.test.ts" },
  "mutate": ["src/permission/index.ts:28-38"],
  "coverageAnalysis": "off",
  "reporters": ["html", "clear-text", "progress"]
}
```

兩個範圍限制（CMU 要求，也是業界做法）：
- `commandRunner.command` **只跑 property 測試檔**。跑整個 `test/` 的話，opencode 原本的測試也會 kill mutant，分數就不再代表你的 property，而且慢很多。
- `mutate` **只改需求涵蓋的程式**，可以用 `檔案:起始行-結束行`。

`.gitignore`（package 裡）加上 `reports/` 和 `.stryker-tmp/`。

### 執行

```bash
# 💻 packages/opencode
bunx stryker run stryker.<name>.config.json
```

報告：`reports/mutation/mutation.html`（🌐 用瀏覽器開，可以看每個 mutant 改了什麼）。

### 實例：opencode `evaluate`（現況，已驗證 2026-11-17，Node 22.22.1 + Stryker 9）

輸出（節錄）：

```
Instrumented 1 source file(s) with 9 mutant(s)
Initial test run succeeded. Ran 1 tests in 2 seconds
----------|------------------|----------|-----------|------------|
File      |  total | covered | # killed | # survived |
index.ts  | 100.00 |  100.00 |        9 |          0 |
Done in 5 seconds.
```

Stryker 產生的 9 個 mutant：

| Mutator | 改法 |
|---|---|
| LogicalOperator | `findLast(...) ?? {ask}` → `findLast(...) && {ask}` |
| LogicalOperator | 比對條件 `&&` → `\|\|` |
| BlockStatement | 整個函式 body → `{}` |
| ArrowFunction | `findLast` 的 callback → `() => undefined` |
| ConditionalExpression | 比對條件 → `true`／`false`（2 個） |
| StringLiteral | `"ask"` → `""`、`"*"` → `""`（2 個） |
| ObjectLiteral | fallback `{ action: "ask", ... }` → `{}` |

**Mutation score 100%，但手寫的 H1（`rulesets.flat()` → `rulesets[0]`）survived。** Stryker 的 operator 是語法層的機械替換，不會產生「少合併一個來源」這種需要懂需求的錯。分數 100% 只代表「Stryker 想得到的錯都抓得到」。

### `mutate` 不能跨 package（現況，已驗證）

`evaluate` 用的 `wildcard.ts` 在 `packages/core`，不在 `packages/opencode` 的 sandbox 裡。試過的做法：
- 從 repo 根目錄跑、sandbox 模式：Stryker 會把整個 repo（含 `.claude/worktrees/`）複製進 `.stryker-tmp`，遇到目錄時崩潰（`EISDIR`）。
- 從 repo 根目錄跑、`"inPlace": true`：能跑（`wildcard.ts` 24 個 mutant，16 killed、8 survived），**但跑完還原時把 repo 裡 30 個檔案的執行權限（`100755` → `100644`）和 2 個 symlink 改壞了**，要用 `git checkout -- <file>` 一個一個還原。**不要這樣做。**

建議：Stryker 只跑 package 內的檔案；跨 package 的依賴用手寫 mutant 補。

參考（inPlace 那次的 `wildcard.ts` survivors，第 4 步會用到）：`replaceAll("\\", "/")` 的 `"/"` → `""`（第 4、6 行）、跳脫特殊字元的 `"\\$&"` → `""`（第 7 行）、`?` → `"."` 的 `"."` → `""`（第 9 行）、`process.platform === "win32" ? "si" : "s"` 的 4 個變形（第 13 行）。

## 第 4 步：比較 + 強化 property

### 比較（手寫 vs Stryker）

在 traceability 加一節 `## Stryker comparison`，記錄 seed、mutation score，並回答：
1. 哪些手寫 mutant Stryker 從來沒產生？為什麼？
2. 哪些 Stryker survivor 是你自己想不到的？真實開發者會寫出這種錯嗎？
3. 兩種方法各自抓到什麼、對方抓不到的？

| | 手寫 | Stryker |
|---|---|---|
| 來源 | 需求（R#）+ 對程式的理解 | 語法層 mutation operator |
| 擅長 | 「少合併一個來源」「漏一個欄位」這種語意錯誤 | 大量小改動：常數、運算子、刪除區塊 |
| 弱點 | 數量少，容易漏掉常數和邊界 | 看不懂需求，分數 100% 也可能有洞 |

### 強化規則

- **只用 property 補洞，不要用 example-based test**（CMU 要求）。一個 `expect(evaluate(..., a, b)).toBe("allow")` 只能殺掉這一個 mutant；改 generator 能讓整類 bug 都被抓到。
- Survivor 的原因通常是三種之一，修法也不同：

| 原因 | 判斷方式 | 修法 |
|---|---|---|
| Generator 碰不到 | 想得出會讓 mutant 露餡的輸入，但 generator 永遠不會產生 | 擴大 generator（例如多組 ruleset、`mcp_*` 這類名稱） |
| Assertion 太弱 | generator 有碰到，但 `expect` 沒檢查那個欄位 | 加強 assertion，或改用 model 比對整個結果 |
| 需求沒涵蓋 | 改變的行為，任何一條 R# 都沒提到 | 回 P3／P4 補需求，再寫 property |

- **把缺的 subdomain 寫出來**（MIT 6.102 Reading 2）：survivor 代表某個 partition 的某個 subdomain 沒被測到。寫出那個 partition（black-box 來自 spec；glass-box 來自實作的分支點，例如 ruleset 數量 0／1／≥2），加成 generator 的一層，並寫進 property 上方的 `Testing strategy` 註解。
- **加強後的測試仍要 correct**：correct 的測試要接受**所有**合法實作。如果要 assert spec 沒承諾的行為才能殺掉 mutant，就把它歸類為 equivalent，或先改 spec。
- **親眼看到轉換才算 killed**（Reading 13「If you didn't fix it, it isn't really fixed」）：套 patch → fail、還原 → pass。
- **Equivalent mutant**：外部行為完全沒變，任何測試都殺不死。每個都要寫 2～3 句理由，最後的分數要同時報「Stryker 原始分數」和「排除 equivalent 後的分數」。

### 實例：H1 → 加強 R1 的 generator（現況，已驗證 2026-11-17，函式層）

原因：generator 碰不到（所有 property 都只傳一組 ruleset）。

```ts
// 📄 test/permission/permission.property.test.ts
// Generator: 0–3 rulesets, because the app calls evaluate(..., config, approved).
// A single ruleset let mutant H1 (`rulesets[0]` only) survive.
test("R1: the last matching rule decides", () => {
  fc.assert(
    fc.property(fc.array(fc.array(rule), { maxLength: 3 }), command, (rulesets, cmd) => {
      const expected = rulesets.flat().findLast((r) => r.permission !== "edit" && matches[r.pattern].includes(cmd))
      expect(Permission.evaluate("bash", cmd, ...rulesets).action).toBe(expected?.action ?? "ask")
    }),
  )
})
```

改了三個地方：`fc.array(rule)` → `fc.array(fc.array(rule), { maxLength: 3 })`（產生 0～3 組）、model 先 `.flat()`、呼叫時用 `...rulesets` 展開。

| 檢查 | 結果 |
|---|---|
| 原始程式 | 4 pass |
| 套用 H1 | **R1 fail → killed**。Counterexample：`[[{bash, "*", allow}], [{bash, "git *", ask}]]`、`"git push"`（第二組的 `ask` 應該贏，H1 只看第一組所以回 `allow`） |
| `bun typecheck` | 通過 |
| Stryker（seed 42） | 仍是 9/9 killed |

Counterexample 正好是真實情境：設定檔說 `*` allow，第二組規則對 `git *` 說 ask。

### Async／共享狀態：race mutant（現況，已驗證 2026-11-17，函式層，業界常見）

情境：B2B 下單系統，同一張 PO 被兩個 worker（或使用者連點兩次）同時處理，結果向 carrier 重複下單。正確做法是在 `await` **之前**先把狀態改掉（mutual exclusion：兩個 `await` 之間的程式不會被其他 async 程式插隊）。

```ts
async function bookPO(pos: Map<string, PO>, bookings: string[], id: string, carrier: () => Promise<unknown>) {
  const po = pos.get(id)!
  if (po.status !== "pending") return "skipped"
  po.status = "booked"     // claim before the await
  await carrier()          // other async calls can run here
  bookings.push(id)
  return "booked"
}
```

Mutant：把 `po.status = "booked"` 移到 `await carrier()` 之後。

```ts
// Sequential example test
await bookPO(pos, bookings, "PO-1", async () => {})
await bookPO(pos, bookings, "PO-1", async () => {})
expect(bookings).toEqual(["PO-1"])

// Concurrent property: fast-check controls the interleaving
await fc.assert(
  fc.asyncProperty(fc.scheduler(), fc.integer({ min: 2, max: 4 }), async (s, n) => {
    // Fresh state per run; shared state would leak between runs.
    const pos = new Map([["PO-1", { id: "PO-1", status: "pending" as const }]])
    const bookings: string[] = []
    const calls = Array.from({ length: n }, () => bookPO(pos, bookings, "PO-1", () => s.schedule(Promise.resolve())))
    await s.waitAll()
    await Promise.all(calls)
    expect(bookings).toEqual(["PO-1"])   // safety: booked at most once
  }),
  { seed: 42 },
)
```

| 測試 | 原始程式 | Mutant |
|---|---|---|
| Sequential | pass | pass → **survived** |
| `fc.scheduler()` property | pass | **fail → killed** |

重點：
- Race 是 heisenbug：一次一次依序跑永遠不會重疊，加 `console.log` 也可能讓它「消失」（只是被遮住）。要用 `fc.scheduler()` 讓 fast-check 控制每個 `await` 的恢復順序。
- App 層的正式修法通常不是程式內的 flag，而是資料庫：transaction、`UPDATE ... WHERE status = 'pending'` 檢查影響列數、或 `po_number` 的 unique constraint／idempotency key。單元層用 `fc.scheduler()` 驗證演算法，整合層用兩個並行請求打 API 驗證資料庫約束。

## 第 5 步：AI 寫的測試失敗案例

找**一個** AI agent 寫的（或建議的）property，證明它讓某個 mutant survived。如果自己的 property 都不是 AI 寫的，就請 AI 針對一條需求寫一個，再拿手上的 mutant 去跑。

### AI 寫的 property 常見的三種弱點

| 弱點 | 樣子 | 例子 |
|---|---|---|
| Weak oracle（檢查太弱） | 只檢查型別、範圍、「有回傳東西」 | `expect(["allow","deny","ask"]).toContain(result.action)` |
| Always-passing（重述實作） | 期望值用跟程式**一樣的邏輯**算出來，程式錯，期望值也跟著錯 | model 裡也呼叫 `Wildcard.match` → wildcard 的 bug 永遠抓不到 |
| Generator 碰不到 bug | 輸入範圍太窄、太隨機，或剛好避開邊界 | 只傳一組 ruleset（H1） |

### 流程

1. 給 AI 一條需求 + 函式簽章，請它寫 property（不要給它你的測試，避免照抄）。
2. 把結果放進暫時的測試檔，先在原始程式上跑，確認通過。
3. 逐一套用 `mutants/<name>/*.patch`，記錄哪些 survived。
4. 對每個 survivor，判斷是上面三種弱點的哪一種。
5. 寫出加強版，證明它能 kill 那個 mutant。
6. 在 traceability 加 `## Agent failure case`：prompt 和回應的節錄、survived 的 mutant、為什麼太弱、加強版和證據。

### 實例：AI 寫的 R1 property（現況，已驗證 2026-11-17，函式層）

Prompt：只給 R1 的文字、`Permission.evaluate` 的簽章、`Rule` 型別、`*` 萬用字元和「沒有符合就回 `ask`」。AI 回應（節錄）：

```ts
const rule = fc.record({
  permission: fc.constantFrom("bash", ""),
  pattern: fc.constantFrom("", "rm *", "rm -rf /"),
  action: fc.constantFrom("allow" as const, "deny" as const, "ask" as const),
})
fc.property(fc.array(rule, { minLength: 2 }), fc.nat(), (rules, index) => {
  const split = index % (rules.length + 1)
  const last = rules[rules.length - 1]
  expect(Permission.evaluate("bash", "rm -rf /", rules.slice(0, split), rules.slice(split), [
    { permission: "read", pattern: "*", action: "deny" },
  ])).toEqual(last)
})
```

| 階段 | 結果 | 診斷 |
|---|---|---|
| 原樣，原始程式 | **fail**。Counterexample：`[{bash, "", allow}, {bash, "", allow}]`、split 0 | **Test bug**：pattern `""` 不符合 `rm -rf /`，程式正確地回 `ask`；AI 假設「最後一條規則一定符合」 |
| 最小修正：只產生一定符合的規則（`permission` ∈ `bash`／`*`，`pattern` ∈ `*`／`rm *`／`rm -rf /`） | 原始程式 pass；**H2（`"( .*)?"` → `"(.*)?"`）survived**；fallback 改壞也 survived | **Generator 碰不到 bug**：指令永遠是 `rm -rf /`，碰不到 `rmdir x` 這種差一點的輸入；規則永遠符合，碰不到 fallback |
| 加強：指令從 `rm -rf /`、`rm`、`rmdir x`、`ls` 抽；期望值用手寫對照表 `rules.findLast((r) => matches[r.pattern].includes(cmd)) ?? askRule` | 原始程式 pass；H1、H2 和其他 4 個 mutant 全部 **killed** | — |

值得注意：AI 自己想到了「規則分散在多組 ruleset」（`rules.slice(0, split), rules.slice(split)`），這正是我們自己的 R1 漏掉的（H1）。**AI 寫的測試不是全錯，是要驗證。**

測試失敗時先除錯再修（MIT 6.102 Reading 13）：
- **Check the plug**：測試本身對嗎？跑的程式是你改的那個檔案嗎？（AI 測試在正確程式上失敗；改錯 `wildcard.ts` 副本造成假 survived，都是這一類。）
- **Delta debugging**：shrunk counterexample 和一個會通過的相鄰輸入是一組對照（`pattern: ""` fail、`pattern: "*"` pass），差異就是線索。跨 commit 突然失敗時用 `git bisect`。
- **Audit trail**：在 traceability 記 hypothesis／prediction／observation，跟手寫 mutant 的「先寫預測」是同一件事。

審 AI 測試的一條規則：**信任之前，先在原始程式上跑一次，再至少套一個 mutant 跑一次。**

## 第 6 步：Land through CI

要進 PR 的檔案（逐一 `git add`，不要 `git add .`）：

| 檔案 | 用途 |
|---|---|
| `packages/opencode/package.json`、`bun.lock` | Stryker devDependency（多人專案：一個人用小 PR 先合） |
| `packages/opencode/stryker.<name>.config.json` | Stryker 設定 |
| `packages/opencode/.gitignore` | `reports`、`.stryker-tmp` |
| `packages/opencode/test/.../*.property.test.ts` | seed、加強過的 property、AI 測試加強版 |
| `mutants/<name>/H*.patch` | 手寫 mutant，可重放 |
| `traceability/<name>.md` | Hand-written mutants、Mutants it kills 欄、Stryker comparison、Agent failure case |

CMU 另外要求 commit Stryker HTML 報告（`mutants/<name>/mutation.html`）；只為評分存在，自己的專案可略。

Push 前（在 package 目錄）：

```bash
bun test test/permission/
bun typecheck
git status --short   # 確認沒有 Stryker 改到的檔案
```

> ⚠️ `bun typecheck`（tsgo）在 WSL 記憶體不足時會被 `SIGKILL`，看起來像失敗。錯誤訊息裡有 `signal: 'SIGKILL'`、沒有 `error TS` 就是記憶體問題，不是程式錯。改用單執行緒：`<tsgo 路徑> --noEmit --singleThreaded`（現況，已驗證：exit 0）。

CI：Template 的 `.github/workflows/mutation.yml` 在 PR 改到 `src/**` 時跑 Stryker，分數低於 `thresholds.break` 就紅燈。opencode fork 沒有加這個 workflow（monorepo、而且只是練習），本機跑即可。

## 第 7 步：套用到自己的專案

開始前先回答：**哪個專案、哪個功能？** 最適合的是 P4 已經有 property 的功能。

1. 複製 `stryker.config.json`，改 `commandRunner.command`（只跑 property 檔）和 `mutate`（只放需求涵蓋的行）。
2. 在 property 測試檔固定 seed。
3. 從 `templates/traceability-template.md` 複製 Hand-written mutants、Stryker comparison、Agent failure case 三節。
4. 照「⚡ 快速版」走一次。

### 常見軟體工程案例：Template 自己的 `src/server.ts`（現況，已驗證 2026-11-17）

`stryker.config.json` 第一次 `mutate: ["src/server.ts"]`：

```
[Survived] StringLiteral  src/server.ts:5
-     return new Response("Not Found", { status: 404 })
+     return new Response("", { status: 404 })
[Survived] ConditionalExpression  src/server.ts:9
-   if (import.meta.main) {
+   if (true) {
...（共 7 個 survived）
All files | 53.33 | ... | 8 killed | 7 survived
ERROR Final mutation score 53.33 under breaking threshold 60, setting exit code to 1
```

| Survivor | 原因 | 處理 |
|---|---|---|
| `"Not Found"` → `""` | **Weak oracle**：測試只檢查 `status` 是 404，沒檢查 body | 要不要補，看需求有沒有要求錯誤訊息；有就加 `expect(await res.text()).toBe("Not Found")` |
| `import.meta.main` 區塊的 6 個 | 啟動伺服器的程式，單元測試本來就不會跑到 | 不在需求範圍 → 把 `mutate` 縮成 `src/server.ts:1-6` |

縮小範圍後：`88.89 %`（8 killed、1 survived），exit 0。

### 課程要求 vs 業界常見做法

| 項目 | CMU P5 | 業界常見 |
|---|---|---|
| 手寫 mutant | 5 個，存 patch，先寫預測 | 很少正式做；code review 時「如果這行寫錯，哪個測試會失敗？」是同一個想法 |
| Stryker | 每人一份設定、只跑 property 檔 | 對核心模組定期跑（nightly 或改到該模組的 PR），用 `thresholds.break` 防止分數下降 |
| 分數目標 | 報告原始分數和排除 equivalent 的分數 | 不追 100 %；看 survivor 清單，挑有意義的補 |
| 補洞方式 | 只能改 property，不能加 example test | 兩者都用；regression bug 常直接加 example test |
| AI 測試 | 找一個 AI property 的失敗案例 | 越來越常見：AI 寫測試、人用 mutation 驗證 |
| 報告 | commit HTML 報告、Gradescope、permalink | 只在 CI artifact 或本機看 |

## 檢查清單

- [ ] `node --version` 是 v22.x
- [ ] 讀過被測函式和每個 property：列出「generator 不產生什麼」「`expect` 不檢查什麼」
- [ ] 確認被測函式真正 import 的檔案（不要改到副本）
- [ ] 3～5 個手寫 mutant，每個對準一條 R#，**跑之前**寫好預測
- [ ] 每個 mutant 存成 `mutants/<name>/H<n>.patch`，重放過一次
- [ ] Stryker 裝在功能所在的 package，不是 repo 根目錄
- [ ] fast-check seed 已固定並記在 traceability
- [ ] Stryker 設定只跑 property 檔、只 mutate 需求涵蓋的行；沒有 `inPlace`
- [ ] 比較了手寫 vs Stryker（三個問題）
- [ ] 每個 survivor：判斷原因 → 改 property → 重放 patch 證明 killed（或寫 equivalent 理由）
- [ ] 一個 AI 寫的 property：先在原始程式上跑，再跑全部 mutant，記錄失敗案例
- [ ] traceability：Hand-written mutants、Mutants it kills 欄、Stryker comparison、Agent failure case
- [ ] `bun test` 和 `bun typecheck` 都過；`git status` 沒有意外變更；檔案逐一 `git add`

## 踩過的坑

- **改錯檔案 → 假性 survived。** opencode 有兩份 `wildcard.ts`，`evaluate` import 的是 `packages/core` 那份。改之前先看被測函式的 `import`。
- **Stryker 不能用 bun runtime 跑（現況，已驗證 2026-11-17）。** `bunx -p @stryker-mutator/core@9 stryker run ...` 在 bun 1.4.4 和 1.3.14 都在產生 mutant 階段崩潰：`TypeError: generator is not a function`（`@babel/generator` 的 default export 在 bun 下解不開）。WSL 裡沒有 `node` 時，`bunx` 會改用 bun 執行 `#!/usr/bin/env node` 腳本。**需要先在 WSL 安裝 Node.js**（Ubuntu 26.04：`sudo apt install -y nodejs` → Node 22）。Stryker 本身用 Node 跑，`command` runner 再去呼叫 `bun test`，兩者不衝突。
- **不要在 monorepo 根目錄用 `"inPlace": true`。** 還原時會改壞檔案權限和 symlink（見第 3 步）。跑完一定要看 `git status`。
- **Stryker 100% ≠ 測試沒洞。** 手寫的 H1 survived，Stryker 根本沒產生那種 mutant。
- **Stryker 裝錯位置。** 在 repo 根目錄執行 `bun add` 會裝進根目錄的 `package.json`。要先 `cd` 到功能所在的 package。
- **AI 寫的測試可能在正確程式上就失敗。** 先跑原始程式，再跑 mutant。
- **`bun typecheck` 被 SIGKILL ≠ 型別錯誤。** WSL 記憶體不足；用 `--singleThreaded`（見第 6 步）。

## 哪些自動化了，哪些沒有

| 項目 | 狀態 | 檔案／原因 |
|---|---|---|
| 產生並執行 mutant | ✅ 自動 | Stryker（`stryker.config.json`） |
| 分數下降時擋 PR | ✅ 自動（Template） | `.github/workflows/mutation.yml` + `thresholds.break`；opencode fork 沒加（monorepo、練習用） |
| Stryker 報告不進 git | ✅ 自動 | `.gitignore`：`reports`、`.stryker-tmp` |
| traceability 的 P5 欄位和三節 | ✅ 範本 | `templates/traceability-template.md` |
| 手寫 mutant | ❌ 手動 | 需要懂需求，工具產生不了（H1 就是例子） |
| 寫預測 | ❌ 手動 | 預測的價值在於「人先想」 |
| 判斷 survivor 原因、補 property | ❌ 手動 | 要判斷是 generator、assertion 還是需求的問題 |
| Equivalent mutant 判定 | ❌ 手動 | 要論證「沒有任何輸入能看出差別」 |
| 審 AI 寫的測試 | ❌ 手動 | 規則：先跑原始程式，再跑 mutant |

## References

- MIT 6.102 Reading 2, Testing: https://web.mit.edu/6.102/www/sp26/classes/02-testing/
- MIT 6.102 Reading 13, (Avoiding) Debugging: https://web.mit.edu/6.102/www/sp26/classes/13-debugging/
- MIT 6.102 Reading 14, Concurrency: https://web.mit.edu/6.102/www/sp26/classes/14-concurrency/
- MIT 6.102 Reading 16, Mutual Exclusion: https://web.mit.edu/6.102/www/sp26/classes/16-mutual-exclusion/
- CMU 17-313 P5: https://cmu-313.github.io/assignments/P5/1_break/
