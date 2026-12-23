# Thunderbird

Settings for Thunderbird on the Mac, so it looks close to Apple Mail. Only
Thunderbird's own settings are used: no add-ons, no custom CSS.

## What it sets

| Area | Setting |
|---|---|
| Theme | Follows macOS |
| Text | 13px, normal spacing |
| Layout | Folders, message list, reading pane |
| Message list | Cards, grouped into conversations, newest first |
| Folder list | Unified folders for all accounts at the top, then each account, collapsed |
| Senders | Name only |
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
