# 📧 GUIDE RAPIDE - CONFIGURATION EMAIL POUR APP MED

## 🎯 Configuration minimale (5 minutes)

### Option 1 : Gmail (GRATUIT - Recommandé pour démarrer)

#### Étape 1 : Créer un mot de passe d'application Gmail

1. Connectez-vous à votre compte Gmail
2. Allez sur : https://myaccount.google.com/security
3. Activez la **Validation en deux étapes** (si pas déjà activée)
4. Allez dans : **Mots de passe des applications**
5. Sélectionnez : **Autre (nom personnalisé)**
6. Entrez : `AppMed Backend`
7. Cliquez sur **Générer**
8. **Copiez le mot de passe** (16 caractères, format : `xxxx xxxx xxxx xxxx`)

#### Étape 2 : Configurer le fichier `.env`

```env
# Configuration SMTP Gmail
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=votre-email@gmail.com
SMTP_PASS=xxxx xxxx xxxx xxxx  # Le mot de passe d'application créé

# URL de l'application
APP_URL=http://localhost:3000  # En développement
# APP_URL=https://appmed.com   # En production
```

#### Étape 3 : Tester

Démarrez le serveur :
```bash
npm run start:dev
```

Testez l'envoi d'email :
```bash
curl -X POST http://localhost:3000/email/send-verification \
  -H "Content-Type: application/json" \
  -d '{"email": "test@example.com"}'
```

---

### Option 2 : SendGrid (GRATUIT - Service professionnel)

#### Étape 1 : Créer un compte SendGrid

1. Allez sur : https://sendgrid.com
2. Créez un compte gratuit
3. Vérifiez votre email
4. Créez une **API Key** :
   - Settings → API Keys → Create API Key
   - Nom : `AppMed Backend`
   - Permissions : **Full Access** (ou Mail Send uniquement)
   - **Copiez l'API Key** (ne sera plus affichée après)

#### Étape 2 : Configurer le fichier `.env`

```env
# Configuration SMTP SendGrid
SMTP_HOST=smtp.sendgrid.net
SMTP_PORT=587
SMTP_USER=apikey
SMTP_PASS=SG.xxxxxxxxxxxxxxxxxxxxxxxxxxxxx  # Votre API Key SendGrid

# URL de l'application
APP_URL=http://localhost:3000
```

---

### Option 3 : Votre hébergeur email (OVH, O2Switch, etc.)

Si vous avez un domaine avec un hébergeur email :

```env
# Configuration SMTP Hébergeur (exemple OVH)
SMTP_HOST=ssl0.ovh.net
SMTP_PORT=587
SMTP_USER=contact@votre-domaine.com
SMTP_PASS=votre-mot-de-passe-email

# URL de l'application
APP_URL=http://localhost:3000
```

**Contactez votre hébergeur** pour obtenir les paramètres SMTP exacts.

---

## ✅ Vérification de la configuration

### Test rapide

1. Vérifiez que les variables sont définies :
   ```bash
   echo $SMTP_HOST
   echo $SMTP_USER
   ```

2. Testez la connexion SMTP :
   ```bash
   # Dans Node.js (optionnel)
   node -e "
   const nodemailer = require('nodemailer');
   const transporter = nodemailer.createTransport({
     host: process.env.SMTP_HOST,
     port: process.env.SMTP_PORT,
     auth: {
       user: process.env.SMTP_USER,
       pass: process.env.SMTP_PASS
     }
   });
   transporter.verify((err, success) => {
     if (err) console.log('Erreur:', err);
     else console.log('✅ Configuration SMTP OK !');
   });
   "
   ```

---

## 🔧 Résolution de problèmes

### Erreur : "Missing SMTP configuration"

**Solution** : Vérifiez que toutes les variables sont dans `.env` :
- ✅ `SMTP_HOST`
- ✅ `SMTP_PORT`
- ✅ `SMTP_USER`
- ✅ `SMTP_PASS`

### Erreur : "Invalid login" avec Gmail

**Causes possibles** :
1. ❌ Vous utilisez votre mot de passe Gmail normal → **Utilisez un mot de passe d'application**
2. ❌ Validation en deux étapes non activée → **Activez-la d'abord**
3. ❌ Mot de passe d'application incorrect → **Recréez-en un**

### Erreur : "Connection timeout"

**Causes possibles** :
1. ❌ Port incorrect → Essayez `465` au lieu de `587` (SSL)
2. ❌ Firewall bloque le port → Vérifiez votre pare-feu
3. ❌ Serveur SMTP incorrect → Vérifiez l'hôte

### Gmail : "Less secure app access"

**Solution** : Ne fonctionne plus. Utilisez **uniquement** les mots de passe d'application.

---

## 📊 Comparaison des options

| Service | Gratuit | Limite | Délivrabilité | Difficulté |
|---------|---------|--------|---------------|------------|
| **Gmail** | ✅ Oui | 500/jour | Bonne | ⭐ Facile |
| **SendGrid** | ✅ Oui | 100/jour | Excellente | ⭐⭐ Moyen |
| **Mailgun** | ✅ Oui | 1000/mois | Excellente | ⭐⭐ Moyen |
| **Amazon SES** | ❌ Payant | Illimitée* | Excellente | ⭐⭐⭐ Difficile |
| **Hébergeur** | Dépend | Dépend | Moyenne | ⭐ Facile |

\* Payant mais très bon marché (~0.10$ pour 1000 emails)

---

## 🚀 Recommandation

**Pour démarrer (développement/test)** :
- ✅ **Gmail** - Le plus simple, gratuit, 500 emails/jour suffisant

**Pour la production (petit volume)** :
- ✅ **SendGrid** - Professionnel, gratuit, excellent délivrabilité

**Pour la production (grand volume)** :
- ✅ **Amazon SES** - Très économique, excellente délivrabilité, scalabilité

---

**Dernière mise à jour** : 2024-12-27

