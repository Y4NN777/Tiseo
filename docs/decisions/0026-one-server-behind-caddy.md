# ADR-0026: one shared server, behind its Caddy, delivered straight to production

- **Status:** ACCEPTED (owner `Y4NN777`, 2026-12-28)
- **Date:** 2026-12-28
- **Approver:** `Y4NN777`, repository owner
- **Scope:** where Tiseo runs, what stands in front of it, and how a change reaches it.
- **Amends:** [ADR-0006](0006-toolchain-environments-quality-commands.md) (Traefik as the only edge; Datacloud as the host; `develop` as a staging) and the deployment rows of `docs/SHIP.md`.
- **Related:** `compose.yaml`; `src/web/nginx/nginx.conf`; `.github/workflows/deploy.yml`; [`deploy-setup.md`](../runbooks/deploy-setup.md).

## Context

The former server is gone. The owner hosts Tiseo on a server that already runs other sites behind one Caddy, which holds ports 80 and 443. Tiseo brought its own Traefik for the same two ports, a script that prepares a new server, and a staging that never had a machine.

## Options

| Option | For | Against |
|---|---|---|
| A. Keep Traefik behind Caddy | nothing to change inside | two proxies to configure, one of them for nothing |
| **B. Caddy, then the nginx of the site, which passes `/api/` on** | one public entry; the API has no public path of its own; one part less | the site must be up for the API to answer |
| C. Caddy routes to the site and to the API | the site is not in the way | the shared proxy reaches the API, and holds a rule of ours |
| D. One image with the site and the API | one thing to start | rewrites the web server, its headers and the release checks for no gain to a visitor |

## Decision

1. **Chosen: B.** Traefik goes, in every profile.
2. **What can reach what.** Caddy and the site share the network `edge`. The site and the API share `app`. The API and PostgreSQL share `backend`, which has no way out. Production publishes no port on the machine.
3. **The address of the visitor.** Caddy writes it, the site keeps the right-most entry and passes that one address on. An entry sent by the visitor is never used, so the anonymous limits cannot be avoided with a header.
4. **Delivery.** A merge of `develop` into `main` builds, scans and pushes the images, waits for the approval of the owner, then backs up, migrates, starts and checks the site. The merge must bring exactly the code on which Quality passed in full.
5. **No staging for now.** The steps that served it are removed, not switched off: the emergency path, the attestation of tested images and the end-to-end job against staging. The profile `staging-test` stays in `compose.yaml`.
6. **`scripts/server-bootstrap.sh` is removed.** It changes the firewall and the SSH access of a machine: on a shared server it would cut the other sites.

## Consequences and limits

- **Nothing is tried on a deployed copy before production.** The end-to-end suite is run by hand. A migration meets real data for the first time in production: the encrypted backup taken just before it is the way back.
- **The server is shared.** A failure of the machine stops Tiseo and the other sites together. The deploy user can use Docker, which gives it the rights of root on that machine: its key exists only in the `production` environment, behind the approval.
- The backups stay on the same server until a copy elsewhere is set up. That comes before real members.
- The Compose project is now called `tiseo`: a local database made under the former name is no longer used. `make seed` fills a new one.
