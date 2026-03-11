# 🎯 GUIDE FINAL - TEST REFRESH TOKEN 30 SECONDES

## ✅ CE QUI A ÉTÉ FAIT

### 1. Backend - JWT forcé à 30 secondes
- ✅ **Fichier**: `src/auth/auth.module.ts` (ligne 31)
- ✅ **Changement**: `expiresIn: '30s'` (au lieu de lire depuis `.env`)
- ✅ **Statut**: **PERMANENT DANS LE CODE**

### 2. Frontend - Refresh automatique
- ✅ **Fichier**: `appmed-frontend/src/hooks/useApi.ts`
- ✅ **Fonction**: Détecte 401, appelle `/auth/refresh`, retente avec nouveau token
- ✅ **Statut**: **DÉJÀ IMPLÉMENTÉ**

### 3. Configuration `.env`
- ✅ **Base de données**: PostgreSQL configurée
- ✅ **Port**: 5432
- ✅ **Database**: appmed_db
- ✅ **Password**: RufusM

---

## 🚧 CE QUI MANQUE

### PostgreSQL n'est pas démarré

Le backend ne peut pas démarrer car PostgreSQL n'est pas accessible sur `localhost:5432`.

---

## 🔧 SOLUTIONS

### Option 1: Docker PostgreSQL (Recommandé - 30 secondes)

```powershell
# Installer Docker Desktop si pas fait (https://www.docker.com/products/docker-desktop/)

# Démarrer PostgreSQL
docker run --name appmed-postgres `
  -e POSTGRES_PASSWORD=RufusM `
  -e POSTGRES_DB=appmed_db `
  -p 5432:5432 `
  -d postgres

# Attendre 5 secondes
Start-Sleep -Seconds 5

# Vérifier
docker ps
```

**Puis redémarrez le backend**: `Ctrl+C` → `npm run start:dev`

---

### Option 2: Installation PostgreSQL Windows

1. Télécharger: https://www.postgresql.org/download/windows/
2. Installer PostgreSQL 16
3. Password: `RufusM`
4. Port: `5432`
5. Créer une base: `appmed_db`

**Puis redémarrez le backend**: `Ctrl+C` → `npm run start:dev`

---

### Option 3: MySQL au lieu de PostgreSQL

Si vous avez déjà MySQL:

```powershell
# Modifier .env
DATABASE_PORT=3306
DATABASE_USERNAME=root
DATABASE_PASSWORD=***REMOVED***
DATABASE_NAME=appmed
```

**ET modifier** `src/app.module.ts` ligne 226:
```typescript
type: 'mysql' as const,  // au lieu de 'postgres'
```

---

## 🧪 VÉRIFICATION RAPIDE

Une fois PostgreSQL/MySQL démarré:

```powershell
# Test rapide
$body = Get-Content test-login.json -Raw
$r = Invoke-RestMethod -Uri "http://localhost:3000/api/auth/unified-login" -Method Post -ContentType "application/json" -Body $body
Write-Host "Token expire dans : $($r.data.expires_in) secondes"
```

**Résultat attendu**: `Token expire dans : 30 secondes`

---

## 🎯 TEST FRONTEND COMPLET

### 1. Pré-requis
- ✅ Backend démarré avec PostgreSQL/MySQL
- ✅ Token expire dans 30s (vérifier ci-dessus)

### 2. Démarrer le Frontend

```bash
cd ../appmed-frontend
npm start
```

### 3. Se Connecter

- URL: http://localhost:5173
- Email: `admin.local2@hopital-central.com`
- Password: `AdminLocalPass2024!`

### 4. Préparer le Test

1. **Ouvrir console navigateur** : F12
2. **Rester sur le Dashboard** (ne pas naviguer)
3. **Noter l'heure** : Par exemple 16:30:00

### 5. Attendre l'Expiration

⏳ **35 secondes** sans rien toucher

- Le token expire à 30s
- On attend 35s pour être sûr

### 6. Déclencher le Refresh

Cliquer sur **"Examens"** ou **"Patients"** dans le menu

### 7. Observer les Logs

**Console navigateur (F12) - Logs attendus:**

```
🔄 Token expiré, tentative de refresh...
✅ Token rafraîchi avec succès (Store + localStorage)
♻️ Nouvelle tentative avec le token rafraîchi...
```

**ET la page se charge normalement SANS déconnexion !**

---

## ✅ CRITÈRES DE SUCCÈS

| Critère | Attendu | ✓ |
|---------|---------|---|
| Backend démarre | ✅ Pas d'erreur DB | ☐ |
| Login fonctionne | ✅ Token expire dans 30s | ☐ |
| Frontend charge | ✅ Page d'accueil visible | ☐ |
| Attente 35s | ⏳ Pas de déconnexion automatique | ☐ |
| Clic après 35s | 📊 3 logs de refresh visibles | ☐ |
| Page se charge | ✅ Données affichées | ☐ |
| Pas de logout | ✅ Utilisateur reste connecté | ☐ |

---

## 🎉 SI TOUT FONCTIONNE

Vous verrez:

1. **Backend**: Token expire dans 30s ✅
2. **Frontend**: Connexion réussie ✅
3. **Attente**: 35 secondes sans déconnexion ✅
4. **Clic**: Page protégée cliquée ✅
5. **Console**: 3 logs de refresh ✅
6. **Résultat**: Page chargée sans déconnexion ✅

**= LE REFRESH AUTOMATIQUE FONCTIONNE ! 🎉**

---

## 🔙 RETOUR À LA NORMALE

### Annuler le test 30 secondes

**1. Backend** - `src/auth/auth.module.ts` ligne 31:

```typescript
// Remettre:
expiresIn: cs.get<string>('JWT_EXPIRATION') || '3600s'
// Au lieu de:
expiresIn: '30s'
```

**2. `.env`**:

```
JWT_EXPIRATION=3600s
```

**3. Redémarrer le backend**

---

## 📊 RÉSUMÉ DES FICHIERS MODIFIÉS

### Backend
- ✅ `src/auth/auth.module.ts` (ligne 31) - JWT forcé à 30s
- ✅ `.env` - PostgreSQL configuré

### Frontend
- ✅ `src/hooks/useApi.ts` - Refresh automatique (DÉJÀ FAIT)
- ✅ `src/hooks/useAuth.ts` - Actions Redux (DÉJÀ FAIT)
- ✅ `src/store/authSlice.ts` - Store Redux (DÉJÀ FAIT)

---

## 💡 DÉPANNAGE

### Problème: Backend ne démarre pas

**Erreur**: `ECONNREFUSED ::1:5432` ou `::1:3306`

**Cause**: PostgreSQL/MySQL pas démarré

**Solution**: Démarrer PostgreSQL (voir Option 1 ou 2)

---

### Problème: Token expire toujours dans 3600s

**Cause**: Le code dans `auth.module.ts` n'est pas pris en compte

**Vérification**:
```powershell
# Vérifier le fichier
Select-String -Path "src/auth/auth.module.ts" -Pattern "expiresIn"
```

**Attendu**: `expiresIn: '30s'` ligne 31

---

### Problème: Pas de logs dans la console frontend

**Cause 1**: Token pas encore expiré

**Solution**: Attendre au moins 35 secondes

**Cause 2**: Requête n'utilise pas `useApi`

**Solution**: Vérifier que les composants utilisent bien le hook `useApi`

---

### Problème: Déconnexion après 35 secondes

**Cause**: Le refresh ne fonctionne pas

**Vérification backend**:
```powershell
# Tester l'endpoint refresh manuellement
$refreshToken = "VOTRE_REFRESH_TOKEN"
$body = @{ refresh_token = $refreshToken } | ConvertTo-Json
Invoke-RestMethod -Uri "http://localhost:3000/api/auth/refresh" -Method Post -ContentType "application/json" -Body $body
```

---

## 📞 COMMANDES UTILES

```powershell
# Backend - Vérifier que PostgreSQL tourne
docker ps | Select-String postgres

# Backend - Voir logs PostgreSQL
docker logs appmed-postgres

# Backend - Redémarrer PostgreSQL
docker restart appmed-postgres

# Backend - Arrêter PostgreSQL
docker stop appmed-postgres

# Backend - Supprimer PostgreSQL
docker rm -f appmed-postgres

# Test rapide token 30s
$body = Get-Content test-login.json -Raw; $r = Invoke-RestMethod -Uri "http://localhost:3000/api/auth/unified-login" -Method Post -ContentType "application/json" -Body $body; Write-Host "Expire dans: $($r.data.expires_in)s"
```

---

**Date**: 2025-11-06  
**Status**: ⏳ EN ATTENTE - Démarrage PostgreSQL requis  
**Prochaine étape**: Démarrer PostgreSQL puis tester



