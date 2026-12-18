// Pure functions used by the loop scripts. No network or file access here, so they can be unit tested.

export const labelNames = (item) => (item.labels || []).map((l) => (typeof l === 'string' ? l : l.name));
export const hasLabel = (item, name) => labelNames(item).includes(name);

export const BATCH_ID_RE = /\b([A-Z][A-Z0-9]*-B\d{3})\b/;

/** Batch ID at the start of an issue title, e.g. "APP-B004: Login page" -> "APP-B004". */
export function batchIdOf(title = '') {
  const m = String(title).match(/^\s*([A-Z][A-Z0-9]*-B\d{3})\b/);
  return m ? m[1] : null;
}

/** Batch IDs listed on the "Depends on" line of a batch body. */
export function depsOf(body = '') {
  const line = String(body)
    .split('\n')
    .find((l) => /depends on/i.test(l));
  if (!line) return [];
  return [...line.matchAll(/[A-Z][A-Z0-9]*-B\d{3}/g)].map((m) => m[0]);
}

/** Makes an issue title safe to use in a shell-built commit message or PR title. */
export function safeTitle(title = '') {
  return String(title)
    .replace(/[\r\n`$"'\\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);
}

/**
 * Parses docs/ROADMAP.md.
 *   ## M1: Milestone title          -> milestone
 *   ### APP-B001: Batch title       -> batch (body runs until the next ## or ###)
 * Returns { milestones: [{title, batches:[{id,title,body,deps}]}], errors: [string] }.
 */
export function parseRoadmap(markdown, prefix) {
  const milestones = [];
  const errors = [];
  const seen = new Set();
  let ms = null;
  let batch = null;
  const flush = () => {
    if (batch) {
      batch.body = batch.lines.join('\n').trim();
      batch.deps = depsOf(batch.body);
      delete batch.lines;
      batch = null;
    }
  };
  for (const line of String(markdown).split('\n')) {
    const m2 = line.match(/^##\s+(M\d+\b.*)$/);
    const m3 = line.match(/^###\s+([A-Z][A-Z0-9]*-B\d{3})\s*:\s*(.+?)\s*$/);
    if (m2) {
      flush();
      ms = { title: m2[1].trim(), batches: [] };
      milestones.push(ms);
    } else if (m3) {
      flush();
      const [, id, title] = m3;
      if (!ms) errors.push(`${id} is not under a "## M<n>: ..." milestone heading`);
      if (prefix && !id.startsWith(`${prefix}-`)) errors.push(`${id} does not use the project prefix ${prefix}`);
      if (seen.has(id)) errors.push(`${id} appears more than once`);
      seen.add(id);
      batch = { id, title, lines: [] };
      if (ms) ms.batches.push(batch);
    } else if (/^#{1,2}\s/.test(line)) {
      // Any other # or ## heading ends the current milestone, so notes sections hold no batches.
      flush();
      ms = null;
    } else if (batch) {
      batch.lines.push(line);
    }
  }
  flush();
  const ids = new Set(milestones.flatMap((m) => m.batches.map((b) => b.id)));
  for (const m of milestones)
    for (const b of m.batches)
      for (const d of b.deps) if (!ids.has(d)) errors.push(`${b.id} depends on unknown batch ${d}`);
  for (const m of milestones) if (m.batches.length === 0) errors.push(`milestone "${m.title}" has no batches`);
  return { milestones, errors };
}

const SKIP = ['in-progress', 'needs-human', 'play-test', 'stop', 'loop-status'];

function sortKey(issue) {
  // Batches in ID order first, then hand-made issues by number.
  const id = batchIdOf(issue.title);
  return id ? `0-${id}` : `1-${String(issue.number).padStart(8, '0')}`;
}

/**
 * Decides the loop's next step. Pure: the caller performs the returned action and may call again.
 *   input: { open: open issues (not PRs), all: issues in every state (not PRs), prs: open PRs,
 *            milestones: open milestones, prsToday, maxPerDay, milestoneApproval }
 *   returns one of:
 *     { action: 'wait', reason }
 *     { action: 'pick', issue }
 *     { action: 'open-play-test', milestone }
 *     { action: 'close-milestone', milestone, playTest }
 *     { action: 'done', reason }
 */
export function chooseNext({ open, all, prs, milestones, prsToday = 0, maxPerDay = 8, milestoneApproval = true }) {
  if (open.some((i) => hasLabel(i, 'stop'))) return { action: 'wait', reason: 'an open issue has the `stop` label' };
  if (prs.some((p) => hasLabel(p, 'loop'))) return { action: 'wait', reason: 'a loop PR is still open' };
  if (open.some((i) => hasLabel(i, 'in-progress'))) return { action: 'wait', reason: 'an issue is already in progress' };
  if (prsToday >= maxPerDay) return { action: 'wait', reason: `daily limit of ${maxPerDay} loop PRs reached` };

  const ready = (i) => hasLabel(i, 'ready') && !SKIP.some((s) => hasLabel(i, s));

  // A loop connectivity test always goes first.
  const test = open.filter((i) => hasLabel(i, 'loop-test') && ready(i)).sort((a, b) => a.number - b.number)[0];
  if (test) return { action: 'pick', issue: test };

  const openByBatch = new Map();
  for (const i of all) {
    const id = batchIdOf(i.title);
    if (id && i.state === 'open') openByBatch.set(id, i);
  }
  const blockedBy = (issue) => depsOf(issue.body).filter((d) => openByBatch.has(d) && d !== batchIdOf(issue.title));

  const sorted = [...milestones].sort((a, b) => a.title.localeCompare(b.title, 'en', { numeric: true }));
  for (const m of sorted) {
    const inMs = open.filter((i) => i.milestone && i.milestone.number === m.number);
    const tasks = inMs.filter((i) => !hasLabel(i, 'play-test') && !hasLabel(i, 'loop-status'));
    if (tasks.length > 0) {
      const candidates = tasks.filter(ready).sort((a, b) => sortKey(a).localeCompare(sortKey(b)));
      if (candidates.length === 0) return { action: 'wait', reason: `milestone "${m.title}" has open issues but none are ready` };
      const pick = candidates.find((i) => blockedBy(i).length === 0);
      if (!pick) {
        const c = candidates[0];
        return { action: 'wait', reason: `#${c.number} waits for ${blockedBy(c).join(', ')}` };
      }
      return { action: 'pick', issue: pick };
    }
    if (!milestoneApproval) return { action: 'close-milestone', milestone: m, playTest: null };
    const playTest = inMs.find((i) => hasLabel(i, 'play-test'));
    if (!playTest) return { action: 'open-play-test', milestone: m };
    if (!hasLabel(playTest, 'approved')) return { action: 'wait', reason: `waiting for the owner to approve "${playTest.title}"` };
    return { action: 'close-milestone', milestone: m, playTest };
  }

  // Issues outside any milestone, e.g. bug reports the owner labelled `ready`.
  const loose = open
    .filter((i) => !i.milestone && ready(i) && !hasLabel(i, 'loop-test'))
    .sort((a, b) => sortKey(a).localeCompare(sortKey(b)));
  const free = loose.find((i) => blockedBy(i).length === 0);
  if (free) return { action: 'pick', issue: free };
  return { action: 'done', reason: 'no open milestones or ready issues left: the roadmap is complete' };
}

/** True when a PR touches files only the owner may change. */
export function touchesProtected(files, patterns) {
  const res = patterns.map((p) => new RegExp(p));
  return files.filter((f) => res.some((r) => r.test(f)));
}

/**
 * What verify.yml does after CI and review.
 *   input: { ci: 'success'|'failure'|..., verdict: 'pass'|'fail'|'error'|'', protectedFiles: [],
 *            round, maxRounds, loopTest, fixTest, headChanged }
 *   returns { action: 'merge'|'fix'|'needs-human'|'test-passed', reason }
 */
export function decide({ ci, verdict, protectedFiles = [], round = 0, maxRounds = 3, loopTest = false, fixTest = false, headChanged = false }) {
  if (headChanged) return { action: 'needs-human', reason: 'the PR changed while it was being verified' };
  if (protectedFiles.length > 0)
    return { action: 'needs-human', reason: `the PR changes protected files: ${protectedFiles.join(', ')}` };
  if (verdict === 'error' || !verdict)
    return { action: 'needs-human', reason: 'the ChatGPT review could not run (check OPENAI_API_KEY and OPENAI_MODEL)' };
  if (fixTest && round === 0) return { action: 'fix', reason: 'loop test: one forced correction round' };
  if (ci === 'success' && verdict === 'pass') {
    if (loopTest) return { action: 'test-passed', reason: 'loop test passed; test PRs are never merged' };
    return { action: 'merge', reason: 'CI passed and the review passed' };
  }
  if (round >= maxRounds) return { action: 'needs-human', reason: `${maxRounds} correction rounds did not pass` };
  return { action: 'fix', reason: `CI = ${ci || 'unknown'}, review = ${verdict}` };
}

/** Highest round-N label on a PR. */
export function roundOf(pr) {
  const rounds = labelNames(pr)
    .map((l) => l.match(/^round-(\d+)$/))
    .filter(Boolean)
    .map((m) => Number(m[1]));
  return rounds.length ? Math.max(...rounds) : 0;
}

/** Review verdict after applying the severity rule: any critical or high finding fails the PR. */
export function finalVerdict(out, truncated) {
  if (truncated) return 'fail';
  const findings = Array.isArray(out?.findings) ? out.findings : [];
  const blocking = findings.some((f) => ['critical', 'high'].includes(String(f.severity).toLowerCase()));
  if (blocking) return 'fail';
  return out?.verdict === 'pass' ? 'pass' : 'fail';
}
