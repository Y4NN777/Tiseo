# GitHub proof: create the application

For the owner, once per environment ([ADR-0025](../decisions/0025-prove-a-github-account.md)). Nothing here is done by an agent or by CI.

## 1. Create the OAuth app

GitHub → Settings → Developer settings → **OAuth Apps** → New OAuth App.

| Field | Staging | Production |
|---|---|---|
| Application name | `Tiseo (staging)` | `Tiseo` |
| Homepage URL | the address of staging | `https://tiseo.tech` |
| Authorization callback URL | `<address of staging>/api/v1/auth/github/callback` | `https://tiseo.tech/api/v1/auth/github/callback` |
| Enable Device Flow | off | off |

Then **Generate a new client secret**. GitHub shows it once.

## 2. Put both values in the secrets

```sh
scripts/secrets.sh edit staging-test       # or production-live
```

Add the two lines, save and close:

```text
GITHUB_OAUTH_CLIENT_ID=<client id>
GITHUB_OAUTH_CLIENT_SECRET=<client secret>
```

Never paste the secret in an issue, a chat, a pull request or a terminal command: it would stay in a history.

## 3. Check and commit

```sh
scripts/check-secrets-encrypted.sh
git add secrets/staging-test.enc.env
```

The file must show `ENC[...]` for both values. The proof opens at the next deployment of that environment.

## Rotating

Generate a second secret on GitHub, replace it with the steps above, deploy, then delete the old one on GitHub.
