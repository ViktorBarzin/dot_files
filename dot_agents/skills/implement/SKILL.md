---
name: implement
description: "Build a feature, fix a bug, or ship a spec or ticket. Worktree, a Workflow that reviews its own output until it is clean, and evidence a human can look at."
---

# Implement

Build what the user described. Three things are not optional: the work happens
in a worktree, the build and review run as one Workflow, and you look at the
finished thing before you claim it works.

## 1. Worktree before the first edit

From inside the repo that owns the change:

```sh
homelab work start <topic>
```

It fetches, reads the real remote, creates `.worktrees/<topic>` on
`<os-user>/<topic>`, and carries the git-crypt filter flags. Enter it with
`EnterWorktree`. A shared checkout is never the workbench.

## 2. One Workflow does the build

Load the `workflow-authoring` skill before writing the script; it is the
authority on the API. Size every phase to the task and ignore the ambient
"under 15 agents" guideline. This skill is the instruction to spend what the
work needs.

| phase | agents | what they do |
|---|---|---|
| Research | 1 for an obvious one-file change, 3 or more across services | Read the callers, the blast radius, the existing patterns, the failure modes. Return the file partition for the next phase. |
| Implement | one per disjoint file set | Write the code. `/tdd` at agreed seams, red before green. |
| Review | the `review-loop` Workflow | Section 3. |

Implementers share one worktree, so **their file sets must not overlap**. The
research phase returns the partition and the script asserts it is disjoint
before spawning. If the work cannot be partitioned cleanly, run the
implementers one at a time.

Sketch, not gospel:

```js
export const meta = {
  name: 'implement-<topic>',
  description: '<what this builds>',
  phases: [{ title: 'Research' }, { title: 'Implement' }],
}

const plan = await agent(RESEARCH_BRIEF, { phase: 'Research', schema: PLAN_SCHEMA })
await parallel(plan.partition.map(p => () =>
  agent(implementBrief(p), { label: `impl:${p.owner}`, phase: 'Implement' })))

return await workflow('review-loop', {
  ask: ASK,                       // the user's words, verbatim
  context: '<spec paths, where things live, constraints>',
  repos: [{ path: WORKTREE, base: 'origin/master',
            unit: '<lint, types and unit tests of the touched packages>',
            e2e: '<the slow suite: kind, playwright; omit if none>' }],
})
```

## 3. The review loop

The loop is the saved Workflow `review-loop` (`review-loop.js` beside this
file). Call it; never write your own review loop. Hand it the ask verbatim,
one entry per worktree, and two test commands: `unit` runs every round,
`e2e` runs once when a round comes back clean. Put a slow or heavy command
under `flock` when other sessions share the machine. A one-file change under
20 lines skips review on its own (`reason: 'small'`).

What it does, so you can read its result:

- Round 1 reviews the whole change. Later rounds review only the change since
  the previous round's checkpoint, plus the findings still open. Full
  re-reviews never converged: one spec ran 11 rounds.
- Three reviewers (code, interface, bugs) and the unit tests run in parallel.
  One triage agent sets each finding's severity, scope and kind. Fixers act
  only on in-scope CRITICAL and MAJOR bugs.
- A reviewer, gate, triage or fixer that returns nothing or an invalid result
  fails the run. A thrown run is not clean: land nothing and fix or rerun it.
- It runs at most 3 review rounds, a hard cap; `maxRounds` can only lower
  it. A diff that grows past twice round 1's size and 200 lines more stops
  it as scope creep.

It returns `{converged, reason, rounds, history, open, decisions, nits,
outOfScope}`. Then:

- `decisions` are design choices the ask does not settle; agents never pick
  one. Ask Viktor about these, and only these, in one AskUserQuestion, then
  run the loop again with his answers in `context`.
- `converged: false` with only bugs open means the loop stalled: land
  nothing, keep the worktree, and report `history` (size and open count per
  round) with what is still open. Never offer Viktor more rounds as an
  option: the cap is his rule (2026-12-28), and extensions he took on
  that offer ran spec 002 to 11 rounds.
- `outOfScope` and `nits` go in the summary as plain lists; an out-of-scope
  CRITICAL or MAJOR leads it. Do not file them anywhere unless asked.

## 4. Evidence, before you say it works

You produce this after the loop converges, whatever the interface reviewer
looked at. A green test suite is not this.

| changed | evidence |
|---|---|
| a web UI or page | drive the real URL, screenshot to a path you own, and READ the screenshot back |
| Android, phone, tablet | the shared emulator (`presence claim service:android-emulator`, then `adb connect <address>` (find it with `homelab how "android emulator"`), or noVNC at android-emulator.viktorbarzin.me), never a desktop browser at phone width |
| iOS or Safari | `homelab ios shot out.png --url <url>`, then read the screenshot back |
| a CLI or a homelab verb | run the built binary against the live stack, paste what it printed |
| infra or Terraform | the live resource after rollout (`homelab k8s get`, `net check`), never plan output |
| a query, migration or data change | run it against the real data and show the rows |

Waiting is part of the check: `homelab deploy wait`, `homelab ci watch`,
`homelab k8s rollout-status`, or a `Monitor` until-loop. Never `sleep`.

No instrument exists for part of it? Say so in the same breath as the claim:
what you checked, what you did not, and what would settle it.

## 5. Land it

```sh
homelab work land --verify-cmd "<the repo's test command>"
homelab work clean <topic>
```

`land` merges master in, runs the verify command, pushes `HEAD:master` and
watches CI. Pass `--verify-cmd` unless the repo root has a `go.mod`. CI green
means a pipeline *containing* your commit went green, so check ancestry: a busy
repo cancels your pipeline when the next push lands.

Inside a Workflow that lands branches (a build pool, a loop over tasks), land
with the saved `land` workflow, never with a land agent on the session model:

```js
const r = await workflow('land', { worktree, topic, verifyCmd, context })
// r.outcome: landed | ci-pending | conflict | verify-failed | ci-failed | not-landed
```

A small agent starts `homelab work land --json` and waits for it; a fixer agent
runs only on a conflict or a failed check, then it lands again (2 fixes at
most). Spend judgement after the land, such as live checks, only where the task
names them.

Close with three lines: what changed, the evidence, the CI result.

## Versioning

First-party apps and services use semver: `vX.Y.Z` git tags, `v0.1.0` at the
first milestone, `v1.0.0` at the first stable release. Tag however the project
already tags (by hand or automated). Third-party clones, other users' repos and
continuously deployed GitOps repos such as infra are not tagged.
