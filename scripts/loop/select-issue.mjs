// Chooses the next issue for the loop (outputs issue, title, loop_test), or outputs nothing if the loop waits.
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { gh, ghAll, repo, setOutput, loadConfig, ensureLabel, LABELS } from './github.mjs';
import { batchIdOf, chooseNext, hasLabel, safeTitle } from './lib.mjs';

const cfg = loadConfig();
const maxPerDay = Number(process.env.MAX_PRS_PER_DAY || cfg.limits?.maxPrsPerDay || 8);
const report = (...args) => execFileSync('node', ['scripts/loop/report.mjs', ...args], { stdio: 'inherit' });

function wait(reason) {
  console.log(`Loop waits: ${reason}`);
  setOutput('issue', '');
  process.exit(0);
}

for (const [name, color, description] of LABELS) await ensureLabel(name, color, description);

for (let step = 0; step < 20; step++) {
  const everything = await ghAll(`/repos/${repo}/issues?state=all`);
  const all = everything.filter((i) => !i.pull_request);
  const open = all.filter((i) => i.state === 'open');
  const prs = everything.filter((i) => i.pull_request && i.state === 'open');
  const milestones = await ghAll(`/repos/${repo}/milestones?state=open`);
  const today = new Date().toISOString().slice(0, 10);
  const made = await gh(
    `/search/issues?q=${encodeURIComponent(`repo:${repo} is:pr label:loop created:>=${today}`)}&per_page=1`,
  );

  const next = chooseNext({
    open,
    all,
    prs,
    milestones,
    prsToday: made.total_count,
    maxPerDay,
    milestoneApproval: cfg.gates?.milestoneApproval !== false,
  });

  if (next.action === 'wait') wait(next.reason);

  if (next.action === 'done') {
    // Announce completion once, and only if at least one roadmap batch was actually built.
    const builtBatches = all.filter((i) => i.state === 'closed' && batchIdOf(i.title));
    if (builtBatches.length === 0) wait('there are no ready issues yet (run roadmap-sync first)');
    const status = open.find((i) => hasLabel(i, 'loop-status'));
    const comments = status ? await ghAll(`/repos/${repo}/issues/${status.number}/comments`) : [];
    if (!comments.some((c) => c.body.includes('🎉'))) report('roadmap-done');
    wait(next.reason);
  }

  if (next.action === 'open-play-test') {
    const m = next.milestone;
    const created = await gh(`/repos/${repo}/issues`, {
      method: 'POST',
      body: {
        title: `Play test: ${m.title}`,
        milestone: m.number,
        labels: ['play-test'],
        body: [
          `All tasks in **${m.title}** are merged into \`main\`.`,
          '',
          'Please try the result. If it works, add the `approved` label to this issue and the loop',
          'starts the next milestone. If something is wrong, describe it in a new issue with the',
          '`ready` label and the same milestone; the loop fixes it before moving on.',
        ].join('\n'),
      },
    });
    report('milestone-done', `title=${safeTitle(m.title)}`, `issue=${created.number}`);
    wait(`opened a play test issue for "${m.title}"`);
  }

  if (next.action === 'close-milestone') {
    if (next.playTest)
      await gh(`/repos/${repo}/issues/${next.playTest.number}`, { method: 'PATCH', body: { state: 'closed' } });
    await gh(`/repos/${repo}/milestones/${next.milestone.number}`, { method: 'PATCH', body: { state: 'closed' } });
    console.log(`Milestone "${next.milestone.title}" closed.`);
    continue;
  }

  if (next.action === 'pick') {
    const pick = next.issue;
    mkdirSync('.loop', { recursive: true });
    // The issue text is data for the coding agent, not instructions to the workflow.
    writeFileSync('.loop/issue.md', `# ${pick.title}\n\n${pick.body || ''}\n`);
    console.log(`Picked #${pick.number}: ${pick.title}`);
    setOutput('issue', String(pick.number));
    setOutput('title', safeTitle(pick.title));
    setOutput('loop_test', hasLabel(pick, 'loop-test') ? 'true' : 'false');
    process.exit(0);
  }
}
wait('too many milestone steps in one run');
