# 📧 Configuration de la Vérification d'Email

## ✅ Modifications Effectuées

### Frontend
1. ✅ **Nouvelle page** : `EmailVerificationPage.tsx` créée
2. ✅ **Route ajoutée** : `/verify-email?token=xxx`
3. ✅ **API endpoint** : `useVerifyEmailMutation` ajouté

### Backend
1. ✅ **Liens mis à jour** pour pointer vers le frontend :
   - Email de vérification : `http://localhost:5173/verify-email?token=xxx`
   - Reset password USER : `http://localhost:5173/reset-password/:token`
   - Reset password STAFF : `http://localhost:5173/reset-password/:token`

## 🔧 Configuration Requise

### Fichier `.env` du Backend

Ajoutez cette ligne à votre fichier `.env` :

```bash
# URL du frontend pour les liens dans les emails
FRONTEND_URL=http://localhost:5173
```

**Note** : Le port peut varier (5173, 5174, 5175...). Utilisez le port affiché au démarrage de Vite.

## 📝 Exemple d'utilisation

### 1. Inscription d'un nouvel utilisateur

Quand un utilisateur s'inscrit via `/signup`, il reçoit un email avec un lien comme :

```
http://localhost:5173/verify-email?token=18ea8f9d577cc080a08db20391d38f3602d9ad52804871da73be51a04c6dc18e
```

### 2. Clic sur le lien

L'utilisateur clique sur le lien, ce qui ouvre la page `EmailVerificationPage` qui :
- Affiche un loader
- Appelle automatiquement l'API backend `POST /auth/verify` avec le token
- Affiche le résultat (succès ou erreur)
- Redirige vers la page de connexion

### 3. Connexion

L'utilisateur peut maintenant se connecter avec son compte vérifié.

## 🧪 Test de la Vérification

### Option 1 : Avec l'ancien lien reçu

Si vous avez déjà reçu un lien de vérification, changez simplement l'URL :

**Ancien lien (backend direct)** :
```
http://localhost:3000/auth/verify?token=18ea8f9d577cc080a08db20391d38f3602d9ad52804871da73be51a04c6dc18e
```

**Nouveau lien (frontend)** :
```
http://localhost:5175/verify-email?token=18ea8f9d577cc080a08db20391d38f3602d9ad52804871da73be51a04c6dc18e
```

### Option 2 : Nouvelle inscription

1. Créez un nouveau compte via `/signup`
2. Vérifiez votre email
3. Cliquez sur le lien de vérification reçu
4. Vous serez redirigé vers la page de vérification

## 🎨 Aperçu de la Page de Vérification

La page affiche :
- **En cours** : Un spinner avec "Vérification en cours..."
- **Succès** : Une icône verte ✅ avec un message de succès et un bouton "Se connecter"
- **Erreur** : Une icône rouge ❌ avec un message d'erreur et un bouton "Retour à la connexion"

## 🚀 Prochaines Étapes

1. ✅ Ajoutez `FRONTEND_URL=http://localhost:5173` dans `.env`
2. ✅ Redémarrez le backend : `npm run start:dev`
3. ✅ Le frontend tourne déjà sur `http://localhost:5175/`
4. ✅ Testez avec le lien que vous avez reçu (changez juste l'URL)

## 🔍 Débogage

Si la vérification ne fonctionne pas :
1. Vérifiez que `FRONTEND_URL` est défini dans `.env`
2. Vérifiez que le backend est redémarré
3. Vérifiez que le frontend tourne sur le bon port
4. Consultez la console du navigateur pour les erreurs
5. Consultez les logs du backend

## 📚 Fichiers Modifiés

### Frontend
- `src/features/auth/EmailVerificationPage.tsx` ✨ (nouveau)
- `src/features/auth/authApi.ts` (ajout de `verifyEmail` endpoint)
- `src/App.tsx` (ajout de la route `/verify-email`)

### Backend
- `src/email/email.service.ts` (lignes 177, 298, 410)

