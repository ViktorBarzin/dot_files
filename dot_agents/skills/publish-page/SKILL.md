---
name: publish-page
description: Publish a doc, deck or visual as a page at pages.viktorbarzin.me, or re-publish one that changed; also holds the plan shape every plan uses. Use when Viktor asks to publish, when someone else must open the page, or when it must outlive the thread. In a T3 thread, plans and visuals show inline with html_render, and this skill gives only their shape.
argument-hint: "<path/to/doc.md> [draft|approved|executing|done]"
---

# Publish a page

What to publish: a doc or visual Viktor asks to publish, one someone else must
open, or one that must outlive the thread, such as a reference design. In a T3
thread everything else shows inline: `html_render` for diagrams, charts, decks
and widgets, images and video by absolute path (AGENTS.md, "Showing work"). A
plan shown inline still uses the shape in "Plans" below, with each diagram
drawn as inline SVG instead of an Excalidraw block. Never publish research
output, brainstorming, progress snapshots, throwaway notes or a sensitive
personal or financial analysis. Re-publish when the doc materially changes.
Hand Viktor the URL; it is part of the deliverable. Publish here only, never to
claude.ai Artifacts or another vendor-hosted page.

The markdown stays canonical wherever it lives (any repo — infra docs/plans, a
project repo). Publishing renders a snapshot into `~/code/pages`, a clone of the
private Forgejo repo `viktor/pages` (the pages/ subdir of the monorepo until
2026-11-03), and pushes; the site serves that repo at git HEAD, so **the push
is the publish**.

**Per-user layout (2026-07-26):** the site serves per-user private spaces.
Viktor's pages live in `~/code/pages/wizard/` (served at the
`pages.viktorbarzin.me` root for him); a `shared/` area is visible to everyone
with access. Other devvm users get their own `<user>/`. Assets are shared at
`assets/` (served via a `/assets/*` carve-out) — pages reference them as
absolute `/assets/...`.

1. **Diagram check, before rendering:** a doc with architecture, data flow,
   sequencing, or timeline content is EXPECTED to carry at least one
   ```` ```excalidraw ```` block (since 2026-12-08; Viktor is not a fan of
   mermaid). The block format, vocabulary and palette are in the plan template
   (see "Plans" below). A diagram opens full size on click, so it may be wider
   than a phone. Trivial docs stay text-only.

2. **Visual vocabulary** (the renderer supports these — lean on them):
   - **Callouts:** GitHub-native `> [!NOTE|TIP|IMPORTANT|WARNING|CAUTION]` →
     tinted boxes with an icon. Use for asides, risks, gotchas.
   - **Stat tiles:** a ```` ```stats ```` fence, one `value | label` per line →
     a row of number tiles. Use for key figures (costs, dates, counts).
   - **Diagrams:** ```` ```excalidraw ```` for architecture, flows and steps
     (step 1). Mermaid still renders for a sequence or gantt chart that
     Excalidraw cannot draw well, but a new plan does not use it. Tables
     render inline to ~8 columns; wider ones scroll.

3. **Render:**

   ```sh
   python3 ~/code/pages/tools/render.py <source.md> --pages-dir ~/code/pages/wizard --status <status>
   ```

   - `--pages-dir ~/code/pages/wizard` = Viktor's private space (default target).
     Use `~/code/pages/shared` for a team-visible page.
   - Writes `<date>-<slug>.html` (date from the source filename when it starts
     `YYYY-MM-DD-`, else today) + regenerates the target dir's `index.html`.
   - `--status`: `draft` | `approved` | `executing` | `done`. Pick what's true
     *now*. A plan written from decisions Viktor confirmed in a grilling
     session is `approved`: publish it, hand him the URL and start executing
     in the same turn. Never follow it with "shall I build it?" or "approve
     it?"; `draft` is for a plan whose decisions he has not confirmed.

4. **Look at it before you commit** (execution.md §4 — a rendered page is not
   verified by having been rendered). `pages.viktorbarzin.me` is owner-gated and
   403s every automated client, in-cluster included, so serve the tree locally:

   ```sh
   PORT=$(python3 -c 'import socket;s=socket.socket();s.bind(("127.0.0.1",0));print(s.getsockname()[1]);s.close()')
   cd ~/code/pages && python3 -m http.server "$PORT" --bind 127.0.0.1 &
   # from the pages ROOT, or /assets/* 404s and the page looks unstyled.
   # a free port, not a fixed 8099: the box is shared and someone else may hold it
   ```

   Then drive `http://127.0.0.1:$PORT/<user>/<date>-<slug>.html` and screenshot
   it. Pass a **plain relative filename**: the Playwright MCP refuses any path
   outside its allowed roots, which are the session's working directory, so an
   absolute path into `/tmp` comes back as "File access denied". Read back the
   path it reports. A browser call failing with `Target page, context or browser
   has been closed` means the server's browser wedged, not that the page is
   broken: `sudo systemctl restart playwright-mcp@wizard` and retry (2026-09-12).
   Check the things that
   silently break: excalidraw and mermaid blocks actually drawing (no "could
   not be drawn" line), inline `<svg>`
   charts actually drawing rather than leaving a tall empty gap, tables not
   overflowing, stat tiles, and zero console errors. Kill the server after.

   A tall blank band where a picture belongs means the SVG element was cut in
   half. Grep the output for `<p>` or `</p>` between `<svg` and `</svg>` — none
   should be there.

5. **Commit + push the pages repo** (stage by name — never `add -A`):

   ```sh
   git -C ~/code/pages add wizard/<date>-<slug>.html wizard/index.html
   git -C ~/code/pages commit -m "pages: publish <title> (<status>)"   # body: why
   git -C ~/code/pages push origin master
   ```

   - Non-fast-forward → `git -C ~/code/pages pull --rebase origin master`, push again.
   - Docs-only single commit, allowed straight to master from a clean checkout.

6. **Hand over the URL** — part of the deliverable:
   `https://pages.viktorbarzin.me/<date>-<slug>.html` (index:
   `https://pages.viktorbarzin.me/`). Up to ~5 min to appear (git-sync polls every 5 min).
   Owner-gated behind Authentik (per-user private). Old `plans.viktorbarzin.me/…`
   URLs 301-redirect here, so previously-shared links still resolve.

7. **Re-publish on material change:** same command + updated status; same source
   → same filename, so the page + index entry update in place.

## Visual and interactive work (since 2026-11-12)

When a deck, chart or other interactive work must be published, it goes here
through `homelab pages publish` (any user, own Space; `--shared` for the team):

| What | Publish | Notes |
|---|---|---|
| A doc | `homelab pages publish doc.md` | as above |
| A slide deck | `doc.md` with front matter `deck: true` | one slide per `---` line; reveal.js; "PDF" link prints it |
| A chart in a doc | a ```` ```chart ```` fence holding a Chart.js config (JSON with `type` and `data`) | a bad block fails the publish with a 400 |
| One HTML page (a 3D viewer, an HTML deck, a free-form chart) | `homelab pages publish page.html` | scripts and CDNs work; vendored libs at `/assets/` (below) |
| A page with its own images, models, data, clips | `homelab pages publish dir/` | a **Bundle**: `index.html` or `index.md` at the top, relative paths for the rest; 25 MiB per file, 150 MiB and 2000 files per publish |
| A link that opens without login | add `--public`, or `homelab pages share <page URL>` | prints `https://pages.viktorbarzin.me/p/<random>/`; `homelab pages unshare <page>` revokes it |
| A key only you get on a public Bundle (time-locked content, an "open now" button) | `homelab pages publish dir/ --public --owner-secret key.txt` | UTF-8, up to 16 KiB; the page asks `parent.postMessage({type: "pages:owner"}, "*")` and gets `{type: "pages:owner", ok: true, secret}` only when its publisher, signed in, opens the public link; everyone else gets `{type: "pages:owner", ok: false}`. Republish without the flag to remove it |

Pages run in a sandboxed frame (infra ADR-0042): page scripts get no cookies,
no `localStorage`/`sessionStorage`/`IndexedDB` and no service worker, and a
single page cannot load relative files (put them in a Bundle). Vendored copies,
listed in `~/code/pages/assets/VERSIONS.md`:

```html
<script type="importmap">{"imports":{"three":"/assets/three-0.187.0/three.module.js","three/addons/":"/assets/three-0.187.0/addons/"}}</script>
<script src="/assets/chart-4.6.1/chart.umd.min.js"></script>
<link rel="stylesheet" href="/assets/reveal-6.0.2/reveal.css"><script src="/assets/reveal-6.0.2/reveal.js"></script>
```

The same file or directory name updates the same page on any later day, and
keeps its public link. Check a Bundle or HTML page by opening the file locally
before publishing; `homelab pages preview` covers markdown only. `?raw` on a
page URL shows it outside the frame (for printing).

## Plans: Excalidraw diagrams, little prose (since 2026-12-08)

A plan, spec or design starts from the plan template,
`curl -s https://pages.viktorbarzin.me/assets/plan-template.md` (also
`~/code/pages/assets/plan-template.md`). Its shape: title, a two-sentence
why, an optional collapsed summary, then one section per view (an h2, a
one-line caption, one ```` ```excalidraw ```` block), compact tables only
for a list of rules, flows or roles, and exact commands only in a plan
someone executes. No "what changed" framing, no settled decisions, no
options not taken, and no mermaid in a new plan.

The ```` ```excalidraw ```` block is a JSON list of Excalidraw element
skeletons (the `convertToExcalidrawElements` input). The renderer checks it
and refuses a bad block by its number. An arrow with only `start` and `end`
ids is routed side to side between the two shapes. The template's comment
holds the vocabulary (box, zone, note, arrow, deny arrow) and the palette;
use them so every page looks the same. Each diagram opens full size on click
and offers a `.excalidraw` download to edit at draw.viktorbarzin.me.

A plan has no open questions: settle each one first, by investigation for a
fact or by the grilling skill for a decision, and write only the outcome.
The renderer refuses a plan with an "Open questions" section. Budget: about
150 words of prose outside captions, tables and headings; above that the
publish prints a warning (it still publishes). Write that prose in ASD-STE100
Simplified Technical English: at most 25 words a sentence (20 for an
instruction), active voice, one word for one thing.

Old pages keep rendering: the YAML blocks (`topology`, `config`, `numbers`,
`timeline`, `decision`) and mermaid still work, but the template no longer
uses them.

## Lifetimes

Pages, Bundles and public links published or shared from 2026-11-12 on are
deleted 90 days after their last publish or share (git keeps a copy). Pass
`--expires never` for a page that must stay (a reference doc, a runbook-like
design), `--expires 30d` for something short-lived. `homelab pages unpublish
<page>` deletes one now.

The URL is the DELIVERABLE — never hand over a screenshot or a rasterised page
in its place. Looking at the page yourself is VERIFICATION, which is required
(execution.md §4) and is a different thing. Secrets never belong in pages. The owner secret is
the one exception: it lands in the private pages repo and its history, so
use it for a page's own key, never a password or token.
