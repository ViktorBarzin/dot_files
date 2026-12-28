# Send later on the server: options for me@viktorbarzin.me

Research for the setup in [README.md](README.md) and
[addons-research.md](addons-research.md): Thunderbird 162 on the Mac, Apple
Mail on iOS 26, Roundcube 1.7.7, docker-mailserver 18.1.2 (Postfix 3.10.13,
Dovecot 2.4.1) relaying through Brevo. Checked on 2026-12-28 against the RFCs,
project docs and source, and the live mail server (read only). Nothing was
installed or changed.

## Recommendation

Build one small scheduled job in the mailserver stack that watches a
`Send Later` IMAP folder on me@ and sends each message at the time written in
its subject (or in the `X-Send-Later-At` header that the Thunderbird Send Later
add-on writes), then files it in Sent. It is the only option that works from
all three clients with no new mail server, because none of Viktor's clients can
hand a send time to a server by any standard, and no maintained open source
tool does this job with the subject-tag input the iPhone needs.

This is custom code (about 150 lines of Python, standard library only), so it
needs Viktor's go before anyone builds it.

## Comparison

| Option | Thunderbird | iPhone | Roundcube | Runs where | Fit |
|---|---|---|---|---|---|
| **A. Folder job (recommended)** | Send Later add-on with its own sending off, or a subject tag | Subject tag, save draft, move to folder | Subject tag, save draft, move to folder | CronJob in the mailserver namespace | Good. Custom code |
| B. Send Later add-on alone | Yes, rich UI | No | No | The Mac, only while Thunderbird runs | Fails the ask |
| C. Apple Mail "Send Later" | n/a | Yes | n/a | On the device, most likely | Fails the ask (not verified) |
| D. Roundcube plugin | No | Only via Roundcube in Safari | Yes | Roundcube pod plus a cron | Poor: plugins archived or brand new |
| E. Postfix FUTURERELEASE or hold queue | No | No | No | Mail server | Not available |
| F. Stalwart (JMAP, FUTURERELEASE) | No client support | No | No | A second mail server | Poor: no client of his uses it |
| G. Existing OSS folder senders | Header only (neomd) | Subject (spaeter) | Subject (spaeter) | A container | Poor: see below |

## Standards: can a client hand a send time to the server?

- **SMTP FUTURERELEASE, [RFC 4865](https://www.rfc-editor.org/rfc/rfc4865).**
  The client adds `HOLDFOR=<seconds>` or `HOLDUNTIL=<RFC 3339 time>` to
  `MAIL FROM` on the submission port; the server holds the message and releases
  it. There is no way to cancel or edit a held message over SMTP.
- **JMAP, [RFC 8621](https://www.rfc-editor.org/rfc/rfc8621) section 7.**
  `EmailSubmission` has `sendAt`, and `undoStatus` "pending" can be set to
  "canceled" before release. The delay itself rides on the FUTURERELEASE
  envelope parameter; the server advertises `maxDelayedSend` (0 means no
  delayed send).
- **IMAP and Sieve.** I found no IMAP extension for scheduled sending. Sieve
  runs when mail is delivered, not on a timer, so it cannot release a message
  later. Confidence: medium; this rests on not finding one, not on a statement.
- **Clients.** Thunderbird 162 has neither JMAP nor FUTURERELEASE; Thunderbird's
  roadmap puts JMAP in 2027 ([jmap.dev summary](https://jmap.dev/guides/does-thunderbird-support-jmap/),
  [Thunderbird blog](https://blog.thunderbird.net/2025/12/state-of-the-thunder-14-the-2026-mobile-roadmap/)).
  Apple Mail and Roundcube 1.7.7 speak IMAP and SMTP only; the Roundcube
  [changelog](https://github.com/roundcube/roundcubemail/blob/master/CHANGELOG.md)
  mentions neither. So even a server that supports FUTURERELEASE gets no
  request from these clients.
- **Apple Mail "Send Later".** Apple documents how to use it
  ([Mac guide](https://support.apple.com/guide/mail/send-email-messages-mlhlp1098/mac))
  but not where it runs. Third-party guides agree the Mac must be on and online
  at send time; none settle the iPhone case. Scheduled messages show in a local
  "Send Later" mailbox. I found no sign that iCloud sends for a non-iCloud
  IMAP account. Treat it as on-device until tested.
- **Gmail.** Gmail's own scheduled send (web and Gmail app) is server-side
  already. Its scheduled folder is not exposed over IMAP, so Thunderbird and
  Apple Mail cannot use it. For the Gmail account, schedule in the Gmail app.

## A. Folder job (recommended)

**How he schedules.**
- **iPhone and Roundcube:** write the mail, start the subject with
  `2026-12-29 09:00 ` (London time), save it as a draft, move the draft to the
  `Send Later` folder. To cancel, move it back or delete it.
- **Thunderbird:** keep the Send Later add-on (MPL-2.0, maintained, see
  addons-research.md) for its date picker, and turn off its own sending
  ("send scheduled drafts", pref `sendDrafts`, default true in
  `utils/defaultPrefs.json`). With that off, the add-on only writes the draft
  to Drafts with `X-Send-Later-At` (an RFC 5322 date) and
  `X-Send-Later-Uuid` (`background.js` lines 523-530, 2843). The job reads
  Drafts for that header. Without the add-on, the subject tag works the same
  as on the iPhone.

**What runs.** A Kubernetes CronJob every minute in the `mailserver`
namespace, beside the existing `email-roundtrip-monitor` CronJob, on the
`job-runtime` image (Python 3.15). Each run:

1. Logs in to `mailserver:993` as me@ (in-cluster, no PROXY header).
2. Lists `Send Later` (subject tag or header) and `Drafts` (header only).
3. For each due message: sets an IMAP keyword such as `$SendLaterClaimed`,
   strips the tag and `X-Send-Later-*` headers, sets `Date` to now, sends it
   through `mailserver:587` with Python `smtplib.send_message` (which takes
   recipients from To, Cc and Bcc and drops the Bcc header), appends the copy
   to Sent, then deletes the original.
4. Pushes a success timestamp and a "claimed but not sent" count to the
   Pushgateway, like the round-trip monitor.

**Failure modes.**
- Job or mail server down at send time: the message waits and goes out on the
  first run after recovery. Set a limit (say 24 hours late) beyond which it
  holds and alerts instead of sending a stale mail.
- Crash between send and delete: the claim keyword stops a second send; the
  message stays in the folder and the alert fires. Clearing the keyword retries.
- Brevo down or over its 300 a day: Postfix queues and retries as for any mail.
- A client still has the draft open and saves it again after the job sent it:
  possible only in Drafts (Thunderbird); the add-on closes the compose window
  when it schedules, so the risk is small. The folder path has no such race.
- Recurring schedules (`X-Send-Later-Recur` other than `none`) and
  cancel-on-reply: not supported; the job leaves such drafts alone and logs it.
- Bad subject date: left untouched, so nothing is sent by mistake.

**Security.** It needs me@'s IMAP and SMTP password, read from Vault
`secret/platform` field `mailserver_accounts` through an ExternalSecret, the
way the existing monitor gets its credentials. me@ may already send as any
@viktorbarzin.me address (`postfix-senders.cf`), so other identities work. Mail
never leaves the cluster before the send. Risk: anyone who can read that
Secret can read me@'s mail; that is true of the round-trip monitor already.

**Maintenance.** One script in a ConfigMap and one CronJob in Terraform, no
new image, no database, no web UI. Breaks only if Thunderbird's add-on renames
its header (stable since Send Later 3) or IMAP folder names change.

## B. Thunderbird Send Later add-on alone

[Extended-Thunder/send-later](https://github.com/Extended-Thunder/send-later)
10.8.2, last push 2026-12-02. Delivery runs inside Thunderbird: it walks every
Drafts folder and sends drafts whose `X-Send-Later-Uuid` matches its own
instance (`background.js` line 1256). The Mac must be on with Thunderbird
open. This is the baseline the ask wants to beat, and the scheduling half of
option A.

## C. Apple Mail Send Later

See the standards section. Not usable for "phone off" until a test shows
otherwise: schedule a mail two minutes out, switch on airplane mode, see
whether it arrives.

## D. Roundcube plugins

| Plugin | State on 2026-12-28 | Verdict |
|---|---|---|
| [texxasrulez/scheduled_sending](https://github.com/texxasrulez/scheduled_sending) 1.3.2 | Archived; last release 2026-07-15; queue schema is MySQL only, this Roundcube runs on Postgres; stores the user's SMTP password | Skip |
| [mmk-mmv/scheduled_sending](https://github.com/mmk-mmv/scheduled_sending) | Fork, created 2026-10-22, beta, 0 stars, no push since | Too new to trust |
| [katsar0v/webmail-scheduled-send](https://github.com/katsar0v/webmail-scheduled-send) 0.1.1 | Plesk-focused, created 2026-10-21, sends via local sendmail and doveadm | Does not fit a separate Roundcube pod |
| [cassianomansano/calunatymailplus](https://github.com/cassianomansano/calunatymailplus) | No licence file, 1 star, needs a Dovecot master user | Skip |
| RoundcubePlus Email Scheduler | Commercial | Fails zero spend |

All of them schedule only from Roundcube, so Thunderbird and the iPhone app
gain nothing.

## E. Postfix

Postfix 3.10.13 does not offer FUTURERELEASE: the live submission port's EHLO
lists `PIPELINING SIZE ETRN AUTH ENHANCEDSTATUSCODES 8BITMIME DSN CHUNKING`
only, and `smtpd` has no `HOLDUNTIL` string. The hold queue (`postsuper -h`,
`-H`) could park mail, but a held message cannot be seen, edited or cancelled
by the user, the time would have to come from a header that the iPhone cannot
set, and releasing it needs a job inside the mail container. More moving parts
than option A and worse for the user.

## F. Stalwart beside or instead of docker-mailserver

Stalwart implements FUTURERELEASE (`futureRelease`, authenticated sessions
only by default, [docs](https://stalw.art/docs/mta/inbound/ehlo/)) and JMAP.
It would help only with a JMAP or FUTURERELEASE client, and Viktor has none
(the unofficial Thunderbird JMAP fork had data-loss warnings in its December
2026 builds). Running it beside docker-mailserver adds a second MTA for no
gain today; a migration is a large, risky change for this one feature.
Revisit when Thunderbird ships JMAP.

## G. Existing open source folder senders

- [neomd](https://github.com/ssp-data/neomd) (MIT, v0.10.8, 2026-12-08,
  [headless docs](https://neomd.ssp.sh/docs/configuration/headless/)): its
  daemon sends from a `Scheduled` folder and claims with `\Flagged`, which is
  the right design. But it acts only on its own `X-Neomd-Send-At` header,
  which Apple Mail and Roundcube cannot write, and it is a terminal mail
  client run headless. Reuse its claim-then-send design, not the tool.
- [spaeter](https://www.schleth.com/tooltips/spaeter-a-partly-vibed-imap-based-very-simple-mail-scheduler-written-in-python-2605.html):
  subject prefix `YYYY-MM-DD HH:MM` in a chosen folder, the input option A
  uses. It is a script pasted in a blog post with no repo or licence, and it
  rebuilds the mail from the first text part, so Cc, Bcc, HTML and
  attachments are lost. Skip.
- SnappyMail send-later plugins (pull requests
  [#2188](https://github.com/the-djmaze/snappymail/pull/2188),
  [#2199](https://github.com/the-djmaze/snappymail/pull/2199)): a different
  webmail, sending only while it is open unless a cron calls it. Skip.

## Not verified

- **Apple Mail Send Later on iOS 26** for a non-iCloud IMAP account with the
  phone off. Apple does not document it; the airplane-mode test above settles
  it.
- **Moving a draft on iOS Mail** into another folder. If iOS does not allow
  it, the iPhone path falls back to the subject tag in Drafts, which brings
  back the save-again race for drafts still open on another device.
- **Whether iOS Mail keeps Bcc in a saved draft.** If not, Bcc recipients set
  on the phone are lost.
- **The Send Later add-on with `sendDrafts` off** was read in source, not run.
- **No IMAP or Sieve standard** rests on searching, not on a statement.
- **Doc drift found:** `infra/docs/architecture/mailserver.md` says Roundcube
  1.6.13 on MySQL; the live pod and `roundcubemail.tf` run 1.7.7 on Postgres.
