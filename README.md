# AI dev template

A reusable starting point for autonomous, cloud-only software development:

- **Claude** (developer) implements one roadmap batch at a time in GitHub Actions.
- **ChatGPT** (supervisor, via the OpenAI API) independently reviews the exact commit.
- **CI** runs the project's checks on that same commit.
- Passing work is merged automatically; failing work goes back to Claude on the same PR, up to a retry cap;
  anything stuck stops and notifies the owner. Production deploys are always the owner's manual step.

Nothing runs on the owner's computer.

| Read | For |
|---|---|
| `docs/SETUP.md` / `docs/SETUP_URDU.md` | Starting a new project from this template |
| `docs/HOW_IT_WORKS.md` | The loop, its safety rules, and how it maps to the original specification |
| `docs/DEVELOPER_PROTOCOL.md` | What Claude does for each task |
| `docs/SUPERVISOR_PROTOCOL.md` | The review checklist and merge rules |
| `docs/ROADMAP.md` | Batch format (with an example to replace) |
| `loop.config.json` | Project name, batch prefix, limits, protected files |

## Workflows

| Workflow | Started by | Does |
|---|---|---|
| `ci` | push, PR, `verify` | `scripts/setup.sh` + `scripts/check.sh`, and the loop's own unit tests |
| `roadmap-sync` | owner | Roadmap → milestones and `ready` issues (no duplicates) |
| `plan-review` | owner | ChatGPT reviews the roadmap once |
| `loop-test` | owner | End-to-end test of the loop; its PR is never merged |
| `pick-next` | chain, `ready`/`approved` label | Claude implements the next issue and opens a PR |
| `verify` | chain | CI + ChatGPT review + merge / correct / hand over |
| `fix` | chain | Claude corrects the same PR |
| `deploy` | owner only | Production deploy, never started by the loop |

## Loop self-tests

```bash
node --test scripts/loop/test/*.test.mjs
```
