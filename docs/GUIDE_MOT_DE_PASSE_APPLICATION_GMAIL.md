# 🔐 GUIDE PAS À PAS : Créer un Mot de Passe d'Application Gmail

**Vous êtes sur la page "Sécurité et connexion" de Google Account. Voici comment créer un mot de passe d'application.**

---

## 📍 ÉTAPE 1 : Trouver la section "Validation en deux étapes"

Depuis la page où vous êtes actuellement :

1. **Scrollez vers le bas** dans la page "Sécurité et connexion"
2. Cherchez la section **"Validation en deux étapes"** (Two-step verification)
3. Vous devriez voir quelque chose comme :
   ```
   Validation en deux étapes
   Activée
   [Gérer]  [Modifier]
   ```
4. Cliquez sur **"Gérer"** ou **"Modifier"**

---

## 📍 ÉTAPE 2 : Accéder aux Mots de passe des applications

Une fois dans la section "Validation en deux étapes" :

1. **En bas de la page**, cherchez la section **"Mots de passe des applications"** 
   (ou "App passwords" en anglais)
   
2. Elle peut être dans :
   - Un onglet séparé en haut de la page
   - Une section en bas de la page "Validation en deux étapes"
   - Un lien vers "Mots de passe des applications"

3. Cliquez sur **"Mots de passe des applications"**

**Alternative directe** :
- URL directe : https://myaccount.google.com/apppasswords
- (Si vous n'êtes pas connecté, Google vous demandera de vous connecter)

---

## 📍 ÉTAPE 3 : Créer le mot de passe d'application

Une fois sur la page "Mots de passe des applications" :

1. **Sélectionnez l'application** :
   - Dans le menu déroulant, choisissez : **"Autre (nom personnalisé)"**
   - Ou : **"Autre"** / **"Other (Custom name)"**

2. **Entrez un nom** :
   - Exemples : `AppMed Backend` ou `AppMed Email` ou `AppMed SMTP`
   - Ce nom vous aidera à identifier ce mot de passe plus tard

3. Cliquez sur **"Générer"** (ou "Generate")

---

## 📍 ÉTAPE 4 : Copier le mot de passe

Après avoir cliqué sur "Générer", Google affichera :

```
Le mot de passe d'application a été créé.
Copiez-le dès maintenant, car vous ne pourrez plus le voir par la suite.

xxxx xxxx xxxx xxxx

[OK]
```

⚠️ **IMPORTANT** :
1. **COPIEZ IMMÉDIATEMENT** le mot de passe (16 caractères)
2. Le mot de passe est au format : `xxxx xxxx xxxx xxxx` (avec espaces)
3. **Vous ne pourrez plus le voir après !**
4. Cliquez sur **"OK"** une fois copié

**Exemple de mot de passe d'application** :
```
abcd efgh ijkl mnop
```
(16 caractères, séparés en groupes de 4)

---

## 📍 ÉTAPE 5 : Configurer dans votre fichier .env

Maintenant, ajoutez ce mot de passe dans votre fichier `.env` :

1. **Ouvrez le fichier** `.env` dans le dossier `appmed-backend`

2. **Ajoutez ou modifiez** ces lignes :

```env
# Configuration SMTP Gmail
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=votre-email@gmail.com          # ⬅️ Votre email Gmail complet
SMTP_PASS=abcd efgh ijkl mnop            # ⬅️ Le mot de passe d'application (avec espaces)
APP_URL=http://localhost:3000
```

**Important** :
- ✅ Utilisez le **mot de passe d'application** (pas votre mot de passe Gmail normal)
- ✅ Gardez les **espaces** dans le mot de passe : `abcd efgh ijkl mnop`
- ✅ Ou **sans espaces** : `abcdefghijklmnop` (les deux fonctionnent)

---

## ✅ VÉRIFICATION

Pour vérifier que tout fonctionne :

1. **Sauvegardez** le fichier `.env`
2. **Redémarrez** votre serveur AppMed :
   ```bash
   npm run start:dev
   ```
3. Si la configuration est correcte, le serveur démarre sans erreur
4. Si vous voyez une erreur "Missing SMTP configuration", vérifiez :
   - ✅ Toutes les variables sont dans `.env`
   - ✅ Pas de guillemets autour des valeurs
   - ✅ Aucun espace avant/après les `=`

---

## 🔍 RÉSOLUTION DE PROBLÈMES

### Erreur : "Invalid login" ou "Authentication failed"

**Cause** : Vous utilisez probablement votre mot de passe Gmail normal.

**Solution** :
1. Vérifiez que vous utilisez bien un **mot de passe d'application**
2. Recréez-en un si nécessaire
3. Copiez-le exactement (avec ou sans espaces)

---

### Erreur : "Cannot find app passwords"

**Cause** : La validation en deux étapes n'est peut-être pas activée.

**Solution** :
1. Retournez à la page "Sécurité et connexion"
2. Activez la **"Validation en deux étapes"** si pas déjà fait
3. Attendez quelques minutes
4. Réessayez de créer un mot de passe d'application

---

### Le mot de passe ne fonctionne pas

**Vérifications** :
1. ✅ Copié correctement (pas de caractères manquants)
2. ✅ Pas d'espaces supplémentaires au début/fin
3. ✅ Utilisé le mot de passe d'application (pas le mot de passe Gmail)
4. ✅ Email correct dans `SMTP_USER`

**Solution** :
- Supprimez l'ancien mot de passe d'application
- Créez-en un nouveau
- Mettez à jour le `.env`

---

## 📝 RÉSUMÉ RAPIDE

1. **Page actuelle** : Sécurité et connexion ✅
2. **Aller dans** : Validation en deux étapes → Mots de passe des applications
3. **Créer** : Autre (nom personnalisé) → `AppMed Backend` → Générer
4. **Copier** : Le mot de passe (16 caractères)
5. **Configurer** : Dans `.env` avec `SMTP_PASS=xxxx xxxx xxxx xxxx`

---

## 🔗 LIENS DIRECTS

- **Mots de passe des applications** : https://myaccount.google.com/apppasswords
- **Validation en deux étapes** : https://myaccount.google.com/security
- **Sécurité et connexion** : https://myaccount.google.com/security

---

**Astuce** : Si vous avez du mal à trouver "Mots de passe des applications", utilisez directement l'URL : https://myaccount.google.com/apppasswords

**Dernière mise à jour** : 2024-12-27

