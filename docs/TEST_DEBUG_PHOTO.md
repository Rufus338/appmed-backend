# 🔍 TEST & DEBUG - Photo de Profil Staff

## Problème Rapporté
- Le bouton de profil retourne un tableau vide [[memory:7399473]]
- La photo de profil n'apparaît toujours pas

## ✅ Corrections Appliquées

### 1. Route Frontend `/profile` - ✅ CORRIGÉ
**Fichier**: `appmed-frontend/src/App.tsx`
- Ajout de la route: `<Route path="/profile" element={<ProfilePage />} />`

### 2. Header - Fetch Profil Complet - ✅ CORRIGÉ
**Fichier**: `appmed-frontend/src/components/layout/Header.tsx`
- Utilisation de `useGetMyProfileQuery` pour récupérer le profil complet
- Construction correcte de l'URL de la photo avec `VITE_API_URL`
- Logs de debug ajoutés pour diagnostiquer le problème

---

## 📋 Étapes de Test

### ÉTAPE 1: Vérifier que le Backend Retourne les Bonnes Données

#### A. Tester l'endpoint `/staff/me` avec cURL

```bash
# Remplace TOKEN_JWT par ton token actuel
curl -X GET http://localhost:3000/staff/me \
  -H "Authorization: Bearer TOKEN_JWT" \
  -H "Content-Type: application/json"
```

**Résultat Attendu:**
```json
{
  "message": "Staff profile retrieved successfully",
  "data": {
    "id": 12,
    "nom": "Masanka",
    "prenom": "Tryphe",
    "email": "tryphemasank@gmail.com",
    "role": "ADMIN_LOCAL",
    "telephone": "+000 000 000 000",
    "positionTitle": "Non défini",
    "matricule": "MAT-12",
    "photoUrl": "/uploads/staff-photos/staff-1762867890123-456789.jpg",  // ← LA PHOTO DOIT ÊTRE LÀ
    "speciality": null,
    "numeroOrdre": null,
    "createdAt": "2025-01-11T10:00:00.000Z",
    "updatedAt": "2025-01-11T10:30:00.000Z"
  }
}
```

#### B. Vérifier que la Photo est Servie par le Backend

```bash
# Remplace par le photoUrl retourné ci-dessus
curl -I http://localhost:3000/uploads/staff-photos/staff-1762867890123-456789.jpg
```

**Résultat Attendu:**
```
HTTP/1.1 200 OK
Content-Type: image/jpeg
Content-Length: 45678
```

Si tu reçois `404 Not Found`, cela signifie que:
- Le fichier n'existe pas dans le dossier `appmed-backend/uploads/staff-photos/`
- Le middleware Express ne sert pas correctement les fichiers statiques

---

### ÉTAPE 2: Vérifier le Frontend

#### A. Ouvrir la Console du Navigateur (F12)

1. **Connecte-toi** à l'application frontend
2. **Ouvre la console** (F12 → Onglet Console)
3. **Regarde les logs** de debug que j'ai ajoutés:

```
🎯 Header Debug: {
  profileData: { message: "...", data: { ... } },
  photoUrl: "/uploads/staff-photos/staff-1762867890123-456789.jpg",
  constructedUrl: "http://localhost:3000/uploads/staff-photos/staff-1762867890123-456789.jpg",
  viteApiUrl: "http://localhost:3000",
  displayName: "Tryphe Masanka",
  displayRole: "Administrateur Local"
}
```

#### B. Vérifier les Variables d'Environnement

**Fichier**: `appmed-frontend/.env`

```env
VITE_API_URL=http://localhost:3000
```

⚠️ **IMPORTANT**: Si tu modifies `.env`, tu dois **REDÉMARRER** le serveur Vite:
```bash
# Arrête le serveur (Ctrl+C)
# Puis relance-le
npm run dev
```

#### C. Vérifier la Requête API dans l'Onglet Network

1. Ouvre l'onglet **Network** (Réseau) dans les DevTools (F12)
2. **Filtre** par `me` dans la barre de recherche
3. **Clique** sur la requête `GET /staff/me`
4. **Vérifie la réponse**:

```json
{
  "message": "Staff profile retrieved successfully",
  "data": {
    ...
    "photoUrl": "/uploads/staff-photos/staff-1762867890123-456789.jpg"
  }
}
```

5. **Vérifie l'URL de la photo** dans un nouvel onglet:
   - Copie l'URL complète: `http://localhost:3000/uploads/staff-photos/staff-1762867890123-456789.jpg`
   - Colle-la dans un nouvel onglet du navigateur
   - La photo devrait s'afficher

---

## 🐛 Diagnostics Possibles

### Problème 1: `profileData` est `undefined` dans les logs

**Cause**: La requête API échoue ou n'est pas déclenchée.

**Solution**:
1. Vérifie que le token JWT est valide dans Redux:
   ```javascript
   // Console du navigateur
   localStorage.getItem('token')
   ```
2. Vérifie que `userType === 'staff'` dans Redux:
   ```javascript
   // Console du navigateur
   JSON.parse(localStorage.getItem('user')).user_type
   ```

---

### Problème 2: `photoUrl` est `null` ou `undefined`

**Cause**: Le staff n'a pas encore de photo uploadée.

**Solution**:
1. Va sur la page **Profil** (`/profile`)
2. **Upload** une photo de profil
3. **Vérifie** que le backend retourne la nouvelle `photoUrl` après l'upload

---

### Problème 3: `constructedUrl` est incorrecte

**Cause**: `VITE_API_URL` n'est pas défini ou est incorrect.

**Solution**:
1. Crée/Modifie `appmed-frontend/.env`:
   ```env
   VITE_API_URL=http://localhost:3000
   ```
2. **Redémarre** le serveur Vite:
   ```bash
   npm run dev
   ```

---

### Problème 4: L'image ne charge pas (404)

**Cause**: Le fichier n'existe pas ou le middleware Express ne le sert pas.

**Solution Backend**:
1. Vérifie que `appmed-backend/src/main.ts` contient:
   ```typescript
   app.use('/uploads', express.static(path.join(__dirname, '..', 'uploads')));
   ```
2. **Redémarre** le backend:
   ```bash
   npm run start:dev
   ```
3. Vérifie que le dossier et le fichier existent:
   ```bash
   ls -la appmed-backend/uploads/staff-photos/
   ```

---

## 📝 Checklist de Test Complète

- [ ] **Backend**: `/staff/me` retourne `photoUrl` non null
- [ ] **Backend**: L'image est accessible via `http://localhost:3000/uploads/staff-photos/...`
- [ ] **Frontend**: `.env` contient `VITE_API_URL=http://localhost:3000`
- [ ] **Frontend**: Serveur Vite redémarré après modification de `.env`
- [ ] **Frontend**: Console affiche les logs de debug avec `photoUrl` correcte
- [ ] **Frontend**: `constructedUrl` est complète et correcte
- [ ] **Frontend**: L'Avatar dans le Header affiche la photo
- [ ] **Frontend**: La page `/profile` est accessible (pas d'erreur 404)

---

## 🚀 Commandes Rapides

### Backend
```bash
cd appmed-backend

# Redémarrer le backend
npm run start:dev

# Vérifier les fichiers uploadés
ls -la uploads/staff-photos/

# Tester l'endpoint /staff/me
curl -X GET http://localhost:3000/staff/me \
  -H "Authorization: Bearer VOTRE_TOKEN_ICI"
```

### Frontend
```bash
cd appmed-frontend

# Créer/Modifier .env
echo "VITE_API_URL=http://localhost:3000" > .env

# Redémarrer le frontend
npm run dev
```

---

## 📞 Retour Attendu

Après avoir effectué ces tests, merci de me fournir:

1. **Le résultat de la requête** `GET /staff/me` (copie-colle le JSON)
2. **Les logs de la console** (copie-colle les logs de debug `🎯 Header Debug`)
3. **L'URL de la photo** que tu vois dans les logs
4. **Le contenu de ton fichier** `appmed-frontend/.env`
5. **Une capture d'écran** de la console (F12) montrant les erreurs éventuelles

Cela me permettra de diagnostiquer précisément où se situe le problème! 🔍

