export const meta = {
  name: 'land',
  description: 'Land one worktree as code: a small agent runs homelab work land --json and waits; a fixer runs only on a conflict or a failed check',
  whenToUse: 'Any Workflow that lands branches, above all a build pool: workflow("land", {worktree, topic, verifyCmd?, timeout?, context?, maxFixes?}). worktree is the absolute worktree path, topic its name, context what a fixer needs to know about the project. Returns {outcome, landed, sha, conflicts, message, fixes, log}; landed is true for landed and ci-pending.',
  phases: [
    { title: 'Land', detail: 'homelab work land --json, run and waited on by a small agent' },
    { title: 'Fix', detail: 'only on a conflict or a failed check' },
  ],
}

// Why this exists (Viktor, 2026-12-30 token-cost plan, change 5): in one three-week build pool
// 537 land agents on the session model cost about $3.90 each. They merged, verified, polled
// their own background land for 10 to 25 minutes and closed the task; about 80% met no
// conflict and no red check. The land itself is code (`homelab work land`), so the model now
// only starts it and waits, on the smallest model, and judgement is spent on failures.

const a = args || {}
const abs = /^\/[\w./@+-]+$/
if (!abs.test(a.worktree || '') || !/^[\w.@+-]+$/.test(a.topic || '')) {
  throw new Error('args: {worktree: absolute path, topic: worktree name, verifyCmd?, timeout?, context?, maxFixes?}')
}
const MAX_FIXES = a.maxFixes == null ? 2 : a.maxFixes
const q = s => `'${String(s).replace(/'/g, `'\\''`)}'`

const OUTCOMES = ['landed', 'conflict', 'verify-failed', 'ci-failed', 'ci-pending', 'not-landed']
const RESULT = { type: 'object', required: ['outcome', 'landed', 'log'], properties: {
  outcome: { enum: OUTCOMES }, landed: { type: 'boolean' }, log: { type: 'string', description: 'the LOG= path printed in step 3' },
  sha: { type: 'string' }, conflicts: { type: 'array', items: { type: 'string' } }, message: { type: 'string' } } }
const FIXED = { type: 'object', required: ['fixed', 'note'], properties: {
  fixed: { type: 'boolean', description: 'true when a commit on the branch addresses the failure and the checks pass' },
  note: { type: 'string' } } }

// The result and log live outside the worktree, so they are never committed and never stop
// `homelab work clean`; $(id -un) keeps two users' lands of the same topic apart.
function landCmd(attempt) {
  const base = `/var/tmp/homelab-land-$(id -un)-${a.topic}-${attempt}`
  const flags = ['--json']
  if (a.verifyCmd) flags.push('--verify-cmd', q(a.verifyCmd))
  if (a.timeout) flags.push('--timeout', q(a.timeout))
  return {
    start: `cd ${q(a.worktree)} && rm -f "${base}.json" && ` +
      `setsid nohup homelab work land ${flags.join(' ')} > "${base}.json" 2> "${base}.log" < /dev/null & echo $! > "${base}.pid"`,
    wait: `timeout 55 bash -c "until [ -s ${base}.json ] || ! kill -0 \\$(cat ${base}.pid) 2>/dev/null; do sleep 5; done"`,
    read: `cat "${base}.json"; echo "LOG=${base}.log"`,
  }
}

async function land(attempt) {
  const c = landCmd(attempt)
  const r = await agent(
    `Run these shell commands with Bash. Run nothing else, edit nothing, fix nothing.\n\n` +
    `1. Start the land detached (it survives your turn ending):\n\`\`\`sh\n${c.start}\n\`\`\`\n` +
    `2. Wait for its result with this foreground command, repeated until it exits 0. It takes 1 to 30 minutes; never end your turn before it exits 0:\n\`\`\`sh\n${c.wait}\n\`\`\`\n` +
    `3. Read the result:\n\`\`\`sh\n${c.read}\n\`\`\`\nReturn the JSON fields unchanged and log as the LOG= path. If the JSON file is empty, the land died: return outcome not-landed, landed false, and the log's last 5 lines as message.`,
    { label: `land:${a.topic}:${attempt}`, phase: 'Land', schema: RESULT, model: 'haiku', effort: 'low' })
  return r
}

function fixPrompt(r) {
  const why = {
    'conflict': `Merging master stopped on conflicts in ${(r.conflicts || []).join(', ')}. The worktree is mid-merge. Resolve each file keeping both changes' intent, run the checks, and commit the merge.`,
    'verify-failed': `The land checks failed; nothing was pushed. Read the end of ${r.log}, find the cause, fix it on this branch if this change caused it, run the checks, and commit. If master itself is broken (the same check fails on origin/master), commit nothing and say so.`,
    'ci-failed': `The commit ${r.sha} is on master but its CI or apply failed. Read the end of ${r.log} and the pipeline it names, fix forward on this branch (it already contains the landed commit), run the checks, and commit. If the failure is not caused by this change, commit nothing and say so.`,
  }[r.outcome]
  return `${a.context ? a.context + '\n\n' : ''}You fix one failed land in the worktree ${a.worktree} (branch of ${a.topic}). ${why}\n` +
    `Do not run homelab work land, do not push, do not clean the worktree: the workflow lands again after you. ` +
    `Return fixed: true only when you made a commit and the checks pass.`
}

phase('Land')
let r = await land(1)
let fixes = 0
while (r && ['conflict', 'verify-failed', 'ci-failed'].includes(r.outcome) && fixes < MAX_FIXES) {
  fixes++
  log(`${a.topic}: ${r.outcome}, fixer ${fixes}/${MAX_FIXES}`)
  phase('Fix')
  const f = await agent(fixPrompt(r), { label: `fix:${a.topic}:${fixes}`, phase: 'Fix', schema: FIXED })
  if (!f || !f.fixed) { r = { ...r, message: `${r.message || ''}\nfixer: ${f ? f.note : 'returned nothing'}`.trim() }; break }
  phase('Land')
  r = await land(fixes + 1)
}
if (!r) throw new Error(`land:${a.topic}: the land agent returned nothing; see ${a.worktree}/.land-*.log`)
log(`${a.topic}: ${r.outcome}${r.sha ? ' ' + r.sha.slice(0, 8) : ''}`)
return { ...r, fixes }
