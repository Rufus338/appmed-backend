# 📦 Installation Dépendances Sécurité

## ⚠️ Dépendance Requise: express-session

Le middleware CSRF nécessite `express-session` pour fonctionner.

### Installation

```bash
npm install express-session @types/express-session --save --legacy-peer-deps
```

**Note**: `--legacy-peer-deps` est nécessaire à cause d'un conflit de dépendances avec `@nestjs/testing@10.4.19`.

### Alternative: cookie-session

Si vous préférez utiliser `cookie-session` au lieu de `express-session`:

```bash
npm install cookie-session @types/cookie-session --save --legacy-peer-deps
```

Puis modifier `src/main.ts`:

```typescript
const cookieSession = require('cookie-session');
app.use(
  cookieSession({
    name: 'appmed.sid',
    keys: [sessionSecret],
    maxAge: 24 * 60 * 60 * 1000, // 24 heures
    secure: nodeEnv === 'production',
    httpOnly: true,
    sameSite: 'strict',
  }),
);
```

---

## ✅ Après Installation

1. **Redémarrer le serveur**
2. **Vérifier que les sessions fonctionnent**:
   ```bash
   curl -v http://localhost:3000/api/auth/profile
   # Vérifier le header Set-Cookie: appmed.sid=...
   ```

3. **Tester le CSRF**:
   ```bash
   # 1. Obtenir le token CSRF
   curl -c cookies.txt http://localhost:3000/api/auth/profile
   # Récupérer X-CSRF-Token du header
   
   # 2. Utiliser le token
   curl -b cookies.txt -H "X-CSRF-Token: <token>" -X POST http://localhost:3000/api/auth/signup ...
   ```

---

## 🔧 Configuration .env

Ajouter dans `.env`:

```env
SESSION_SECRET=your-super-secret-session-key-min-32-chars-change-in-production
```

**⚠️ IMPORTANT**: Générer un secret fort:
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

