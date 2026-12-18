// Small GitHub REST helper for the loop scripts (runs inside GitHub Actions).
import { appendFileSync, readFileSync } from 'node:fs';

const token = process.env.GH_TOKEN || process.env.GITHUB_TOKEN;
export const repo = process.env.REPO || process.env.GITHUB_REPOSITORY;
export const owner = (repo || '').split('/')[0];

export async function gh(path, { method = 'GET', body, accept } = {}) {
  const res = await fetch(`https://api.github.com${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: accept || 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status}: ${await res.text()}`);
  if (res.status === 204) return null;
  const type = res.headers.get('content-type') || '';
  return type.includes('json') ? res.json() : res.text();
}

/** GET every page of a list endpoint (up to 20 pages of 100). */
export async function ghAll(path) {
  const out = [];
  const sep = path.includes('?') ? '&' : '?';
  for (let page = 1; page <= 20; page++) {
    const items = await gh(`${path}${sep}per_page=100&page=${page}`);
    out.push(...items);
    if (items.length < 100) break;
  }
  return out;
}

export function setOutput(name, value) {
  const file = process.env.GITHUB_OUTPUT;
  const line = `${name}<<__EOF__\n${value}\n__EOF__\n`;
  if (file) appendFileSync(file, line);
  else process.stdout.write(line);
}

export function loadConfig() {
  return JSON.parse(readFileSync('loop.config.json', 'utf8'));
}

/** Creates a label if it does not exist yet. */
export async function ensureLabel(name, color, description = '') {
  try {
    await gh(`/repos/${repo}/labels`, { method: 'POST', body: { name, color, description } });
  } catch (err) {
    if (!String(err.message).includes('422')) throw err; // 422 = already exists
  }
}

export const LABELS = [
  ['ready', '0E8A16', 'The loop may pick this issue'],
  ['in-progress', 'FBCA04', 'The loop is implementing this issue'],
  ['loop', '5319E7', 'Pull request opened by the loop'],
  ['needs-human', 'D93F0B', 'The loop stopped here; the owner needs to look'],
  ['play-test', '1D76DB', 'Milestone check by the owner'],
  ['approved', '0E8A16', 'Owner approved this play test'],
  ['stop', 'B60205', 'Any open issue with this label pauses the loop'],
  ['loop-status', 'C5DEF5', 'Issue where the loop posts reports for the owner'],
  ['loop-test', 'BFDADC', 'Connectivity test task; its PR is never merged'],
  ['loop-test-fix', 'BFDADC', 'Connectivity test that also forces one correction round'],
];
