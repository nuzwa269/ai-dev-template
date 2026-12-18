import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  batchIdOf,
  chooseNext,
  decide,
  depsOf,
  finalVerdict,
  parseRoadmap,
  roundOf,
  safeTitle,
  touchesProtected,
} from '../lib.mjs';

const L = (...names) => names.map((name) => ({ name }));
const M1 = { number: 1, title: 'M1: Foundation' };
const M2 = { number: 2, title: 'M2: Features' };
const issue = (number, title, labels = [], extra = {}) => ({
  number,
  title,
  state: 'open',
  labels: L(...labels),
  milestone: M1,
  body: '',
  ...extra,
});
const base = (open, extra = {}) => ({ open, all: open, prs: [], milestones: [M1, M2], ...extra });

test('batchIdOf and depsOf', () => {
  assert.equal(batchIdOf('APP-B004: Login page'), 'APP-B004');
  assert.equal(batchIdOf('Fix the login page'), null);
  assert.deepEqual(depsOf('**Depends on:** APP-B001, APP-B002\nother APP-B009'), ['APP-B001', 'APP-B002']);
  assert.deepEqual(depsOf('**Depends on:** none'), []);
});

test('safeTitle strips shell-sensitive characters', () => {
  assert.equal(safeTitle('a `rm` $(x) "q"\nb'), 'a rm (x) q b');
});

test('parseRoadmap reads milestones, batches and dependencies', () => {
  const md = [
    '# Roadmap',
    '## M1: Foundation',
    '### APP-B001: Scaffold',
    '**Depends on:** none',
    'body one',
    '### APP-B002: Login',
    '**Depends on:** APP-B001',
    '## M2: Features',
    '### APP-B003: Reports',
    '## Notes',
    'free text, not a batch',
  ].join('\n');
  const { milestones, errors } = parseRoadmap(md, 'APP');
  assert.deepEqual(errors, []);
  assert.equal(milestones.length, 2);
  assert.deepEqual(milestones[0].batches.map((b) => b.id), ['APP-B001', 'APP-B002']);
  assert.deepEqual(milestones[0].batches[1].deps, ['APP-B001']);
  assert.match(milestones[0].batches[0].body, /body one/);
});

test('parseRoadmap reports duplicates, wrong prefix, unknown deps and orphan batches', () => {
  const md = [
    '### APP-B000: Orphan',
    '## M1: A',
    '### APP-B001: One',
    '### APP-B001: Again',
    '### XYZ-B002: Wrong prefix',
    '**Depends on:** APP-B099',
  ].join('\n');
  const { errors } = parseRoadmap(md, 'APP');
  assert.equal(errors.length, 4);
});

test('the shipped example roadmap parses cleanly', () => {
  const cfg = JSON.parse(readFileSync(new URL('../../../loop.config.json', import.meta.url), 'utf8'));
  const md = readFileSync(new URL('../../../docs/ROADMAP.md', import.meta.url), 'utf8');
  const { milestones, errors } = parseRoadmap(md, cfg.project.prefix);
  assert.deepEqual(errors, []);
  assert.ok(milestones.length >= 1);
});

test('chooseNext waits on stop, open loop PR, in-progress and daily limit', () => {
  assert.equal(chooseNext(base([issue(1, 'x', ['stop'])])).action, 'wait');
  assert.equal(chooseNext({ ...base([issue(1, 'APP-B001: a', ['ready'])]), prs: [{ number: 9, labels: L('loop') }] }).action, 'wait');
  assert.equal(chooseNext(base([issue(1, 'APP-B001: a', ['ready', 'in-progress'])])).action, 'wait');
  assert.equal(chooseNext({ ...base([issue(1, 'APP-B001: a', ['ready'])]), prsToday: 8, maxPerDay: 8 }).action, 'wait');
});

test('chooseNext picks batches in ID order and respects dependencies', () => {
  const b2 = issue(5, 'APP-B002: second', ['ready'], { body: '**Depends on:** APP-B001' });
  const b1 = issue(9, 'APP-B001: first', ['ready']);
  assert.equal(chooseNext(base([b2, b1])).issue.number, 9);

  const b1blocked = issue(9, 'APP-B001: first', ['needs-human']);
  const r = chooseNext(base([b2, b1blocked]));
  assert.equal(r.action, 'wait');
  assert.match(r.reason, /APP-B001/);
});

test('chooseNext runs loop tests first', () => {
  const t = issue(20, 'LOOP-TEST: hello', ['ready', 'loop-test'], { milestone: null });
  assert.equal(chooseNext(base([issue(1, 'APP-B001: a', ['ready']), t])).issue.number, 20);
});

test('chooseNext milestone gate: play test, approval, close', () => {
  const empty = base([]);
  assert.deepEqual(chooseNext(empty).action, 'open-play-test');
  const pt = issue(30, 'Play test: M1', ['play-test']);
  assert.equal(chooseNext(base([pt])).action, 'wait');
  const ok = issue(30, 'Play test: M1', ['play-test', 'approved']);
  const r = chooseNext(base([ok]));
  assert.equal(r.action, 'close-milestone');
  assert.equal(r.playTest.number, 30);
  assert.equal(chooseNext({ ...empty, milestoneApproval: false }).action, 'close-milestone');
});

test('chooseNext is done when nothing is left', () => {
  assert.equal(chooseNext({ open: [], all: [], prs: [], milestones: [] }).action, 'done');
});

test('touchesProtected', () => {
  const p = ['^\\.github/', '^CLAUDE\\.md$'];
  assert.deepEqual(touchesProtected(['src/a.ts', '.github/workflows/ci.yml', 'docs/CLAUDE.md'], p), ['.github/workflows/ci.yml']);
});

test('decide', () => {
  const ok = { ci: 'success', verdict: 'pass' };
  assert.equal(decide(ok).action, 'merge');
  assert.equal(decide({ ...ok, headChanged: true }).action, 'needs-human');
  assert.equal(decide({ ...ok, protectedFiles: ['.github/x'] }).action, 'needs-human');
  assert.equal(decide({ ci: 'success', verdict: 'error' }).action, 'needs-human');
  assert.equal(decide({ ci: 'failure', verdict: 'pass', round: 0 }).action, 'fix');
  assert.equal(decide({ ci: 'success', verdict: 'fail', round: 3, maxRounds: 3 }).action, 'needs-human');
  assert.equal(decide({ ...ok, loopTest: true }).action, 'test-passed');
  assert.equal(decide({ ...ok, loopTest: true, fixTest: true, round: 0 }).action, 'fix');
  assert.equal(decide({ ...ok, loopTest: true, fixTest: true, round: 1 }).action, 'test-passed');
});

test('roundOf and finalVerdict', () => {
  assert.equal(roundOf({ labels: L('loop', 'round-1', 'round-2') }), 2);
  assert.equal(roundOf({ labels: L('loop') }), 0);
  assert.equal(finalVerdict({ verdict: 'pass', findings: [] }, false), 'pass');
  assert.equal(finalVerdict({ verdict: 'pass', findings: [{ severity: 'High' }] }, false), 'fail');
  assert.equal(finalVerdict({ verdict: 'pass', findings: [{ severity: 'low' }] }, false), 'pass');
  assert.equal(finalVerdict({ verdict: 'pass' }, true), 'fail');
});
