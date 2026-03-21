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

### Test Case 3.4: Password Missing Requirements
Test each missing requirement:

**a) No uppercase:**
- [ ] Password: `password@123`
- [ ] Expected: Frontend error: "doit contenir au moins une majuscule"

**b) No lowercase:**
- [ ] Password: `PASSWORD@123`
- [ ] Expected: Frontend error: "doit contenir au moins une minuscule"

**c) No digit:**
- [ ] Password: `Password@test`
- [ ] Expected: Frontend error: "doit contenir au moins un chiffre"

**d) No special character:**
- [ ] Password: `Password123test`
- [ ] Expected: Frontend error: "doit contenir au moins un caractère spécial"

**e) Invalid special character (not in allowed set):**
- [ ] Password: `Password@123^` (contains `^` which is NOT allowed)
- [ ] Expected: Frontend error: "doit contenir au moins un caractère spécial (@$!%*?&#.,\-_+)"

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

## ✅ Phase 4: Login with New Password

### Test Case 4.1: Login with New Password (User)
1. [ ] Reset password for USER account with: `NewUserPass@123`
2. [ ] Navigate to login page
3. [ ] Enter email and new password
4. **Expected Result:**
   - [x] HTTP 200 login success
   - [x] JWT tokens issued
   - [x] Redirect to dashboard/app
   - [x] User is authenticated

### Test Case 4.2: Login with New Password (Staff/Membership)
1. [ ] Reset password for STAFF account with: `NewStaffPass@123`
2. [ ] Navigate to login page
3. [ ] Enter email and new password
4. **Expected Result:**
   - [x] HTTP 200 login success
   - [x] JWT tokens issued
   - [x] Redirect to structure selection or dashboard
   - [x] User is authenticated with staff permissions

### Test Case 4.3: Cannot Login with Old Password
1. [ ] After resetting password, try to login with OLD password
2. **Expected Result:**
   - [x] HTTP 401 Unauthorized
   - [x] User cannot login
   - [x] Friendly error message displayed

---

## 🧪 Bonus: Special Character Testing

### Test Case 5.1: Password with Extended Special Chars
Test passwords with each allowed special character:

- [ ] `P@ssword123` (@ allowed ✅)
- [ ] `P$ssword123` ($ allowed ✅)
- [ ] `P!ssword123` (! allowed ✅)
- [ ] `P%ssword123` (% allowed ✅)
- [ ] `P*ssword123` (* allowed ✅)
- [ ] `P?ssword123` (? allowed ✅)
- [ ] `P&ssword123` (& allowed ✅)
- [ ] `P#ssword123` (# allowed ✅) [NEW - added in this fix]
- [ ] `P.ssword123` (. allowed ✅)
- [ ] `P,ssword123` (, allowed ✅)
- [ ] `P-ssword123` (- allowed ✅)
- [ ] `P_ssword123` (_ allowed ✅)
- [ ] `P+ssword123` (+ allowed ✅)

**Expected Result for all:**
- [x] Frontend validation passes
- [x] Form submits (HTTP 200)
- [x] Backend accepts password
- [x] Can login with this password

---

## 📊 Summary Completion Matrix

| Phase | Test Case | Status | Notes |
|-------|-----------|--------|-------|
| 1.1 | User forgot password email | ⬜ | |
| 1.2 | Staff forgot password email | ⬜ | |
| 1.3 | Rate limit (forgot) | ⬜ | |
| 2.1 | Valid token loads form | ⬜ | |
| 2.2 | Invalid token error | ⬜ | |
| 3.1 | Valid password (user) | ⬜ | |
| 3.2 | Valid password (staff) | ⬜ | |
| 3.3 | Password too short | ⬜ | |
| 3.4a | Missing uppercase | ⬜ | |
| 3.4b | Missing lowercase | ⬜ | |
| 3.4c | Missing digit | ⬜ | |
| 3.4d | Missing special char | ⬜ | |
| 3.4e | Invalid special char | ⬜ | |
| 3.5 | Passwords don't match | ⬜ | |
| 3.6 | Rate limit (reset) | ⬜ | |
| 4.1 | Login new password (user) | ⬜ | |
| 4.2 | Login new password (staff) | ⬜ | |
| 4.3 | Cannot login old password | ⬜ | |
| 5.1 | All special chars work | ⬜ | |

**Legend:** ⬜ = Not yet tested | ✅ = Passed | ❌ = Failed

---

## 🔧 Troubleshooting

### Email not arriving
- [ ] Check `.env.development` SMTP configuration
- [ ] Check backend logs for email sending errors
- [ ] Try resetting from different email accounts
- [ ] Check spam/junk folder

### 400 Bad Request on validation
- [ ] Verify password meets all requirements (12+ chars, uppercase, lowercase, digit, special)
- [ ] Check backend DTO error message in response
- [ ] Try different password with simpler special chars first (`@` `#`)

### 429 Rate Limit errors
- [ ] Clear browser and wait 15 minutes before retrying
- [ ] Rate limit is 5 attempts per 15 minutes for reset
- [ ] Normal behavior if spamming requests

### Token invalid/expired errors
- [ ] Email reset links expire after 24 hours
- [ ] Request new email if link is older than 24 hours
- [ ] Try another browser/incognito if you suspect caching issues

---

## 📝 Modified Files Summary

**Backend:**
- `src/auth/auth.controller.ts` — forgotPasswordUnified dual pathway + resetPassword fallback + throttle limits
- `src/auth/services/auth-secure.service.ts` — Email sending for unified staff auth
- `src/email/email.service.ts` — Fixed URL format to query params (2 locations)
- `src/auth/dto/reset-password.dto.ts` — DTO validation: minLength 12, regex with full charset including `#`

**Frontend:**
- `src/features/auth/ResetPasswordPage.tsx` — Uses query params, matches backend validation

---

**Last Updated:** After fix phase 3 (special char `#` alignment)
**Validation Status:** ⏳ Awaiting manual E2E testing
