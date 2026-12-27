# Agent prompts — Tremuloides

Paste these into a Claude session that has access to this repo. Each prompt produces one PR. Merge it in the GitHub app; the Pages deploy takes a minute or two, and the installed app then shows its **Reload** banner.

Every prompt starts the same way on purpose: the agent reads the rules and the current state before touching code.

## Milestones
All PRD milestones are done: M1 Foundation (v0.1.0), M2 Ink & Wash (v0.2.0), M3 Quake (v0.3.0), M4 Field Log (v0.4.0), M5 Stained Glass (v0.5.0), M7 Ridgeline Score (v0.7.0), M8 Topo (v0.8.0) and M6 Flow Painter (v0.9.0). Everything since then is listed in `docs/STATUS.md`.

## 1. New lens

```
Read AGENTS.md, docs/STATUS.md, docs/ARCHITECTURE.md and docs/GOTCHAS.md, and the README of the closest existing lens. Add a new lens: [name and idea, e.g. "Cyanotype: Prussian-blue sun print with paper texture"].

Follow "Adding a lens" in AGENTS.md. Tune the defaults for autumn mountain landscapes. If you can, run npm run smoke with a real landscape photo and look at the screenshots.

Run npm run check, update README.md, docs/STATUS.md, docs/TESTING.md and CHANGELOG.md, bump the minor version, and open a PR in the AGENTS.md format.
```

## 2. New feature

```
Read AGENTS.md, docs/STATUS.md, docs/ARCHITECTURE.md and docs/GOTCHAS.md. Add this feature: [what, where in the app, and why].

Keep logic in pure, tested modules. Leave out anything you can't finish cleanly and list it in the PR. Run npm run check (and npm run smoke if you can), update docs/STATUS.md (and ARCHITECTURE.md if the structure changes), docs/TESTING.md and CHANGELOG.md, bump the minor version, and open a PR in the AGENTS.md format.
```

## 3. Bug report

```
Read AGENTS.md and docs/GOTCHAS.md. Bug on my phone, running v[x.y.z] ([sha]):

What I did: [steps]
What happened: [result]
What I expected: [result]

Diagnostics report:
[paste from Settings → Diagnostics → Copy diagnostics]

Find the root cause and fix it. Add a test if the logic is testable, and add a diagnostics entry if the failure could recur. If it's a trap someone else could hit, add it to docs/GOTCHAS.md. Open a patch PR in the AGENTS.md format.
```

## 4. Tuning a lens from the field

```
Read AGENTS.md and the README for the [lens id] lens. Tune it based on field use (screenshot attached if possible):

- [e.g. "ink lines too heavy in shadowed spruce; want them lighter in dark areas"]
- [e.g. "San Juan palette turns sunlit aspens orange; should stay gold"]

Adjust defaults and/or the algorithm, bump the lens version, update the lens README, and open a patch PR in the AGENTS.md format. Explain each change in one line.
```

## 5. Picking up after a break

```
Read AGENTS.md, then docs/STATUS.md, docs/ARCHITECTURE.md and docs/GOTCHAS.md, and skim the last few entries of CHANGELOG.md and the last few merged PRs. Tell me in a few lines where things stand and suggest the three most useful next steps. Don't change code yet.
```
