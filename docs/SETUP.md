# Starting a new project from this template

Urdu version: `docs/SETUP_URDU.md`.

## 1. Create the project repository

1. One time only: on this template repository, open **Settings → General** and tick **Template repository**.
2. Open the template on GitHub, press **Use this template → Create a new repository**, choose **Private**.

## 2. Add the keys (Settings → Secrets and variables → Actions)

**Secrets**

| Name | Value |
|---|---|
| `ANTHROPIC_API_KEY` | Anthropic API key (or set `CLAUDE_CODE_OAUTH_TOKEN` instead) |
| `OPENAI_API_KEY` | OpenAI API key for the ChatGPT reviewer |

**Variables**

| Name | Value |
|---|---|
| `OPENAI_MODEL` | A model your OpenAI account can use for the review |
| `CLAUDE_MODEL` | Optional, default `claude-sonnet-5-5` |
| `MAX_PRS_PER_DAY` | Optional, overrides `limits.maxPrsPerDay` |
| `WATCHDOG_ENABLED` | Optional, `true` to let pick-next also run every 6 hours as a safety net |
| `LOOP_ENABLED` | Set to `true` only in step 5 |

Both keys are billed to your own Anthropic and OpenAI accounts for every task and review.

## 3. Repository settings

1. **Settings → Actions → General → Workflow permissions:** choose **Read and write permissions** and tick
   **Allow GitHub Actions to create and approve pull requests**.
2. **Settings → Environments → New environment** named `production`. On paid plans add yourself as a required reviewer.
   On a free private repository that option is not available; the deploy still runs only when you start it by hand.

The workflows pass the built-in `GITHUB_TOKEN` to Claude, so installing the Claude GitHub App should not be needed.
If the first developer run fails asking for it, install it from https://github.com/apps/claude.

## 4. Describe the project

Edit these files (or ask Claude in chat to draft them for you):

- `loop.config.json`: project `name`, `prefix` (for example `ERP`), `description`, limits.
- `docs/PROJECT_OVERVIEW.md`: users, roles, stack, business rules.
- `CLAUDE.md`: the "Project-specific rules" section.
- `docs/ROADMAP.md`: replace the example with your milestones and batches (keep the batch format).
- `.github/workflows/ci.yml`, `pick-next.yml`, `fix.yml`: add your language setup in the marked "Project toolchain" blocks.
- `scripts/setup.sh`, `scripts/check.sh`: the first batch can do these for you.

## 5. Test the loop end to end

1. Set the variable `LOOP_ENABLED` to `true`.
2. **Actions → loop-test → Run workflow** (keep "Also test one correction round" ticked).
3. Watch the `Loop status` issue. A good run shows: started → correction round 1 → connectivity test passed.
   The test PR is closed, never merged.

## 6. Approve the roadmap and start

1. Optional: **Actions → plan-review → Run workflow**. Read the suggestions issue and edit `docs/ROADMAP.md`.
2. **Actions → roadmap-sync → Run workflow** with "dry run" ticked. Check the list in the run log.
3. Run it again with "dry run" unticked and "start loop" ticked. This run is your approval of the roadmap.

From here the loop builds, reviews, corrects and merges each batch by itself. It stops and mentions you when:

- a milestone is finished (add the `approved` label to its `Play test` issue to continue),
- a PR fails `maxFixRounds` correction rounds, touches protected files, or the review cannot run (`needs-human`),
- the whole roadmap is done.

## Controls

- **Pause:** set `LOOP_ENABLED` to `false`, or open any issue with the label `stop`.
- **Resume after `needs-human`:** fix or close the PR yourself, remove the `needs-human` labels, then run **pick-next**.
  To re-check a PR you fixed by hand, run **verify** with its number.
- **Add a bug or small change:** open an issue with the "Loop task" template (label `ready`).
- **Deploy:** **Actions → deploy → Run workflow**, type `DEPLOY`. Put the real command in `scripts/deploy.sh` first.
