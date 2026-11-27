# Requirements interview kit

How to use it: see [kit/playbooks/requirements-playbook.md](https://github.com/JoeyTaipei/software-factory-template/blob/main/kit/playbooks/requirements-playbook.md). Copy this file and replace each `<...>` with your own content.

## 1. Target feature

- **Feature**: <e.g. opencode permission rules (`opencode.json` → `{"permission": {"bash": {"*": "allow", "rm *": "deny"}}}`)>
- **Code location**: <e.g. `packages/opencode/src/permission/index.ts` (`evaluate`, `fromConfig`), `src/util/wildcard.ts`, default rules in `src/agent/agent.ts`>
- **Why this one**: <same input → same output?>

## 2. Interview script (about 1 page)

Opening: explain the goal ("I want to know how this feature should work"), ask whether you may record, then **demo the feature live**.

| # | Type | Question | Prepared follow-up |
|---|---|---|---|
| 1 | Warm-up | How do you usually use <feature>? | What did you use it for last time? |
| 2 | Invariant | When you use <feature>, what must **never** happen? | Can you give me a concrete example? Has it happened to you? |
| 3 | Round-trip | If you do <X> and then undo it, what do you expect to see? | What should stay / disappear? (If the feature has no undo, this question may get nothing; record that as it is.) |
| 4 | Metamorphic | If the input changes a little (<e.g. an extra space, a different order>), what should stay the same? What should change? | What do you expect to see? |
| 5 | Oracle | **How do you know** it gave a wrong answer? | What do you compare it against? What happened the last time you caught it being wrong? |
| 6 | Wrap-up | Is there anything I didn't ask that you think matters? | — |

All-purpose follow-ups: "Can you give me a concrete example?" "What happened the last time you ran into it?" "What do you expect to see?" "Why?"

Answers to hypothetical questions ("If…, would you want…?") are often unreliable; where you can, follow up with a question about past experience.

## 3. Interview log

| Code | Interviewee (role) | Date | Length | Format |
|---|---|---|---|---|
| C | <peer user> | | | In person / remote |
| S | <expert> | | | |
| O | <outsider, e.g. a backend engineer who uses Copilot every day> | | | |

## 4. Interview notes (one section per person, verbatim where you can)

### C: <interviewee>

Asked: #1, #2, #4, #5  Follow-ups on the spot: <…>

- C-1:
- C-2:
- C-3:

### S: <interviewee>

- S-1:

### O: <interviewee>

- O-1:

## 5. Requirements table (5–8 rows)

Columns follow the CMU P3 workbook: ID | Interview evidence | Requirement | Acceptance Criteria. The last two columns are our own: **Status?** is "Current" or "Desired, not implemented yet" (run the code first to confirm), and **Test** holds the test name. When moving on to P4, switch to `templates/traceability-template.md`.

Write each Requirement as `Requires:` (the precondition; omit if none) + `Effects:` (return value, special result, state change). When done, run it through the checklist in the spec-writing section ("Requires / Effects") of [kit/playbooks/requirements-playbook.md](https://github.com/JoeyTaipei/software-factory-template/blob/main/kit/playbooks/requirements-playbook.md).

| ID | Interview evidence | Requirement | Acceptance Criteria | Status? | Test |
|---|---|---|---|---|---|
| R1 | C-12, S-4 | Effects: returns the action of the last matching rule in the config; returns `ask` when none match (`evaluate`, function level) | `{"bash": {"*": "allow", "rm *": "deny"}}`: `rm -rf /` → `deny`, `ls -la` → `allow` | Current (verified) | <test name> |
| R2 | | | | | |

## 6. Retro (3 questions, 2–3 sentences each)

1. Which questions got good material? Which got nothing? Why?
2. What will you change in the script next time?
3. Which requirements came from only one kind of person? Who does that mean you should talk to next time?
