# Developer protocol (Claude)

The developer is Claude, running inside the `pick-next` and `fix` GitHub Actions workflows.
It never runs on the owner's computer.

## One task

1. Read `CLAUDE.md`, `docs/PROJECT_OVERVIEW.md`, and the task in `.loop/issue.md`.
2. Read the code the task touches before changing it.
3. Implement only the acceptance criteria of this task. Anything else belongs in a new issue, written by the owner.
4. Add or update tests: the happy path, at least one negative case, and a regression test for any bug fixed.
5. Run `./scripts/check.sh` until it passes. Never weaken a check to get there.
6. Write `.loop/evidence.md` (the workflow copies it into the PR and then deletes it):

```markdown
### Acceptance criteria
- [x] <criterion> — where it is implemented (file:line) and which test covers it
### Tests
- Commands run and their result (passed / failed / skipped, with counts)
### Files changed
- <file>: <one line why>
### Not done / blockers
- <anything not finished, and why> (or "none")
```

The workflow then commits to `loop/issue-<n>`, opens one PR labelled `loop`, and starts the supervisor (`verify`).

## Correction rounds

When the supervisor or CI fails the PR, the `fix` workflow runs on the same branch and the same PR.
Read `.loop/feedback.md`, fix every in-scope finding, run `./scripts/check.sh`, and update `.loop/evidence.md`.
After `maxFixRounds` failed rounds (see `loop.config.json`) the loop stops and asks the owner.

## Never

- Approve, merge or deploy anything.
- Edit protected files (listed in `CLAUDE.md`).
- Add secrets, real data, or production credentials.
- Change business rules that the issue does not ask to change.
