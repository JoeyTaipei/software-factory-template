# Traceability: <name>

<!--
How to use it: see [kit/playbooks/property-testing-playbook.md](https://github.com/JoeyTaipei/software-factory-template/blob/main/kit/playbooks/property-testing-playbook.md) step 4. The structure follows traceability/<andrewid>.md from CMU 17-313 P4.
Copy it to traceability/<name>.md (or docs/) in your project and replace each <...> with your own content.
The example rows below are a real case from opencode permission rules (verified against the real code). Delete them once you add your own requirements.
-->

**Target feature:** <e.g. opencode permission rules — `packages/opencode/src/permission/index.ts` (`evaluate`, `fromConfig`), `src/util/wildcard.ts`>

## Requirements

| ID | Interview evidence | Requirement | Acceptance Criteria | Changed in P4? | Property (kind) | Test | Mutants it kills (P5) |
|---|---|---|---|---|---|---|---|
| R1 | C-12, S-4 | A rule pattern `<cmd> *` matches the bare command `<cmd>` and `<cmd>` followed by arguments, and nothing else. | Config `{"bash": {"ls *": "deny"}}`: `ls` → `deny`, `ls -la` → `deny`, `lsof` → `ask`. | No | Model: agrees with `c === cmd \|\| c.startsWith(cmd + " ")` over a three-layer command generator | `<permission.property.test.ts#R1>` | H1 |
| R2 | O-3, C-5 | At the `evaluate` level (user ruleset only), a command that matches no rule resolves to `ask`. | Empty ruleset, any command → `ask`. Not true at app level: opencode's defaults add `"*": "allow"`, so `git push` → `allow` unless the user sets a bash catch-all. | No | Invariant | `<...#R2>` | |
| R3 | S-2, C-7 | <revised wording, see Requirement changes> | <...> | Yes (feasibility) | Invariant | `<...#R3>` | |
| R4 | C-3, S-6 | <revised wording, see Requirement changes> | <...> | Yes (conflict) | Metamorphic | `<...#R4>` | |
| R5 | | | | | | | |

Properties written or suggested by opencode or another AI tool: <list by requirement ID, or "none">

## Requirement changes

| ID | Original requirement (P3) | Revised requirement | Why it changed |
|---|---|---|---|
| R3 | The agent can never delete important files. | A bash command whose last matching rule is `deny` is never executed. With the bash catch-all `"*"` set to `ask`, any command not allowed by a more specific rule requires user approval before it runs. | **Feasibility.** Matching is on the command string, so a deny on `rm *` cannot see `find . -delete` or `python -c "..."` (verified: `find . -delete` → `allow` under `{"bash": {"*": "allow", "rm *": "deny"}}`), and the system cannot know which files are "important". The underlying need (S-2: "nothing gets deleted without me knowing") is kept by the recommended config `{"bash": {"*": "ask", "rm *": "deny"}}` (verified at app level: `find . -delete` → `ask`). opencode's built-in default is `"*": "allow"`, so this is a config recommendation, not a default guarantee. |
| R4 | C-3: a more specific rule overrides a general one. S-6: the last rule wins. | When a command matches several rules, the last matching rule in the config decides the action; order within the config, not specificity, determines precedence. | **Conflict.** C-3 and S-6 disagree, and the implementation uses `findLast` (order). Verified: `{"bash": {"rm *": "deny", "*": "allow"}}` gives `rm -rf /` → `allow`. Kept S-6 because it matches the code and is checkable; C-3's need (a deny should not be silently overridden) becomes a follow-up requirement for a config warning. |

<!-- If no requirement changed: write 1-2 sentences here on why all were kept. -->

## Hand-written mutants

<!-- P5. Write the prediction BEFORE running. Patches live in mutants/<name>/H<n>.patch. -->

| ID | Requirement targeted | Change | Predicted killer | Actual result |
|---|---|---|---|---|
| H1 | R? | `file.ts`: `a` → `b` | R? — why | Killed by R? / Survived (why) |

## Stryker comparison

- Config: `stryker.config.json` — test command: …, mutate: …
- fast-check seed: …
- Mutation score: … % (raw) / … % (equivalent mutants excluded)

1. Hand-written mutants Stryker never generated, and why:
2. Stryker survivors you would not have thought of; would a real developer write them?
3. What each approach finds that the other does not:

Equivalent mutants (2–3 sentences each on why no test can observe the change):

## Agent failure case

- Prompt and response excerpt:
- Mutant it let survive:
- Why the property was too weak (weak oracle / restates implementation / generator never reaches the bug):
- Strengthened version and evidence it kills the mutant:

