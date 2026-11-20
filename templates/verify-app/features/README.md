<!-- Adapted from cursor/plugins@aaeb0ea pstack create-verification-skill feature-map example (MIT, see ../LICENSE). -->

# <app> verification map

Read this index before driving the app, then use the matching feature file as the recipe.

## Baseline

- Launched per `../SKILL.md` → Launch, from seed data only; Doctor passed.
- <Seed records the recipes rely on, e.g. a supplier named `Test Supplier`.>

## Feature file shape

Each file starts with a title and one paragraph on what the user sees, then exactly these sections:

1. `Sub-features`: short IDs, one line each.
2. `How to get to it (user POV)`: what users call it (the name used in bug reports) and every way to reach it.
3. `Driving it`: `Preconditions:`, then each user action paired with the exact command or `data-testid` and the result you can observe.
4. `Gotchas`: traps that waste or invalidate a run. A journey whose precondition the seed lacks reports a failure and the reason goes here; never weaken the journey to make it pass.

Name only user paths, stable handles, required state, commands and observable proof; no implementation details.

## Features

- [<Feature>](./<feature>.md): <what it covers>
