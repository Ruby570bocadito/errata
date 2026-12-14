# Security

Errata is a static web app. It has no server, no accounts and no database, so the usual places
where a learning app leaks data do not exist here. What is left to get wrong is in this
repository, and reports are welcome.

## Reporting a problem

Use **Security → Report a vulnerability** on this repository (GitHub's private reporting). Please
do not open a public issue for something that could put students at risk. You will get an answer
within a few days; this is a one-person project.

## What counts

- Anything that makes the app contact another server, or run code that is not its own.
- Anything that lets a sealed prediction be read or changed before the student answers.
- Anything that makes the published check of a seal say "matches" when it does not.
- Stored data that can break or take over the app.
- A dependency with a known problem that reaches the built app.

## What is already known

- Progress is stored unencrypted on the device. Anyone holding an unlocked phone can read it.
- The Content-Security-Policy is set by the host (`vercel.json`). The single-file build and the
  development server do not carry it.
- The seal proves when a prediction was made. It says nothing about how the prediction was made.
- With the browser's developer tools on that device, a prediction can be read before answering: it
  is in the page's memory, and its secret stays in the tab until the answer so that a reload shows
  the same fingerprint. The seal protects the student from the app, not the app from the student.

The threat model is in the README, under "Privacy and security".
