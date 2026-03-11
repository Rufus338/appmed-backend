# 🧪 GUIDE COMPLET - TESTS POSTMAN AUTH & EMAIL

**Date:** 27 Décembre 2024  
**Projet:** AppMed Backend  
**Base URL:** `http://localhost:3000`

---

## 📋 PRÉREQUIS

1. ✅ Serveur backend démarré : `npm run start:dev`
2. ✅ PostgreSQL et Redis en cours d'exécution
3. ✅ Variables SMTP configurées dans `.env`
4. ✅ Postman installé

---

## 🔐 SCÉNARIO COMPLET DE TEST

### **ÉTAPE 1 : INSCRIPTION (SIGNUP)**

#### **Endpoint:** `POST /auth/signup`

**Request:**
```json
POST http://localhost:3000/auth/signup
Content-Type: application/json

{
  "email": "test.medecin@hopital-test.com",
  "password": "TestSecure123@",
  "username": "dr_test",
  "legalName": "Hôpital de Test",
  "registrationNumber": "REG-2024-001",
  "structureType": "HOSPITAL",
  "legalForm": "ASSOCIATION",
  "address": "123 Rue de la Santé, Kinshasa",
  "phone": "+243900000000",
  "country": "CD",
  "city": "Kinshasa"
}
```

**Réponse attendue (201):**
```json
{
  "id": 1,
  "email": "test.medecin@hopital-test.com",
  "username": "dr_test",
  "legalName": "Hôpital de Test",
  "role": "user",
  "emailVerified": false,
  "isActive": true,
  "createdAt": "2024-12-27T10:00:00.000Z"
}
```

**✅ Vérifications:**
- [ ] Compte créé avec succès
- [ ] Email de vérification envoyé automatiquement (vérifier votre boîte mail)
- [ ] Notification `ACCOUNT_CREATED` créée
- [ ] Audit log `CREATE USER` enregistré

---

### **ÉTAPE 2 : RÉENVOI EMAIL DE VÉRIFICATION**

#### **Endpoint:** `POST /email/resend-verification`

**Request:**
```json
POST http://localhost:3000/email/resend-verification
Content-Type: application/json

{
  "email": "test.medecin@hopital-test.com"
}
```

**Réponse attendue (200):**
```json
{
  "message": "Email de vérification renvoyé avec succès"
}
```

**✅ Vérifications:**
- [ ] Email renvoyé si non vérifié
- [ ] Erreur 400 si déjà vérifié
- [ ] Rate limiting après 3 tentatives (HTTP 429)

**Test Rate Limiting:**
Envoyez 4 requêtes rapidement. La 4ème doit retourner:
```json
{
  "statusCode": 429,
  "message": "ThrottlerException: Too Many Requests"
}
```

---

### **ÉTAPE 3 : VÉRIFICATION EMAIL**

#### **Endpoint:** `POST /email/confirm`

**Request:**
```json
POST http://localhost:3000/email/confirm
Content-Type: application/json

{
  "token": "<TOKEN_FROM_EMAIL>"
}
```

> ⚠️ **Important:** Copiez le token depuis l'email reçu (lien : `/auth/verify?token=...`)

**Réponse attendue (200):**
```json
{
  "message": "Email confirmé avec succès"
}
```

**✅ Vérifications:**
- [ ] Email vérifié avec succès
- [ ] Email de bienvenue reçu automatiquement
- [ ] Notification `EMAIL_VERIFIED` créée
- [ ] `user.emailVerified = true` en base

---

### **ÉTAPE 4 : CONNEXION (LOGIN)**

#### **Endpoint:** `POST /auth/login`

**Request:**
```json
POST http://localhost:3000/auth/login
Content-Type: application/json

{
  "email": "test.medecin@hopital-test.com",
  "password": "TestSecure123@"
}
```

**Réponse attendue (200):**
```json
{
  "accessToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "refreshToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
}
```

**✅ Vérifications:**
- [ ] Connexion réussie si email vérifié
- [ ] Tokens JWT retournés
- [ ] Si `REQUIRE_EMAIL_VERIFICATION=true` et email non vérifié → Erreur 401

**Test avec email non vérifié:**
Si vous testez avant la vérification, vous devriez recevoir:
```json
{
  "statusCode": 401,
  "message": "Veuillez vérifier votre email avant de vous connecter. Consultez votre boîte de réception."
}
```

---

### **ÉTAPE 5 : ACCÈS AU PROFIL**

#### **Endpoint:** `GET /auth/profile`

**Request:**
```http
GET http://localhost:3000/auth/profile
Authorization: Bearer <ACCESS_TOKEN>
```

**Réponse attendue (200):**
```json
{
  "sub": 1,
  "role": "user",
  "jti": "uuid-v4-here",
  "iat": 1703678400,
  "exp": 1703682000
}
```

**✅ Vérifications:**
- [ ] Profil retourné avec succès
- [ ] Token valide accepté
- [ ] Erreur 401 si token invalide/expiré

---

### **ÉTAPE 6 : CHANGEMENT DE MOT DE PASSE**

#### **Endpoint:** `POST /auth/change-password`

**Request:**
```json
POST http://localhost:3000/auth/change-password
Authorization: Bearer <ACCESS_TOKEN>
Content-Type: application/json

{
  "oldPassword": "TestSecure123@",
  "newPassword": "NewSecure456@"
}
```

**Réponse attendue (200):**
```json
{
  "message": "Mot de passe changé avec succès"
}
```

**✅ Vérifications:**
- [ ] Mot de passe changé avec succès
- [ ] Notification `PASSWORD_CHANGED` créée
- [ ] Audit log `UPDATE USER` enregistré
- [ ] Erreur 401 si ancien mot de passe incorrect
- [ ] Erreur 409 si nouveau mot de passe déjà utilisé récemment

**Test Rate Limiting:**
Envoyez 6 requêtes rapidement. La 6ème doit retourner HTTP 429.

**Test ancien mot de passe incorrect:**
```json
{
  "oldPassword": "MauvaisPassword123@",
  "newPassword": "NewSecure456@"
}
```
Réponse attendue:
```json
{
  "statusCode": 401,
  "message": "Ancien mot de passe incorrect"
}
```

---

### **ÉTAPE 7 : MOT DE PASSE OUBLIÉ**

#### **Endpoint:** `POST /auth/forgot-password`

**Request:**
```json
POST http://localhost:3000/auth/forgot-password
Content-Type: application/json

{
  "email": "test.medecin@hopital-test.com"
}
```

**Réponse attendue (200):**
```json
{
  "message": "Si votre email existe, vous recevrez un lien de réinitialisation"
}
```

**✅ Vérifications:**
- [ ] Email de réinitialisation reçu
- [ ] Template professionnel avec design rouge
- [ ] Lien avec token inclus
- [ ] Notification `PASSWORD_RESET` créée
- [ ] Rate limiting : 3 tentatives/heure

**Test Rate Limiting:**
Envoyez 4 requêtes rapidement. La 4ème doit retourner HTTP 429.

**Test email inexistant:**
```json
{
  "email": "inexistant@example.com"
}
```
Réponse: Même message (ne pas révéler si l'email existe)

---

### **ÉTAPE 8 : RÉINITIALISATION MOT DE PASSE**

#### **Endpoint:** `POST /auth/reset-password`

**Request:**
```json
POST http://localhost:3000/auth/reset-password
Content-Type: application/json

{
  "token": "<TOKEN_FROM_EMAIL>",
  "newPassword": "ResetSecure789@"
}
```

> ⚠️ **Important:** Copiez le token depuis l'email de réinitialisation

**Réponse attendue (200):**
```json
{
  "message": "Mot de passe réinitialisé avec succès"
}
```

**✅ Vérifications:**
- [ ] Mot de passe réinitialisé avec succès
- [ ] Notification `PASSWORD_RESET` créée
- [ ] Audit log `UPDATE USER` enregistré
- [ ] Erreur 400 si token invalide/expiré
- [ ] Erreur 409 si mot de passe déjà utilisé récemment

**Test token invalide:**
```json
{
  "token": "invalid-token-123",
  "newPassword": "ResetSecure789@"
}
```
Réponse attendue:
```json
{
  "statusCode": 400,
  "message": "Token de réinitialisation invalide"
}
```

---

### **ÉTAPE 9 : CONNEXION APRÈS RÉINITIALISATION**

#### **Endpoint:** `POST /auth/login`

**Request:**
```json
POST http://localhost:3000/auth/login
Content-Type: application/json

{
  "email": "test.medecin@hopital-test.com",
  "password": "ResetSecure789@"
}
```

**Réponse attendue (200):**
```json
{
  "accessToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "refreshToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
}
```

**✅ Vérifications:**
- [ ] Connexion réussie avec nouveau mot de passe
- [ ] Ancien mot de passe ne fonctionne plus

---

## 🔄 TESTS ADDITIONNELS

### **TEST 10 : REFRESH TOKEN**

#### **Endpoint:** `POST /auth/refresh`

**Request:**
```json
POST http://localhost:3000/auth/refresh
Content-Type: application/json

{
  "refresh_token": "<REFRESH_TOKEN_FROM_LOGIN>"
}
```

**Réponse attendue (200):**
```json
{
  "accessToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "refreshToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
}
```

---

### **TEST 11 : DÉCONNEXION**

#### **Endpoint:** `POST /auth/unified-logout`

**Request:**
```http
POST http://localhost:3000/auth/unified-logout
Authorization: Bearer <ACCESS_TOKEN>
```

**Réponse attendue (200):**
```json
{
  "message": "Déconnexion réussie"
}
```

**✅ Vérifications:**
- [ ] Déconnexion réussie
- [ ] Token révoqué
- [ ] Tentative d'utilisation du token après déconnexion → Erreur 401

---

## 📊 COLLECTION POSTMAN COMPLÈTE

### **Variables d'environnement Postman**

Créez ces variables dans Postman:

```
BASE_URL = http://localhost:3000
ACCESS_TOKEN = (sera rempli automatiquement)
REFRESH_TOKEN = (sera rempli automatiquement)
USER_EMAIL = test.medecin@hopital-test.com
```

---

## 🎯 TESTS DE SÉCURITÉ

### **TEST S1 : Rate Limiting Email**

**Objectif:** Vérifier que le rate limiting fonctionne

**Étapes:**
1. Envoyer 3 requêtes `POST /email/resend-verification`
2. Envoyer une 4ème requête immédiatement

**Résultat attendu:**
- Requêtes 1-3 : HTTP 200
- Requête 4 : HTTP 429 "Too Many Requests"

---

### **TEST S2 : Rate Limiting Change Password**

**Objectif:** Vérifier le rate limiting sur changement de mot de passe

**Étapes:**
1. Se connecter et obtenir un token
2. Envoyer 5 requêtes `POST /auth/change-password` (avec mauvais ancien password)
3. Envoyer une 6ème requête

**Résultat attendu:**
- Requêtes 1-5 : HTTP 401 "Ancien mot de passe incorrect"
- Requête 6 : HTTP 429 "Too Many Requests"

---

### **TEST S3 : Validation Email Vérifié**

**Objectif:** Vérifier que le login bloque si email non vérifié

**Étapes:**
1. Créer un nouveau compte (signup)
2. Tenter de se connecter SANS vérifier l'email

**Résultat attendu:**
- HTTP 401 avec message "Veuillez vérifier votre email avant de vous connecter"

---

### **TEST S4 : Token Expiré**

**Objectif:** Vérifier que les tokens expirés sont rejetés

**Étapes:**
1. Demander un reset password
2. Attendre 1 heure (ou modifier l'expiration en base)
3. Tenter d'utiliser le token

**Résultat attendu:**
- HTTP 400 "Token de réinitialisation expiré"

---

### **TEST S5 : Ancien Mot de Passe Réutilisé**

**Objectif:** Vérifier qu'on ne peut pas réutiliser un ancien mot de passe

**Étapes:**
1. Changer le mot de passe : `TestSecure123@` → `NewSecure456@`
2. Changer à nouveau : `NewSecure456@` → `TestSecure123@`

**Résultat attendu:**
- HTTP 409 "Ce mot de passe a été utilisé récemment. Veuillez en choisir un autre."

---

## 📧 TESTS EMAIL

### **TEST E1 : Email de Vérification Reçu**

**Vérifications dans l'email:**
- [ ] Design moderne avec logo AppMed
- [ ] Bouton "Vérifier mon email" cliquable
- [ ] Lien de secours fonctionnel
- [ ] Mention "expire dans 1 heure"
- [ ] Message sécurité si non demandé

---

### **TEST E2 : Email de Réinitialisation Reçu**

**Vérifications dans l'email:**
- [ ] Design moderne avec couleur rouge
- [ ] Bouton "Réinitialiser mon mot de passe" cliquable
- [ ] Encadré sécurité visible
- [ ] Conseils pour mot de passe sécurisé
- [ ] Lien de secours fonctionnel

---

### **TEST E3 : Email de Bienvenue Reçu**

**Vérifications dans l'email:**
- [ ] Design moderne avec couleur verte
- [ ] Message de bienvenue personnalisé
- [ ] Liste des fonctionnalités AppMed
- [ ] Prochaines étapes recommandées
- [ ] Bouton "Accéder à mon compte"

---

## 🔔 TESTS NOTIFICATIONS

### **TEST N1 : Notifications Créées**

**Endpoint:** `GET /notifications` (si endpoint existe)

**Vérifications:**
- [ ] Notification `ACCOUNT_CREATED` après signup
- [ ] Notification `EMAIL_VERIFIED` après vérification
- [ ] Notification `PASSWORD_CHANGED` après changement
- [ ] Notification `PASSWORD_RESET` après réinitialisation

---

## 📝 TESTS AUDIT LOGS

### **TEST A1 : Audit Logs Enregistrés**

**Endpoint:** `GET /audit` (si endpoint existe)

**Vérifications:**
- [ ] Audit log `CREATE USER` après signup
- [ ] Audit log `UPDATE USER` après change-password
- [ ] Audit log `UPDATE USER` après reset-password
- [ ] Métadonnées complètes (email, action, endpoint, etc.)

---

## 🚨 TESTS D'ERREUR

### **TEST ERR1 : Email Déjà Utilisé**

**Request:**
```json
POST http://localhost:3000/auth/signup
Content-Type: application/json

{
  "email": "test.medecin@hopital-test.com",
  "password": "TestSecure123@",
  "username": "dr_test2",
  ...
}
```

**Résultat attendu:**
- HTTP 409 "Email déjà utilisé"

---

### **TEST ERR2 : Mot de Passe Faible**

**Request:**
```json
POST http://localhost:3000/auth/signup
Content-Type: application/json

{
  "email": "test2@example.com",
  "password": "weak",
  ...
}
```

**Résultat attendu:**
- HTTP 400 avec validation errors (12 caractères min, complexité, etc.)

---

### **TEST ERR3 : Token Manquant**

**Request:**
```http
GET http://localhost:3000/auth/profile
(Sans header Authorization)
```

**Résultat attendu:**
- HTTP 401 "Unauthorized"

---

## 📦 COLLECTION POSTMAN JSON

Créez une collection Postman avec cette structure:

```
📁 AppMed - Auth & Email
  📂 1. Inscription
    ├─ POST Signup
    └─ POST Resend Verification
  📂 2. Vérification Email
    └─ POST Confirm Email
  📂 3. Connexion
    ├─ POST Login
    ├─ GET Profile
    └─ POST Unified Logout
  📂 4. Mot de Passe
    ├─ POST Change Password
    ├─ POST Forgot Password
    └─ POST Reset Password
  📂 5. Tokens
    └─ POST Refresh Token
  📂 6. Tests Sécurité
    ├─ Rate Limiting Email (x4)
    ├─ Rate Limiting Change Password (x6)
    ├─ Login Email Non Vérifié
    ├─ Token Expiré
    └─ Ancien Mot de Passe Réutilisé
```

---

## 🎬 SCÉNARIO DE TEST COMPLET (10 MIN)

### **Ordre recommandé:**

1. ✅ **Signup** → Créer compte
2. ✅ **Vérifier email reçu** → Copier token
3. ✅ **Confirm email** → Vérifier compte
4. ✅ **Vérifier email de bienvenue** → Confirmer réception
5. ✅ **Login** → Obtenir tokens
6. ✅ **Profile** → Vérifier accès
7. ✅ **Change password** → Tester changement
8. ✅ **Login avec nouveau password** → Confirmer changement
9. ✅ **Forgot password** → Demander reset
10. ✅ **Reset password** → Réinitialiser
11. ✅ **Login avec password reset** → Confirmer reset
12. ✅ **Logout** → Déconnexion
13. ✅ **Tests rate limiting** → Vérifier limites
14. ✅ **Tests erreurs** → Vérifier validations

---

## 📊 CHECKLIST FINALE

### **Fonctionnalités**
- [ ] Signup fonctionne
- [ ] Email de vérification envoyé automatiquement
- [ ] Vérification email fonctionne
- [ ] Email de bienvenue envoyé après vérification
- [ ] Login fonctionne
- [ ] Login bloque si email non vérifié (si `REQUIRE_EMAIL_VERIFICATION=true`)
- [ ] Change password fonctionne
- [ ] Forgot password fonctionne
- [ ] Reset password fonctionne
- [ ] Refresh token fonctionne
- [ ] Logout fonctionne

### **Sécurité**
- [ ] Rate limiting fonctionne sur tous les endpoints sensibles
- [ ] Ancien mot de passe vérifié avant changement
- [ ] Mots de passe récents interdits
- [ ] Tokens expirés rejetés
- [ ] Email non vérifié bloque login (si configuré)
- [ ] Aucune donnée sensible dans les réponses

### **Emails**
- [ ] Template vérification professionnel
- [ ] Template réinitialisation professionnel
- [ ] Template bienvenue professionnel
- [ ] Tous les emails reçus
- [ ] Liens fonctionnels

### **Notifications**
- [ ] Notification après signup
- [ ] Notification après vérification email
- [ ] Notification après changement mot de passe
- [ ] Notification après réinitialisation

---

## 🐛 TROUBLESHOOTING

### **Email non reçu**
1. Vérifier configuration SMTP dans `.env`
2. Vérifier les logs du serveur
3. Vérifier le dossier spam
4. Tester avec un autre email

### **Rate limiting ne fonctionne pas**
1. Vérifier que Redis est démarré
2. Vérifier la configuration `ThrottlerModule`
3. Vérifier les logs du serveur

### **Login échoue malgré email vérifié**
1. Vérifier `user.emailVerified = true` en base
2. Vérifier `REQUIRE_EMAIL_VERIFICATION` dans `.env`
3. Vérifier que le user est actif

---

## 📞 SUPPORT

En cas de problème, vérifier dans l'ordre:

1. **Logs du serveur** - Erreurs détaillées
2. **Configuration `.env`** - Variables correctes
3. **Base de données** - Données cohérentes
4. **Redis** - Service actif
5. **SMTP** - Configuration valide

---

**Bon test ! 🚀**

**Tous les endpoints sont documentés sur:** `http://localhost:3000/api/docs`

