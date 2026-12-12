
<!--
  Requirement IDs are `topic.slug`: a short topic (the command, screen or
  concept the rule is about) and a kebab-case name that says what the rule
  does, e.g. `list.hides-done`. Someone who reads only the ID should know
  what it is about. IDs are unique in this spec and permanent: a rewording
  keeps the ID, a change of meaning gets a new ID. Tests name the ID they
  cover: test("list.hides-done: done items are not printed").
-->

- **account.create**: Users MUST be able to [key interaction, e.g., "create an account"]
- **account.validates-email**: System MUST [specific capability, e.g., "validate email addresses"]
- **account.resets-password**: Users MUST be able to [key interaction, e.g., "reset their password"]
- **prefs.persist**: System MUST [data requirement, e.g., "persist user preferences"]
- **audit.logs-security-events**: System MUST [behavior, e.g., "log all security events"]

*Example of marking unclear requirements:*

- **auth.method**: System MUST authenticate users via [NEEDS CLARIFICATION: auth method not specified - email/password, SSO, OAuth?]
- **data.retention**: System MUST retain user data for [NEEDS CLARIFICATION: retention period not specified]

