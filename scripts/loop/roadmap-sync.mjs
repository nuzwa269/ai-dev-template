// Turns docs/ROADMAP.md into GitHub milestones and issues.
//   DRY_RUN=true  -> only prints what it would create (default)
//   DRY_RUN=false -> creates missing milestones and issues with the `ready` label
// Idempotent: a batch whose ID already exists in any issue title (open or closed) is skipped,
// so running it twice never creates duplicates. Existing issues are never edited.
import { readFileSync } from 'node:fs';
import { gh, ghAll, repo, loadConfig, ensureLabel, LABELS } from './github.mjs';
import { batchIdOf, parseRoadmap } from './lib.mjs';

const dryRun = process.env.DRY_RUN !== 'false';
const cfg = loadConfig();
const prefix = cfg.project?.prefix;
const { milestones, errors } = parseRoadmap(readFileSync('docs/ROADMAP.md', 'utf8'), prefix);

if (errors.length) {
  console.error('docs/ROADMAP.md has problems:\n- ' + errors.join('\n- '));
  process.exit(1);
}
if (milestones.length === 0) {
  console.error('docs/ROADMAP.md has no "## M<n>: ..." milestones with "### PREFIX-B001: ..." batches.');
  process.exit(1);
}

const issues = (await ghAll(`/repos/${repo}/issues?state=all`)).filter((i) => !i.pull_request);
const existing = new Set(issues.map((i) => batchIdOf(i.title)).filter(Boolean));
const ghMilestones = await ghAll(`/repos/${repo}/milestones?state=all`);

if (!dryRun) for (const [name, color, description] of LABELS) await ensureLabel(name, color, description);

let created = 0;
for (const m of milestones) {
  let ms = ghMilestones.find((x) => x.title === m.title);
  const todo = m.batches.filter((b) => !existing.has(b.id));
  if (todo.length === 0) {
    console.log(`= ${m.title}: all ${m.batches.length} batches already exist`);
    continue;
  }
  if (ms && ms.state === 'closed') {
    console.log(`! ${m.title}: milestone is closed; skipping ${todo.map((b) => b.id).join(', ')}`);
    continue;
  }
  if (!ms) {
    console.log(`+ milestone ${m.title}`);
    if (!dryRun) ms = await gh(`/repos/${repo}/milestones`, { method: 'POST', body: { title: m.title } });
  }
  for (const b of todo) {
    console.log(`  + issue ${b.id}: ${b.title}${b.deps.length ? ` (after ${b.deps.join(', ')})` : ''}`);
    if (dryRun) continue;
    await gh(`/repos/${repo}/issues`, {
      method: 'POST',
      body: {
        title: `${b.id}: ${b.title}`,
        milestone: ms.number,
        labels: ['ready'],
        body: `${b.body}\n\n---\n_Batch ${b.id} from docs/ROADMAP.md, milestone ${m.title}._`,
      },
    });
    created++;
  }
}
console.log(dryRun ? 'Dry run: nothing was created.' : `Created ${created} issues.`);
