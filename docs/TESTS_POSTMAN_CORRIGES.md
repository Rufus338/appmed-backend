# ✅ TESTS POSTMAN - VALEURS CORRIGÉES

**Email de test:** `rufusmutombo@gmail.com`  
**Base URL:** `http://localhost:3000`

---

## 🚀 TEST 1 : SIGNUP (INSCRIPTION)

### **Requête Postman**

```
POST http://localhost:3000/auth/signup
Content-Type: application/json
```

### **Body (copier-coller exactement):**

```json
{
  "email": "rufusmutombo@gmail.com",
  "password": "TestSecure123@",
  "username": "dr_rufus",
  "legalName": "Hôpital Central de Kinshasa",
  "registrationNumber": "REG-2024-HCK-001",
  "structureType": "HOSPITAL",
  "legalForm": "ASSOCIATION",
  "address": "Avenue de la Libération, Kinshasa",
  "phone": "+243900000000",
  "country": "CD",
  "city": "Kinshasa"
}
```

### ✅ **Résultat Attendu**

**Status:** 201 Created

**Réponse:**
```json
{
  "id": 1,
  "email": "rufusmutombo@gmail.com",
  "username": "dr_rufus",
  "legalName": "Hôpital Central de Kinshasa",
  "role": "user",
  "emailVerified": false,
  "isActive": true,
  "createdAt": "2024-12-27T12:00:00.000Z"
}
```

### 📧 **Vérifications**

- [ ] ✅ Status 201
- [ ] ✅ Compte créé
- [ ] ✅ **Email de vérification reçu sur rufusmutombo@gmail.com**
- [ ] ✅ Design bleu AppMed dans l'email
- [ ] ✅ Bouton "Vérifier mon email" présent

---

## 🔑 CORRECTIONS IMPORTANTES

### **1. Country (Pays)**
- ❌ **AVANT:** `"country": "RDC"`
- ✅ **APRÈS:** `"country": "CD"` (code ISO à 2 lettres)

### **2. Phone (Téléphone)**
- ❌ **AVANT:** `"phone": "+243 123 456 789"` (avec espaces)
- ✅ **APRÈS:** `"phone": "+243900000000"` (sans espaces)

### **3. City (Ville)**
- ✅ **OK:** `"city": "Kinshasa"` (valide pour CD)

---

## 📧 TEST 2 : VÉRIFICATION EMAIL

### **Étapes:**

1. **Ouvrir votre boîte mail** `rufusmutombo@gmail.com`
2. **Chercher l'email** "Vérifiez votre compte AppMed"
3. **Copier le token** depuis l'URL du lien (ex: `?token=abc123...`)
4. **Dans Postman:**

```
POST http://localhost:3000/email/confirm
Content-Type: application/json
```

**Body:**
```json
{
  "token": "COLLER_LE_TOKEN_ICI"
}
```

### ✅ **Résultat Attendu**

**Status:** 200 OK

**Réponse:**
```json
{
  "message": "Email confirmé avec succès"
}
```

### 📧 **Vérifications**

- [ ] ✅ Email vérifié
- [ ] ✅ **Email de bienvenue reçu** (design vert)
- [ ] ✅ Notification créée

---

## 🔐 TEST 3 : LOGIN (CONNEXION)

### **Requête Postman**

```
POST http://localhost:3000/auth/login
Content-Type: application/json
```

**Body:**
```json
{
  "email": "rufusmutombo@gmail.com",
  "password": "TestSecure123@"
}
```

### ✅ **Résultat Attendu**

**Status:** 200 OK

**Réponse:**
```json
{
  "accessToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "refreshToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
}
```

### 📝 **Action Importante**

**Copiez le `accessToken`** pour les prochains tests qui nécessitent l'authentification !

---

## 🔄 TEST 4 : PROFIL

### **Requête Postman**

```
GET http://localhost:3000/auth/profile
Authorization: Bearer <COLLER_ACCESS_TOKEN_ICI>
```

### ✅ **Résultat Attendu**

**Status:** 200 OK

**Réponse:**
```json
{
  "sub": 1,
  "role": "user",
  "jti": "uuid-v4-here",
  "iat": 1703678400,
  "exp": 1703682000
}
```

---

## 🔑 TEST 5 : CHANGEMENT MOT DE PASSE

### **Requête Postman**

```
POST http://localhost:3000/auth/change-password
Authorization: Bearer <ACCESS_TOKEN>
Content-Type: application/json
```

**Body:**
```json
{
  "oldPassword": "TestSecure123@",
  "newPassword": "NewSecure456@"
}
```

### ✅ **Résultat Attendu**

**Status:** 200 OK

**Réponse:**
```json
{
  "message": "Mot de passe changé avec succès"
}
```

### 📧 **Vérifications**

- [ ] ✅ Mot de passe changé
- [ ] ✅ Notification créée
- [ ] ✅ Audit log enregistré

---

## 🔄 TEST 6 : LOGIN AVEC NOUVEAU MOT DE PASSE

### **Requête Postman**

```
POST http://localhost:3000/auth/login
Content-Type: application/json
```

**Body:**
```json
{
  "email": "rufusmutombo@gmail.com",
  "password": "NewSecure456@"
}
```

### ✅ **Résultat Attendu**

**Status:** 200 OK avec nouveaux tokens

---

## 🆘 TEST 7 : MOT DE PASSE OUBLIÉ

### **Requête Postman**

```
POST http://localhost:3000/auth/forgot-password
Content-Type: application/json
```

**Body:**
```json
{
  "email": "rufusmutombo@gmail.com"
}
```

### ✅ **Résultat Attendu**

**Status:** 200 OK

### 📧 **Vérifications**

- [ ] ✅ **Email de réinitialisation reçu** (design rouge)
- [ ] ✅ Bouton "Réinitialiser mon mot de passe"
- [ ] ✅ Encadré sécurité visible

---

## 🔑 TEST 8 : RÉINITIALISATION MOT DE PASSE

### **Étapes:**

1. **Ouvrir l'email** de réinitialisation
2. **Copier le token** depuis l'URL
3. **Dans Postman:**

```
POST http://localhost:3000/auth/reset-password
Content-Type: application/json
```

**Body:**
```json
{
  "token": "COLLER_LE_TOKEN_ICI",
  "newPassword": "ResetSecure789@"
}
```

### ✅ **Résultat Attendu**

**Status:** 200 OK

**Réponse:**
```json
{
  "message": "Mot de passe réinitialisé avec succès"
}
```

---

## 🔄 TEST 9 : LOGIN APRÈS RESET

### **Requête Postman**

```
POST http://localhost:3000/auth/login
Content-Type: application/json
```

**Body:**
```json
{
  "email": "rufusmutombo@gmail.com",
  "password": "ResetSecure789@"
}
```

### ✅ **Résultat Attendu**

**Status:** 200 OK avec tokens

---

## 🚨 TEST 10 : RATE LIMITING

### **Test Rate Limiting Email**

**Envoyez 4 fois rapidement:**

```
POST http://localhost:3000/email/resend-verification
Content-Type: application/json
```

**Body:**
```json
{
  "email": "rufusmutombo@gmail.com"
}
```

### ✅ **Résultat Attendu**

- Tentatives 1-3 : ✅ Status 200
- Tentative 4 : ❌ Status 429 "Too Many Requests"

---

## 📊 CHECKLIST COMPLÈTE

### **Après tous les tests, vous devriez avoir:**

- [ ] ✅ Compte créé (Status 201)
- [ ] ✅ 3 emails reçus sur `rufusmutombo@gmail.com`:
  - [ ] Email de vérification (bleu)
  - [ ] Email de bienvenue (vert)
  - [ ] Email de réinitialisation (rouge)
- [ ] ✅ Login réussi avec tokens
- [ ] ✅ Profil accessible
- [ ] ✅ Changement mot de passe réussi
- [ ] ✅ Réinitialisation réussie
- [ ] ✅ Rate limiting fonctionne (HTTP 429)

---

## 🎯 ORDRE RECOMMANDÉ

1. ✅ **Signup** → Créer compte
2. ✅ **Vérifier email** → Ouvrir rufusmutombo@gmail.com
3. ✅ **Confirm email** → Copier token et confirmer
4. ✅ **Vérifier email bienvenue** → Confirmer réception
5. ✅ **Login** → Obtenir tokens
6. ✅ **Profile** → Tester accès
7. ✅ **Change password** → Tester changement
8. ✅ **Forgot password** → Demander reset
9. ✅ **Reset password** → Réinitialiser
10. ✅ **Rate limiting** → Tester limites

---

## 📧 IMPORTANT

**Tous les emails seront envoyés à:** `rufusmutombo@gmail.com`

**Vérifiez bien:**
- Boîte de réception
- Dossier spam/courrier indésirable
- Onglet "Promotions" (Gmail)

---

**Bon test ! 🚀**

