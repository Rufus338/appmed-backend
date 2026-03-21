# Flux de Réinitialisation du Mot de Passe - Liste de Validation E2E

## 📋 Prérequis
- [ ] Backend compilé sans erreurs
- [ ] Frontend compilé sans erreurs
- [ ] `.env.development` possède une configuration SMTP valide
- [ ] Les services backend et frontend sont en cours d'exécution

---

## ✅ Phase 1: Demander le E-mail de Réinitialisation (Flux Mot de Passe Oublié)

### Cas de Test 1.1: Compte Utilisateur (Hérité)
1. [ ] Accédez à la page Mot de passe oublié
2. [ ] Entrez l'e-mail d'un compte UTILISATEUR valide
3. [ ] Soumettez le formulaire
4. **Résultat Attendu:**
   - [x] Réponse HTTP 200
   - [x] Message générique : "Si votre email existe, vous recevrez un lien..."
   - [x] L'e-mail arrive dans la boîte de réception en 5 secondes
   - [x] L'e-mail contient un lien avec le format : `/reset-password?token=XXX` (paramètre de requête)

### Cas de Test 1.2: Compte Staff/Adhésions (Identité/AuthAccount)
1. [ ] Accédez à la page Mot de passe oublié
2. [ ] Entrez l'e-mail d'un compte STAFF/ADHÉSION valide (Identité/AuthAccount)
3. [ ] Soumettez le formulaire
4. **Résultat Attendu:**
   - [x] Réponse HTTP 200
   - [x] Message générique : "Si votre email existe, vous recevrez un lien..."
   - [x] L'e-mail arrive dans la boîte de réception en 5 secondes
   - [x] L'e-mail contient un lien avec le format : `/reset-password?token=XXX` (paramètre de requête)

### Cas de Test 1.3: Limitation de Débit pour Mot de Passe Oublié
1. [ ] Demandez une réinitialisation de mot de passe 4 fois en 60 minutes
2. **Résultat Attendu à la 4ème tentative:**
   - [x] HTTP 429 (Trop de Demandes)
   - [x] L'utilisateur ne peut pas demander plus de réinitialisations pendant ~60 minutes
   - [x] Limite de débit : 3 demandes par heure

---

## ✅ Phase 2: Cliquer sur le Lien de Réinitialisation et Charger le Formulaire

### Cas de Test 2.1: Jeton Valide du E-mail
1. [ ] Cliquez sur le lien de réinitialisation de l'e-mail
2. **Résultat Attendu:**
   - [x] La page ResetPasswordPage se charge sans erreurs
   - [x] Le formulaire est visible et interactif
   - [x] Aucune erreur 404 ou d'acheminement
   - [x] Le jeton est correctement extrait du paramètre de requête URL (`?token=XXX`)

### Cas de Test 2.2: Jeton Invalide/Expiré
1. [ ] Construisez manuellement l'URL avec un jeton invalide : `/reset-password?token=invalid_token_12345`
2. [ ] Soumettez le formulaire avec n'importe quel mot de passe
3. **Résultat Attendu:**
   - [x] Erreur HTTP 400 : "Token invalide ou expiré"
   - [x] L'utilisateur voit un message d'erreur convivial
   - [x] Le formulaire reste disponible pour réessayer ou retourner à Mot de passe oublié

---

## ✅ Phase 3: Soumettre le Nouveau Mot de Passe et Valider

### Cas de Test 3.1: Mot de Passe Valide (Compte Utilisateur)
1. [ ] Cliquez sur un lien de réinitialisation valide pour le compte UTILISATEUR
2. [ ] Entrez un mot de passe valide : `Secure@Pass!23` (12+ caractères, majuscule, minuscule, chiffre, spécial)
3. [ ] Confirmez que le mot de passe correspond
4. [ ] Soumettez le formulaire
5. **Résultat Attendu:**
   - [x] Réponse HTTP 200
   - [x] Message : "Mot de passe réinitialisé avec succès"
   - [x] Redirection vers la page de connexion
   - [x] Vous pouvez vous connecter avec le nouveau mot de passe

### Cas de Test 3.2: Mot de Passe Valide (Compte Staff/Adhésion)
1. [ ] Cliquez sur un lien de réinitialisation valide pour le compte STAFF
2. [ ] Entrez un mot de passe valide : `NewStaff@123Pass` (12+ caractères, majuscule, minuscule, chiffre, spécial)
3. [ ] Confirmez que le mot de passe correspond
4. [ ] Soumettez le formulaire
5. **Résultat Attendu:**
   - [x] Réponse HTTP 200
   - [x] Message : "Mot de passe réinitialisé avec succès"
   - [x] Redirection vers la page de connexion
   - [x] Vous pouvez vous connecter avec le nouveau mot de passe

### Cas de Test 3.3: Mot de Passe Trop Court
1. [ ] Entrez un mot de passe plus court que 12 caractères : `Short@2`
2. [ ] Soumettez le formulaire
3. **Résultat Attendu:**
   - [x] Erreur de validation frontend : "Le mot de passe doit contenir au moins 12 caractères"
   - [x] Le formulaire ne se soumet PAS
   - [x] Aucune requête HTTP effectuée

### Cas de Test 3.4: Mot de Passe Sans Exigences
Testez chaque exigence manquante :

**a) Pas de majuscule:**
- [ ] Mot de passe : `password@123`
- [ ] Attendu : Erreur frontend : "doit contenir au moins une majuscule"

**b) Pas de minuscule:**
- [ ] Mot de passe : `PASSWORD@123`
- [ ] Attendu : Erreur frontend : "doit contenir au moins une minuscule"

**c) Pas de chiffre:**
- [ ] Mot de passe : `Password@test`
- [ ] Attendu : Erreur frontend : "doit contenir au moins un chiffre"

**d) Pas de caractère spécial:**
- [ ] Mot de passe : `Password123test`
- [ ] Attendu : Erreur frontend : "doit contenir au moins un caractère spécial"

**e) Caractère spécial invalide (non dans l'ensemble autorisé):**
- [ ] Mot de passe : `Password@123^` (contient `^` qui n'est PAS autorisé)
- [ ] Attendu : Erreur frontend : "doit contenir au moins un caractère spécial (@$!%*?&#.,\-_+)"

### Cas de Test 3.5: Les Mots de Passe ne Correspondent Pas
1. [ ] Mot de passe : `Secure@Pass!23`
2. [ ] Confirmation du Mot de Passe : `Secure@Pass!24`
3. [ ] Soumettez le formulaire
4. **Résultat Attendu:**
   - [x] Erreur de validation frontend : "Les mots de passe ne correspondent pas"
   - [x] Le formulaire ne se soumet PAS

### Cas de Test 3.6: Limitation de Débit sur Réinitialisation du Mot de Passe
1. [ ] Soumettez le formulaire de réinitialisation du mot de passe 6 fois avec différents jetons valides
2. **Résultat Attendu à la 6ème tentative:**
   - [x] HTTP 429 (Trop de Demandes)
   - [x] L'utilisateur ne peut pas réinitialiser plus de mots de passe pendant ~15 minutes
   - [x] Limite de débit : 5 demandes par 15 minutes

---

## ✅ Phase 4: Connexion avec le Nouveau Mot de Passe

### Cas de Test 4.1: Connexion avec Nouveau Mot de Passe (Utilisateur)
1. [ ] Réinitialisez le mot de passe du compte UTILISATEUR avec : `NewUserPass@123`
2. [ ] Accédez à la page de connexion
3. [ ] Entrez l'e-mail et le nouveau mot de passe
4. **Résultat Attendu:**
   - [x] Succès de connexion HTTP 200
   - [x] Jetons JWT émis
   - [x] Redirection vers le tableau de bord/application
   - [x] L'utilisateur est authentifié

### Cas de Test 4.2: Connexion avec Nouveau Mot de Passe (Staff/Adhésion)
1. [ ] Réinitialisez le mot de passe du compte STAFF avec : `NewStaffPass@123`
2. [ ] Accédez à la page de connexion
3. [ ] Entrez l'e-mail et le nouveau mot de passe
4. **Résultat Attendu:**
   - [x] Succès de connexion HTTP 200
   - [x] Jetons JWT émis
   - [x] Redirection vers la sélection de structure ou tableau de bord
   - [x] L'utilisateur est authentifié avec les permissions staff

### Cas de Test 4.3: Impossible de se Connecter avec l'Ancien Mot de Passe
1. [ ] Après avoir réinitialisé le mot de passe, essayez de vous connecter avec l'ANCIEN mot de passe
2. **Résultat Attendu:**
   - [x] HTTP 401 Non autorisé
   - [x] L'utilisateur ne peut pas se connecter
   - [x] Message d'erreur convivial affiché

---

## 🧪 Bonus: Test des Caractères Spéciaux

### Cas de Test 5.1: Mot de Passe avec Caractères Spéciaux Étendus
Testez les mots de passe avec chaque caractère spécial autorisé :

- [ ] `P@ssword123` (@ autorisé ✅)
- [ ] `P$ssword123` ($ autorisé ✅)
- [ ] `P!ssword123` (! autorisé ✅)
- [ ] `P%ssword123` (% autorisé ✅)
- [ ] `P*ssword123` (* autorisé ✅)
- [ ] `P?ssword123` (? autorisé ✅)
- [ ] `P&ssword123` (& autorisé ✅)
- [ ] `P#ssword123` (# autorisé ✅) [NOUVEAU - ajouté dans ce correctif]
- [ ] `P.ssword123` (. autorisé ✅)
- [ ] `P,ssword123` (, autorisé ✅)
- [ ] `P-ssword123` (- autorisé ✅)
- [ ] `P_ssword123` (_ autorisé ✅)
- [ ] `P+ssword123` (+ autorisé ✅)

**Résultat Attendu pour tous:**
- [x] La validation frontend réussit
- [x] Le formulaire se soumet (HTTP 200)
- [x] Le backend accepte le mot de passe
- [x] Vous pouvez vous connecter avec ce mot de passe

---

## 📊 Matrice de Saisie du Résumé

| Phase | Cas de Test | Statut | Notes |
|-------|-----------|--------|-------|
| 1.1 | Email mot de passe oublié utilisateur | ⬜ | |
| 1.2 | Email mot de passe oublié staff | ⬜ | |
| 1.3 | Limite de débit (oublié) | ⬜ | |
| 2.1 | Token valide charge formulaire | ⬜ | |
| 2.2 | Erreur token invalide | ⬜ | |
| 3.1 | Mot de passe valide (utilisateur) | ⬜ | |
| 3.2 | Mot de passe valide (staff) | ⬜ | |
| 3.3 | Mot de passe trop court | ⬜ | |
| 3.4a | Pas de majuscule | ⬜ | |
| 3.4b | Pas de minuscule | ⬜ | |
| 3.4c | Pas de chiffre | ⬜ | |
| 3.4d | Pas de caractère spécial | ⬜ | |
| 3.4e | Caractère spécial invalide | ⬜ | |
| 3.5 | Mots de passe ne correspondent pas | ⬜ | |
| 3.6 | Limite de débit (réinit) | ⬜ | |
| 4.1 | Connexion nouveau mot de passe (user) | ⬜ | |
| 4.2 | Connexion nouveau mot de passe (staff) | ⬜ | |
| 4.3 | Impossible ancien mot de passe | ⬜ | |
| 5.1 | Tous caractères spéciaux | ⬜ | |

**Légende:** ⬜ = Non encore testé | ✅ = Réussi | ❌ = Échoué

---

## 🔧 Dépannage

### E-mail non reçu
- [ ] Vérifiez la configuration SMTP dans `.env.development`
- [ ] Vérifiez les logs du backend pour les erreurs d'envoi d'e-mail
- [ ] Essayez de réinitialiser depuis différents comptes de messagerie
- [ ] Vérifiez le dossier spam/indésirable

### Erreur 400 Mauvaise Demande sur validation
- [ ] Vérifiez que le mot de passe répond à toutes les exigences (12+ caractères, majuscule, minuscule, chiffre, spécial)
- [ ] Vérifiez le message d'erreur DTO du backend dans la réponse
- [ ] Essayez un mot de passe différent avec des caractères spéciaux plus simples d'abord (`@` `#`)

### Erreurs Limite de Débit 429
- [ ] Effacez le navigateur et attendez 15 minutes avant de réessayer
- [ ] La limite de débit est de 5 tentatives par 15 minutes pour réinit
- [ ] C'est un comportement normal si vous envoyez des demandes

### Erreurs token invalide/expiré
- [ ] Les liens de réinit d'e-mail expirent après 24 heures
- [ ] Demandez un nouvel e-mail si le lien date de plus de 24 heures
- [ ] Essayez un autre navigateur/incognito si vous soupçonnez des problèmes de cache

---

## 📝 Résumé des Fichiers Modifiés

**Backend:**
- `src/auth/auth.controller.ts` — Voie duale forgotPasswordUnified + fallback resetPassword + limites de débit
- `src/auth/services/auth-secure.service.ts` — Envoi d'e-mail pour auth staff unifiée
- `src/email/email.service.ts` — Format URL corrigé sur params de requête (2 emplacements)
- `src/auth/dto/reset-password.dto.ts` — Validation DTO : minLength 12, regex avec charset complet incluant `#`

**Frontend:**
- `src/features/auth/ResetPasswordPage.tsx` — Utilise params de requête, correspond à validation backend

---

**Dernière Mise à Jour:** Après phase correctif 3 (alignement caractère spécial `#`)
**Statut Validation:** ⏳ En attente de test E2E manuel
