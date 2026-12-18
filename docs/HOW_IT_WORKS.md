# How the loop works

Everything runs in GitHub Actions. The owner's computer can be off.

```
docs/ROADMAP.md ──roadmap-sync──▶ milestones + `ready` issues
                                         │
                          ┌──────────────▼───────────────┐
                          │ pick-next (developer)         │
                          │  select-issue → claim         │
                          │  Claude implements            │
                          │  commit → PR (label `loop`)   │
                          └──────────────┬───────────────┘
                                         ▼
                          ┌──────────────────────────────┐
                          │ verify (supervisor)           │
                          │  CI on the exact head SHA     │
                          │  ChatGPT review of that SHA   │
                          │  decide                       │
                          └──┬──────────┬────────────┬───┘
                    pass     │   fail   │   stuck    │
                             ▼          ▼            ▼
                 merge (match SHA)   fix (same     needs-human
                 → report            branch, same  → report, loop waits
                 → pick-next         PR) → verify
```

Workflows start each other with `gh workflow run`. Events made with the built-in `GITHUB_TOKEN`
do not trigger other workflows, so this explicit chain is what keeps the loop moving and also
what prevents it from triggering itself by accident.

## State lives in GitHub itself

| State | Where |
|---|---|
| What to build | `docs/ROADMAP.md` → issues with batch IDs (`APP-B001`) in milestones |
| Ready / claimed | labels `ready`, `in-progress` |
| Under review | open PR with label `loop` |
| Correction round | PR labels `round-1`, `round-2`, ... |
| Waiting for owner | label `needs-human`, or an open `Play test` issue without `approved` |
| Paused | repository variable `LOOP_ENABLED` not `true`, or any open issue labelled `stop` |
| History | closed issues, merged PRs with developer evidence, review comments, the `Loop status` issue |

## Safety rules built in

- **One task at a time:** a `loop` concurrency group, and the selector waits while any issue is `in-progress` or any `loop` PR is open.
- **No duplicates:** `roadmap-sync` skips batch IDs that exist in any issue, open or closed; `loop-test` refuses to start a second test.
- **Exact commit:** CI and the review both use the head SHA captured at the start of `verify`; the merge uses `--match-head-commit`, so a later push cannot slip in.
- **Same branch, same PR:** corrections push to `loop/issue-<n>` and re-run `verify` on the same PR.
- **Retry cap:** after `maxFixRounds` failed rounds the PR gets `needs-human` and the loop stops.
- **Reviewer outage:** if the review cannot run, the PR goes to the owner instead of burning correction rounds.
- **Protected files:** a PR that changes workflows, loop scripts, rules or the roadmap is never merged automatically.
- **Recovery:** if a developer or correction run fails half-way, the issue or PR is marked `needs-human` instead of being left stuck `in-progress`.
- **Daily cap:** at most `maxPrsPerDay` loop PRs per day.
- **No deploys:** `deploy` runs only when the owner starts it by hand and the `production` environment approves.
- **Milestone gate:** when a milestone is finished the loop opens a `Play test` issue and waits for the owner's `approved` label.

## Owner reports

`scripts/loop/report.mjs` posts a short Urdu (or English) note on the `Loop status` issue for: task started,
merged, correction round, needs the owner, milestone done, roadmap done, loop test result. Events that need the
owner mention them, so GitHub sends an email. Subscribe to the issue to get every report.

## How this maps to the original long specification

| Spec idea | In this template | Why |
|---|---|---|
| Claude Code Cloud routine on issue-opened events | `anthropics/claude-code-action` inside `pick-next` / `fix` | Runs in GitHub's cloud with one API key, needs no browser setup, and is versioned in the repo |
| ChatGPT Work supervisor automation | `gpt-review.mjs` calling the OpenAI API inside `verify` | A ChatGPT Work automation cannot be created or tested from here; the API gives the same independent review, in the cloud |
| `AI_TASK.md` state machine with claim tokens and conditional writes | GitHub labels, issues, PRs and a concurrency group | GitHub already gives atomic, auditable state; a shared file edited by two bots invites write conflicts |
| `<PREFIX>-DISPATCH <BATCH> R<n>` issues | Workflow dispatch with the issue or PR number; rounds as `round-N` labels | No extra dispatch issues to clean up or deduplicate |
| Roadmap batches with acceptance criteria | `docs/ROADMAP.md` → `roadmap-sync` | Kept as specified |
| Independent review checklist | `docs/SUPERVISOR_PROTOCOL.md` | Kept, sent to the reviewer every time |
| Correction loop with a stop on repeated failure | `fix` + `maxFixRounds` | Kept |
| Auto-merge only after review, green CI and matching SHA | `decide.mjs` | Kept |
| No production deploy without owner approval | manual `deploy` + `production` environment | Kept |
| End-to-end connectivity test, never merged | `loop-test` workflow | Kept, including one forced correction round |
| Urdu owner reports | `Loop status` issue comments | Kept |
| No polling | Event chain; the 6-hourly watchdog is off unless `WATCHDOG_ENABLED` is `true` | Kept; the watchdog is an opt-in safety net |
| Many separate docs files | `PROJECT_OVERVIEW`, `ROADMAP`, two protocols, `DECISION_LOG`, `HOW_IT_WORKS`, setup guides | Fewer files; add more per project when needed |
