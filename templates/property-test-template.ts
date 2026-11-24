// Property test 範本（見 /mnt/c/Users/JoeyWu/projects/Template/kit/playbooks/property-testing-playbook.md）
//
// 用法：
//   1. 在功能所在的 package 裡執行 `bun add -d fast-check`（多人專案只讓一個人裝）
//   2. 把這個檔案複製到既有測試旁邊，改名成 <feature>.property.test.ts
//   3. 刪掉「玩具功能」區塊，改成 import 你自己的函式
//   4. 每個 test 換成你的需求：改註解（需求編號、原文、Kind）、generator、檢查內容
//   5. 用不到的種類直接刪掉，不要硬湊
//
// 這個檔案本身可以直接跑：玩具功能是「最後一條符合的規則贏，都沒符合就回傳 ask」。

import { test, expect } from "bun:test"
import fc from "fast-check"

// ── 玩具功能（換成：import { myFunction } from "./my-feature"）───────────────
type Rule = { key: string; action: string }
const evaluate = (key: string, rules: Rule[]) => rules.findLast((r) => r.key === key || r.key === "*")?.action ?? "ask"
const serialize = (rules: Rule[]) => rules.map((r) => `${r.key}=${r.action}`).join("\n")
const parse = (text: string): Rule[] =>
  text === ""
    ? []
    : text.split("\n").map((line) => {
        const [key = "", action = ""] = line.split("=")
        return { key, action }
      })

// ── Generator：產生「有意義」的輸入 ──────────────────────────────────────────
// 用小範圍的 constantFrom，讓規則很常互相撞到（同一個 key 出現多次），
// 這正是「最後一條贏」最容易出錯的地方。用 fc.string() 的話幾乎不會撞到。
const action = fc.constantFrom("allow", "deny", "ask")
const key = fc.constantFrom("bash", "edit", "*")
const rule = fc.record({ key, action })
const rules = fc.array(rule) // 包含空陣列：沒有任何規則的情況

// 字串輸入用「三層混合」：只用 fc.string() 幾乎永遠產生不出 "rm" 這種重點值。
const cmd = fc.oneof(
  fc.constantFrom("", "rm", "rm ", "rmdir", "RM -rf"), // ① 手挑邊界值（來自訪談筆記和程式碼裡的特殊處理）
  fc
    .tuple(fc.constantFrom("rm", "ls", "git"), fc.constantFrom("", " ", " -rf"), fc.string())
    .map(([c, flag, rest]) => c + flag + rest), // ② 照結構組：指令 + 參數 + 隨機尾巴
  fc.string(), // ③ 完全隨機，保留意外
)

// G: generator 本身的檢查：重要的情況至少要出現一定比例，不然 property 再多也測不到。
// 固定 seed，結果每次都一樣，不會時好時壞。想看分布可以改用 fc.statistics(cmd, classify)。
test("G: cmd generator 有打到重點", () => {
  const samples = fc.sample(cmd, { numRuns: 1000, seed: 42 })
  expect(samples.filter((c) => c === "rm").length).toBeGreaterThan(30)
  expect(samples.filter((c) => c.startsWith("rm ")).length).toBeGreaterThan(50)
})

// R1: <需求原文：例如「最後一條是 * 規則時，它一定贏」>
// Kind: invariant（每個輸入都要成立）
test("R1: 最後一條萬用規則一定贏", () => {
  fc.assert(
    fc.property(rules, key, action, (rs, k, last) => {
      expect(evaluate(k, [...rs, { key: "*", action: last }])).toBe(last)
    }),
  )
})

// R2: <需求原文：例如「結果由最後一條符合的規則決定，都沒符合就是 ask」>
// Kind: model（跟一個很笨但一看就對的版本比）
test("R2: 跟倒著跑的 for 迴圈結果一樣", () => {
  fc.assert(
    fc.property(rules, key, (rs, k) => {
      const model = () => {
        for (const r of [...rs].reverse()) if (r.key === k || r.key === "*") return r.action
        return "ask"
      }
      expect(evaluate(k, rs)).toBe(model())
    }),
  )
})

// R3: <需求原文：例如「加一條別的 key 的規則，不影響這個 key 的結果」>
// Kind: metamorphic（不用知道正確答案，只比較改之前和改之後）
test("R3: 加一條無關的規則，結果不變", () => {
  fc.assert(
    fc.property(rules, action, (rs, a) => {
      const before = evaluate("bash", rs)
      const after = evaluate("bash", [...rs, { key: "edit", action: a }])
      expect(after).toBe(before)
    }),
  )
})

// R4: <需求原文：例如「規則存成文字再讀回來，內容完全一樣」>
// Kind: round-trip（做一次再反過來，回到原本的樣子）
test("R4: serialize 再 parse 回來，規則一樣", () => {
  fc.assert(
    fc.property(rules, (rs) => {
      expect(parse(serialize(rs))).toEqual(rs)
    }),
  )
})
