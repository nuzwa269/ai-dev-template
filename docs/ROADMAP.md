# Development roadmap

The loop builds this roadmap one batch at a time. `roadmap-sync` turns each batch into a GitHub issue,
and each milestone into a GitHub milestone. Replace the example below with your project's real batches.

Rules for writing batches:

- Milestones are `## M<n>: <title>`. Batches are `### <PREFIX>-B<nnn>: <title>`, using the prefix in `loop.config.json`.
- One batch = one pull request a reviewer can read in one sitting (roughly under 400 changed lines).
- Every batch has acceptance criteria that can be checked from the code and the tests.
- `**Depends on:**` lists batch IDs that must be merged first (or `none`).
- Only the owner edits this file. The coding agent never changes it, and the loop never adds batches by itself.

<!-- EXAMPLE START: replace everything below with your own milestones and batches. -->

## M1: Foundation

### APP-B001: Project scaffold and automated checks

**Depends on:** none

**Objective:** Create the basic project structure for the chosen stack and make `./scripts/check.sh` run real checks.

**Implementation:**
- Set up the stack described in `docs/PROJECT_OVERVIEW.md`.
- Add `scripts/setup.sh` (install dependencies) and `scripts/check.sh` (lint or typecheck, unit tests, build).
- Add one small unit test that proves the test runner works.

**Business rules:** none yet.

**UI requirements:** none.

**Security requirements:** no secrets in the repository; `.gitignore` covers build output and env files.

**Out of scope:** any product feature.

**Required tests:** the test runner executes at least one passing unit test.

**Acceptance criteria:**
- [ ] `./scripts/setup.sh && ./scripts/check.sh` passes on a clean checkout.
- [ ] `README.md` explains how to run the project and the checks.

### APP-B002: First small feature

**Depends on:** APP-B001

**Objective:** Describe one small, visible feature here.

**Implementation:**
- ...

**Business rules:**
- ...

**UI requirements:**
- ...

**Security requirements:**
- ...

**Out of scope:**
- ...

**Required tests:**
- Unit tests for the new logic, including at least one negative case.

**Acceptance criteria:**
- [ ] ...

<!-- EXAMPLE END -->
