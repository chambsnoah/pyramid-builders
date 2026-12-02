# Tests

Every pull request runs the suite in GitHub Actions (`.github/workflows/test.yml`): one job for the event model, one for `khufu:gangs` alone (its stone play takes 11–17 min on a runner), and one for the browser.

Two AI reviewers, Kilo Code Review and CodeRabbit, look at every pull request. Both report success whatever they find, and CodeRabbit does so even when it was rate limited and did not review. So merging into main, auto-merge included, also waits for:

- **Every review thread resolved.** A finding holds the merge until it is fixed and its thread resolved. The reviewers don't always resolve their own threads, so whoever pushes the fix replies with the commit and resolves it. Resolving a thread without a fix dismisses the finding.
- **CodeRabbit reviewed** (`.github/workflows/agent-reviews.yml`). It passes only once CodeRabbit's status on the commit says "Review completed". If CodeRabbit was rate limited, failed or skipped, the check fails; comment `@coderabbitai review` on the pull request to ask again, and the check follows.

```bash
npm test             # all of it: unit tests, model checks, then the browser tests
npm run test:unit    # unit tests of the event model (node --test, ~1 s)
npm run test:model   # khufu:check, seek, gangs, works and theories (12–20 min, nearly all of it khufu:gangs's stone play)
npm run test:e2e     # builds, then Playwright in headless Chromium (~6 min)
npx playwright test rendering --update-snapshots   # refresh the reference pictures
```

The first browser run needs `npx playwright install chromium`. Playwright serves the build with `vite preview` on port 5182, and WebGL runs on SwiftShader (software), so the pictures are the same on a laptop and on the CI runner up to rounding. A view fails when more than 0.1 % of its pixels differ by a colour distance over 0.02 (`playwright.config.mjs`). The quarry view, whose 1,180 workers move a little between runs, allows 0.2 % over 0.25 (`view-helpers.mjs`). With the casing tinted, five views fail. Keep `@playwright/test` at 1.52.0 for these pictures: another Chromium means new references.

| Layer | Tests | What they check |
| --- | --- | --- |
| Event model | `tests/unit/*.test.mjs`, the `khufu:*` scripts | The queue's order (ties in scheduling order, packing for snapshots), FIFO resources and `acquireAll`, the seeded random numbers, the planner (block count, casing ring, rooms open and lined, King's Chamber beams, every block in one sector, farthest-first), each ramp theory (routes climb to the course, fill grows, one route above the top, the model climbs the drawn path); then determinism, snapshots, seeks, gangs, works and theories. `khufu:gangs` also places every person at 60 moments and counts people of two gangs in one spot (at most 60 pairs, none at a switchback), in another gang's sled (at most 40), inside a stone already set (none), and in the air or in the ground (at most 0.1 %), sleds in the air (at most 40) stones lying at the landings of the course being laid off its bed, and those for the next course lying neither on its stones nor on its bed (none); then, at 240 moments from the first zigzag course to the top, nobody on a zigzag inside a flight or a switchback landing below 120 m (at most 5); then it plays 100 minutes second by second and checks that no stone appears from nowhere, vanishes, or is set where its stone was not; with `-- --ramp spiral` or `internal`, at most 160 pairs, 180 in a sled, 2 at a switchback and 2 in a stone (see [the known limitations](khufu-simulation.md#known-limitations)) |
| Pages | `tests/e2e/load.spec.mjs` | `index.html` and `khufu.html` (and `?ramp=spiral`, `?ramp=internal`) load and run, with no console error; each page links to the other. Every browser test fails on any console error or uncaught exception (`tests/e2e/fixtures.mjs`). |
| Timeline | `tests/e2e/timeline.spec.mjs` | Scrubbing across the build, back and forth; the statistics panel (blocks, course, workforce, gangs, quarry yard, queues) matches the event model run in Node at the same time; day and month steps, the arrow keys and the milestone marks; play, pause and playing into the end; the access stair absent while the pyramid is built, then drawn and walked on as far as it is laid after the capstone, with its crew and stockpile there only while it is built |
| Tours | `tests/e2e/tours.spec.mjs` | The small pyramid's tour plays every shot (at 8× speed, `window.__tour.speed`). Khufu's tour, default and spiral, driven frame by frame: every stop, the capstone close-up, all seven walk legs, the closing circle, then the controls handed back; Esc and **End tour** stop it; its own timeline sends it back and forward between stops, into and out of the walk, and to the closing circle |
| Walking | `tests/e2e/walking.spec.mjs` | From each "Walk to" spot into every room (descending and ascending passages, subterranean, Queen's Chamber, Grand Gallery, antechamber, King's Chamber): the real walker on a waypoint graph (`walk-helpers.mjs`), pressing Space at the climb prompts |
| Rendering | `tests/e2e/rendering.spec.mjs` | Six fixed views on fixed days against the pictures in `tests/e2e/__screenshots__` (each view is checked even when one before it fails); frame-time budgets with the bubble full (`__khufu.benchFrames`; `KHUFU_FRAME_BUDGET_MS`, `KHUFU_PLACE_BUDGET_MS`) |
| Detail bubble | `tests/e2e/bubble.spec.mjs` | Every sled and worker the page draws is where the model run in Node puts it, inside the bubble and as a simple figure once its gang leaves it; the same after seeking away and back; no jumps while playing at 1× and 4× (`__khufu.checkMotion`), at two views and across the capstone set, when the capstone gang starts its walk home; at the end, the capstone gang and every other drawn where the model puts it; at a landing on the course being laid, people stand on its stones where the model puts them |

To drive frames from a test, set `__khufu.hold = true`: the page's frame loop then stands aside.
