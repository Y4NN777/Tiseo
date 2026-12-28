# Les e-mails de Tiseo

Le site **envoie** par [Resend](https://resend.com). Les réponses **arrivent** sur le serveur mail du propriétaire. Les deux sont indépendants : l'un peut changer sans l'autre.

| Quoi | Où | Réglé le |
|---|---|---|
| Envoi, premier essai avec Gmail | compte Gmail, mot de passe d'application | 2026-11-12, remplacé dans les réglages de production le 15 |
| Envoi, `226os.tech` | Resend, `noreply@226os.tech` (#312) | 2026-11-15 |
| Envoi, `tiseo.tech` | Resend, `account@tiseo.tech` | 2026-12-28 |

## Les adresses

| Adresse | Rôle |
|---|---|
| `account@tiseo.tech` | expéditeur des mails du site : code d'inscription, mot de passe oublié |
| `contact@tiseo.tech` | adresse publique, pour écrire à l'équipe |

Resend ne demande pas de déclarer une adresse : le domaine validé suffit pour envoyer. Pour recevoir, une seule boîte suffit sur le serveur mail : `contact@`, avec un alias `account@` vers elle, car des membres répondent au mail du code.

## Le DNS

Chez le registrar de `tiseo.tech`. Les valeurs à copier sont celles que Resend affiche dans *Domains*.

| Type | Nom | Valeur | Sert à |
|---|---|---|---|
| TXT | `resend._domainkey` | la clé `p=…` de Resend | signature DKIM |
| CNAME | `send` | `send.forge.rmta.net` | envoi par Resend |
| CNAME | `rsend` | `rsend-euw1.forge.rmta.net` | envoi par Resend, région Irlande |
| TXT | `_dmarc` | `v=DMARC1; p=none;` | politique DMARC, sans blocage pour l'instant |
| MX | `@` | le serveur mail du propriétaire | réception, **à faire** |

Si le serveur mail envoie aussi du courrier de `tiseo.tech`, il lui faut son propre SPF sur `@` et sa propre clé DKIM, sous un autre nom que `resend._domainkey`.

## Les réglages

Dans `secrets/production-live.enc.env`, avec `scripts/secrets.sh edit production-live` :

| Variable | Valeur |
|---|---|
| `SMTP_HOST` | `smtp.resend.com` |
| `SMTP_PORT` | `587` |
| `SMTP_TLS` | `starttls` |
| `SMTP_USERNAME` | `resend` |
| `SMTP_PASSWORD` | la clé API Resend, droit *Sending access*, limitée à `tiseo.tech` |
| `SMTP_FROM` | `account@tiseo.tech`, l'adresse seule, sans nom affiché |

Chaque variable une seule fois. La clé ne va ni dans un message, ni dans une pull request. En `local-dev`, Mailpit reçoit tout et rien ne part.

## Vérifier

1. Resend, *Domains* : `tiseo.tech` est *Verified*.
2. Après un déploiement, créer un compte avec une vraie adresse : le code arrive, hors des indésirables.
3. Répondre à ce mail : la réponse arrive dans la boîte `contact@`, par l'alias.

Si rien n'arrive : Resend, *Logs*, puis le journal de l'API, qui note un envoi raté sans le contenu ni la clé.

## Changer la clé

Créer une deuxième clé dans Resend, la mettre dans `SMTP_PASSWORD`, déployer, vérifier un envoi, puis supprimer l'ancienne.
