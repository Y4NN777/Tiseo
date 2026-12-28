# Mise en place du déploiement

À faire une fois, dans cet ordre, par le propriétaire (`Y4NN777`). La décision est dans l'[ADR-0026](../decisions/0026-one-server-behind-caddy.md) : un seul serveur, déjà partagé avec d'autres sites, derrière son Caddy ; pas de staging.

Sur ce serveur, tout changement se fait en trois temps : une copie du fichier, le changement, puis un contrôle des autres sites.

## 1. L'utilisateur de déploiement

Une clé SSH pour la CI, créée sur le poste du propriétaire :

```sh
ssh-keygen -t ed25519 -N "" -C ci-tiseo -f ci-tiseo
```

Sur le serveur, en root :

```sh
adduser --disabled-password --gecos "" tiseo-deploy
usermod -aG docker tiseo-deploy
install -d -m 700 -o tiseo-deploy -g tiseo-deploy ~tiseo-deploy/.ssh /srv/tiseo
printf 'restrict %s\n' "<contenu de ci-tiseo.pub>" > ~tiseo-deploy/.ssh/authorized_keys
chown tiseo-deploy: ~tiseo-deploy/.ssh/authorized_keys && chmod 600 ~tiseo-deploy/.ssh/authorized_keys
apt-get install -y age
```

Si sshd n'accepte que des utilisateurs nommés (`sshd -T | grep allowusers`), ajoutez-le dans un fichier à part, en gardant une session ouverte :

```sh
echo 'AllowUsers tiseo-deploy' > /etc/ssh/sshd_config.d/71-tiseo-deploy.conf
sshd -t && systemctl reload ssh
```

Le groupe `docker` donne à cet utilisateur les droits de root sur la machine, donc sur les autres sites aussi. Sa clé n'existe que dans l'environnement GitHub `production`, derrière l'approbation. Supprimez `ci-tiseo` du poste une fois le secret posé.

## 2. Le réseau commun avec Caddy

Le premier déploiement crée `tiseo_edge`. Pour que Caddy le retrouve à chaque redémarrage, le réseau existe avant lui :

```sh
docker network create --label com.docker.compose.project=tiseo --label com.docker.compose.network=edge tiseo_edge
```

Dans le `compose.yaml` de Caddy, ajoutez `tiseo_edge` à ses réseaux, et en bas du fichier :

```yaml
networks:
  tiseo_edge:
    external: true
```

Dans son `Caddyfile` :

```caddyfile
tiseo.tech {
    encode zstd gzip
    reverse_proxy tiseo-web-1:8080
}
```

Pour ne pas couper les autres sites, branchez le Caddy en marche au lieu de le recréer : `docker network connect tiseo_edge <conteneur caddy>`. Validez avant de recharger, puis contrôlez les autres sites :

```sh
docker exec <conteneur caddy> caddy validate --config /etc/caddy/Caddyfile
docker exec <conteneur caddy> caddy reload --config /etc/caddy/Caddyfile
```

Si le domaine passe par le proxy de Cloudflare (nuage orange), Caddy doit faire confiance aux seules adresses de Cloudflare (`trusted_proxies`). Sinon tous les visiteurs ont la même adresse et partagent les mêmes limites.

## 3. DNS et e-mails

- Un enregistrement `A` pour `tiseo.tech` vers le serveur. Caddy obtient le certificat tout seul dès que le nom répond.
- `tiseo.tech` validé chez Resend, sinon les mails d'inscription ne partent pas. Les enregistrements, les adresses et les réglages sont dans [Les e-mails de Tiseo](mail.md).

## 4. Les réglages

Par pull request, dans `deploy/production.conf` : `DEPLOY_HOST`, et `DEPLOY_KNOWN_HOSTS`, la ligne `<DEPLOY_HOST> ssh-ed25519 AAAA...` lue **sur le serveur** dans `/etc/ssh/ssh_host_ed25519_key.pub`. Le déploiement s'arrête tant qu'il reste un `FILL-ME`.

Dans GitHub, Settings, Environments, `production` : branche autorisée `main`, relecteur requis `Y4NN777`, et deux secrets :

| Secret | Valeur |
|---|---|
| `DEPLOY_SSH_KEY` | la clé privée `ci-tiseo` |
| `SOPS_AGE_KEY` | une clé age dont la partie publique est dans `secrets/production-live.recipients` |

## 5. Déployer

1. Une pull request de `develop` vers `main`, fusionnée par un **commit de fusion**. Une fusion qui change le code, ou un commit poussé sur `main`, est refusée.
2. Le workflow `Deploy` vérifie que `Quality` a réussi sur ce code, construit et analyse les images, puis attend votre approbation.
3. Après l'approbation : sauvegarde chiffrée, migrations, démarrage par empreinte, contrôle du site.

Au premier déploiement, vérifiez dans GitHub, Packages, que les trois paquets `tiseo-*` sont liés au dépôt, sinon le serveur ne peut pas les tirer. GHCR peut refuser (`denied`) la toute première publication d'un paquet : relancez alors le job, comme le 2026-12-28.

En cas d'échec, le journal donne l'étape, l'état des migrations et le nom de la sauvegarde. Le retour arrière est dans [SHIP](../SHIP.md), section 5.

## 6. Les sauvegardes

Avant chaque migration, `/srv/tiseo/backups` reçoit un dump chiffré (`<profil>-<date>.dump.age`) et sa preuve ; les dix derniers restent. **Il n'y a pas encore de copie hors du serveur** : à mettre en place avant d'accueillir des membres. Pour lire un dump : `age -d -i <votre clé age> fichier.dump.age > fichier.dump`, puis `scripts/restore-check.sh`.
