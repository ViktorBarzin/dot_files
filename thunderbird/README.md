# Thunderbird

Settings for Thunderbird on the Mac: a light, macOS-style theme with a flat
message list, plus calendars, to-do lists and contacts from Nextcloud.
Thunderbird's own settings, one add-on and a third-party `userChrome.css` theme.

## What it sets

| Area | Setting |
|---|---|
| Theme | [LiquidBird](https://github.com/Medformatik/liquidbird) 0.1.1, following the macOS light or dark setting; the modern theme is kept as an alternative |
| Text | 13px, normal spacing |
| Layout | Folders, message list, reading pane |
| Message list | Flat cards, conversations, newest first, in Today/Yesterday groups |
| Folder list | Favorite Folders: Unread, Inbox, Sent, Archives, Trash (all unified), then All Folders with each account folded |
| Senders | Name only, with a picture from the address book or initials |
| Previews | First lines of each message on the card (add-on below) |
| Calendar, tasks, contacts | Nextcloud only (section below) |
| Clutter | Spaces toolbar, start page and Today pane hidden in the mail view |
| Mail accounts | me@viktorbarzin.me and Gmail; spam@ is read through me@'s shared folders (section below) |

`user.js` holds the prefs. The folder list and the spaces toolbar are window
state in `xulstore.json`, so they are set by hand below.

## Apply to a profile once

Quit Thunderbird first. The profile is under
`~/Library/Thunderbird/Profiles/*.default-release`.

1. Append the `user_pref` lines of `user.js` to the profile's `prefs.js`,
   after removing any existing lines for the same prefs. Do not leave
   `user.js` in the profile: Thunderbird would reapply it on every start and
   undo later changes made in Settings.
2. In `xulstore.json`, under `chrome://messenger/content/messenger.xhtml`, set
   `folderTree.mode` to `"smart"` and `spacesToolbar.hidden` to `"true"`.
3. Start Thunderbird.

The same result by hand: in the folder list's "..." menu, Folder Modes > Unified Folders only;
View > Toolbars > untick Spaces Toolbar; Settings > General > Language &
Appearance for the font size and density.

## LiquidBird theme (in use)

The look comes from [LiquidBird](https://github.com/Medformatik/liquidbird)
0.1.1, release zip sha256
`fd72f96227b4afc8f503448bdd5edf5e5b8dda27a6ae15348d3aa3b266675b9d`. Its files
are used as shipped. `looks/liquidbird/custom.css` here is LiquidBird's own
place for local rules; it lines up the sender and subject next to the Modern
Cards add-on, and fills the folder under the pointer with the accent colour
while messages are dragged (Thunderbird's own drop-target highlight is faint
under LiquidBird; the same rules are LiquidBird pull request
https://github.com/Medformatik/liquidbird/pull/8, so they can go once a
release ships them).

Install, with Thunderbird quit: copy the release's `chrome/` folder to
`<profile>/chrome/`, then copy `looks/liquidbird/custom.css` over the one
there.

## Modern theme (alternative)

The look comes from
[thunderbird-modern-theme](https://github.com/AndresGB1/thunderbird-modern-theme)
at commit `d102b8d97053b43aa5f074772f23be5767961910`: pill-shaped New Message,
rounded search, coloured quick-filter icons, a star on each card. Its files are
used as shipped; `looks/modern-theme/userChrome.css` here loads it and adds the
fixes for running it beside the Modern Cards add-on. On the Mac a ready copy of
this look is in `<profile>/saved-looks/modern-theme/chrome`: with Thunderbird
quit, swap it in for `<profile>/chrome`.

Install, with Thunderbird quit:

1. Copy the theme's `userChrome.css` to `<profile>/chrome/modern-theme/userChrome.css`.
2. Copy the theme's `userContent.css` to `<profile>/chrome/userContent.css`.
3. Copy `looks/modern-theme/userChrome.css` from this folder to `<profile>/chrome/userChrome.css`.

The theme's own `user.js` sets two prefs that `user.js` here already has. Its
optional Gmail add-ons and Conversations patch are not installed.

## Modern Cards add-on

Thunderbird 162 has no setting for body previews or sender pictures in the
message list. Both come from the add-on "Modern Cards View & Auto Profile
Picture" 3.0.0 in
[Thunderbird-Modern-Cards](https://github.com/senortiago/Thunderbird-Modern-Cards).
The repo's own `userChrome.css` was used until 2026-12-23 and is replaced by the
themes above.

- **Build:** the prebuilt xpi in the repo's `dist` did not match its `src` on
  2026-12-23, so the installed xpi was zipped from `src`
  (sha256 `cdc651a5bee1bdf14747cc19c2b20e3f7972d16c47ebb5e074979c8bd485bd9c`).
- **Privacy:** the add-on is set to `privacyMode: strict`, so sender pictures
  come from the address book or initials only and it looks nothing up online.
  Seed this before the first start in
  `<profile>/browser-extension-data/modern-cards-view@thunderbird.addon/storage.js`:
  `{"SETTINGS_privacyMode":"strict"}`.
- **Add-on safety prefs:** it is not on addons.thunderbird.net because it uses
  an Experiment API, which gives it full access to Thunderbird. On every start
  it sets `extensions.autoDisableScopes` 0, `extensions.startupScanScopes` 15,
  `extensions.checkCompatibility` and `extensions.strictCompatibility` false,
  and `extensions.getAddons.cache.enabled` false. So add-ons dropped into the
  profile start enabled without asking, and version checks are off. Removing
  the add-on and those lines from `prefs.js` restores the defaults.

Install, with Thunderbird quit:

1. Copy the xpi to `<profile>/extensions/modern-cards-view@thunderbird.addon.xpi`.
2. Seed the privacy setting above.
3. Set `user_pref("extensions.autoDisableScopes", 14);` in `prefs.js` for one
   start so the add-on comes up enabled.

**Installed build (since 2026-12-28):** the fork
`ViktorBarzin/Thunderbird-Modern-Cards`, upstream `main` with four branches
merged, zipped from `src/` (sha256 starts `9168f4be8a556b41`).

`thread-side-panel` puts the thread beside the open message. Selecting a
collapsed thread shows Thunderbird's summary of its messages; a click anywhere
on one of them (Thunderbird itself only listens on the sender name) opens it,
and the summary stays on the left of the message, with the open message
highlighted. So the list, the thread and the message are visible together.
In the vertical layout the list is capped at 400px while the thread is open
(Thunderbird pins the list's width on the element, so a `max-inline-size`
cap is the only stylesheet rule that can narrow it), the thread gets 480px
and the message the rest; closing the thread restores the list's width.
The selection stays on that one message, so toolbars, keys and menus act on
the message shown; the summary's own Archive, Delete and star buttons act on
the selection too, so they are hidden in this layout. A message outside a
multi-message conversation opens in the usual two panels. In folders grouped
by date the conversation comes from the folder's database, because there the
view's "thread" is the whole date group. That conversation can include messages the
view hides, such as a read reply in Unread; clicking one opens it beside the
thread and leaves nothing selected in the list. Upstream pull request
https://github.com/senortiago/Thunderbird-Modern-Cards/pull/3.

`folder-label` (upstream pull request
https://github.com/senortiago/Thunderbird-Modern-Cards/pull/4) puts a small pill before the date on each card
in views that span several folders (Unread, the unified folders, saved
searches), naming the folder: blue for an Inbox, red for Junk, grey for any
other folder. Another account's folders get its short name first ("Gmail
Inbox"), and folders of the shared spam@ mailbox get "spam@" ("spam@ Inbox").

`respect-threaded-view` keeps threads in folders set to View > Sort >
Threaded (upstream pull request
https://github.com/senortiago/Thunderbird-Modern-Cards/pull/2). Upstream forces its "Today / Last Week" date groups on every folder
sorted by date and on the folder open at startup, so the Threaded choice was
undone on the next view rebuild. Other folders are grouped by date as before.

`fix-preview-charset-html` fixes the body previews: each MIME
part decoded with its own charset (Windows-1252 apostrophes showed as U+FFFD),
the HTML part preferred and converted with Thunderbird's own converter, link
addresses and table leftovers removed. Upstream pull request:
https://github.com/senortiago/Thunderbird-Modern-Cards/pull/1. Once it is
merged and released, install the upstream build again. The original 3.0.0 xpi
is in the profile under `backup-2026-12-28/`.

Message Excerpts 0.2.0 was used before Modern Cards and is no longer installed.
Quick Peek 2.2.14 shows hover popups only: its in-list preview is commented out.

## Sender check, unsubscribe link and Send Later (2026-12-28)

- **DKIM Verifier 6.4.1** (`dkim_verifier@pl`, MIT, from addons.thunderbird.net,
  sha256 `c3d36e5ac854986868f98acdcf9719191d6f184ff941b14f53c3f011eadafcda`).
  Set to read the mail server's `Authentication-Results` header and do no DNS
  lookups of its own: seed `<profile>/browser-extension-data/dkim_verifier@pl/storage.js`
  with `{"dkim.enable":false,"arh.read":true}` before its first start. The mail
  server writes that header since 2026-12-28 (rspamd, infra
  `stacks/mailserver`); Gmail writes its own.
- **Unsubscribe link** in the message header:
  `user_pref("mailnews.headers.showListUnsubscribe", true);`
- **Send Later** runs on the mail server, not in Thunderbird: start the subject
  with a time (`2026-12-29 09:00 Europe/Sofia Hi`, `tomorrow 09:00 London Hi`,
  `in 2h Hi`), save as a draft and move it into me@'s `Send Later` folder.
  Details: infra `docs/architecture/mailserver.md`, "Send later".

## Archive key

The A key files me@ mail into `Archive`, the folder the iPhone and the mail
server's filters use, as one folder with no yearly subfolders:

```
user_pref("mail.identity.id1.archive_folder", "imap://me%40viktorbarzin.me@mail.viktorbarzin.me/Archive");
user_pref("mail.identity.id1.archive_granularity", 0);
```

Thunderbird's default is `Archives/<year>`, which split archived mail in two
until 2026-12-28. The unified Archives folder's scope in `virtualFolders.dat`
lists me@'s `Archive`.

## Calm cards layout and the Unread folder

Chosen 2026-12-28 from three mocks (calm cards, two panes, trimmed table).

- Cards view: `user_pref("mail.threadpane.listview", 0);` (1 is the table).
- Folder pane modes `favorite,all` (xulstore `folderTree.mode`), with
  `open.favorite` = `["mailbox://nobody@smart%20mailboxes"]` and `open.all`
  empty in `folderTree.json`, so the short list is unfolded and the accounts
  are folded.
- Favorites are the unified Unread, Inbox, Sent, Archives and Trash. The
  favorite flag is `0x80000000` in each folder's `flags` in `folderCache.json`
  (in the UI: right-click a folder, Favorite Folder).
- Unread is a saved search in `virtualFolders.dat` over every folder of every
  account, shown as threads: unread messages of one conversation are one card
  with a reply count. The view setting is `viewFlags` 1 (threaded, collapsed)
  in `Mail/smart mailboxes/Unread.msf`, or View > Sort > Threaded; it needs
  the `respect-threaded-view` build of Modern Cards below. The saved search:

  ```
  uri=mailbox://nobody@smart%20mailboxes/Unread
  scope=*
  terms=AND (status,isn't,read)
  searchOnline=false
  ```

  The operator is `isn't` with an apostrophe, as in Thunderbird's own
  `mailViews.dat`. `isnt` parses as no match and the folder stays empty.
  `scope=*` is the scope Thunderbird gives its tag folders: it searches all
  folders except Trash, Junk, the outbox and other saved searches, and it
  picks up folders created later (`DBViewWrapper.sys.mjs`).

## me@, spam@ and replying from any address

spam@ (the catch-all) is not a Thunderbird account. The mail server gives me@
full rights on spam@'s Inbox, Junk and Archive, which show under me@ in
`shared/spam@viktorbarzin.me`. The unified Inbox includes that shared Inbox:
its scope in `virtualFolders.dat` (`mailbox://nobody@smart%20mailboxes/Inbox`)
lists `imap://me%40viktorbarzin.me@mail.viktorbarzin.me/shared/spam@viktorbarzin.me`.
The server lets me@ send as any @viktorbarzin.me address.

me@'s identity replies from the address a message was sent to:

```
user_pref("mail.identity.id1.catchAll", true);
user_pref("mail.identity.id1.catchAllHint", "*@viktorbarzin.me");
user_pref("mail.compose.catchAllHeaders", "x-original-to, to, cc");
```

The third line matters. Thunderbird's default header list starts with
`delivered-to`, and the mail server writes `Delivered-To: spam@viktorbarzin.me`
on every catch-all message, so with the default every reply would go out from
spam@. In the UI the first two are Account Settings, me@, Manage Identities,
Edit, "Reply from this identity when delivery headers match". The third has no
UI; set it in the Config Editor.

## Nextcloud calendars, to-do lists and contacts

Thunderbird syncs with `https://nextcloud.viktorbarzin.me` as user `admin`,
with its own app password "Thunderbird (Mac)": Vault
`secret/nextcloud/thunderbird-mac`, Vaultwarden item
"nextcloud.viktorbarzin.me (Thunderbird Mac app password)". His own Google calendar
and Google contacts are not connected.

| Kind | In Thunderbird |
|---|---|
| Event calendars | CalDAV: Personal (default), the three Google Calendar imports, Contact birthdays |
| To-do lists | CalDAV: every Nextcloud task list |
| Subscriptions | ICS by URL, because Nextcloud's subscribed calendars return no events over CalDAV |
| Contacts | CardDAV: "Contacts", the one address book for all contacts |

Nextcloud "Contacts" is the one place contacts live. On 2026-12-23 it was
filled from Google (98), iCloud (43, 4 of them already in Google or
duplicated) and the old "Google Contacts import" book, 138 cards in all.
The Google and iCloud copies were left as they were, as backups that no
longer get updated. The iPhone saves new contacts to its Nextcloud CardDAV
account, which is its default contacts account.

Add them in Thunderbird with Calendar > New Calendar > On the Network, and
Address Book > New CardDAV Address Book, using
`https://nextcloud.viktorbarzin.me/remote.php/dav`.

Thunderbird's first sync sends a burst of PROPFINDs with WebDAV headers. CrowdSec
rule 920450 is switched off for that path (infra#321); without that exception
the burst banned the home IP for 4 hours.
