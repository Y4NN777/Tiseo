# ADR-0025: a member proves a GitHub account with an authorization that asks for no permission

- **Status:** ACCEPTED (owner `Y4NN777`, 2026-12-28)
- **Date:** 2026-12-28
- **Approver:** `Y4NN777`, repository owner
- **Scope:** how a member proves that a GitHub account is theirs, what is kept, and what the proof opens (issue #411). It adds no way to sign in: the e-mail and the password stay the only one (ADR-0003).
- **Closes:** the accepted risk « `github_username` is not verified » of [ADR-0016](0016-connect-github-developers.md).
- **Evidence:** the GitHub documentation read on 2026-12-28: [scopes](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/scopes-for-oauth-apps), [authorizing OAuth apps](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps), [revoking](https://docs.github.com/en/rest/apps/oauth-applications).
- **Related:** `src/api/internal/build/github`; [ADR-0009](0009-secrets-with-sops-and-age.md); [ADR-0019](0019-account-deletion-and-data-download.md); [`github-proof-setup.md`](../runbooks/github-proof-setup.md).

## Context

A member can write any GitHub login on their profile, somebody else's included. While that is so, their rank cannot be trusted, their repositories cannot be imported, and the entry of a developer cannot be given back to them.

## Options

| Option | For | Against |
|---|---|---|
| **A. GitHub authorization (OAuth app) without any scope** | two clicks; GitHub says who the person is; reads only what is already public | an application and a secret to keep per environment |
| B. A code to put in one's GitHub bio or in a public gist | no application, no secret | several manual steps, hard on a phone; leaves a public trace; the bio is changed for us |
| C. A GitHub App | fine permissions, useful to act on repositories | made to be installed on repositories: more than a proof needs |
| D. Keep the login as declared | nothing to build | keeps the risk of ADR-0016, and no import |

## Decision

1. **Chosen: A**, with an empty scope. Without a scope GitHub gives read access to public information only. A later need for a permission is another ADR.

### The proof

2. **Start.** A signed-in member with a confirmed e-mail asks for it, with CSRF and the `write:user` limit. The server answers the GitHub address to open, with a random `state` and a PKCE challenge (`S256`). The state is bound to the account, kept hashed, used once, and expires after 10 minutes.
3. **Return.** The callback only accepts a state of the account that is signed in: a link prepared by somebody else proves nothing. The server exchanges the code, reads `GET /user` once, and keeps the **numeric id** and the login. The page is sent back to a fixed address of the site with a fixed result, never with a text or an address taken from the query.
4. **No token is kept.** The authorization is revoked as soon as the account is read, so nothing of Tiseo stays in the person's GitHub settings. If the revocation fails, the token expires by itself (GitHub says eight hours). It is never written in the database, in a log or in an error.
5. **Hosts.** The adapter reaches two fixed hosts, `api.github.com` and `github.com` (only `/login/oauth/access_token`), behind the same dial check, without redirects. This is one host more than #411 allowed.

### What it means

6. **One GitHub account, one Tiseo account.** The numeric id is unique. A second member who proves the same one is refused, and is not told who has it.
7. **The id is the identity, not the login.** A login can be renamed and then taken by somebody else. The login is read again from the id, at most once a day, when it is needed.
8. **A declared login stays possible, without any right.** It is shown as a plain link. The rank, the replacement of an external entry (ADR-0016) and the import need the proof. A declared login that somebody else has proved is no longer shown.
9. **Visibility does not change.** The proof does not publish anything: who sees the GitHub field is still the choice of the member.
10. **Removing it** is one action. The projects already published stay and are no longer read from GitHub.
11. **Leaving.** The erasure deletes the id and the login; the opt-out of ADR-0019 (point 8) stays. The download holds both, with the date of the proof.

### The import (second pull request)

12. The member sees the public repositories **they own** and ticks those to publish. Nothing is chosen for them. Forks are hidden, unless they ask for them.
13. The list is read without the person's token. The ownership of each repository is checked again on the server when it is published: the numeric id of its owner must be the proved one.
14. A repository of an organisation is out: without a permission, GitHub does not say who maintains it.
15. Name, description, licence and languages show the date they were read, and are read again at most once a day.

### Settings

16. `GITHUB_OAUTH_CLIENT_ID` and `GITHUB_OAUTH_CLIENT_SECRET`, one application per environment. The proof is closed (503, and no button) while either is empty. The secret is in `secrets/<profile>.enc.env`.

## Consequences and limits

- The site works without GitHub: only the proof and the import stop.
- The proof says that the person held the GitHub account that day. A stolen or sold account is not detected.
- Profiles filled in before this decision keep their declared login and lose their rank until it is proved.
- `state`, PKCE and the binding to the account each need a test that refuses: another account, a used state, an expired one, a wrong verifier.
