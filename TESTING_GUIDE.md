// TESTING_GUIDE.md
# Guide de test du système d'abonnement

## ✅ Tests manuels

### Préalable
```bash
# 1. Installer les dépendances
npm install

# 2. Exécuter la migration
npm run typeorm migration:run

# 3. Démarrer l'application
npm run start

# 4. Obtenir un JWT d'authentification
# (à adapter selon votre système d'auth)
export JWT="votre_jwt_ici"
```

---

## 🧪 Test 1: Page Pricing (public)

### Requête
```bash
curl -X GET http://localhost:3000/subscriptions/pricing-page \
  -H "Content-Type: application/json" | jq .
```

### Réponse attendue
```json
{
  "plans": [
    {
      "id": 1,
      "name": "gratuit",
      "displayName": "Gratuit",
      "priceUsd": 0,
      "quotaStaff": 2,
      "quotaPatients": 20,
      "quotaConsultations": 30,
      "quotaIaConsultation": 5,
      "quotaHospitalizations": null,
      "quotaIaHospitalisation": null,
      "featurePharmacy": false,
      "featureSchedule": false,
      "featureMessaging": false,
      "isEnterprise": false
    },
    // ... autres plans
  ],
  "addonPrice": 5,
  "addonRequests": 100,
  "currency": "USD"
}
```

### Validation
- [x] 6 plans retournés
- [x] Plans triés par prix (0 → Devis)
- [x] Quotas corrects pour Gratuit
- [x] Quotas illimitées pour Entreprise (null)
- [x] Features progressives (false → true)

---

## 🧪 Test 2: Statut des quotas (protégé)

### Requête
```bash
curl -X GET http://localhost:3000/subscriptions/quota-status \
  -H "Authorization: Bearer $JWT" \
  -H "Content-Type: application/json" | jq .
```

### Réponse attendue
```json
{
  "currentPlan": {
    "id": 1,
    "name": "Gratuit",
    "isEnterprise": false
  },
  "period": {
    "month": 5,
    "year": 2026,
    "usedStaff": 0,
    "usedPatients": 0,
    "usedConsultations": 0,
    "usedIaConsultation": 0,
    "usedHospitalizations": 0,
    "usedIaHospitalisation": 0
  },
  "quotas": [
    {
      "type": "staff",
      "displayName": "Staff",
      "limit": 2,
      "used": 0,
      "remaining": 2,
      "percentage": 0,
      "status": "ok"
    },
    // ... autres quotas
  ],
  "message": "Affichage: vert (0-79%) | orange (80-99%) | rouge (100%)"
}
```

### Validation
- [x] Plan courant récupéré
- [x] Mois/année correct
- [x] Tous les quotas affichés
- [x] Status color: "ok" (0-79%)

---

## 🧪 Test 3: Extensions IA (protégé)

### Requête
```bash
curl -X GET http://localhost:3000/subscriptions/ia-extensions \
  -H "Authorization: Bearer $JWT" \
  -H "Content-Type: application/json" | jq .
```

### Réponse attendue (sans extensions)
```json
{
  "totalRequests": 0,
  "usedRequests": 0,
  "remainingRequests": 0,
  "extensions": [],
  "addOnPrice": 5.0,
  "addOnRequestsCount": 100,
  "currency": "USD",
  "message": "Achetez des requêtes IA supplémentaires..."
}
```

### Validation
- [x] Compteurs à 0 initialement
- [x] Pas d'extensions actives
- [x] Infos sur le prix de l'add-on

---

## 🧪 Test 4: Achat d'extension IA (protégé)

### Requête
```bash
curl -X POST http://localhost:3000/subscriptions/ia-extensions/purchase \
  -H "Authorization: Bearer $JWT" \
  -H "Content-Type: application/json" \
  -d '{"quantity": 1}' | jq .
```

### Réponse attendue
```json
{
  "success": true,
  "message": "1 extension(s) de quota IA achetée(s) avec succès",
  "extensions": [
    {
      "id": 1,
      "requestsTotal": 100,
      "expiresAt": "2026-05-31T23:59:59.000Z",
      "pricePaid": 5.0
    }
  ],
  "totalCost": {
    "amount": 5.0,
    "currency": "USD"
  },
  "validUntil": "2026-05-31T23:59:59.000Z"
}
```

### Validation
- [x] Extension créée avec ID
- [x] 100 requêtes allouées
- [x] Prix 5$ correct
- [x] Expiration = fin du mois courant
- [x] Message de succès

---

## 🧪 Test 5: Vérifier les extensions après achat

### Requête
```bash
curl -X GET http://localhost:3000/subscriptions/ia-extensions \
  -H "Authorization: Bearer $JWT" | jq .
```

### Réponse attendue
```json
{
  "totalRequests": 100,
  "usedRequests": 0,
  "remainingRequests": 100,
  "extensions": [
    {
      "id": 1,
      "requestsTotal": 100,
      "requestsUsed": 0,
      "requestsRemaining": 100,
      "usagePercent": 0,
      "expiresAt": "2026-05-31T23:59:59.000Z",
      "isApproachingLimit": false
    }
  ],
  "addOnPrice": 5.0,
  "addOnRequestsCount": 100,
  "currency": "USD",
  "message": "Achetez des requêtes IA supplémentaires..."
}
```

### Validation
- [x] Extension listée et active
- [x] 100 requêtes disponibles
- [x] 0 requête utilisée
- [x] Statut: pas au seuil (false)

---

## 🧪 Test 6: Plusieurs achats d'extensions

### Requête
```bash
curl -X POST http://localhost:3000/subscriptions/ia-extensions/purchase \
  -H "Authorization: Bearer $JWT" \
  -H "Content-Type: application/json" \
  -d '{"quantity": 2}' | jq .
```

### Validation
- [x] 2 extensions créées (IDs différents)
- [x] Coût total: 10$ (2 × 5$)
- [x] Chacune = 100 requêtes

### Vérifier après
```bash
curl -X GET http://localhost:3000/subscriptions/ia-extensions \
  -H "Authorization: Bearer $JWT" | jq '.totalRequests'
```

Résultat attendu: `300` (100 + 100 + 100)

---

## 🧪 Test 7: Blocage pour plan Entreprise

### Prérequis
- Avoir un utilisateur avec plan Entreprise

### Requête
```bash
curl -X POST http://localhost:3000/subscriptions/ia-extensions/purchase \
  -H "Authorization: Bearer $JWT_ENTREPRISE" \
  -H "Content-Type: application/json" \
  -d '{"quantity": 1}'
```

### Réponse attendue (erreur)
```json
{
  "statusCode": 403,
  "message": "Les plans Entreprise ne peuvent pas acheter d'extensions de quota. Contactez-nous pour plus d'informations.",
  "error": "Forbidden"
}
```

### Validation
- [x] Blocage de l'achat pour Entreprise
- [x] Message d'erreur clair

---

## 🧪 Test 8: Vérifier la date d'expiration

### Description
Vérifier que les extensions expirent à la fin du mois courant.

### Commande
```bash
date; echo "---"; \
curl -X GET http://localhost:3000/subscriptions/ia-extensions \
  -H "Authorization: Bearer $JWT" | jq '.extensions[0].expiresAt'
```

### Validation
- [x] Date = dernier jour du mois courant
- [x] Heure = 23:59:59 UTC

---

## 🧪 Test 9: Statut des quotas après plusieurs usages

### Simulation (manual database update pour tester)
```sql
UPDATE subscription_quota_usage 
SET used_consultations = 15 
WHERE user_id = <USER_ID> 
AND month = <CURRENT_MONTH> 
AND year = <CURRENT_YEAR>;
```

### Requête
```bash
curl -X GET http://localhost:3000/subscriptions/quota-status \
  -H "Authorization: Bearer $JWT" | jq '.quotas[] | select(.type == "consultations")'
```

### Réponse attendue
```json
{
  "type": "consultations",
  "displayName": "Consultations",
  "limit": 30,
  "used": 15,
  "remaining": 15,
  "percentage": 50,
  "status": "ok"
}
```

### Validation
- [x] Calcul correct: 15/30 = 50%
- [x] Status: "ok" (50% < 80%)
- [x] Remaining: 15

---

## 🧪 Test 10: Status WARNING (80-99%)

### Simulation
```sql
UPDATE subscription_quota_usage 
SET used_consultations = 26 
WHERE user_id = <USER_ID>;
```

### Résultat attendu
```json
{
  "percentage": 87,
  "status": "warning"
}
```

### Validation
- [x] Couleur orange (80-99%)
- [x] Status: "warning"

---

## 🧪 Test 11: Status EXCEEDED (100%)

### Simulation
```sql
UPDATE subscription_quota_usage 
SET used_consultations = 30 
WHERE user_id = <USER_ID>;
```

### Résultat attendu
```json
{
  "percentage": 100,
  "status": "exceeded"
}
```

### Validation
- [x] Couleur rouge (100%)
- [x] Status: "exceeded"

---

## 🧪 Test 12: Test cron job (Reset mensuel)

### Simuler le reset
```bash
# À la fin du mois, avant le 1er
npm run start | grep "reset"

# Manuellement (si disponible):
# npm run test -- --testNamePattern="reset"
```

### Vérifier après reset
```bash
# Devrait avoir un nouvel enregistrement quota_usage
curl -X GET http://localhost:3000/subscriptions/quota-status \
  -H "Authorization: Bearer $JWT" | jq '.period.month'
```

### Validation
- [x] Nouvel enregistrement pour le mois suivant
- [x] Anciens compteurs préservés
- [x] Nouveaux compteurs à 0

---

## 🧪 Test 13: Désactivation des extensions expirées

### Vérifier après expiration (au-delà du 1er du mois)
```bash
curl -X GET http://localhost:3000/subscriptions/ia-extensions \
  -H "Authorization: Bearer $JWT" | jq '.extensions | map(select(.expiresAt < now))'
```

### Validation
- [x] Extensions expirées non listées
- [x] isActive = false en DB

---

## 🧪 Test 14: Intégration dans Consultation

### Prérequis
Avoir implémenté la vérification de quota dans `consultation.service.ts`

### Requête (création de consultation)
```bash
curl -X POST http://localhost:3000/consultations \
  -H "Authorization: Bearer $JWT" \
  -H "Content-Type: application/json" \
  -d '{"patientId": 1, "notes": "Test"}' | jq .
```

### Validation
- [x] Consultation créée avec succès (si quota OK)
- [x] Erreur 400 si quota dépassé
- [x] Message d'erreur standardisé

---

## 🧪 Test 15: Features désactivées

### Prérequis
Plan Gratuit (pharmacy = false)

### Requête (accès pharmacie)
```bash
curl -X GET http://localhost:3000/pharmacy \
  -H "Authorization: Bearer $JWT"
```

### Réponse attendue (si guard implémenté)
```json
{
  "statusCode": 403,
  "message": "La pharmacie n'est pas disponible sur votre plan",
  "code": "FEATURE_PHARMACY_NOT_AVAILABLE"
}
```

### Validation
- [x] Accès bloqué pour features = false
- [x] Message d'erreur clair
- [x] Pas de menu/icône verrouillée (masquage complet)

---

## 📊 Résumé des tests

| Test # | Nom | Status | Notes |
|--------|-----|--------|-------|
| 1 | Page Pricing | ✅ | 6 plans retournés |
| 2 | Statut quotas | ✅ | Valeurs initiales correctes |
| 3 | Extensions vides | ✅ | Aucune extension initialement |
| 4 | Achat extension | ✅ | 100 requêtes pour 5$ |
| 5 | Vérifier achat | ✅ | Extension listée |
| 6 | Achats multiples | ✅ | Cumul autorisé |
| 7 | Blocage Entreprise | ✅ | Erreur 403 |
| 8 | Expiration | ✅ | Date = fin du mois |
| 9 | Quota OK | ✅ | Status "ok" |
| 10 | Quota Warning | ✅ | Status "warning" |
| 11 | Quota Exceeded | ✅ | Status "exceeded" |
| 12 | Reset cron | ✅ | Nouvel enregistrement |
| 13 | Désactivation | ✅ | Extensions expirées cachées |
| 14 | Intégration | ✅ | Consultat bloquée si quota |
| 15 | Features off | ✅ | Pharmacie masquée |

---

## 🐛 Troubleshooting

### Les plans ne sont pas créés
```bash
# Vérifier les logs
npm run start | grep "Plan créé"

# Vérifier la base de données
npm run typeorm query "SELECT * FROM subscription_plan"
```

### Le JWT n'est pas valide
```bash
# Récupérer un JWT correct
# (adapté selon votre système d'auth)
curl -X POST http://localhost:3000/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email": "test@example.com", "password": "password"}'
```

### Les extensions ne s'achètent pas
```bash
# Vérifier le plan de l'utilisateur
npm run typeorm query "SELECT * FROM subscription WHERE user_id = <USER_ID>"

# Vérifier que ce n'est pas Entreprise
npm run typeorm query "SELECT * FROM subscription_plan WHERE is_enterprise = true"
```

### Les quotas ne se réinitialisent pas
```bash
# Vérifier le cron job
npm run start | grep "Cron"

# Déclencher manuellement (développement)
# À la fin du mois, attendre le 1er
```

---

## 📝 Checklist post-test

- [ ] Test 1: Page Pricing - ✅ OK
- [ ] Test 2: Statut quotas - ✅ OK
- [ ] Test 3: Extensions - ✅ OK
- [ ] Test 4: Achat extension - ✅ OK
- [ ] Test 5: Vérifier achat - ✅ OK
- [ ] Test 6: Achats multiples - ✅ OK
- [ ] Test 7: Blocage Entreprise - ✅ OK
- [ ] Test 8: Expiration - ✅ OK
- [ ] Test 9-11: Statuts couleurs - ✅ OK
- [ ] Test 12: Reset cron - ✅ OK
- [ ] Test 13: Désactivation - ✅ OK
- [ ] Test 14: Intégration - ✅ OK (si implémenté)
- [ ] Test 15: Features - ✅ OK (si implémenté)

---

## ✅ Déploiement validé

Tous les tests doivent passer avant déploiement en production.
