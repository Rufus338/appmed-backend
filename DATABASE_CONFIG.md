# Configuration de la Base de Données

## 🔧 PostgreSQL Local (Recommandé pour le développement)

L'application utilise maintenant **en priorité** votre base PostgreSQL locale.

### Variables d'environnement à définir dans `.env` ou `.env.local`

```env
# Base de données locale PostgreSQL
DATABASE_HOST=localhost
DATABASE_PORT=5432
DATABASE_USERNAME=postgres
DATABASE_PASSWORD=***REMOVED***
DATABASE_NAME=appmed_db

# Pas de SSL pour la connexion locale
# DATABASE_SSL=false (par défaut)
```

### Ordre de priorité

1. **Variables locales** (`DATABASE_HOST`, `DATABASE_USERNAME`, etc.) - **PRIORITÉ**
2. **DATABASE_URL** (format Neon) - Fallback si aucune variable locale

### Désactiver temporairement Neon

Pour utiliser uniquement votre base locale :
- ✅ Assurez-vous que les variables `DATABASE_*` sont définies
- ✅ Commentez ou supprimez `DATABASE_URL` dans votre `.env`

```env
# DATABASE_URL=postgresql://user:password@host/database?sslmode=require
```

## ☁️ Neon (Production)

Pour utiliser Neon en production :

```env
# Supprimez ou commentez les variables locales
# DATABASE_HOST=...
# DATABASE_USERNAME=...

# Utilisez DATABASE_URL
DATABASE_URL=postgresql://user:password@host.neon.tech/database?sslmode=require
```

## 🚀 Commandes utiles

```bash
# Lancer les migrations
npm run migration:run

# Créer une nouvelle migration
npm run migration:generate -- src/migrations/NomDeLaMigration

# Vérifier la connexion
npm run start:dev
```

## 📝 Logs de connexion

Au démarrage, vous verrez :
- `🔧 Utilisation de la base PostgreSQL locale` - Base locale active
- `☁️ Utilisation de DATABASE_URL (Neon)` - Neon actif

## ⚠️ Important

- Les fichiers `.env` et `.env.local` sont ignorés par Git (sécurité)
- Ne committez JAMAIS vos mots de passe
- En production, utilisez des variables d'environnement sécurisées

