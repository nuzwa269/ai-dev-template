// Final step of verify.yml: merge, ask for a correction, or hand the PR to the owner.
// Env: PR, SHA (reviewed head), CI (job result), VERDICT, REPO, GH_TOKEN
import { execFileSync } from 'node:child_process';
import { gh, ghAll, repo, loadConfig, ensureLabel } from './github.mjs';
import { decide, hasLabel, roundOf, safeTitle, touchesProtected } from './lib.mjs';

const cfg = loadConfig();
const { PR: pr, SHA: sha, CI: ci, VERDICT: verdict } = process.env;
const run = (cmd, args) => execFileSync(cmd, args, { stdio: 'inherit' });
const report = (...args) => run('node', ['scripts/loop/report.mjs', ...args]);
const comment = (body) => gh(`/repos/${repo}/issues/${pr}/comments`, { method: 'POST', body: { body } });
const addLabel = (n, label) => gh(`/repos/${repo}/issues/${n}/labels`, { method: 'POST', body: { labels: [label] } });

const info = await gh(`/repos/${repo}/pulls/${pr}`);
if (info.state !== 'open') {
  console.log(`PR #${pr} is ${info.state}; nothing to do.`);
  process.exit(0);
}
const files = (await ghAll(`/repos/${repo}/pulls/${pr}/files`)).map((f) => f.filename);
const issueNo = (info.body || '').match(/(?:Closes|Fixes) #(\d+)/i)?.[1];
const round = roundOf(info);
const loopTest = hasLabel(info, 'loop-test');
const fixTest = hasLabel(info, 'loop-test-fix');

const result = decide({
  ci,
  verdict,
  protectedFiles: touchesProtected(files, cfg.protectedPaths || []),
  round,
  maxRounds: Number(cfg.limits?.maxFixRounds || 3),
  loopTest,
  fixTest,
  headChanged: !sha || info.head.sha !== sha,
});
console.log(`Decision for #${pr}: ${result.action} (${result.reason})`);
const title = safeTitle(info.title);

if (result.action === 'merge') {
  // --match-head-commit makes GitHub refuse the merge if anything was pushed after the review.
  run('gh', ['pr', 'merge', pr, '--repo', repo, '--squash', '--delete-branch', '--match-head-commit', sha]);
  const merged = await gh(`/repos/${repo}/pulls/${pr}`);
  if (!merged.merged) throw new Error(`PR #${pr} did not merge`);
  report('merged', `title=${title}`, `pr=${pr}`, `sha=${merged.merge_commit_sha}`);
  run('gh', ['workflow', 'run', 'pick-next.yml', '--repo', repo, '--ref', 'main']);
} else if (result.action === 'test-passed') {
  await comment('Loop connectivity test passed: Claude implemented the task, CI ran, and the supervisor reviewed it. Test PRs are never merged, so this one is closed.');
  run('gh', ['pr', 'close', pr, '--repo', repo, '--delete-branch']);
  if (issueNo) await gh(`/repos/${repo}/issues/${issueNo}`, { method: 'PATCH', body: { state: 'closed', state_reason: 'completed' } });
  report('loop-test', 'result=pass', `pr=${pr}`, `reason=round ${round}, reviewed ${sha.slice(0, 12)}`);
} else if (result.action === 'fix') {
  const next = round + 1;
  await ensureLabel(`round-${next}`, 'BFD4F2', 'Correction round');
  await addLabel(pr, `round-${next}`);
  if (fixTest && round === 0) {
    await comment(
      'Loop test correction request (forced): in the test file you created, add a second line that reads exactly `Correction round OK`.',
    );
  } else {
    await comment(`Correction round ${next}: CI = ${ci || 'unknown'}, supervisor review = ${verdict}. Fix the findings above.`);
  }
  report('fix-round', `round=${next}`, `pr=${pr}`, `reason=${result.reason}`);
  run('gh', ['workflow', 'run', 'fix.yml', '--repo', repo, '--ref', 'main', '-f', `pr=${pr}`]);
} else {
  await addLabel(pr, 'needs-human');
  if (issueNo) await addLabel(issueNo, 'needs-human');
  await comment(`The loop stopped: ${result.reason}. A person needs to look at this PR.`);
  report(loopTest ? 'loop-test' : 'needs-human', 'result=fail', `pr=${pr}`, `reason=${result.reason}`);
}
