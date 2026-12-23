# Thunderbird

Settings for Thunderbird on the Mac, so it looks close to Apple Mail. Thunderbird's
own settings plus one add-on for message previews; no custom CSS.

## What it sets

| Area | Setting |
|---|---|
| Theme | Follows macOS |
| Text | 13px, normal spacing |
| Layout | Folders, message list, reading pane |
| Message list | Cards, grouped into conversations, newest first |
| Folder list | Unified folders for all accounts at the top, then each account, collapsed |
| Senders | Name only |
| Previews | First line of each message on the card's third row (add-on below) |
| Clutter | Spaces toolbar, start page and Today pane hidden in the mail view |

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

## Message previews add-on

Thunderbird 162 has no setting for body previews in the message list, so the
cards' third row comes from
[Message Excerpts for Thunderbird](https://github.com/michael-markl/message-excerpts-for-thunderbird)
0.2.0 (sha256 `66581cc753837e53ea5fdf154251d5f3630c3cf745ed45d9ed14df905c79d0cf`). It is not on addons.thunderbird.net
because it uses an Experiment API, which gives it full access to Thunderbird.
Version 0.2.0 makes no network calls and reads message text through
`messages.listInlineTextParts`. Quick Peek, the listed alternative, only shows
hover popups in 2.2.14: its in-list preview is commented out.

Install: download `addon.xpi` from the latest release, then Add-ons and Themes >
gear > Install Add-on From File. Without the GUI: with Thunderbird quit, copy it
to `<profile>/extensions/message-excerpts-for-thunderbird@michael-markl.de.xpi`,
set `user_pref("extensions.autoDisableScopes", 14);` in `prefs.js` for one
start so it comes up enabled, then remove that line.
