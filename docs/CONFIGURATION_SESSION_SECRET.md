# 🔐 Configuration SESSION_SECRET

## 📋 Guide de Configuration

### ✅ Étape 1: Générer un Secret Fort

Générez un secret aléatoire de 32 bytes (64 caractères hexadécimaux) :

**Option 1: Via Node.js**
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

**Option 2: Via PowerShell**
```powershell
$bytes = New-Object byte[] 32
[System.Security.Cryptography.RandomNumberGenerator]::Fill($bytes)
[System.BitConverter]::ToString($bytes).Replace('-', '').ToLower()
```

**Option 3: Via OpenSSL (si installé)**
```bash
openssl rand -hex 32
```

**Exemple de secret généré**:
```
a1b2c3d4e5f6789012345678901234567890abcdef1234567890abcdef123456
```

---

### ✅ Étape 2: Ajouter dans le fichier .env

1. **Ouvrir ou créer le fichier `.env`** à la racine du projet :
   ```
   C:\Users\Rufus Mutombo\Downloads\Telegram Desktop\appmed-backend\.env
   ```

2. **Ajouter la ligne suivante** :
   ```env
   SESSION_SECRET=a1b2c3d4e5f6789012345678901234567890abcdef1234567890abcdef123456
   ```

   **⚠️ IMPORTANT**: Remplacez `a1b2c3d4e5f6789012345678901234567890abcdef1234567890abcdef123456` par votre propre secret généré.

---

### ✅ Étape 3: Structure du fichier .env

Votre fichier `.env` devrait ressembler à ceci :

```env
# Base de données
DATABASE_HOST=localhost
DATABASE_PORT=5432
DATABASE_USERNAME=postgres
DATABASE_PASSWORD=votre_mot_de_passe
DATABASE_NAME=appmed_db

# JWT
JWT_SECRET=votre_jwt_secret_min_32_caracteres
JWT_REFRESH_SECRET=votre_jwt_refresh_secret_min_32_caracteres
JWT_EXPIRES_IN=3600s

# Sessions pour CSRF
SESSION_SECRET=a1b2c3d4e5f6789012345678901234567890abcdef1234567890abcdef123456

# Environnement
NODE_ENV=development

# CORS
CORS_ORIGIN=http://localhost:5173,http://localhost:3000

# Port
PORT=3000
```

---

### ✅ Étape 4: Vérifier la Configuration

**Option 1: Vérifier dans le code**

Le code dans `src/main.ts` utilise déjà `SESSION_SECRET` avec un fallback :

```typescript
const sessionSecret = configService.get<string>('SESSION_SECRET') || crypto.randomBytes(32).toString('hex');
```

- ✅ Si `SESSION_SECRET` est défini dans `.env`, il sera utilisé
- ⚠️ Si `SESSION_SECRET` n'est pas défini, un secret aléatoire sera généré à chaque démarrage (non recommandé en production)

**Option 2: Tester le serveur**

1. Démarrer le serveur :
   ```bash
   npm run start:dev
   ```

2. Vérifier les logs - vous ne devriez pas voir d'erreur liée aux sessions

3. Tester une requête :
   ```bash
   curl -v http://localhost:3000/api/auth/profile
   ```

4. Vérifier le header `Set-Cookie` dans la réponse :
   ```
   Set-Cookie: appmed.sid=...; Path=/; HttpOnly; SameSite=Strict
   ```

---

### ⚠️ Sécurité

1. **Ne jamais commiter `.env` dans Git**
   - Vérifiez que `.env` est dans `.gitignore`
   - Utilisez `.env.example` pour documenter les variables nécessaires

2. **Secret différent par environnement**
   - Développement : Un secret pour le développement local
   - Production : Un secret différent et fort pour la production
   - Staging : Un secret différent pour le staging

3. **Longueur minimale**
   - Minimum 32 caractères (64 en hexadécimal)
   - Recommandé : 64 caractères (128 en hexadécimal)

4. **Rotation périodique**
   - Changez le secret tous les 6-12 mois
   - En cas de compromission, changez immédiatement

---

### 🔧 Configuration pour Production

En production, utilisez un gestionnaire de secrets :

**Option 1: Variables d'environnement du serveur**
```bash
export SESSION_SECRET=votre_secret_production
```

**Option 2: AWS Secrets Manager / HashiCorp Vault**
- Stockez le secret dans un gestionnaire de secrets
- Chargez-le au démarrage de l'application

**Option 3: Docker Secrets**
```yaml
# docker-compose.yml
services:
  app:
    secrets:
      - session_secret
secrets:
  session_secret:
    external: true
```

---

### ✅ Checklist

- [ ] Secret généré (32 bytes minimum)
- [ ] `SESSION_SECRET` ajouté dans `.env`
- [ ] `.env` dans `.gitignore`
- [ ] Serveur redémarré
- [ ] Test de requête avec cookie de session
- [ ] Secret différent pour production (si applicable)

---

### 🐛 Dépannage

**Problème**: Le serveur génère un nouveau secret à chaque démarrage

**Solution**: Vérifiez que `SESSION_SECRET` est bien défini dans `.env` et que le fichier est lu correctement.

**Problème**: Erreur "CSRF token manquant"

**Solution**: Vérifiez que les sessions fonctionnent (cookie `appmed.sid` est créé).

**Problème**: Le cookie de session n'est pas créé

**Solution**: 
1. Vérifiez que `express-session` est installé : `npm list express-session`
2. Vérifiez les logs du serveur pour les erreurs
3. Vérifiez que `SESSION_SECRET` est défini

---

## 📝 Exemple Complet

**Fichier `.env`** :
```env
# ... autres variables ...

# Sessions pour CSRF (généré le 24/11/2025)
SESSION_SECRET=7f3a9b2c4d5e6f78901234567890abcdef1234567890abcdef1234567890abcdef
```

**Code dans `main.ts`** (déjà configuré) :
```typescript
const sessionSecret = configService.get<string>('SESSION_SECRET') || crypto.randomBytes(32).toString('hex');
```

**Résultat** : Le serveur utilisera `7f3a9b2c4d5e6f78901234567890abcdef1234567890abcdef1234567890abcdef` comme secret de session.

---

**✅ Configuration terminée !**

