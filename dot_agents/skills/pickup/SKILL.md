---
name: pickup
description: "Pick up a stale thread: check against live state whether its work is still needed, then drop it cleanly or resume it with a four-line brief. Use when returning to an old thread or worktree, or when asked to pick it up, revive it, or whether it is still needed."
---

# Pickup

An old thread is either **dead** (its work landed, was fixed another way, or
no longer matters) or **live** (work is left). Settle which from live state,
never from the thread's own last message: the world moved while the thread
sat.

## 1. Name the work

From the thread itself, or with no thread from the branch's commits and
`homelab memory recall "<topic>"`: the ask, the repo, the worktree and branch
(`git worktree list`, branches named `<os-user>/<topic>`), and every issue,
PR, page or presence claim it mentions. Done when you can state the ask in one
sentence and list every handle.

## 2. Check each handle against live state

`git fetch` first; below, `<master>` is the remote's master, such as
`forgejo/master`, never the local branch. Then:

| question | check |
|---|---|
| is work sitting outside commits? | `git -C <worktree> status --porcelain` prints nothing |
| did the branch land? | `git cherry <master> <branch>` prints no `+` lines; a branch with no commits of its own has nothing to land |
| was it fixed another way? | `git log <master> --since=<thread start, else the branch's first commit> -- <files it touched>`, and the original symptom no longer reproduces |
| is the issue closed? | read the issue (T3 `read_issue`, or the forge's CLI) |
| is someone else on it? | `presence list`, and other threads on the same branch or topic |
| does it still matter? | the problem the ask describes still exists in the live system |

Done when every handle from step 1 has an answer with its evidence.

## 3. Decide

- **Dead:** the worktree is clean, and the branch landed, master already
  fixed it, or the problem is gone. Uncommitted or untracked files make it
  live, whatever the branch shows.
- **Taken:** another session holds a claim or a newer thread owns it. Report
  who and stop; the user decides.
- **Live:** everything else, including a borderline call. Dead needs clear
  evidence.

## 4a. Dead: clear it out

- `homelab work clean <topic>` for its worktree. It refuses a branch with
  commits master lacks; that branch stays, and goes in the report with the
  commits it holds.
- Close its open issue or PR with a comment naming the commit or reason.
- `presence release` its claims.
- Settle the thread with `t3_thread_organize` when T3 tools are attached.

Reply with one line: what the work was and why it is done, with the commit.

## 4b. Live: resume it

A clean merge does not prove the code still fits. First read master's
changes since the branch split (`git log <merge-base>..<master> -- <paths it
touches>`) for **drift**: an API, type or schema it uses changed, code it edits
moved or was deleted, or landing it would bring back behaviour master removed
or add a second way to do one thing. Then:

- **No drift:** merge master into the worktree, rerun its tests, and fix what
  the merge broke.
- **Drift:** the goal still holds but this shape no longer fits. Leave the
  branch as it is and make **Next** the smallest rewrite that fits master now.
  When the code has moved to another repo, the rewrite happens there, and
  the old worktree stays until it lands.

Then reply with exactly four lines, plain words, no history:

- **What:** the ask, in one sentence.
- **Where:** what works now, with the evidence.
- **Left:** what remains.
- **Next:** the one step you take next, or the one decision you need.

Then take that step, unless it is the user's decision.
