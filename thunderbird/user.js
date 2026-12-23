// Thunderbird look for Viktor's Mac: close to Apple Mail.
// Built-in prefs, plus the two the Modern Cards look needs (README.md).
// Apply once: copy these lines into the profile's prefs.js while Thunderbird
// is closed (or drop this file in as user.js, start Thunderbird once, then
// delete user.js), so later changes made in Settings stick.
// The folder list and the hidden spaces toolbar live in xulstore.json, not
// in prefs; see README.md in this folder.

// Built-in theme, always drawn light even when macOS is dark (Viktor's choice,
// 2026-12-23, for the modern theme in chrome/). Remove the second line to follow macOS.
user_pref("extensions.activeThemeID", "default-theme@mozilla.org");
user_pref("ui.systemUsesDarkTheme", 0);

// 13px text and normal spacing, the same as Apple Mail. 0=compact 1=normal 2=touch.
user_pref("mail.uifontsize", 13);
user_pref("mail.uidensity", 1);

// Folders | message list | reading pane.
user_pref("mail.pane_config.dynamic", 2);

// Message list as cards. 0=cards 1=table.
user_pref("mail.threadpane.listview", 0);

// Conversations, newest first, in Today/Yesterday/Last week groups:
// threaded view grouped by the sort (97), sort by date, descending.
user_pref("mailnews.default_view_flags", 97);
user_pref("mailnews.default_sort_type", 18);
user_pref("mailnews.default_sort_order", 2);

// Show senders by name only, not "Name <address>". 0=name+address 1=address 2=name.
user_pref("mail.showCondensedAddresses", true);
user_pref("mail.addressDisplayFormat", 2);

// No Thunderbird welcome or donation page in the reading pane at start.
user_pref("mailnews.start_page.enabled", false);

// Let Thunderbird load chrome/userChrome.css (Modern Cards style, README.md).
user_pref("toolkit.legacyUserProfileCustomizations.stylesheets", true);
