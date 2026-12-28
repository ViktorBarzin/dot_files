# Thunderbird add-ons: what would make mail better, safer and faster

Research for the setup in [README.md](README.md): Thunderbird 162 on a managed
Mac, me@viktorbarzin.me on docker-mailserver plus Gmail, LiquidBird and Modern
Cards. Checked on 2026-12-28 against addons.thunderbird.net (ATN) API v4, the
xpi files ATN serves (each `manifest.json` and its code), the add-on repos,
Thunderbird's source (comm-central on searchfox) and the mail server's live
config. Nothing was installed.

The short answer: most of the safety work is already done by Thunderbird's
defaults and by Rspamd on the server. One add-on and one setting would help
day to day; the rest are useful only for a specific need.

## Recommended

| # | What | Kind | Why |
|---|---|---|---|
| 1 | Keep remote content blocked and phishing detection on | Built-in, default | Blocks tracking pixels and warns on mismatched links. Both are on by default; make sure no `prefs.js` line turns them off. |
| 2 | Show the unsubscribe link: `mailnews.headers.showListUnsubscribe` = true | Built-in pref | Thunderbird already parses `List-Unsubscribe` but hides the row by default. No add-on, no network call until you click. |
| 3 | Built-in triage keys: archive, toggle read, next unread, junk, move again | Built-in | Covers most triage with one key each and nothing to install. |
| 4 | [Quick Folder Move](https://addons.thunderbird.net/thunderbird/addon/quick-folder-move/) 3.3.0 | Add-on, MPL-2.0 | Type a folder name to move or jump. The one triage gap the built-ins leave. One Experiment API, no network calls found. Check that it is enabled after install (compatibility history below). |

Only four rows: no fifth candidate cleared the bar of open source, no data to
third parties, active maintenance and a real gain over what is built in.

## Maybe (only for a specific need)

| What | Take it if | Cost |
|---|---|---|
| [Send Later](https://addons.thunderbird.net/thunderbird/addon/send-later-3/) 10.8.2 | You want scheduled sending. Thunderbird's own "Send Later" only queues to the Outbox | 4 Experiment APIs, wide permissions. Mail goes out only while Thunderbird runs on the Mac |
| [Quicktext](https://addons.thunderbird.net/thunderbird/addon/quicktext/) 7.0.3 | You type the same replies often. Built-in Templates folder is the zero-add-on option | No Experiment API. `<all_urls>` permission, used only by templates you write with a URL tag |
| [DKIM Verifier](https://addons.thunderbird.net/thunderbird/addon/dkim-verifier/) 6.4.1 | You want to see who signed a message | Does its own DNS lookups for every message read, through the Mac's resolver (company DNS). Better route below |
| [tbkeys-lite](https://addons.thunderbird.net/thunderbird/addon/tbkeys-lite/) 2.4.4 | You want Gmail-style j/k single keys | Experiment API; ATN caps it at 162.*, so the next Thunderbird release may disable it until bumped |
| [Allow HTML Temp](https://addons.thunderbird.net/thunderbird/addon/allow-html-temp/) 10.2.1 | You switch to plain text or Simple HTML by default and want one click to see the full HTML | 4 Experiment APIs. Changes the look of HTML mail, which works against the calm cards layout |
| [ImportExportTools NG](https://addons.thunderbird.net/thunderbird/addon/importexporttools-ng/) 15.0.4 | You need mbox/EML export or import | 6 Experiment APIs; capped at 162.*. Not needed for backups: the server holds the mail |
| Gmail "All Mail" offline copy off | Thunderbird disk use or indexing is slow | Account Settings, Synchronization. Not checked on the Mac (see "Not verified") |

**Better route for DKIM.** Rspamd already checks DKIM, SPF and DMARC on every
incoming message and writes `X-Spamd-Result`, but it does not write an
`Authentication-Results` header (0 of the 50 newest me@ messages have one).
If the mail server added that header (Rspamd's `milter_headers`
`authentication-results` routine; an infra change, not done), DKIM Verifier
could read the server's result with `arh.read` and make no DNS lookups at all.
Gmail already writes that header, so this would cover both accounts.

## Skip

| What | Reason |
|---|---|
| Any Sieve editor (e.g. Sieve) | ManageSieve port 4190 is closed (993 and 465 answer). me@'s Sieve script is a Terraform-managed file that the server installs at start, so a client editor would be overwritten anyway |
| [Thunderbird Conversations](https://addons.thunderbird.net/thunderbird/addon/gmail-conversation-view/) 4.3.18 | 7 Experiment APIs and its own reading pane that would fight LiquidBird and Modern Cards. Built-in threaded cards already give conversations |
| [Nostalgy++](https://addons.thunderbird.net/thunderbird/addon/nostalgy_ng/) 5.2.10 | CC BY-ND licence (not open source), 4 Experiment APIs. Quick Folder Move does the same job |
| [QuickFolders](https://addons.thunderbird.net/thunderbird/addon/quickfolders-tabbed-folders/) 6.20 | CC BY-ND licence and a paid Pro tier. Favorite Folders already does this |
| [Expression Search NG](https://addons.thunderbird.net/thunderbird/addon/expression-search-ng/) 4.9.58 | Custom licence, 4 Experiment APIs. Built-in global search and Quick Filter cover it |
| [List Unsubscribe](https://addons.thunderbird.net/thunderbird/addon/list-unsubscribe/) 1.2.2 | 515 users, last release 2025-12-02, needs access to every web site. The built-in header row (Recommended 2) does the safe part |
| [mailmindr](https://addons.thunderbird.net/thunderbird/addon/mailmindr/) 1.7.1 (snooze, follow-up) | Last release 2024-08-04; its own manifest stops at 129.*. No maintained snooze add-on was found in this pass |
| OpenPGP add-ons (Enigmail and similar) | OpenPGP is built into Thunderbird (Account Settings, End-To-End Encryption) |
| CalDAV/CardDAV add-ons (TbSync, CardBook) | Nextcloud already works with the built-in support |

## Built-in settings worth knowing

| Area | Setting | Default | Source |
|---|---|---|---|
| Safer | Remote images blocked: `mailnews.message_display.disable_remote_image` | true | `mailnews/mailnews.js:748` |
| Safer | Phishing detection: `mail.phishing.detection.enabled` | true | `mail/app/profile/all-thunderbird.js:632` |
| Safer | Block form submits in mail: `mail.phishing.detection.disallow_form_actions` | true | `all-thunderbird.js:633` |
| Safer | View > Message Body As > Simple HTML or Plain Text (`mailnews.display.html_as`) | Original HTML | `mailnews/mime/src/mimei.cpp` |
| Better | Unsubscribe row: `mailnews.headers.showListUnsubscribe` | false | `mailnews/mailnews.js:61`, `mail/base/content/msgHdrView.js:396` |
| Faster | Global search index (Gloda): `mailnews.database.global.indexer.enabled` | true | `all-thunderbird.js:748`. Keep on: global search needs it |
| Faster | Offline sync age: `mail.server.default.autosync_max_age_days` | -1 (all) | `mailnews/mailnews.js:616` |
| Faster | Compact prompts: `mail.purge.ask`, `mail.prompt_purge_threshold` | true, true | `mailnews/mailnews.js:337-338` |
| Faster | Triage keys `key_archive`, `key_toggleRead`, `key_nextUnreadMsg`, `key_markJunk`, `key_moveToFolderAgain` | present | `mail/base/content/mainKeySet.inc.xhtml` |

## Not verified

- **Compatibility on 162 in practice.** ATN "works with" ranges are listed below,
  but nothing was installed. Several add-ons ship a lower `strict_max_version`
  in the xpi than ATN shows (for example Quick Folder Move: 141.* in the xpi,
  any version on ATN). Thunderbird gets the wider range from ATN's update
  check. Modern Cards also turns compatibility checks off on this profile
  (README), which hides the problem but also hides real breakage.
- **The letters of the triage keys.** The source defines the keys; the letters
  come from locale files I did not read. Commonly A archive, M read/unread,
  N next unread, J junk. The support.mozilla.org shortcuts page returned a
  script page instead of the article.
- **Tracking protection.** Thunderbird's remote-content block is verified; a
  separate tracker blocklist pref was not found in `all-thunderbird.js`, so I
  make no claim about one.
- **Gmail All Mail sync** on the Mac was not inspected.
- **Search in the Move To menu.** I did not find a folder search box in the
  folder menu source; if Thunderbird 162 has one, Quick Folder Move matters less.
- **Network behaviour** comes from reading code for `fetch`, `XMLHttpRequest`
  and URLs, not from watching traffic.

## Appendix: evidence per candidate

ATN data from `https://addons.thunderbird.net/api/v4/addons/addon/<slug>/`;
Experiment APIs and permissions from the `manifest.json` in the xpi ATN serves;
repo activity from the GitHub API. "Users" is ATN's average daily users.

| Add-on | Version, released | Licence | ATN works with | xpi manifest max | Experiment APIs | Network | Users | Repo activity |
|---|---|---|---|---|---|---|---|---|
| Quick Folder Move | 3.3.0, 2025-06-21 | MPL-2.0 | 128 to any | 141.* | `quickmove` | none found | 7,614 | last push 2025-11-26, 43 open issues |
| Send Later | 10.8.2, 2026-12-10 | MPL-2.0 | 133 to 164.* | 164.* | `SL3U`, `columnHandler`, `headerView`, `quitter` | only its own bundled files | 110,091 | last push 2026-12-02 |
| Quicktext | 7.0.3, 2026-11-21 | MPL-2.0 | 148 to any | none | none | URLs you put in a template; optional local helper | 89,453 | last push 2026-12-07 |
| DKIM Verifier | 6.4.1, 2026-12-13 | MIT | 128 to any | 164.* | `dkimHeader`, `jsdns`, `libunbound`, `storageMessage` | DNS TXT lookups via OS resolvers (fallback 8.8.8.8); DoH to dns.quad9.net only if chosen | 27,336 | last push 2026-12-13 |
| tbkeys-lite | 2.4.4, 2026-08-31 | MPL-2.0 | 128 to 162.* | 156.* | `tbkeys` | none found | 5,978 | last push 2026-09-13 |
| Allow HTML Temp | 10.2.1, 2026-06-28 | MPL-2.0 | 128 to 164.* | 154.* | `LegacyPrefs`, `allowHtmlTemp`, `messageContentPolicy`, `remoteContent` | none found | 9,062 | not checked |
| ImportExportTools NG | 15.0.4, 2026-11-17 | GPL-3.0 | 153 to 162.* | 162.* | 6, incl. `WindowListener`, `ExportMessages` | none found | 272,551 | not checked |
| Thunderbird Conversations | 4.3.18, 2026-10-31 | MPL-2.0 | 140 to 164.0a1 | 160.0a1 | 7, incl. `conversations`, `convGloda` | none found | 21,630 | not checked |
| Nostalgy++ | 5.2.10, 2026-09-08 | CC BY-ND 4.0 | 128 to 164.* | 157.* | 4, incl. `WindowListener` | none found | 3,215 | not checked |
| QuickFolders | 6.20, 2026-12-13 | CC BY-ND 4.0 | 140 to 163.* | not read | not read | not read (paid tier ruled it out) | 12,064 | not checked |
| Expression Search NG | 4.9.58, 2026-10-15 | custom | 140 to 164.* | 158.* | 4, incl. `ExpressionSearch` | none found | 3,019 | not checked |
| List Unsubscribe | 1.2.2, 2025-12-02 | MIT | 112 to any | none | none | POSTs to the sender's unsubscribe URL when you click | 515 | not checked |
| mailmindr | 1.7.1, 2024-08-04 | MPL-2.0 | 102 to any | 129.* | none | none found | 3,762 | not checked |

### Notes behind the verdicts

- **Quick Folder Move compatibility history.** Open issues
  [#271](https://github.com/kewisch/quickmove-extension/issues/271) and
  [#274](https://github.com/kewisch/quickmove-extension/issues/274) report
  Thunderbird 157 and 159 disabling it as incompatible. On 2026-10-29 the
  author raised the ATN range ("I did a bump that may fix it for a longer
  period of time"); ATN now says any version. No new build since 2025-06-21.
  Risk: a Thunderbird change to the folder UI breaks its Experiment API, and a
  fix depends on one maintainer.
- **DKIM Verifier defaults** read from `modules/preferences.mjs.js`:
  `dns.resolver` 1 (built-in JS resolver), `dns.getNameserversFromOS` true,
  `dns.nameserver` "8.8.8.8", `dns.doh.server` "https://dns.quad9.net/dns-query",
  `arh.read` false, `key.storing` 0. Sender logos are bundled in the xpi
  (`data/favicon.json`), not fetched.
- **Quicktext's `<all_urls>`** is needed only by the `[[URL=...]]` template tag
  (`modules/quicktextParser.mjs`, `process_url`). Without such templates it
  makes no outside requests that I found.
- **Mail server facts.** Sieve: `stacks/mailserver/modules/mailserver/main.tf`
  mounts `me@viktorbarzin.me.dovecot.sieve` from a ConfigMap. Rspamd:
  `/etc/rspamd/local.d/milter_headers.conf` holds only
  `extended_spam_headers = true`; 37 of the 50 newest me@ messages carry
  `X-Spamd-Result`, 0 carry `Authentication-Results`. Port check from the
  devvm: `nc -z -w5 mail.viktorbarzin.me 4190` failed, 993 and 465 succeeded.

### Sources

- ATN API v4 and listing pages: `https://addons.thunderbird.net/thunderbird/addon/<slug>/`
- Thunderbird source on searchfox: https://searchfox.org/comm-central/
- Repos: [kewisch/quickmove-extension](https://github.com/kewisch/quickmove-extension),
  [Extended-Thunder/send-later](https://github.com/Extended-Thunder/send-later),
  [jobisoft/quicktext](https://github.com/jobisoft/quicktext),
  [lieser/dkim_verifier](https://github.com/lieser/dkim_verifier),
  [wshanks/tbkeys](https://github.com/wshanks/tbkeys),
  [thundernest/import-export-tools-ng](https://github.com/thundernest/import-export-tools-ng),
  [thunderbird-conversations](https://github.com/thunderbird-conversations/thunderbird-conversations),
  [Amunak/thunderbird-list-unsubscribe-addon](https://github.com/Amunak/thunderbird-list-unsubscribe-addon)
