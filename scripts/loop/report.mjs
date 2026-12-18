// Posts a short owner report on the "Loop status" issue.
//   node report.mjs <event> [key=value ...]
// Events: started, merged, fix-round, needs-human, milestone-done, roadmap-done, loop-test, error
// Messages are in Urdu (reports.language = "ur") or English.
import { gh, ghAll, repo, owner, loadConfig, ensureLabel } from './github.mjs';

const [event, ...pairs] = process.argv.slice(2);
const v = Object.fromEntries(pairs.map((p) => [p.slice(0, p.indexOf('=')), p.slice(p.indexOf('=') + 1)]));
const cfg = loadConfig();
const server = process.env.GITHUB_SERVER_URL || 'https://github.com';
const link = (kind, n) => (n ? `${server}/${repo}/${kind}/${n}` : '');
const issue = link('issues', v.issue);
const pr = link('pull', v.pr);

const ur = {
  started: `🔨 کام شروع: ${v.title || ''}\n${issue}`,
  merged: `✅ مکمل اور merge ہو گیا: ${v.title || ''}\nPR: ${pr}\nکمٹ: \`${(v.sha || '').slice(0, 12)}\`\nاب لوپ اگلا کام خود اٹھائے گا۔`,
  'fix-round': `🔁 ریویو یا ٹیسٹ پاس نہیں ہوا، Claude درستی کر رہا ہے (راؤنڈ ${v.round || '?'}).\nPR: ${pr}\nوجہ: ${v.reason || ''}`,
  'needs-human': `⚠️ لوپ رک گیا ہے اور آپ کو دیکھنا ہوگا۔\nوجہ: ${v.reason || ''}\n${pr || issue}\nٹھیک کرنے کے بعد \`needs-human\` لیبل ہٹا دیں اور pick-next ورک فلو چلا دیں۔`,
  'milestone-done': `🏁 مائل اسٹون مکمل: ${v.title || ''}\nبراہِ کرم ایک بار چیک کر لیں۔ ٹھیک ہو تو اس ایشو پر \`approved\` لیبل لگا دیں، لوپ اگلا مائل اسٹون شروع کر دے گا:\n${issue}`,
  'roadmap-done': `🎉 پورا روڈ میپ مکمل ہو گیا۔ لوپ اب کوئی نیا کام نہیں اٹھائے گا۔`,
  'loop-test': `🧪 کنیکٹیوٹی ٹیسٹ: ${v.result === 'pass' ? 'کامیاب' : 'ناکام'}\n${v.reason || ''}\nPR: ${pr}\n(ٹیسٹ والا PR کبھی merge نہیں ہوتا، اسے بند کر دیا گیا ہے۔)`,
  error: `❌ لوپ میں خرابی: ${v.reason || ''}\n${v.run || ''}`,
};
const en = {
  started: `🔨 Started: ${v.title || ''}\n${issue}`,
  merged: `✅ Merged: ${v.title || ''}\nPR: ${pr}\nCommit: \`${(v.sha || '').slice(0, 12)}\`\nThe loop picks the next task by itself.`,
  'fix-round': `🔁 Review or tests did not pass; Claude is correcting it (round ${v.round || '?'}).\nPR: ${pr}\nReason: ${v.reason || ''}`,
  'needs-human': `⚠️ The loop stopped and needs you.\nReason: ${v.reason || ''}\n${pr || issue}\nAfter fixing it, remove the \`needs-human\` label and run the pick-next workflow.`,
  'milestone-done': `🏁 Milestone done: ${v.title || ''}\nPlease check it, then add the \`approved\` label here to start the next milestone:\n${issue}`,
  'roadmap-done': `🎉 The whole roadmap is done. The loop will not pick new work.`,
  'loop-test': `🧪 Connectivity test: ${v.result === 'pass' ? 'passed' : 'failed'}\n${v.reason || ''}\nPR: ${pr}\n(Test PRs are never merged; it was closed.)`,
  error: `❌ Loop error: ${v.reason || ''}\n${v.run || ''}`,
};
const text = (cfg.reports?.language === 'en' ? en : ur)[event];
if (!text) {
  console.error(`unknown report event: ${event}`);
  process.exit(1);
}
const mention = (cfg.reports?.mentionOwnerOn || []).includes(event) ? `@${owner} ` : '';

await ensureLabel('loop-status', 'C5DEF5', 'Issue where the loop posts reports for the owner');
let status = (await ghAll(`/repos/${repo}/issues?state=open&labels=loop-status`)).find((i) => !i.pull_request);
if (!status) {
  status = await gh(`/repos/${repo}/issues`, {
    method: 'POST',
    body: {
      title: 'Loop status',
      labels: ['loop-status'],
      body: 'The loop posts a short report here after each step. Subscribe to this issue to get every report by email.',
    },
  });
}
await gh(`/repos/${repo}/issues/${status.number}/comments`, { method: 'POST', body: { body: `${mention}${text}` } });
console.log(`Reported "${event}" on #${status.number}`);
