# 🚀 GUIDE RAPIDE - TESTS AUTH & EMAIL AVEC POSTMAN

**Durée estimée:** 10 minutes  
**Niveau:** Débutant

---

## 📋 ÉTAPE 1 : DÉMARRAGE

### **1.1 Démarrer le serveur**

```bash
cd "C:\Users\Rufus Mutombo\Downloads\Telegram Desktop\appmed-backend"
npm run start:dev
```

✅ **Vérifier:** Le serveur doit afficher `🚀 Serveur démarré sur http://localhost:3000`

### **1.2 Vérifier la configuration**

Ouvrez `.env` et vérifiez que ces lignes sont présentes:

```env
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=votre-email@gmail.com
SMTP_PASS=votre-mot-de-passe-application
APP_URL=http://localhost:3000
REQUIRE_EMAIL_VERIFICATION=true
```

---

## 📥 ÉTAPE 2 : IMPORTER LA COLLECTION POSTMAN

### **2.1 Ouvrir Postman**

1. Lancez Postman
2. Cliquez sur **Import** (en haut à gauche)
3. Sélectionnez le fichier : `AppMed-Auth-Email.postman_collection.json`
4. Cliquez sur **Import**

✅ **Résultat:** Vous devriez voir la collection "AppMed - Auth & Email" avec 7 dossiers

### **2.2 Configurer les variables**

Dans Postman:
1. Cliquez sur la collection "AppMed - Auth & Email"
2. Onglet **Variables**
3. Vérifiez que `BASE_URL = http://localhost:3000`
4. Modifiez `USER_EMAIL` si nécessaire

---

## 🧪 ÉTAPE 3 : TESTS RAPIDES (5 MIN)

### **Test 1 : Inscription** ⏱️ 30 secondes

1. Ouvrir **1. Inscription** → **POST Signup**
2. Cliquer sur **Send**
3. ✅ **Vérifier:** Status 201, compte créé
4. ✅ **Vérifier:** Email de vérification reçu dans votre boîte mail

---

### **Test 2 : Vérification Email** ⏱️ 1 minute

1. Ouvrir votre boîte mail
2. Trouver l'email "Vérifiez votre compte AppMed"
3. Copier le token depuis l'URL (ex: `?token=abc123...`)
4. Dans Postman, ouvrir **2. Vérification Email** → **POST Confirm Email**
5. Remplacer `{{EMAIL_TOKEN}}` par le token copié
6. Cliquer sur **Send**
7. ✅ **Vérifier:** Status 200, email confirmé
8. ✅ **Vérifier:** Email de bienvenue reçu

---

### **Test 3 : Connexion** ⏱️ 30 secondes

1. Ouvrir **3. Connexion** → **POST Login**
2. Cliquer sur **Send**
3. ✅ **Vérifier:** Status 200, tokens reçus
4. ✅ **Vérifier:** Les variables `ACCESS_TOKEN` et `REFRESH_TOKEN` sont automatiquement remplies

---

### **Test 4 : Accès Profil** ⏱️ 15 secondes

1. Ouvrir **3. Connexion** → **GET Profile**
2. Cliquer sur **Send**
3. ✅ **Vérifier:** Status 200, profil retourné avec `sub`, `role`, `jti`

---

### **Test 5 : Changement Mot de Passe** ⏱️ 1 minute

1. Ouvrir **4. Mot de Passe** → **POST Change Password**
2. Cliquer sur **Send**
3. ✅ **Vérifier:** Status 200, mot de passe changé
4. Tester connexion avec nouveau mot de passe:
   - Ouvrir **POST Login**
   - Modifier le body: `"password": "NewSecure456@"`
   - Cliquer sur **Send**
   - ✅ **Vérifier:** Connexion réussie

---

### **Test 6 : Réinitialisation Mot de Passe** ⏱️ 2 minutes

1. Ouvrir **4. Mot de Passe** → **POST Forgot Password**
2. Cliquer sur **Send**
3. ✅ **Vérifier:** Status 200
4. Ouvrir votre boîte mail
5. Trouver l'email "Réinitialisation de votre mot de passe"
6. Copier le token depuis l'URL
7. Ouvrir **POST Reset Password**
8. Remplacer `{{RESET_TOKEN}}` par le token copié
9. Cliquer sur **Send**
10. ✅ **Vérifier:** Status 200, mot de passe réinitialisé

---

### **Test 7 : Rate Limiting** ⏱️ 1 minute

1. Ouvrir **6. Tests Sécurité** → **Rate Limiting - Email (Tentative 1)**
2. Cliquer sur **Send** 4 fois rapidement
3. ✅ **Vérifier:** 
   - Tentatives 1-3 : Status 200
   - Tentative 4 : Status 429 "Too Many Requests"

---

## ✅ CHECKLIST RAPIDE

Après avoir effectué tous les tests, vérifiez:

- [ ] ✅ Signup fonctionne
- [ ] ✅ Email de vérification reçu avec design professionnel
- [ ] ✅ Vérification email fonctionne
- [ ] ✅ Email de bienvenue reçu
- [ ] ✅ Login fonctionne
- [ ] ✅ Profile accessible
- [ ] ✅ Change password fonctionne
- [ ] ✅ Forgot password fonctionne
- [ ] ✅ Email de réinitialisation reçu avec design professionnel
- [ ] ✅ Reset password fonctionne
- [ ] ✅ Rate limiting fonctionne (HTTP 429 après limite)

---

## 🎯 FLOW COMPLET AUTOMATISÉ

Pour tester tout le flow d'un coup, utilisez le dossier **7. Flow Complet**:

1. Exécuter **1. Signup**
2. Copier token email → Exécuter **2. Confirm Email**
3. Exécuter **3. Login** (tokens sauvegardés automatiquement)
4. Exécuter **4. Change Password**
5. Exécuter **5. Forgot Password**
6. Copier token email → Exécuter **6. Reset Password**
7. Exécuter **7. Login avec Nouveau Password**

---

## 🐛 PROBLÈMES COURANTS

### **Erreur: "Cannot POST /auth/signup"**
- ✅ Vérifier que le serveur est démarré
- ✅ Vérifier l'URL: `http://localhost:3000`

### **Erreur: "Email non reçu"**
- ✅ Vérifier configuration SMTP dans `.env`
- ✅ Vérifier les logs du serveur
- ✅ Vérifier le dossier spam

### **Erreur: "Token invalide"**
- ✅ Vérifier que vous avez copié le token complet
- ✅ Vérifier que le token n'a pas expiré (1 heure)
- ✅ Ne pas inclure `?token=` dans le token

### **Erreur: "HTTP 429 Too Many Requests"**
- ✅ C'est normal ! Le rate limiting fonctionne
- ✅ Attendre 1 heure ou redémarrer Redis

---

## 📊 DOCUMENTATION SWAGGER

Pour une documentation interactive complète:

👉 **http://localhost:3000/api/docs**

Vous pouvez tester tous les endpoints directement depuis Swagger !

---

## ✅ RÉSULTAT ATTENDU

Si tous les tests passent, vous devriez avoir:

- ✅ **3 emails reçus** (vérification, bienvenue, réinitialisation)
- ✅ **Tous les endpoints fonctionnels**
- ✅ **Rate limiting actif**
- ✅ **Notifications créées**
- ✅ **Audit logs enregistrés**

**🎉 Félicitations ! Le système AUTH & EMAIL est 100% opérationnel !**

---

**Temps total:** ~10 minutes  
**Difficulté:** ⭐⭐☆☆☆ (Facile)

