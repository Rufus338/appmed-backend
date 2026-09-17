# MediQora ON-PREMISE — Le guide simple, pas à pas

> Pour installer MediQora **sur le serveur d'un hôpital** (pas le cloud).
> Écrit pour être compris sans être informaticien. Si tout est suivi dans
> l'ordre, ça marche.
>
> Dernière mise à jour : 2026-09-17.

---

## 0. D'abord, comprendre l'image

Imagine une maison. Pour installer MediQora chez un hôpital, on installe
**3 boîtes** et on prépare **2 papiers**.

| Ce qu'on installe | C'est quoi | Image simple |
|---|---|---|
| **1. La base de données** (PostgreSQL) | Le grand classeur où sont rangés les dossiers des patients | Le classeur |
| **2. Le backend** | Le cerveau qui réfléchit et décide | Le cerveau |
| **3. Le frontend** | Les écrans que les médecins voient | Les écrans |

| Ce qu'on prépare | C'est quoi |
|---|---|
| **Le fichier de licence** (`.lic`) | Le papier signé qui dit « cet hôpital a le droit d'utiliser MediQora » |
| **Le credential d'installation** | Le mot de passe secret qui identifie CETTE installation auprès de MediQora (pour l'IA et la mise à jour) |

Et deux choses importantes :

- 🔒 **La clé privée MediQora ne part jamais à l'hôpital.** Elle reste chez nous.
- 📴 **Sans Internet, tout continue de fonctionner** (sauf l'IA), tant que la licence locale est valide.

---

## PARTIE 1 — Avant de partir : préparer la valise

Ne partez **jamais** à l'hôpital sans ces 6 éléments.

### ✅ Liste à cocher avant de partir

1. [ ] L'image Docker **du backend** (`mediqora-backend:1.0`)
2. [ ] L'image Docker **du frontend** (`mediqora-frontend:1.0`)
3. [ ] Le fichier `docker-compose.onprem.yml`
4. [ ] Le fichier `.env` déjà rempli (modèle : `.env.onprem.example`)
5. [ ] Le **credential d'installation** (créé depuis la console cloud)
6. [ ] La **licence** `.lic` (ou de quoi la créer vite depuis le cloud)

### Comment fabriquer les 2 images Docker (chez nous, avant de partir)

Sur une machine qui a le code et Docker :

```bash
# 1) Aller dans le dossier du backend
cd Mediqora-backend

# 2) Construire l'image du backend
docker build -t mediqora-backend:1.0 .

# 3) Aller dans le dossier du frontend
cd ../Mediqora-frontend

# 4) Construire l'image du frontend
#    ⚠️ IMPORTANT : le frontend doit appeler l'API LOCALE (/api), pas le cloud.
docker build --build-arg VITE_API_URL=/api -t mediqora-frontend:1.0 .

# 5) Vérifier que les 2 images existent
docker images | grep mediqora
```

Ensuite, sauvegarder les images dans des fichiers pour les transporter :

```bash
docker save mediqora-backend:1.0  -o mediqora-backend.tar
docker save mediqora-frontend:1.0 -o mediqora-frontend.tar
```

Copier sur une clé USB (ou disque) :
`mediqora-backend.tar`, `mediqora-frontend.tar`,
`docker-compose.onprem.yml`, `.env`, et la licence `.lic`.

> 🧠 **Pourquoi `VITE_API_URL=/api` ?** Parce que les écrans doivent parler au
> cerveau **posé dans l'hôpital**, pas à celui du cloud. Si on oublie ça, les
> écrans essaient de joindre Internet et rien ne marche.

---

## PARTIE 2 — Jour J : installer sur un serveur neuf

> Ces étapes fonctionnent pour un serveur neuf (Ubuntu/Debian). Si le serveur
> est déjà prêt avec Docker, passer directement à l'étape 3.

### Étape 1 — Vérifier le serveur

Minimum conseillé : **4 cœurs, 8 Go de RAM, 100 Go de disque**, et une adresse
IP fixe dans l'hôpital.

```bash
# Mettre à jour
sudo apt update && sudo apt upgrade -y
```

### Étape 2 — Installer Docker

```bash
curl -fsSL https://get.docker.com | sh
sudo systemctl enable --now docker
docker --version
docker compose version
```

### Étape 3 — Copier les fichiers dans un dossier

Créer un dossier, par exemple `/opt/mediqora`, et y mettre :

```
/opt/mediqora/
├── docker-compose.onprem.yml
├── .env
├── mediqora-backend.tar
├── mediqora-frontend.tar
└── mediqora.lic          (la licence, à garder aussi ailleurs)
```

### Étape 4 — Charger les images

```bash
cd /opt/mediqora
docker load -i mediqora-backend.tar
docker load -i mediqora-frontend.tar
```

### Étape 5 — Démarrer les 3 boîtes

```bash
cd /opt/mediqora
docker compose -f docker-compose.onprem.yml up -d
docker compose -f docker-compose.onprem.yml ps
```

Attendre que `mediqora-db` soit **healthy**, puis passer à l'étape suivante.

### Étape 6 — Préparer les tables de la base

```bash
cd /opt/mediqora
docker compose -f docker-compose.onprem.yml exec backend npm run migration:run
```

C'est cette commande qui crée **toutes** les tables (dossiers patients, licences, etc.).

### Étape 7 — Vérifier que le cerveau est réveillé

```bash
curl http://localhost:3000/api/health
```

Réponse attendue : quelque chose comme `{"status":"ok","ready":true}`.

Puis, depuis un navigateur de l'hôpital :

```
http://[ADRESSE_IP_DU_SERVEUR]
```

Vous devez voir l'écran de connexion MediQora. 🎉

> 🧯 Si l'écran ne s'affiche pas : vérifier `docker compose logs frontend`.
> Si la page blanche apparaît après un rafraîchissement : c'est que le fichier
> `nginx.conf` n'a pas été copié dans l'image (voir Partie 10).

---

## PARTIE 2 bis — D'où vient le mot de passe PostgreSQL ?

Dans notre installation, **c'est toi qui le choisis** : il n'y a pas de mot de
passe « par défaut » à deviner.

- Tu écris `DB_PASSWORD=...` dans le fichier `.env`.
- Au **premier démarrage**, PostgreSQL crée la base `mediqora` et l'utilisateur
  `mediqora` avec **exactement ce mot de passe**.
- Le backend le reçoit automatiquement (`DATABASE_PASSWORD=${DB_PASSWORD}`) :
  tu n'as **rien d'autre** à recopier.

⚠️ Trois cas à connaître :

1. **Le volume existe déjà** (premier démarrage déjà fait) : changer
   `DB_PASSWORD` dans `.env` **ne change pas** le mot de passe de la base.
   Il faut soit garder l'ancien, soit le changer côté base :
   ```bash
   docker compose -f docker-compose.onprem.yml exec db \
     psql -U mediqora -d mediqora -c "ALTER USER mediqora WITH PASSWORD 'nouveau';"
   ```
   puis mettre le même mot de passe dans `.env` et redémarrer le backend.
2. **PostgreSQL a été installé par l'informatique de l'hôpital** (pas par notre
   compose) : le mot de passe a été choisi par l'installateur. S'il est inconnu,
   on le réinitialise :
   ```bash
   sudo -u postgres psql -c "ALTER USER postgres WITH PASSWORD 'nouveau';"
   ```
   puis on met ce mot de passe dans `DATABASE_PASSWORD` du `.env`.
3. **PostgreSQL chez un hébergeur / cloud** : le mot de passe est dans la
   console du fournisseur.

**En résumé :** dans notre modèle, le mot de passe PostgreSQL = ce que tu as
écrit dans `DB_PASSWORD`. C'est toi l'auteur. Conserve-le dans un gestionnaire
de mots de passe.

---

## PARTIE 3 — Créer l'hôpital dans l'application

Maintenant, l'application est vide : elle ne connaît pas encore l'hôpital.

1. Ouvrir `http://[ADRESSE_IP]/signup`
2. Remplir le formulaire avec l'**email de l'administrateur de l'hôpital**
   et un mot de passe solide.
3. Valider.

👉 Ce compte est le **propriétaire de l'hôpital** : c'est lui qui pourra
tout gérer et, plus tard, mettre la licence.

Se connecter ensuite avec ce compte sur `http://[ADRESSE_IP]/login`.

---

## PARTIE 4 — Trouver les 2 identifiants de l'installation

Il faut deux codes pour que MediQora puisse fabriquer une licence **liée à
CE serveur** (et pas à un autre) :

1. **`installation_id`** — le numéro d'identité de l'installation
2. **`installFingerprint`** — l'empreinte du serveur

Où les trouver : dans l'application, page

```
http://[ADRESSE_IP]/parametres/instance
```

- La page affiche **`installation_id`** et **Empreinte serveur**.
- Copier ces deux valeurs et les envoyer à MediQora (toi, côté cloud).

> 🧠 Si la page affiche `—` partout : c'est normal au tout premier instant.
> Recharger la page une fois ; l'installation crée alors son identité.

---

## PARTIE 5 — Fabriquer la licence (côté MediQora, toi)

Dans le cloud MediQora :

1. Aller sur **`/owner-control/installations`**
2. Cliquer **« Enregistrer l'installation »** :
   - coller le `structure_public_id` de l'hôpital,
   - mettre le nom de l'hôpital,
   - valider.
   👉 Un **credential** s'affiche. **Notez-le tout de suite** (il ne réapparaîtra
   jamais). Il servira pour l'IA et la synchro.
3. Cocher/cliquer sur l'installation, puis **« Générer la licence »** :
   - durée (ex. 365 jours),
   - période de grâce (ex. 30 jours),
   - cliquer sur **Générer**.
4. **Télécharger le fichier `.lic`** (ou cocher « livrer au prochain
   heartbeat » si le serveur a Internet).

Résultat : un fichier `LIC-XXXX.lic`. C'est le papier signé.

---

## PARTIE 6 — Mettre la licence dans l'application ⭐

**C'est la réponse à ta question : OUI, il y a un endroit dans l'application.**

C'est exactement la **même page** que la Partie 4 :

```
http://[ADRESSE_IP]/parametres/instance
```

Étapes :

1. Se connecter avec le compte **propriétaire de l'hôpital**.
2. Ouvrir `/parametres/instance`.
3. En bas de la page, il y a une grande zone de texte
   **« Activer / renouveler une licence »**.
4. Ouvrir le fichier `.lic` avec le Bloc-notes, **copier tout** son contenu
   (les lignes `-----BEGIN MEDIQORA LICENSE-----` ... `-----END MEDIQORA LICENSE-----`),
   et le **coller** dans la zone.
5. Cliquer **« Activer la licence »**.
6. Vérifier en haut de la page :
   - badge **On-Premise**,
   - licence **Valide**,
   - **Écriture autorisée : Oui**.

✅ C'est fait. L'hôpital est licencié, sans abonnement SaaS, sans limite
SaaS, et **la licence a été vérifiée localement** (internet pas nécessaire
pour cette étape).

> 🔁 **Pour renouveler plus tard** : exactement la même page, même zone de
> texte. On colle la **nouvelle** licence, on clique Activer. L'ancienne est
> automatiquement remplacée.

---

## PARTIE 7 — Allumer l'IA

L'IA ne tourne **pas** dans l'hôpital : elle tourne chez MediQora.
L'hôpital a juste une « clé de passage ».

1. Côté cloud (`/owner-control/installations`), sur l'installation :
   - **Contrat IA** : statut `ACTIVE`, requêtes incluses (ex. 2000),
     budget (ex. 300 USD/mois), enregistrer.
2. Côté hôpital, dans le fichier `.env` :
   ```
   MEDIQORA_AI_GATEWAY_URL=https://api.mediqora.org/api/ai-gateway
   MEDIQORA_AI_GATEWAY_CREDENTIAL=[le credential noté en Partie 5]
   ```
   Et **jamais** de clé OpenAI ici.
3. Redémarrer le backend :
   ```bash
   docker compose -f docker-compose.onprem.yml restart backend
   ```
4. Vérifier dans l'application : la page `/parametres/instance` doit afficher
   **IA : Active**.

> 🧠 Pour que l'IA réponde **vite** : le modèle est choisi côté cloud. On met
> `AI_GATEWAY_FORCE_MODEL=gpt-5-mini` et un plafond `AI_GATEWAY_MAX_TOKENS`.
> On peut aussi mettre côté hôpital `OPENAI_FAST_MODE=true`. Le serveur qui
> héberge la Gateway doit être dans la même région que le fournisseur d'IA.

---

## PARTIE 8 — Quand la licence expire

La licence a une **date de fin** et une **période de grâce** (ex. 30 jours).

| Situation | Ce qui se passe |
|---|---|
| Licence valide | Tout fonctionne |
| Date dépassée, dans la grâce | Tout fonctionne, mais **l'IA s'arrête** et un avertissement s'affiche |
| Grâce dépassée | L'application passe en **lecture seule** : on peut consulter et exporter, mais **toutes** les nouvelles écritures sont bloquées |

**Dans tous les cas**, la page `/parametres/instance` reste accessible pour
remettre une licence. C'est fait exprès : on ne bloque jamais le moyen de
réparer.

> 🛡️ **Anti-fraude** : en lecture seule, **toutes** les écritures métier sont
> refusées — sauf se connecter, consulter, exporter, lire l'état de licence,
> activer une licence et synchroniser. Si quelqu'un essaie de trafiquer la
> licence (fausse signature, autre serveur, retour à une vieille licence,
> horloge modifiée), l'installation **ne l'accepte pas** et **envoie l'alerte
> à MediQora**. Toi, côté cloud, tu vois ces alertes dans
> `/owner-control/installations` → section « Anomalies détectées ».
>
> 🧬 **Build vérifiée** : à chaque synchronisation, l'installation envoie aussi
> sa **version** et son **empreinte de code**. Si quelqu'un modifie le logiciel,
> la pastille passe à **« Build modifiée »** dans la console admin et une
> alerte est enregistrée. C'est ainsi que tu **détectes** une copie trafiquée.

Pour renouveler :

1. MediQora génère une **nouvelle** licence (nombre de jours choisi).
2. L'hôpital ouvre `/parametres/instance`, colle la nouvelle licence, clique
   **Activer**. → Retour immédiat à la normale.

> 🧠 La nouvelle licence a un **numéro de génération plus grand**. C'est
> impossible de remettre une vieille licence pour « tricher » : elle est
> refusée.

---

## PARTIE 9 — Si Internet est coupé

C'est prévu, et c'est volontaire.

| Fonction | Sans Internet |
|---|---|
| Patients, consultations, hospitalisations, suivis | ✅ continuent |
| Pharmacie, planning, messagerie | ✅ continuent |
| Imprimer, exporter | ✅ continue |
| **IA** | ❌ indisponible (elle est chez MediQora) |
| Synchronisation licence / mises à jour | ⏳ en attente |
| Mettre une **nouvelle** licence `.lic` à la main | ✅ possible (vérification locale) |

Si l'installation reste **très longtemps** sans se connecter
(par défaut 45 jours, `MEDIQORA_LICENSE_OFFLINE_GRACE_DAYS`), elle passe en
lecture seule : c'est pour éviter qu'une licence révoquée continue d'être
utilisée indéfiniment.

---

## PARTIE 10 — Si ça ne marche pas (dépannage simple)

| Ce qu'on voit | Cause probable | Quoi faire |
|---|---|---|
| Les écrans essaient d'appeler Internet / erreurs réseau | Image frontend construite sans `VITE_API_URL=/api` | Reconstruire le frontend avec `--build-arg VITE_API_URL=/api`, recharger l'image |
| Page blanche après un rafraîchissement (F5) | `nginx.conf` manquant dans l'image | Vérifier que le Dockerfile copie bien `nginx.conf` |
| « Lecture seule » alors que la licence semble bonne | Licence expirée au-delà de la grâce, révoquée, ou `installation_id`/empreinte différents | Ouvrir `/parametres/instance`, lire le motif affiché, remettre une licence |
| La page licence dit **Cloud** au lieu de **On-Premise** | `MEDIQORA_DEPLOYMENT_MODE` absent | Mettre `ON_PREMISE` dans `.env`, redémarrer le backend |
| « Licence refusée: signature invalide » | Mauvaise clé publique, ou fichier abîmé | Recopier la clé publique dans `MEDIQORA_LICENSE_PUBLIC_KEYS` et re-copier le `.lic` |
| « Aucune clé publique configurée » | `MEDIQORA_LICENSE_PUBLIC_KEYS` vide ou mal formé | Format exact : `{"key_id":"clé base64"}` |
| « installation inconnue » / heartbeat échoue | Installation non enregistrée côté cloud, ou credential faux | La réenregistrer dans `/owner-control/installations` |
| « FINGERPRINT_MISMATCH » | Le serveur a changé (nouvelle machine) | Demander une réémission de licence à MediQora |
| Le backend ne démarre pas / erreur base de données | Mot de passe `DB_PASSWORD` différent, ou DB pas prête | `docker compose logs db` puis `docker compose logs backend` |
| IA inactive alors que la licence est Valide | Contrat IA non `ACTIVE`, ou credential manquant | Corriger le contrat IA côté cloud, vérifier `MEDIQORA_AI_GATEWAY_CREDENTIAL` |
| Tout est perdu après redémarrage | Volumes Docker supprimés | Ne jamais faire `docker compose down -v` (le `-v` efface la base) |

Commandes utiles :

```bash
docker compose -f docker-compose.onprem.yml ps
docker compose -f docker-compose.onprem.yml logs -f backend
docker compose -f docker-compose.onprem.yml logs -f frontend
docker compose -f docker-compose.onprem.yml restart backend
```

---

## PARTIE 11 — Sauvegarde (à faire dès le premier jour)

- **Sauvegarder la base** tous les jours :
  ```bash
  docker compose -f docker-compose.onprem.yml exec db \
    pg_dump -U mediqora mediqora > sauvegarde-$(date +%F).sql
  ```
- **Garder une copie** de : `.lic`, `.env` (surtout `MEDIQORA_INSTANCE_SALT`),
  et le `credential` d'installation.
- Ne jamais changer `MEDIQORA_INSTANCE_SALT` sans raison : il fait partie de
  l'identité de l'installation.

---

## PARTIE 12 — La feuille à imprimer

**Avant de partir**
- [ ] Image backend + image frontend (frontend construit avec `VITE_API_URL=/api`)
- [ ] `docker-compose.onprem.yml`, `.env` rempli
- [ ] Credential d'installation noté
- [ ] Licence `.lic` téléchargée

**Sur place**
- [ ] Docker installé
- [ ] `docker load` des 2 images
- [ ] `docker compose up -d`
- [ ] `npm run migration:run`
- [ ] `/api/health` répond `ok`
- [ ] `/signup` → compte propriétaire créé
- [ ] `/parametres/instance` → `installation_id` + empreinte relevés

**Licence**
- [ ] Installation enregistrée côté cloud (`/owner-control/installations`)
- [ ] Licence générée + téléchargée (ou poussée)
- [ ] `/parametres/instance` → licence collée → **Valide** + **Écriture autorisée : Oui**

**IA**
- [ ] Contrat IA `ACTIVE` côté cloud
- [ ] URL + credential IA dans `.env`, backend redémarré
- [ ] Page instance → **IA : Active**

**Après**
- [ ] Sauvegarde de la base configurée
- [ ] Copie sécurisée de `.lic`, `.env`, credential

---

## Annexe — Les fichiers fournis avec ce guide

| Fichier | Où | À quoi ça sert |
|---|---|---|
| `docker-compose.onprem.yml` | racine du dépôt backend | Démarre base + backend + frontend d'un coup |
| `.env.onprem.example` | racine du dépôt backend | Modèle de configuration à copier en `.env` |
| `nginx.conf` | dépôt frontend | Sert les écrans et relie `/api` au backend |
| `Dockerfile` (frontend) | dépôt frontend | Construit l'image avec la bonne adresse d'API |
| Ce guide | `docs/on-premise/GUIDE_INSTALLATION_SIMPLE.md` | La procédure pas à pas |
| Guide technique détaillé | `docs/on-premise/GUIDE_DEPLOIEMENT_ON_PREMISE.md` | Pour les informaticiens |
| Verrou lecture seule | `src/deployment/guards/license-readonly.guard.ts` | Bloque toutes les écritures quand la licence n'est plus valide |
| Alertes anti-fraude | Console `/owner-control/installations` → « Anomalies détectées » | Voir les tentatives de contournement |
