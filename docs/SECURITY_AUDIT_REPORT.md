# 🔒 RAPPORT D'AUDIT DE SÉCURITÉ - SYSTÈME DE PERMISSIONS & MULTI-TENANCY

**Date** : 2025-11-25  
**Auditeur** : Expert Backend NestJS + Cybersécurité  
**Version** : 1.0

---

## 📋 EXECUTIVE SUMMARY

Cet audit a identifié **plusieurs failles critiques** dans l'isolation multi-tenant et le système de permissions. Des corrections systématiques sont nécessaires pour garantir la sécurité des données.

### 🚨 PROBLÈMES CRITIQUES DÉTECTÉS

1. **Isolation tenant incomplète** dans plusieurs services
2. **Vérifications de propriété manquantes** dans les requêtes TypeORM
3. **Permissions non alignées** avec PERMISSIONS_BY_ROLE.md dans certains controllers
4. **Vérifications d'autorisation insuffisantes** dans les services

---

## 🔍 PROBLÈMES DÉTAILLÉS PAR MODULE

### 1. ORDONNANCES (`ordonnance.service.ts`)

#### ❌ Problème 1.1 : `getOrdonnancesByConsultationId`
**Ligne** : 23-54  
**Sévérité** : 🔴 CRITIQUE  
**Description** : La méthode récupère les ordonnances d'une consultation sans vérifier que la consultation appartient au tenant (`userId`).

```typescript
// ❌ ACTUEL - VULNÉRABLE
const ordonnances = await this.ordonnanceRepo.find({
  where: { consultation: { id: consultationId } },
  // ❌ Pas de vérification que consultation.user.id === userId
});
```

**Impact** : Un staff peut accéder aux ordonnances d'une consultation d'un autre tenant.

**Correction requise** :
```typescript
// ✅ CORRIGÉ - SÉCURISÉ
const consultation = await this.consultationRepo.findOne({
  where: { 
    id: consultationId,
    user: { id: userId } // ✅ Vérification tenant
  }
});
if (!consultation) {
  throw new NotFoundException('Consultation non trouvée ou accès refusé');
}
const ordonnances = await this.ordonnanceRepo.find({
  where: { 
    consultation: { id: consultationId },
    consultation: { user: { id: userId } } // ✅ Double vérification
  },
  // ...
});
```

#### ❌ Problème 1.2 : `getOrdonnancesByPatientId`
**Ligne** : 57-90  
**Sévérité** : 🔴 CRITIQUE  
**Description** : Ne vérifie pas que le patient appartient au tenant.

**Correction requise** : Ajouter `cp.user.id = :userId` dans la clause WHERE.

#### ❌ Problème 1.3 : `getOne`
**Ligne** : 360-385  
**Sévérité** : 🔴 CRITIQUE  
**Description** : Ne vérifie pas le tenant avant de retourner l'ordonnance.

**Correction requise** : Vérifier que l'ordonnance appartient au tenant via consultation ou hospitalization.

#### ❌ Problème 1.4 : `remove`
**Ligne** : 388-391  
**Sévérité** : 🔴 CRITIQUE  
**Description** : Supprime sans vérifier le tenant.

**Correction requise** : Vérifier le tenant avant suppression.

---

### 2. EXAMENS (`examens.service.ts`)

#### ❌ Problème 2.1 : `createForFollowUp`
**Ligne** : 75  
**Sévérité** : 🔴 CRITIQUE  
**Description** : Vérification incorrecte du tenant.

```typescript
// ❌ ACTUEL - INCORRECT
const isStaffMember = followUp.staff?.id === userId || followUp.staff?.user?.id === userId;
```

**Correction requise** :
```typescript
// ✅ CORRIGÉ
const followUp = await this.followUpRepo.findOne({
  where: { 
    id: followUpId,
    hospitalization: {
      patient: {
        user: { id: userId } // ✅ Vérification tenant
      }
    }
  },
  relations: ['hospitalization', 'hospitalization.patient', 'hospitalization.patient.user', 'staff'],
});
if (!followUp) {
  throw new NotFoundException('Suivi non trouvé ou accès refusé');
}
```

---

### 3. CONSULTATIONS (`consultation.service.ts`)

#### ⚠️ Problème 3.1 : Vérifications partielles
**Sévérité** : 🟡 MOYEN  
**Description** : Certaines méthodes vérifient le tenant, mais pas toutes de manière systématique.

**Recommandation** : Standardiser toutes les requêtes avec vérification tenant.

---

### 4. ACTES CHIRURGICAUX (`acte-chirurgical.service.ts`)

#### ✅ Points positifs
- La méthode `ensureStaffInStructure` vérifie correctement le tenant
- Les vérifications sont présentes dans la plupart des méthodes

**Recommandation** : Maintenir ce niveau de sécurité.

---

## 🛠️ PLAN DE CORRECTION

### Phase 1 : Guards et Infrastructure ✅
- [x] Créer `TenantOwnershipGuard`
- [x] Créer décorateur `@TenantId()`

### Phase 2 : Correction des Services
- [ ] Corriger `ordonnance.service.ts`
- [ ] Corriger `examens.service.ts`
- [ ] Vérifier et corriger `consultation.service.ts`
- [ ] Vérifier et corriger `hospitalization.service.ts`
- [ ] Vérifier et corriger `facturation.service.ts`
- [ ] Vérifier et corriger `pharmacie.service.ts`

### Phase 3 : Vérification des Controllers
- [ ] Vérifier tous les controllers selon PERMISSIONS_BY_ROLE.md
- [ ] Corriger les permissions manquantes
- [ ] Ajouter les guards manquants

### Phase 4 : Tests de Sécurité
- [ ] Tests d'isolation tenant
- [ ] Tests de permissions par rôle
- [ ] Tests de cross-tenant access (doivent échouer)

---

## 📊 MATRICE DE CONFORMITÉ

| Module | Isolation Tenant | Permissions | Guards | Status |
|--------|------------------|-------------|--------|--------|
| Patients | ✅ | ✅ | ✅ | ✅ Conforme |
| Consultations | ⚠️ | ✅ | ✅ | ⚠️ À améliorer |
| Ordonnances | ❌ | ✅ | ✅ | ❌ Critique |
| Examens | ❌ | ✅ | ✅ | ❌ Critique |
| Hospitalisations | ⚠️ | ✅ | ✅ | ⚠️ À vérifier |
| Actes Chirurgicaux | ✅ | ✅ | ✅ | ✅ Conforme |
| Facturation | ⚠️ | ✅ | ✅ | ⚠️ À vérifier |
| Pharmacie | ⚠️ | ✅ | ✅ | ⚠️ À vérifier |

---

## 🔐 RECOMMANDATIONS GÉNÉRALES

1. **Toujours inclure `user: { id: userId }` dans les requêtes TypeORM**
2. **Vérifier le tenant avant toute opération CRUD**
3. **Utiliser `TenantOwnershipGuard` sur toutes les routes avec paramètre ID**
4. **Standardiser les vérifications de propriété dans tous les services**
5. **Ajouter des tests de sécurité pour chaque module**

---

*Rapport généré automatiquement - À mettre à jour après chaque correction*

