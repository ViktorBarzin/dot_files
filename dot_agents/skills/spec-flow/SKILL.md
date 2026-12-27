---
name: spec-flow
description: Viktor's spec-driven flow with GitHub spec-kit, living-spec model. Use, unasked, when a grilling session on a new project or a new user-visible feature settles every decision; when Viktor says "go" on an approved spec; and before a fix that changes behaviour a specs/NNN-<area>/spec.md describes.
---

# Spec flow

New projects and new user-visible features are spec-driven with GitHub
spec-kit, living-spec model: `specs/NNN-<area>/spec.md` is the source of truth
for what the area does. A fix that changes specified behaviour edits the spec;
other fixes and config go straight to code.

1. When a `/grill-me` session on a project or feature settles every decision,
   write the spec unasked: `/speckit-specify` fed the decisions,
   `/speckit-clarify` only for `[NEEDS CLARIFICATION]` marks, then
   `/speckit-plan`. A repo without `.specify/` gets
   `specify init --here --force --non-interactive --integration claude`,
   `specify integration install codex`, then `specify preset add --dev` for
   each folder in `~/.agents/spec-kit/presets/` first. A change to an existing
   area edits that area's `spec.md` first, then regenerates `plan.md`.
   Requirement and outcome IDs are `topic.slug`, such as `list.hides-done`, so
   the ID alone says what the rule is about; the `topic-ids` presets set this
   by replacing two sections of spec-kit's template. IDs are permanent: a
   rewording keeps the ID, a change of meaning gets a new one.
2. `spec.md` and `plan.md` are agent files in spec-kit's own format. Viktor's
   yes to the grilling's closing confirmation approves them. Show the IDs
   added, changed and removed in a short chat summary; large or risky work
   also gets the plan inline in the thread, in the plan shape from the
   publish-page skill, one `html_render` diagram per view. Do not follow it
   with "shall I build it?". Ask only about a decision that writing the spec
   raised and the grilling did not settle, as a grilling question.
3. When Viktor asked for the work to be built, that closing yes is his "go".
   In a later session, "go" on an approved spec does the same. "Go" means run
   `/implement` on its folder, and is his opt-in to its Workflow. Done means every requirement and outcome is
   met and each acceptance scenario has a test that names its ID.
4. What the build teaches goes back into `spec.md` in the same commit. A
   non-obvious reason goes in an ADR that cites the IDs; the spec holds the
   what.
5. `.specify/memory/constitution.md` holds only that repo's own principles;
   AGENTS.md holds the rest.
