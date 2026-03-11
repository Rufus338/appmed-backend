# 🚀 DÉMARRAGE RAPIDE - TEST REFRESH TOKEN 30 SECONDES

## ✅ CONFIGURATION PRÊTE

Le fichier `.env` a été créé avec :
```
JWT_EXPIRATION=30s
JWT_REFRESH_EXPIRES_IN=5m
NODE_ENV=development
```

---

## 📋 ÉTAPES POUR TESTER

### 1️⃣ Redémarrer le Backend

**Dans la fenêtre PowerShell du backend :**

1. Appuyez sur **Ctrl+C** pour arrêter le serveur
2. Lancez :
```powershell
npm run start:dev
```

Le backend va maintenant utiliser `JWT_EXPIRATION=30s` depuis le fichier `.env` !

---

### 2️⃣ Vérifier la Configuration

**Dans cette fenêtre, lancez :**

```powershell
.\test-30s-final.ps1
```

Vous devriez voir :
```
✅ Login réussi !
Token expire dans : 30 secondes
🎉 PARFAIT ! Configuration 30s ACTIVE !
```

---

### 3️⃣ Tester le Frontend

1. **Démarrer le frontend** (si pas déjà fait) :
```bash
cd appmed-frontend
npm start
```

2. **Se connecter** :
   - Aller sur http://localhost:5173
   - Email : `admin.local2@hopital-central.com`
   - Password : `AdminLocalPass2024!`

3. **Ouvrir la Console** (F12)

4. **Attendre 35 secondes** ⏳

5. **Cliquer sur une page** (Examens, Patients, etc.)

6. **Vérifier les logs** :
```
🔄 Token expiré, tentative de refresh...
✅ Token rafraîchi avec succès (Store + localStorage)
♻️ Nouvelle tentative avec le token rafraîchi...
```

---

## ✅ RÉSULTAT ATTENDU

- ✅ La page se charge normalement
- ✅ **AUCUNE déconnexion**
- ✅ L'utilisateur ne remarque rien
- ✅ Le refresh est automatique et invisible

---

## 🎯 SI ÇA FONCTIONNE

Vous verrez dans la console :
- Le token expire après 30s
- Le refresh se déclenche automatiquement
- Un nouveau token est obtenu
- La requête est retentée avec succès

**= LE REFRESH AUTOMATIQUE FONCTIONNE ! 🎉**

---

## 🔧 COMMANDES UTILES

```powershell
# Vérifier la config actuelle
.\test-30s-final.ps1

# Test complet (login + attente + refresh)
.\test-refresh-complete.ps1

# Relire le .env
Get-Content .env
```

---

**Date** : 2025-11-06  
**Status** : ✅ PRÊT POUR TEST



