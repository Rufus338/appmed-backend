# 🚀 DÉMARRAGE RAPIDE - TESTS POSTMAN

## ⚡ EN 3 COMMANDES

### **1. Démarrer le serveur**

```bash
cd "C:\Users\Rufus Mutombo\Downloads\Telegram Desktop\appmed-backend"
npm run start:dev
```

✅ **Attendez:** `🚀 Serveur démarré sur http://localhost:3000`

---

### **2. Importer la collection Postman**

1. Ouvrir **Postman**
2. Cliquer sur **Import**
3. Sélectionner : `AppMed-Auth-Email.postman_collection.json`
4. Cliquer sur **Import**

✅ **Résultat:** Collection "AppMed - Auth & Email" importée

---

### **3. Lancer le premier test**

Dans Postman:
1. Ouvrir **1. Inscription** → **POST Signup**
2. Cliquer sur **Send**
3. ✅ **Vérifier:** Status 201 + Email reçu

---

## 📖 GUIDES DISPONIBLES

| Guide | Durée | Pour qui |
|-------|-------|----------|
| `GUIDE_TESTS_RAPIDE.md` | 10 min | Débutants |
| `TESTS_POSTMAN_AUTH_EMAIL.md` | 30 min | Tests complets |
| `IMPLEMENTATION_AUTH_EMAIL_RECAP.md` | - | Développeurs |

---

## 🎯 ORDRE DES TESTS

1. ✅ **Signup** (POST /auth/signup)
2. ✅ **Vérifier email reçu** → Copier token
3. ✅ **Confirm Email** (POST /email/confirm)
4. ✅ **Login** (POST /auth/login)
5. ✅ **Profile** (GET /auth/profile)
6. ✅ **Change Password** (POST /auth/change-password)
7. ✅ **Forgot Password** (POST /auth/forgot-password)
8. ✅ **Reset Password** (POST /auth/reset-password)

---

## 📧 VÉRIFIER LES EMAILS

Après chaque action, vérifiez votre boîte mail:

- ✅ Email de vérification (design bleu)
- ✅ Email de bienvenue (design vert)
- ✅ Email de réinitialisation (design rouge)

---

## 🐛 PROBLÈME ?

### **Serveur ne démarre pas**
```bash
# Vérifier PostgreSQL
# Vérifier Redis
# Vérifier les logs
```

### **Email non reçu**
```bash
# Vérifier .env (lignes 29-33)
# Vérifier le dossier spam
# Vérifier les logs du serveur
```

---

## ✅ SUCCÈS

Si vous voyez:
- ✅ Status 201 sur signup
- ✅ Email reçu avec design professionnel
- ✅ Status 200 sur confirm
- ✅ Status 200 sur login avec tokens

**🎉 Tout fonctionne parfaitement !**

---

**Documentation complète:** `http://localhost:3000/api/docs`

