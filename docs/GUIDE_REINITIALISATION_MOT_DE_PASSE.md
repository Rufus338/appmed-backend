# Guide de Réinitialisation de Mot de Passe - AppMed

## 📋 Vue d'ensemble

La fonctionnalité de réinitialisation de mot de passe permet aux utilisateurs de récupérer l'accès à leur compte en cas d'oubli de mot de passe. Elle utilise un système de tokens sécurisés envoyés par email.

## 🔧 Configuration requise

### Variables d'environnement
```env
# Configuration SMTP pour l'envoi d'emails
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your-email@gmail.com
SMTP_PASS=your-app-password

# URL de l'application (pour les liens de réinitialisation)
APP_URL=http://localhost:3000

# Configuration JWT (déjà existante)
JWT_SECRET=your-jwt-secret
```

### Base de données
Les champs suivants ont été ajoutés à la table `user` :
- `reset_password_token` : Token de réinitialisation (VARCHAR 64)
- `reset_password_expires` : Date d'expiration du token (TIMESTAMP)

## 🚀 Utilisation

### 1. Demande de réinitialisation

**Endpoint :** `POST /auth/forgot-password`

**Payload :**
```json
{
  "email": "user@example.com"
}
```

**Réponse :**
```json
{
  "message": "Si cet email existe, un lien de réinitialisation a été envoyé"
}
```

**Exemple avec cURL :**
```bash
curl -X POST http://localhost:3000/auth/forgot-password \
  -H "Content-Type: application/json" \
  -d '{"email": "user@example.com"}'
```

### 2. Réinitialisation du mot de passe

**Endpoint :** `POST /auth/reset-password`

**Payload :**
```json
{
  "token": "token-reçu-par-email",
  "newPassword": "nouveauMotDePasse123!"
}
```

**Réponse :**
```json
{
  "message": "Mot de passe réinitialisé avec succès"
}
```

**Exemple avec cURL :**
```bash
curl -X POST http://localhost:3000/auth/reset-password \
  -H "Content-Type: application/json" \
  -d '{"token": "abc123...", "newPassword": "newPassword123!"}'
```

## 🔒 Sécurité

### Mesures de sécurité implémentées

1. **Tokens sécurisés** : Générés avec `crypto.randomBytes(32)` (256 bits)
2. **Expiration** : Les tokens expirent après 1 heure
3. **Usage unique** : Chaque token ne peut être utilisé qu'une seule fois
4. **Historique des mots de passe** : Vérification des 5 derniers mots de passe
5. **Pas de révélation d'existence** : Même réponse pour emails existants/inexistants
6. **Hashage sécurisé** : Utilisation de bcrypt pour le hashage des mots de passe

### Validation des mots de passe

Le nouveau mot de passe doit respecter les critères suivants :
- Longueur minimale : 8 caractères
- Au moins une lettre majuscule
- Au moins une lettre minuscule
- Au moins un chiffre
- Au moins un caractère spécial

## 📧 Template d'email

L'email de réinitialisation contient :
- Un lien sécurisé vers l'interface de réinitialisation
- Une mention de l'expiration (1 heure)
- Des instructions claires
- Un design responsive et professionnel

## 🧪 Tests

### Test automatisé
```bash
node test-password-reset.js
```

### Test manuel avec Postman

1. **Collection Postman** : Importez `AppMed_API_Collection.postman_collection.json`
2. **Endpoints disponibles** :
   - `POST /auth/forgot-password`
   - `POST /auth/reset-password`

### Scénarios de test

1. **Cas nominal** :
   - Demande avec email valide
   - Réception de l'email
   - Réinitialisation avec token valide

2. **Cas d'erreur** :
   - Email inexistant
   - Token invalide ou expiré
   - Mot de passe non conforme
   - Réutilisation d'ancien mot de passe

## 🔄 Flux complet

```mermaid
sequenceDiagram
    participant U as Utilisateur
    participant F as Frontend
    participant B as Backend
    participant E as Email Service
    participant DB as Database

    U->>F: Clique "Mot de passe oublié"
    F->>B: POST /auth/forgot-password
    B->>DB: Cherche utilisateur par email
    B->>DB: Génère et stocke token
    B->>E: Envoie email avec token
    E->>U: Email avec lien de réinitialisation
    U->>F: Clique sur le lien
    F->>B: POST /auth/reset-password
    B->>DB: Vérifie token et expiration
    B->>DB: Met à jour mot de passe
    B->>U: Confirmation de réinitialisation
```

## 📊 Logs et monitoring

### Logs générés
- Demande de réinitialisation (email valide/invalide)
- Envoi d'email réussi/échoué
- Réinitialisation réussie/échouée
- Tentatives avec tokens invalides

### Métriques recommandées
- Nombre de demandes de réinitialisation par jour
- Taux de réussite des envois d'email
- Taux d'utilisation des tokens envoyés
- Temps moyen entre demande et réinitialisation

## 🛠️ Maintenance

### Nettoyage des tokens expirés
```sql
DELETE FROM user 
WHERE reset_password_expires < NOW() 
AND reset_password_token IS NOT NULL;
```

### Surveillance des erreurs
- Erreurs SMTP (configuration email)
- Tokens expirés non nettoyés
- Tentatives de force brute

## 📚 Code source

### Fichiers principaux
- `src/auth/auth.service.ts` : Logique de réinitialisation
- `src/auth/auth.controller.ts` : Endpoints REST
- `src/user/user.service.ts` : Gestion des tokens
- `src/user/user.entity.ts` : Modèle de données
- `src/email/email.service.ts` : Envoi d'emails

### DTOs
- `src/auth/dto/forgot-password.dto.ts`
- `src/auth/dto/reset-password.dto.ts`

## 🔧 Dépannage

### Problèmes courants

1. **Email non reçu** :
   - Vérifier la configuration SMTP
   - Contrôler les logs du serveur
   - Vérifier les dossiers spam

2. **Token invalide** :
   - Vérifier l'expiration (1 heure)
   - S'assurer que le token n'a pas été utilisé
   - Contrôler la base de données

3. **Erreur de compilation** :
   - Vérifier les imports du module Email
   - S'assurer que la migration a été exécutée

### Support
Pour toute question ou problème, consultez les logs de l'application ou contactez l'équipe de développement.

---

*Dernière mise à jour : Janvier 2025* 