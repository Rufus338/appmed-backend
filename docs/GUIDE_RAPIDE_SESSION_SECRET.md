# 🔐 Guide Rapide - Configuration SESSION_SECRET

## ✅ Méthode Simple (3 étapes)

### Étape 1: Générer un Secret

Exécutez cette commande dans PowerShell :

```powershell
node -e "console.log('SESSION_SECRET=' + require('crypto').randomBytes(32).toString('hex'))"
```

**Résultat** (exemple) :
```
SESSION_SECRET=3f4cdb33e97ce6ae3e937310a9d71afec70728065b9491827f0afb621e99424f
```

---

### Étape 2: Ajouter dans .env

1. **Ouvrez le fichier `.env`** à la racine du projet

2. **Ajoutez cette ligne** (ou remplacez si elle existe déjà) :
   ```env
   SESSION_SECRET=3f4cdb33e97ce6ae3e937310a9d71afec70728065b9491827f0afb621e99424f
   ```

   ⚠️ **Remplacez** `3f4cdb33e97ce6ae3e937310a9d71afec70728065b9491827f0afb621e99424f` par le secret généré à l'étape 1.

3. **Sauvegardez le fichier**

---

### Étape 3: Redémarrer le Serveur

```bash
# Arrêtez le serveur (Ctrl+C)
# Puis redémarrez :
npm run start:dev
```

---

## ✅ Vérification

Après le redémarrage, testez une requête :

```bash
curl -v http://localhost:3000/api/auth/profile
```

Vous devriez voir dans les headers de réponse :
```
Set-Cookie: appmed.sid=...; Path=/; HttpOnly; SameSite=Strict
```

✅ **Si vous voyez ce header, la configuration est correcte !**

---

## 📝 Exemple Complet

**Fichier `.env`** (extrait) :
```env
# ... autres variables ...

# Sessions pour CSRF
SESSION_SECRET=3f4cdb33e97ce6ae3e937310a9d71afec70728065b9491827f0afb621e99424f

# ... autres variables ...
```

---

## ⚠️ Important

1. **Ne partagez jamais** votre `SESSION_SECRET`
2. **Utilisez un secret différent** pour la production
3. **Vérifiez** que `.env` est dans `.gitignore`

---

## 🐛 Problème ?

Si le serveur génère toujours un nouveau secret à chaque démarrage :
- Vérifiez que `SESSION_SECRET` est bien dans `.env`
- Vérifiez qu'il n'y a pas d'espaces avant/après le `=`
- Vérifiez que le fichier `.env` est bien à la racine du projet

---

**✅ C'est tout ! Votre SESSION_SECRET est maintenant configuré.**

