# 團隊流程手冊（可重複使用）

> 🤖 **Claude Code 版**：`.claude/skills/team-process/SKILL.md`（給 Claude Code 照著做的精簡指令；這份是給人讀的完整說明）。

整理自 CMU 17-313 P2A「Team Process & Planning」，改成一個人也能用的版本。

```
約定 → 寫故事 → 排優先 → 拆任務 → Sprint（branch → PR → merge）→ 回顧
```

## ⚡ 快速版（只做最重要的，約 30 分鐘）

1. **放範本**（5 分鐘）：把 `.github/ISSUE_TEMPLATE/*.yml`、`.github/pull_request_template.md`、`.github/workflows/pr-check.yml`、`.github/workflows/setup-labels.yml` 複製到專案，然後 commit、push 到 `main`。
2. **按一下**：Actions → `setup-labels` → Run workflow。
3. **看板**（5 分鐘）：Projects → New → Board，然後開啟 Workflows → Auto-add。欄位先用預設的 Todo／In Progress／Done 就好。
4. **寫 3 個 User Story**，挑 Impact 高、Effort 低的 1 個，拆成 1～3 張任務，每張都要有驗收條件，Milestone 設為 `Sprint 1`。
5. **每張卡**：branch → PR（`Closes #N`＋如何測試）→ 綠燈 → merge。
6. **兩週後**：寫 3 行 Keep／Start／Stop，再回到第 4 步。

可以跳過：完整的 `WORKING_AGREEMENT.md`（寫 3 行就夠）、User Stories／Backlog 兩個額外欄位、T-shirt 尺寸。

### 踩過的坑

- **不要複製 `ci.yml`**：它是給 Template 專案用的，放到別的專案會失敗。
- **從 `/mnt/c` 複製檔案要用 `install -m 644`，不要用 `cp`**：用 `cp` 的話，git 會把檔案當成可執行檔（100755）。
- **fork 的 Issues 和 Actions 不一定有開**：到 Settings → Features 確認 Issues 有勾選；到 Actions 分頁看看，如果出現要你啟用 workflow 的提示就按啟用。GitHub 文件只寫了 fork 的「排程 workflow」預設關閉，Issues 的預設值沒查到官方說法。
- **fork 開 PR 時，預設會送到原本的 repo**：用 `https://github.com/<你>/<repo>/compare/main...<branch>` 開，就不會送錯。
- **第一個 PR 不會自動帶出新的 PR 範本**：因為範本還沒進 `main`，要手動貼上內容。

## 一句話版本

**先講好怎麼合作，再把「想要什麼」寫成卡片、排好順序，然後每兩週一輪：拉卡、做完、檢查、回顧。**

比喻：開一家小餐廳。
| 流程 | 餐廳比喻 |
|---|---|
| 工作約定 | 員工守則：幾點上班、怎麼請假、吵架怎麼辦 |
| User Story | 客人的點單：「我（客人）想要辣一點的湯，因為天氣冷」 |
| Impact／Effort | 先做「大家都點、又好煮」的菜 |
| Backlog Issue | 廚房工單：要備什麼料、要多久、做好長什麼樣子 |
| 看板 | 出餐板：待做 → 正在煮 → 已上桌 |
| Sprint | 兩週一次的營業週期，結束時檢討菜單 |
| PR | 上菜前讓別人（或 CI）試吃一口 |

## 整體流程

```mermaid
flowchart LR
    A[工作約定] --> B[寫 User Stories]
    B --> C[Impact / Effort 排序]
    C --> D[拆成 Backlog Issues<br/>時數·尺寸·依賴·驗收條件]
    D --> E[Sprint 1]
    E --> F[Sprint 2]
    F --> G[回顧 Keep/Start/Stop]
    G -. 下一輪 .-> B
```

## 看板上一張卡的一生

```mermaid
flowchart LR
    US[User Stories] -->|選中、拆開| BL[Backlog]
    BL -->|本週要做| TD[Todo]
    TD -->|開 branch| IP[In Progress]
    IP -->|PR 寫 Closes #N<br/>merge 後自動關閉| DN[Done]
```

## 一個 Sprint 裡每張卡怎麼跑

```mermaid
sequenceDiagram
    participant 我
    participant Issue
    participant Branch
    participant PR
    participant CI
    我->>Issue: 拉到 In Progress
    我->>Branch: git switch -c short-name
    Branch->>PR: push 後開 PR（Closes #N）
    PR->>CI: pr-check + ci 自動檢查
    CI-->>PR: ✅ 通過
    PR->>Issue: merge 後 issue 自動關閉 → Done
```

## 排優先：Impact × Effort

```mermaid
quadrantChart
    title 先做右下角
    x-axis 低 Impact --> 高 Impact
    y-axis 低 Effort --> 高 Effort
    quadrant-1 大工程：拆小再做
    quadrant-2 別做
    quadrant-3 有空再做
    quadrant-4 先做！
```

---

## 哪些自動化了，哪些沒有

| 項目 | 自動化？ | 檔案 | 原因 |
|---|---|---|---|
| Issue 欄位（時數、尺寸、依賴、驗收條件） | ✅ | `.github/ISSUE_TEMPLATE/*.yml` | 表單強迫填完，不會漏 |
| PR 一定要寫 Intent、Risk 和怎麼測；團隊專案要連 Issue | ✅ | `.github/pull_request_template.md`、`.github/workflows/pr-check.yml` | 少一段就紅燈；沒寫 `Closes #N` 只提醒 |
| Labels、Milestones（Sprint 1／2／Stretch） | ✅ | `.github/workflows/setup-labels.yml` | 每個新專案都一樣，點一下就好 |
| merge 後 Issue 自動關閉 | ✅ | GitHub 內建（`Closes #N`） | 不用寫程式 |
| 新 Issue 自動進看板、關閉後自動移到 Done | ✅ | 看板內建 Workflows（見步驟 3） | 不用寫程式 |
| 工作約定、寫故事、排優先 | ❌ | `templates/WORKING_AGREEMENT.md` | 這些是思考，自動化就失去意義了 |
| 建立看板和欄位 | ❌ | — | 只做一次、5 分鐘；用 Action 建立需要 PAT，不划算 |

## 新專案套用步驟（約 15 分鐘）

1. **複製檔案**：把 `.github/ISSUE_TEMPLATE/`、`.github/pull_request_template.md`、`.github/workflows/pr-check.yml`、`.github/workflows/setup-labels.yml` 複製到新 repo，`templates/WORKING_AGREEMENT.md` 複製到新 repo 根目錄（不要複製 `ci.yml`），然後 commit、push。
2. **建 labels／milestones**：GitHub 網頁 → **Actions** → `setup-labels` → **Run workflow**。
3. **建看板**（網頁）：
   - repo → **Projects** → **New project** → 選 **Board**。
   - Status 欄位加上 `User Stories`、`Backlog`，並拖到最左邊。
   - 看板右上 `⋯` → **Workflows** → 開啟 **Auto-add to project**（篩選這個 repo）和 **Item closed → Done**。
4. **填 `WORKING_AGREEMENT.md`**（10 分鐘，只寫做得到的事）。
5. **寫故事**：New issue → 使用者故事。至少寫 2～4 個，然後在 User Stories 欄依優先順序排好。
6. **拆任務**：挑 1～2 個故事 → New issue → 開發任務 → 在右側欄設定 Milestone 和 Assignee。
7. **跑 Sprint**：每張卡都走「branch → PR（`Closes #N`、如何測試）→ CI 綠燈 → merge」。
8. **Sprint 結束**：複製 `WORKING_AGREEMENT.md` 底部的回顧表並填寫。

## 兩個 Sprint 的細節

```mermaid
flowchart LR
    P[計畫<br/>故事、任務、驗收條件] --> S1[Sprint 1<br/>branch → 實作 → PR → review]
    S1 --> S2[Sprint 2<br/>測試 → CI 綠燈 → 說明文件 → merge]
    S2 --> R[回顧<br/>計畫 vs 實際、Keep/Start/Stop]
    R -.下一輪.-> P
```

分兩輪的原因：Sprint 1 結束時是一個檢查點。估錯或太大的部分，這時還來得及縮小範圍。重點不是預估準不準，而是發現偏差之後怎麼調整。

### Sprint 1：把計畫變成能跑的程式

比喻：照工單把菜做出來，端給別人試吃。這一輪**不用 merge**。

- [ ] 把任務拉到 **In Progress**，指派給自己
- [ ] **先讀懂現有程式碼**：找出功能屬於哪個模組，在哪裡做最小的改動
- [ ] 開 branch（例：`add-file-summary`），一個任務對應一個 branch
- [ ] 小步 commit，訊息用 `type(scope): summary`，例：`feat(app): add file summary sidebar`
- [ ] 實作能跑之後開 PR（`Closes #N`），請人 review。一個人做的話，就隔天用新的眼光自己看一遍，照下面的「PR review 檢查清單」在 PR 上留言
- [ ] 計畫有變時，在 Milestone 的說明裡寫下原因（改了什麼、為什麼）
- [ ] 看板要隨時反映真實狀態

### PR review 檢查清單（MIT 6.102）

比喻：code review 就像交稿前請別人校對。下面每一條都對照 PR 的 diff 看一遍，有問題就留言，作者修正或回覆後才 merge。

- [ ] 照專案原有的寫法；feature PR 裡不順手重新排版別人的程式碼（純排版的改動另開 PR）
- [ ] DRY：沒有複製貼上的邏輯（否則同一個 bug 要修兩次，很容易漏改一處）
- [ ] Fail fast：不合法的輸入在入口就擋下（型別錯誤或丟出 `Error`），不要默默換成預設值或 `-1`
- [ ] 沒有 magic number／magic string：有限的選項（例：PO 狀態）用 string-literal union 或 enum；算出來的常數要取名字，不要手算後寫死
- [ ] 沒有可變的全域變數；用參數傳入、用回傳值傳出。底層函式回傳結果，只有最上層（route／UI／CLI）負責 log 或顯示
- [ ] 沒有通用邏輯已經處理過的特例分支；函式一個畫面看得完；一個變數只做一件事；名字要能自我說明（不要叫 `tmp`、`data`）
- [ ] 從網路或 AI 改寫來的程式碼，要加註出處（來源網址）
- [ ] 實作某個 interface 時，要符合文件寫的行為規格，不能只是型別對得上（compiler 只檢查 signature）
- [ ] **相等**：`toEqual` 比的是欄位，不是意思（兩個值意思相同、內部表示不同時會誤判，反過來也會）；物件當 `Set`／`Map` 的 key 是比參照，內容一樣的兩個物件是兩個 key；放進 `Set`／`Map` 之後不再修改當 key 的物件（MIT 6.102 Reading 9）
- [ ] **`reduce`** 一定給初始值：陣列可能是空的時候，沒有初始值會丟錯（Reading 10）
- [ ] **迭代時不修改**正在走訪的陣列、`Set` 或 `Map`；要刪就先 `filter` 出新的（Reading 10）
- [ ] **數字精度**：錢不用浮點數（用整數的分，或 decimal 函式庫），`0.1 + 0.2 !== 0.3`；大於 `Number.MAX_SAFE_INTEGER` 的 id 用 `string` 或 `bigint`（Reading 1）
- [ ] **組合優於 `extends`**：實作 interface、把協作者存成欄位，不繼承具體的 class（子型別必須守住父型別 spec 的每個承諾，很容易破）（Reading 8）
- [ ] **提早 return**，不寫好幾層巢狀的 `if`；先處理錯誤和特例，主要路徑留在最外層（Reading 3）
- [ ] **共用狀態**：「先讀、判斷、再寫」改成資料那一端不可分割的操作（條件式更新、unique constraint、idempotency key），不是在程式裡先查再寫
- [ ] **`await`**：必須連續完成的區塊裡沒有 `await`（加註 `// no await here`）；等待之後重新讀取並重新檢查，不用等待前讀到的值
- [ ] **Handler**：沒有吃 CPU 的同步工作；GET 沒有副作用；會改外部狀態的 POST 不會被盲目重送；錯誤回乾淨的 500，不帶 stack trace

**介面先行（只用在關鍵邊界）**：兩張任務會在外部邊界碰頭時（供應商／ERP API、資料庫、LLM provider、email），先 merge 一個 interface 加一個 factory function（`makeX(): X`），兩邊再各自實作。呼叫端不直接 `new` 具體的 class；測試則用同一個 interface 的假實作。一般的 class 不需要這樣做。

### Sprint 2：證明它是對的，再收進主線

比喻：確認菜好吃、寫進食譜、正式放上菜單。

- [ ] 照 Sprint 1 計畫時寫的**驗收條件**加上自動化測試，沿用專案現有的測試寫法
- [ ] 確認 CI 在 feature branch 上是綠燈
- [ ] 在 PR 的「如何測試」裡說明**為什麼這些測試就足以證明它是對的**，不要只寫「跑了測試」
- [ ] 在 `UserGuide.md` 寫一段：這個功能怎麼用、怎麼手動測試、自動化測試在哪裡、測了什麼
- [ ] merge 進 `main`，有衝突就解決，確保 `main` 保持綠燈
- [ ] 看板上的卡片移到 **Done**

### Sprint 結束：回顧

- [ ] **實際花的時間**：從 commit 和 PR 的歷史整理出每張卡實際花了多久
- [ ] **跟計畫差在哪**：哪些估對了、哪些改了、哪些砍掉了？當初看得出來嗎？
- [ ] **流程**：計畫的做法和實際的做法一樣嗎？有沒有跳過或多做的步驟？
- [ ] 至少 3 個 **Keep／Start／Stop**，每個都附上具體例子（連結到 PR、commit 或 issue）
- [ ] 如果發現原本沒想到的情況，就更新 `WORKING_AGREEMENT.md`

## 檢查清單

- [ ] 每個故事都是「As a…, I want…, so that…」，並寫了排序理由
- [ ] 不做純外觀的改動（例如換按鈕顏色）
- [ ] 每張任務都有時數、尺寸、依賴、驗收條件、Milestone
- [ ] XL 的卡已經拆小
- [ ] 每個 PR 都有 `Closes #N` 和「如何測試」，並照「PR review 檢查清單」review 過
- [ ] 每個 Sprint 結束都寫了回顧

## 參考資料

- MIT 6.102 Reading 3，Code Review：https://web.mit.edu/6.102/www/sp26/classes/03-code-review/
- MIT 6.102 Reading 8，Interfaces and Subtyping：https://web.mit.edu/6.102/www/sp26/classes/08-interfaces-subtyping/
