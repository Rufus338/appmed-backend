# 🐛 ERREURS BACKEND IDENTIFIÉES DURANT LES TESTS

**Date:** 23 janvier 2026  
**Source:** Logs backend lors de l'exécution de `test-modules-complets.ps1`

---

## 🔴 ERREURS CRITIQUES À CORRIGER

### 1. **H3: GET /api/hospitalizations/stats/sorties-prevues - 500**

**Erreur:**
```
QueryFailedError: la colonne h.expecteddischargedate n'existe pas
```

**Fichier:** `src/hospitalization/hospitalization.service.ts:958`

**Cause:**
- La requête utilise `h.expectedDischargeDate` (camelCase)
- La colonne dans la base de données n'existe pas ou a un nom différent
- L'entité `Hospitalization` n'a pas de colonne `expectedDischargeDate` définie

**Solution:**
1. Vérifier le nom exact de la colonne dans la base de données
2. Soit ajouter la colonne `expectedDischargeDate` à l'entité et créer une migration
3. Soit corriger la requête pour utiliser le bon nom de colonne

**Code problématique:**
```typescript
.orderBy('h.expectedDischargeDate', 'ASC')
```

---

### 2. **F3: POST /api/hospitalization-followup/:id - 500**

**Erreur:**
```
QueryFailedError: une valeur NULL viole la contrainte NOT NULL de la colonne « notes » dans la relation « hospitalization_followup »
```

**Fichier:** `src/hospitalization/followup.service.ts:98`

**Cause:**
- Le champ `notes` est obligatoire (NOT NULL) dans la base de données
- Le DTO `CreateFollowUpDto` définit `notes` comme `@IsNotEmpty()` mais le script de test ne le fournit pas toujours

**Solution:**
- ✅ **Corrigé dans le script:** Ajout de `notes` dans le DTO de test
- ⚠️ **À vérifier:** S'assurer que le service gère correctement les cas où `notes` est vide

**Code problématique:**
```typescript
notes: createFollowUpDto.notes,  // Peut être undefined si non fourni
```

---

### 3. **Exports (CSV/PDF) - Erreur "Cannot set headers after they are sent"**

**Erreur:**
```
Error: Cannot set headers after they are sent to the client
at ServerResponse.setHeader
at versioning.interceptor.ts:54:20
```

**Endpoints affectés:**
- `GET /api/ordonnances/consultation/:id/export.csv`
- `GET /api/ordonnances/consultation/:id/export.pdf`
- `GET /api/examens/export?format=csv`
- `GET /api/examens/patient/:id/export?format=csv`
- `GET /api/examens/consultation/:id/export?format=csv`

**Cause:**
- Le `versioning.interceptor.ts` essaie de définir des headers après que la réponse a déjà été envoyée
- Les endpoints d'export utilisent `res.send()` ou `res.end()` directement, ce qui envoie la réponse
- L'interceptor essaie ensuite de modifier les headers, ce qui échoue

**Solution:**
1. Exclure les endpoints d'export du versioning interceptor
2. Ou modifier l'interceptor pour vérifier si les headers ont déjà été envoyés
3. Ou utiliser `@Res({ passthrough: false })` et gérer la réponse manuellement

**Fichier concerné:** `src/common/versioning/versioning.interceptor.ts:54`

---

### 4. **F6: POST /api/hospitalization-followup/analyze/:id - 500**

**Erreur:**
```
Error: Suivi non trouvé
at FollowUpIAService.analyzeExistingFollowup (followup-ia.service.ts:204:13)
```

**Cause:**
- Le script teste avec l'ID 1 qui n'existe pas
- Le service lance une erreur si le followup n'est pas trouvé

**Solution:**
- ⚠️ **Comportement attendu:** L'ID 1 n'existe pas, donc 404 serait plus approprié que 500
- Le script devrait utiliser un ID de followup réel après création

---

## ⚠️ ERREURS DE VALIDATION (400)

### 1. **C3: POST /api/consultations - 400**

**Cause probable:**
- `medecinId: 1` n'existe pas ou n'est pas valide pour cette structure
- Le service vérifie que le medecinId existe et appartient à la structure

**Solution:**
- ✅ **Corrigé dans le script:** Utilisation du staffId du staff connecté via `/api/staff/me`
- Le script récupère maintenant automatiquement le bon staffId

---

### 2. **E5: PATCH /api/examens/:id - 400**

**Cause:**
- Utilisation de `libelle` au lieu de `description` dans le DTO

**Solution:**
- ✅ **Corrigé dans le script:** `libelle` → `description`

---

### 3. **E7: PUT /api/examens/:id/valider - 400**

**Cause:**
- Structure DTO incorrecte: `avis` et `prescription` au lieu de `diagnosticsConfirmes` (array) et `priseEnCharge`

**Solution:**
- ✅ **Corrigé dans le script:** Structure DTO corrigée

---

## 📝 RECOMMANDATIONS

### Court terme
1. ✅ **Script corrigé** - Utilise maintenant le staffId du staff connecté
2. 🔧 **Backend - Hospitalization stats** - Corriger la requête `getSortiesPrevues`
3. 🔧 **Backend - Versioning interceptor** - Exclure les endpoints d'export ou gérer les réponses déjà envoyées
4. 🔧 **Backend - Followup service** - Vérifier que `notes` est toujours fourni ou rendre le champ nullable

### Moyen terme
1. Améliorer la gestion d'erreurs pour retourner 404 au lieu de 500 quand une ressource n'existe pas
2. Ajouter des validations plus explicites dans les DTOs
3. Documenter les champs obligatoires dans les DTOs avec des exemples

---

**Statut:** 🟡 **ERREURS IDENTIFIÉES - CORRECTIONS BACKEND NÉCESSAIRES**
