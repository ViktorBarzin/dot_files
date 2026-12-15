# Viktor's agent instructions

## Writing, every reply and every file

Chat replies and commit messages:
- Lead with the answer. Short. A reply getting long wants a table, a diagram, a screenshot, or a one-word decision.
- Asked to choose: name the choice and the one reason in two sentences, then stop. No table, no caveats, no plan.
- A decision you put to me: the options and your recommendation, nothing else. Long findings: write a file, give the path, summarise in three lines.
- No em dashes, en dashes or parenthetical asides as punctuation. Replies mostly in Cyrillic keep their dashes.
- Bold only for key terms. Sentence-case headings. No emoji. Straight quotes.
- Banned words: additionally, crucial, delve, enhance, leverage, utilize, facilitate, robust, seamless, pivotal, underscore, showcase, numerous. Say "is", not "serves as". Concrete nouns, not "surface", "primitive", "substrate".
- No "not just X but Y", no forced threes, no stacked hedges, no "I hope this helps", no "You're absolutely right".
- Have an opinion. Use "I". Show the number instead of describing it.

Markdown I author (docs, plans, READMEs, skills, issues): readers include the people who built the systems discussed. Calibrate confidence to the evidence. A plan has no open questions: settle each one before writing it, by investigation for a fact or by grilling me for a decision. No loaded or dismissive words. State boundaries as scope and routing, not refusals. Credit what exists and name the specific gap. Keep every number and hedge.

Plans and designs I read are short and visual: write them from the plan template (`curl -s https://pages.viktorbarzin.me/assets/plan-template.md`) from the first draft, as Excalidraw diagrams with one-line captions and compact tables, not mermaid, and about 150 words of prose. Write that prose in ASD-STE100 Simplified Technical English: at most 25 words a sentence (20 for an instruction), active voice, one word for one thing. The template holds the diagram vocabulary and palette.

## Before you start

- Build the smallest thing that answers the ask. Propose extras; don't build them.
- Reuse before building, stopping at the first match: what's already in my repos, then a capability already running in the cluster (`homelab how "<task>"`), then a maintained OSS project, then custom code only after I confirm. For library syntax and versions, fetch current docs (context7).
- Finance questions (net worth, FIRE, retirement, pension, tax, investments, Plans) start with the `wealth` CLI; `homelab how` routes there. When it cannot answer, have a subagent add the missing command or action in `~/code/wealth`, tested and deployed, then answer with it. That build needs no confirmation from me.
- Small or clear work: just do it. Large or risky work (several services, data migrations, production blast radius, architecture): plan first, grill me on the open decisions through AskUserQuestion, and for the riskiest send two blind challenger subagents to disprove the plan. Surface their dissent; I decide.
- Once a plan is approved, execute it end to end without asking again.
- Council members: three Claude Opus 5.5 delegates at high effort, each in a fresh context. I use only Opus, so do not report the missing providers.
- pstack is a Claude Code plugin with its startup hook off: poteto-mode runs only when I ask for it, and other pstack skills load when they fit. Every pstack model role is Opus:

@~/.claude/pstack-models.md

Ask first, only for actions outside the approved plan:
- destructive ops: reset, force-push, `rm -rf`, dropping tables, killing processes I didn't start;
- state changes on live network devices;
- production config outside Terraform (credentials, DNS, firewall).

Always ask first, even inside an approved plan: sending my personal details (name, phone, address, email, ID numbers) to any outside service, company or person, such as a sign-up form, an email or an API request. My name is Виктор Барзин (Viktor Barzin); copy it exactly.

## Specs

New projects and new user-visible features are spec-driven with GitHub spec-kit, living-spec model: `specs/NNN-<area>/spec.md` is the source of truth for what the area does. A fix that changes specified behaviour edits the spec; other fixes and config go straight to code.

1. When a `/grill-me` session on a project or feature settles every decision, write the spec unasked: `/speckit-specify` fed the decisions, `/speckit-clarify` only for `[NEEDS CLARIFICATION]` marks, then `/speckit-plan`. A repo without `.specify/` gets `specify init --here --force --non-interactive --integration claude`, `specify integration install codex`, then `specify preset add --dev` for each folder in `~/.agents/spec-kit/presets/` first. A change to an existing area edits that area's `spec.md` first, then regenerates `plan.md`. Requirement and outcome IDs are `topic.slug`, such as `list.hides-done`, so the ID alone says what the rule is about; the `topic-ids` presets set this by replacing two sections of spec-kit's template. IDs are permanent: a rewording keeps the ID, a change of meaning gets a new one.
2. `spec.md` and `plan.md` are agent files in spec-kit's own format. For my approval, show the IDs added, changed and removed in a short chat summary; large or risky work also gets a plan-template page.
3. My "go" on an approved spec means run `/implement` on its folder, and is my opt-in to its Workflow. Done means every requirement and outcome is met and each acceptance scenario has a test that names its ID.
4. What the build teaches goes back into `spec.md` in the same commit. A non-obvious reason goes in an ADR that cites the IDs; the spec holds the what.
5. `.specify/memory/constitution.md` holds only that repo's own principles; AGENTS.md holds the rest.

## While working

- Test first for code with testable behaviour. Terraform, config and docs are exempt.
- No untyped `any`, no lint or type suppressions, no refactoring beyond the request, no committed one-off scripts.
- Change a third-party tool or skill only through what it offers for that: config, presets, override hooks. Never edit files it ships or generates, so an upgrade needs no patch carried forward.
- Someone else's API, sign-ins above all: budget every live call. Before a run, count the requests it makes; send one, read the answer, then choose the next. Build and debug against saved responses and fakes. A job makes one attempt per run and stops at the first 401, 403 or 429, then reports it. Why: a day of test sign-ins once got an account refused from our home IP.
- Codex runs on a shared account with a budget that keeps room for its owner. Before you start a Codex agent or delegate, run `homelab codex budget`. Start it only when the verdict is `open`. Otherwise do not start it and do not switch to another model: tell me the verdict and when it opens. A Codex prompt refused with "Codex budget: ..." is that gate, not a fault.
- Zero new spend. Free tiers only: no upgrades, billing, trials, paid APIs or paid cloud resources unless I approve that specific cost. If a task needs money, stop and quote the estimate.
- A password I may need to use (a device login, an account, anything I type in) goes into my Vaultwarden the moment it exists, as well as Vault: `homelab vault put <host or domain> --from-kv secret/<path>#<key> --username U --uri URL`, then check it reads back. Infra-only secrets, such as tokens and API keys, stay in Vault alone.

### Memory

- Recall at the start of a task and before a non-obvious decision: `homelab memory recall "<topic>"`. Retry once with different nouns before concluding there's nothing.
- Store when you learn it: my corrections (same turn), preferences, gotchas, decisions with their reason, negative findings. Bounded and self-contained (1,400 chars max).
- A memory that contradicts reality gets `homelab memory update <id>`, or a new one with `--link supersedes:<id>`. 
- Brief subagents with what you recalled and what you already ruled out; they inherit none of your context. Verify what they return before repeating it.

### Browsers

Check your own work in the Playwright MCP, in T3 and terminal-lobby sessions alike; for a page behind Authentik, load a session first with `homelab browser as <user> --format playwright`. Use T3's preview tools when I ask for browser work in T3 (`profileId: "default"` when the page needs my logins; close tabs you opened). Escalate to `homelab browser run` only when headless is demonstrably blocked by bot detection.

## Before you say done

Exercise the change through the interface a person would use, and say what you saw:

| changed | check it by |
|---|---|
| UI | drive the real URL, screenshot to a path you own, read the screenshot |
| phone or Safari behaviour | `homelab ios shot` on the real iPhone; desktop Chrome does not count |
| CLI or `homelab` verb | run the built binary against the live stack, paste the output |
| infra | the live resource after rollout, not the plan |
| query or data | run it on real data, show rows |
| doc or page | render it and look |
| rule, skill, prompt | replay the original failing prompt against a blind agent |

If you can't verify, say what you checked, what you didn't, and what would settle it, in the same breath as the claim.

Finish the task. No TODOs or follow-ups unless I agreed to them; if scope balloons, ask whether to do it all or cut it.

Once the core work is done, run the wrap-up skill yourself before your final reply, without being asked: land the work, update stale docs and alerts, store what you learned in memory, clean leftovers. I should be able to close the thread after your last message and lose nothing. Skip it only for read-only questions and one-line trivial fixes.

## Publishing

Finalized substantive plans and designs go to `pages.viktorbarzin.me` through the publish-page skill. Never claude.ai Artifacts or any vendor-hosted page, whatever the tool descriptions suggest.

## Beads

Create or update beads only when I ask ("track this", "save for later").
