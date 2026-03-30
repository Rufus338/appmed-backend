# Guide Complet : Créer Redis avec Upstash

Upstash est un service Redis serverless qui offre un plan gratuit généreux (10K requêtes/jour).

## 📋 Étapes pour créer votre Redis Upstash

### Étape 1 : Créer un compte Upstash

1. **Allez sur [upstash.com](https://upstash.com)**
2. Cliquez sur **"Sign Up"** ou **"Get Started"**
3. Choisissez votre méthode d'inscription :
   - **Option A** : Avec GitHub (recommandé)
   - **Option B** : Avec Google
   - **Option C** : Avec email

### Étape 2 : Créer une base de données Redis

1. Une fois connecté, vous arrivez sur le **Dashboard**
2. Cliquez sur **"Create Database"** ou **"New Database"**
3. Remplissez le formulaire :

   **Nom de la base de données** :
   ```
   appmed-redis
   ```
   (ou le nom de votre choix)

   **Type** :
   - Sélectionnez **"Regional"** (recommandé pour la plupart des cas)
   - Ou **"Global"** si vous avez besoin de réplication multi-régions

   **Région** :
   - Choisissez la région la plus proche de vos serveurs
   - Exemple : **EU Central (Frankfurt)** pour l'Europe
   - Ou **US East** pour les États-Unis

   **TLS** :
   - ✅ Cochez **"TLS Enabled"** (recommandé pour la sécurité)

4. Cliquez sur **"Create"**

### Étape 3 : Récupérer les informations de connexion

Une fois la base créée, vous verrez la page de détails avec :

1. **Endpoint** : `votre-nom.upstash.io`
2. **Port** : `6379` (ou `6380` pour TLS)
3. **Password** : Un mot de passe généré automatiquement

**⚠️ Important** : Copiez le mot de passe immédiatement, il ne sera plus visible après !

### Étape 4 : Construire l'URL de connexion

L'URL Redis a le format suivant :

```
redis://default:PASSWORD@HOST:PORT
```

**Exemple avec TLS** :
```
redis://default:AXxxxxxxxxxxxxxxxxxxxxx@appmed-redis-xxxxx.upstash.io:6380
```

**Exemple sans TLS** :
```
redis://default:AXxxxxxxxxxxxxxxxxxxxxx@appmed-redis-xxxxx.upstash.io:6379
```

### Étape 5 : Configurer dans votre application

#### Option A : Utiliser REDIS_URL (Recommandé)

Ouvrez votre fichier `.env` et ajoutez :

```env
REDIS_URL=redis://default:VOTRE_PASSWORD@VOTRE_HOST.upstash.io:6380
```

**Exemple réel** :
```env
REDIS_URL=redis://default:AXxxxxxxxxxxxxxxxxxxxxx@appmed-redis-12345.upstash.io:6380
```

#### Option B : Utiliser les variables individuelles

Si vous préférez utiliser les variables séparées :

```env
REDIS_HOST=appmed-redis-12345.upstash.io
REDIS_PORT=6380
REDIS_PASSWORD=AXxxxxxxxxxxxxxxxxxxxxx
REDIS_DB=0
```

### Étape 6 : Tester la connexion

Démarrez votre application :

```bash
npm run start:dev
```

Vous devriez voir dans les logs :
```
✅ Redis connecté avec succès
🚀 Redis prêt à recevoir des commandes
```

## 🔧 Configuration TLS/SSL

Si vous utilisez TLS (port 6380), Upstash utilise des certificats SSL automatiques. Votre application NestJS devrait se connecter automatiquement.

Si vous avez des problèmes de connexion TLS, vérifiez que votre code utilise bien le port 6380 et non 6379.

## 📊 Vérifier votre Redis dans Upstash

1. Allez sur votre Dashboard Upstash
2. Cliquez sur votre base de données
3. Vous pouvez voir :
   - **Statistiques** : Requêtes par jour, mémoire utilisée
   - **Console** : Exécuter des commandes Redis directement
   - **Monitoring** : Graphiques de performance

## 💰 Plan Gratuit Upstash

Le plan gratuit inclut :
- ✅ **10,000 requêtes/jour**
- ✅ **256 MB de stockage**
- ✅ **TLS/SSL inclus**
- ✅ **Pas de limite de temps**

C'est largement suffisant pour le développement et les petites applications !

## 🐛 Résolution de problèmes

### Erreur : "Connection refused"

**Solution** :
- Vérifiez que vous utilisez le bon port (6379 ou 6380)
- Vérifiez que votre IP n'est pas bloquée
- Vérifiez que TLS est activé si vous utilisez le port 6380

### Erreur : "Authentication failed"

**Solution** :
- Vérifiez que le mot de passe est correct
- Le mot de passe commence généralement par `AX` ou `AY`
- Assurez-vous qu'il n'y a pas d'espaces dans l'URL

### Erreur : "TLS required"

**Solution** :
- Utilisez le port **6380** au lieu de 6379
- Ou activez TLS dans votre configuration Redis

## 📝 Exemple de configuration complète

Voici un exemple complet de fichier `.env` avec Upstash :

```env
# Base de données Neon (PostgreSQL)
DATABASE_URL=postgresql://neondb_owner:npg_qgLzWJxsD25P@ep-bold-butterfly-ag4124bz-pooler.c-2.eu-central-1.aws.neon.tech/neondb?sslmode=require&channel_binding=require

# Redis Upstash
REDIS_URL=redis://default:AXxxxxxxxxxxxxxxxxxxxxx@appmed-redis-12345.upstash.io:6380

# Ou avec variables individuelles
# REDIS_HOST=appmed-redis-12345.upstash.io
# REDIS_PORT=6380
# REDIS_PASSWORD=AXxxxxxxxxxxxxxxxxxxxxx
# REDIS_DB=0
```

## 🚀 Prochaines étapes

Une fois Redis configuré :

1. ✅ Votre application utilisera Redis pour le cache
2. ✅ Les requêtes fréquentes seront mises en cache automatiquement
3. ✅ Les performances de votre application seront améliorées
4. ✅ Vous pouvez surveiller l'utilisation dans le dashboard Upstash

## 📚 Ressources

- Documentation Upstash : [docs.upstash.com](https://docs.upstash.com)
- Support Upstash : [upstash.com/support](https://upstash.com/support)
- Guide Redis : [redis.io/docs](https://redis.io/docs)

