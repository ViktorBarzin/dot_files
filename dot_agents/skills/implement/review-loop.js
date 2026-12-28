export const meta = {
  name: 'review-loop',
  description: 'Review a finished change until it is clean: delta review each round, unit tests each round, end-to-end once before landing',
  whenToUse: 'The implement skill calls it after the implement phase, as workflow("review-loop", args) or Workflow({name: "review-loop", args}). args: {ask, context?, repos: [{path, base, unit?, e2e?}], maxRounds?}. path is the worktree, base the ref the change started from (origin/master), unit the command run every round, e2e the command run once when the review is clean.',
  phases: [
    { title: 'Checkpoint', detail: 'snapshot each worktree as a git tree' },
    { title: 'Review', detail: 'unit tests and 3 reviewers in parallel, then triage' },
    { title: 'Fix', detail: 'one fixer per group of files' },
    { title: 'End-to-end', detail: 'once, when a round is clean' },
  ],
}

// Rules this script enforces, each from a run that went wrong (2026-12-27 agent-friction audit):
// - Rounds 2+ review only the change since the previous round's checkpoint. Full re-reviews
//   never converged: cloud spec 002 ran 11 rounds, basket reviewers re-read 117k lines a round.
// - Unit tests run every round; the end-to-end suite runs once, before landing.
// - An agent that returns nothing or an invalid result fails the run. It is never "no findings".
// - At most 3 review rounds, a hard cap (Viktor, 2026-12-28): a run still open after round 3
//   stops and lands nothing. maxRounds can only lower it. Design choices are never fixed by
//   agents: they come back in `decisions` for the caller to ask about. (An earlier version
//   kept fixing bugs to twice the cap; spec 002 ran 11 rounds when extensions stacked up.)

const a = args || {}
if (!a.ask || !Array.isArray(a.repos) || !a.repos.length) throw new Error('args: {ask, repos: [{path, base, unit?, e2e?}]}')
for (const r of a.repos) if (!/^\/[\w./-]+$/.test(r.path || '') || !/^[\w./-]+$/.test(r.base || '')) throw new Error(`bad repo ${JSON.stringify(r)}: path is absolute, base is a ref`)
const MAX = Math.min(a.maxRounds || 3, 3)
const ASK = `The user's ask, verbatim:\n${a.ask}\n${a.context ? `\nContext:\n${a.context}\n` : ''}`

const SHA = { type: 'string', pattern: '^[0-9a-f]{40}$' }
const CHECKPOINT = { type: 'object', required: ['repos'], properties: { repos: { type: 'array', items: {
  type: 'object', required: ['path', 'mergeBase', 'tree', 'files', 'lines', 'deltaLines'],
  properties: { path: { type: 'string' }, mergeBase: SHA, tree: SHA, files: { type: 'integer' }, lines: { type: 'integer' }, deltaLines: { type: 'integer' } } } } } }
const GATE = { type: 'object', required: ['command', 'exitCode', 'failures', 'tail'], properties: {
  command: { type: 'string' }, exitCode: { type: 'integer' },
  failures: { type: 'array', items: { type: 'string' }, description: 'one line per failing test or check' },
  tail: { type: 'string', description: 'last 40 lines of output' } } }
const FINDING = { type: 'object', required: ['severity', 'file', 'line', 'problem', 'scenario'], properties: {
  severity: { enum: ['CRITICAL', 'MAJOR', 'NIT'] }, file: { type: 'string' }, line: { type: 'integer' },
  problem: { type: 'string' }, scenario: { type: 'string', description: 'inputs or state, then the wrong output' } } }
const REVIEW = { type: 'object', required: ['reviewed', 'verdicts', 'findings'], properties: {
  reviewed: { type: 'array', items: { type: 'string' }, description: 'every diff command you ran, exactly as given' },
  verdicts: { type: 'array', items: { type: 'object', required: ['id', 'status'], properties: {
    id: { type: 'string' }, status: { enum: ['resolved', 'still_open'] }, note: { type: 'string' } } } },
  findings: { type: 'array', items: FINDING } } }
const TRIAGED = { type: 'object', required: ['findings'], properties: { findings: { type: 'array', items: {
  type: 'object', required: ['index', 'severity', 'inScope', 'kind'], properties: {
    index: { type: 'integer', description: 'position in the raw list' }, severity: { enum: ['CRITICAL', 'MAJOR', 'NIT'] },
    inScope: { type: 'boolean' }, kind: { enum: ['bug', 'design'] }, why: { type: 'string' },
    duplicateOf: { type: ['integer', 'null'], description: 'index of an earlier raw finding about the same defect' } } } } } }
// Ids are an enum of the group's own, so a fixer cannot answer with prose where an id belongs.
const fixedSchema = ids => ({ type: 'object', required: ['fixed', 'disputed'], properties: {
  fixed: { type: 'array', items: { type: 'object', required: ['id', 'note'], properties: { id: { enum: ids }, note: { type: 'string' } } } },
  disputed: { type: 'array', items: { type: 'object', required: ['id', 'reason'], properties: { id: { enum: ids }, reason: { type: 'string' } } } } } })

// An agent that dies (null) or returns something that fails `check` gets one retry, then the run fails.
async function must(label, run, check) {
  for (const attempt of [1, 2]) {
    const r = await run(attempt === 1 ? label : `${label}:retry`)
    const why = r == null ? 'returned nothing' : check(r)
    if (!why) return r
    log(`${label}: ${why}${attempt === 1 ? ', retrying once' : ''}`)
  }
  throw new Error(`${label} failed twice; the round is not clean and nothing may land`)
}

const q = s => `'${s}'`
function checkpointCmd(r, prev) {
  return `cd ${q(r.path)} && mb=$(git merge-base ${q(r.base)} HEAD) && idx=$(mktemp) && cp "$(git rev-parse --git-path index)" "$idx" && ` +
    `GIT_INDEX_FILE="$idx" git add -A && tree=$(GIT_INDEX_FILE="$idx" git write-tree) && rm -f "$idx" && ` +
    `files=$(git diff --numstat "$mb" "$tree" | wc -l) && lines=$(git diff --numstat "$mb" "$tree" | awk '{n+=$1+$2} END {print n+0}') && ` +
    `delta=$(git diff --numstat ${prev ? q(prev) : '"$mb"'} "$tree" | awk '{n+=$1+$2} END {print n+0}') && ` +
    `printf '{"path":"%s","mergeBase":"%s","tree":"%s","files":%s,"lines":%s,"deltaLines":%s}\\n' ${q(r.path)} "$mb" "$tree" "$files" "$lines" "$delta"`
}

function checkpoint(round, prev) {
  const cmds = a.repos.map(r => checkpointCmd(r, prev && prev.get(r.path)))
  return must(`checkpoint:r${round}`, label => agent(
    `Run each command below with Bash, one call each, and return the JSON line each prints, values unchanged, as repos[]. ` +
    `It snapshots the worktree into a git tree through a temporary index; the real index is not touched. Run nothing else.\n\n` +
    cmds.map(c => '```sh\n' + c + '\n```').join('\n'),
    { label, phase: 'Checkpoint', schema: CHECKPOINT, effort: 'low' }),
    res => a.repos.every(r => res.repos.some(x => x.path === r.path)) ? null : 'a repo is missing from the result')
}

function gate(kind, r, round) {
  const cmd = r[kind]
  return must(`${kind}:r${round}:${r.path.split('/').pop()}`, label => agent(
    `In ${r.path}, run this ${kind === 'e2e' ? 'end-to-end' : 'unit'} test command once and report what happened:\n\n` +
    '```sh\n' + cmd + '\n```\n\n' +
    `Run it in the foreground with the Bash timeout at 600000 ms, with its output and exit code also written to a log file. ` +
    `If it is moved to the background (it can run longer, or a build gate queues it), wait for its exit with repeated ` +
    `foreground Bash calls of \`timeout 55 bash -c 'until <it has exited>; do sleep 5; done'\` (a guard refuses waits over 60 s), ` +
    `as many as it takes. Never end your turn before it exits: your final answer is the result. Do not edit any file or re-run to get a pass. ` +
    `Return command exactly as given, the real exit code, one line per failing test or check, and the last 40 lines.`,
    { label, phase: kind === 'e2e' ? 'End-to-end' : 'Review', schema: GATE }),
    res => res.command.trim() !== cmd.trim() ? 'ran a different command' : res.exitCode !== 0 && !res.failures.length ? 'failed with no failure listed' : null)
}

const LENSES = {
  code: 'Code: correctness, reuse, simplification, efficiency.' +
    ' In round 1 you may run the /code-review skill; in later rounds apply its rubric to the diff below only, since that skill reads the whole change.',
  interface: 'Interface: whatever a human touches. A UI: drive the real page and screenshot it. A CLI: flags, help text, errors, output shape.' +
    ' A library: the public API. Infra: what an operator sees when it breaks.',
  bugs: 'Bugs and improvements: edge cases, failure modes, data assumptions, concurrency, anything the code and interface lenses miss.',
}
const RULES = `Rules:
- Every finding has a severity (CRITICAL, MAJOR or NIT), a file, a line and a concrete failure scenario: inputs or state, then the wrong output. A finding with no failure scenario is a NIT.
- Flag code, guards and tests the change does not need: say whether to delete, trim or fold them. Favor the smallest fix.
- Ask for a test only by naming the realistic regression it catches and why existing checks miss it.
- Run every diff command listed and return each, exactly as given, in reviewed[].`

function reviewBrief(lens, round, cps, prev, carried) {
  const diffs = a.repos.map(r => {
    const c = cps.get(r.path)
    return `git -C ${q(r.path)} diff ${round === 1 ? c.mergeBase : prev.get(r.path)} ${c.tree}`
  })
  const mine = carried.filter(f => f.lens === lens)
  const scope = round === 1
    ? 'This is round 1: review the whole change.'
    : `This is follow-up round ${round}. The diffs below are ONLY what changed since the last review. ` +
      `For each open finding below, return a verdict: resolved or still_open. Raise new findings only on the changed code; ` +
      `a serious bug you see elsewhere goes in with "(out of scope)" at the start of its problem.\n\nOpen findings:\n` +
      (mine.length ? mine.map(f => `- ${f.id} [${f.severity}] ${f.file}:${f.line} ${f.problem}` +
        (f.dispute ? `\n  The fixer disputed it: ${f.dispute}` : '')).join('\n') : '(none)')
  return { diffs, prompt: `${ASK}\nYou are the ${lens} reviewer. ${LENSES[lens]}\n\n${scope}\n\nDiff commands (the trees are snapshots; read files in the worktree for context):\n` +
    diffs.map(d => '```sh\n' + d + '\n```').join('\n') + `\n\n${RULES}` }
}

function triage(round, raw, cps) {
  return must(`triage:r${round}`, label => agent(
    `${ASK}\nYou triage review round ${round}. Check each raw finding against the code (worktrees: ${a.repos.map(r => r.path).join(', ')}) ` +
    `and set its final severity, scope and kind. Return one entry per raw finding, by index. ` +
    `When two reviewers report the same defect, set duplicateOf on the later one to the earlier one's index.\n` +
    `- Rare edge cases, hypothetical futures and a bare "add a test" are NITs whatever their label.\n` +
    `- In scope: the ask, or a defect this change introduced. Out of scope: a pre-existing issue, an extra feature, a refactor nobody asked for.\n` +
    `- kind "design": a choice between valid behaviours that the ask and the context do not settle, which only the user can make. ` +
    `Everything with one right answer, however large the fix, is kind "bug".\n\nRaw findings:\n` +
    raw.map((f, i) => `${i}. [${f.severity}] (${f.lens}) ${f.file}:${f.line} ${f.problem}\n   Scenario: ${f.scenario}`).join('\n'),
    { label, phase: 'Review', schema: TRIAGED }),
    res => raw.every((_, i) => res.findings.some(t => t.index === i)) ? null : 'not every raw finding was triaged')
}

function fixGroups(open) {
  const byFile = new Map()
  for (const f of open) byFile.set(f.file, [...(byFile.get(f.file) || []), f])
  const groups = Array.from({ length: Math.min(6, byFile.size) }, () => [])
  ;[...byFile.values()].forEach((fs, i) => groups[i % groups.length].push(...fs))
  return groups
}

function fix(round, group, i) {
  const ids = group.map(f => f.id)
  return must(`fix:r${round}:${i + 1}`, label => agent(
    `${ASK}\nFix these review findings in the worktrees (${a.repos.map(r => r.path).join(', ')}). Other fixers own other files at the same time, ` +
    `so edit only the files named here unless a fix cannot work without another one; then say so in the dispute. ` +
    `Make the smallest change that removes each failure scenario. Dispute a finding, with the reason, when it is wrong. Answer every finding by its id. Do not commit.\n\n` +
    group.map(f => `- ${f.id} [${f.severity}] ${f.file}:${f.line} ${f.problem}\n  Scenario: ${f.scenario}`).join('\n'),
    { label, phase: 'Fix', schema: fixedSchema(ids) }),
    res => ids.every(id => res.fixed.some(f => f.id === id) || res.disputed.some(d => d.id === id)) ? null : 'a finding is neither fixed nor disputed')
}

const history = []
let prev = null, carried = [], decisions = [], nits = [], outOfScope = [], baseLines = 0
for (let round = 1; ; round++) {
  phase('Checkpoint')
  const cps = new Map((await checkpoint(round, prev)).repos.map(c => [c.path, c]))
  const lines = [...cps.values()].reduce((n, c) => n + c.lines, 0)
  const delta = [...cps.values()].reduce((n, c) => n + c.deltaLines, 0)
  const files = [...cps.values()].reduce((n, c) => n + c.files, 0)
  // One file and under 20 lines: no review loop; the caller goes straight to its own verification.
  if (round === 1 && files === 1 && lines < 20) return { converged: true, reason: 'small', rounds: 0, history: [{ round, files, lines }] }
  if (round === 1) baseLines = lines
  else if (lines > 2 * baseLines && lines - baseLines > 200) {
    history.push({ round, lines, delta })
    return { converged: false, reason: 'growth', rounds: round, history, open: carried, decisions, nits, outOfScope }
  }

  phase('Review')
  const units = a.repos.filter(r => r.unit)
  const [gates, ...reviews] = await Promise.all([
    Promise.all(units.map(r => gate('unit', r, round))),
    ...Object.keys(LENSES).map(lens => {
      const b = reviewBrief(lens, round, cps, prev, carried)
      return must(`review:${lens}:r${round}`, label => agent(b.prompt, { label, phase: 'Review', schema: REVIEW }), res => {
        const missing = b.diffs.filter(d => !res.reviewed.some(x => x.trim() === d))
        return missing.length ? `did not run ${missing.join('; ')}` : null
      }).then(res => ({ lens, ...res }))
    }),
  ])

  // A carried finding stays open unless its reviewer says resolved; a missing verdict is not a resolution.
  carried = carried.filter(f => {
    const v = reviews.find(r => r.lens === f.lens).verdicts.find(x => x.id === f.id)
    return !v || v.status !== 'resolved'
  })
  const raw = reviews.flatMap(r => r.findings.map(f => ({ ...f, lens: r.lens })))
  const triaged = raw.length ? (await triage(round, raw, cps)).findings : []
  triaged.filter(t => t.duplicateOf == null).forEach((t, n) => {
    const f = { ...raw[t.index], severity: t.severity, kind: t.kind, why: t.why, id: `r${round}-${n + 1}` }
    if (!t.inScope) outOfScope.push(f)
    else if (t.severity === 'NIT') nits.push(f)
    else if (t.kind === 'design') decisions.push(f)
    else carried.push(f)
  })
  const unitFindings = gates.filter(g => g.exitCode !== 0).flatMap((g, n) => g.failures.map((x, k) => ({
    id: `r${round}-unit-${n + 1}-${k + 1}`, lens: 'gate', severity: 'CRITICAL', kind: 'bug', file: '(tests)', line: 0,
    problem: `unit tests fail: ${x}`, scenario: `\`${g.command}\` exits ${g.exitCode}; tail:\n${g.tail}` })))
  let open = [...carried, ...unitFindings]
  history.push({ round, lines, delta, open: open.length, unitFailures: unitFindings.length, decisions: decisions.length })
  log(`round ${round}: ${lines} lines in the change, ${delta} reviewed this round, ${open.length} open, ${decisions.length} design questions`)

  if (!open.length) {
    const e2es = a.repos.filter(r => r.e2e)
    if (!e2es.length) return { converged: true, rounds: round, history, e2e: 'none', decisions, nits, outOfScope }
    phase('End-to-end')
    const runs = await Promise.all(e2es.map(r => gate('e2e', r, round)))
    const e2eFailures = runs.filter(g => g.exitCode !== 0).flatMap((g, n) => g.failures.map((x, k) => ({
      id: `r${round}-e2e-${n + 1}-${k + 1}`, lens: 'gate', severity: 'CRITICAL', kind: 'bug', file: '(e2e)', line: 0,
      problem: `end-to-end fails: ${x}`, scenario: `\`${g.command}\` exits ${g.exitCode}; tail:\n${g.tail}` })))
    if (!e2eFailures.length) return { converged: true, rounds: round, history, e2e: 'passed', decisions, nits, outOfScope }
    open = e2eFailures
  }

  // The cap is hard: findings still open after the last round go back to the caller.
  if (round >= MAX) {
    return { converged: false, reason: 'cap', rounds: round, history, open, decisions, nits, outOfScope }
  }

  phase('Fix')
  const fixes = await Promise.all(fixGroups(open).map((g, i) => fix(round, g, i)))
  const disputes = new Map(fixes.flatMap(f => f.disputed.map(d => [d.id, d.reason])))
  carried = carried.map(f => disputes.has(f.id) ? { ...f, dispute: disputes.get(f.id) } : f)
  prev = new Map([...cps.values()].map(c => [c.path, c.tree]))
}
