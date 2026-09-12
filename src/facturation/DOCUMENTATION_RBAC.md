# 📋 Documentation RBAC — Mediqora SIH

> Version : 1.1.0  
> Date : 30 juillet 2026  
> Synchronisé Frontend ↔ Backend

---

## 1. Rôles disponibles (19 rôles + 5 legacy)

### Pôle Direction (niveaux 12-9)

| Rôle | Code | Niveau | Accès |
|------|------|--------|-------|
| **SUPER_ADMIN** | `SUPER_ADMIN` | 12 | **Accès total** — tous les modules, toutes les actions, gestion utilisateurs, paramètres système |
| **ADMIN_HOPITAL** | `ADMIN_HOPITAL` | 10 | Administration hôpital, RH, finances, configuration |
| **MEDECIN_DIRECTEUR** | `MEDECIN_DIRECTEUR` | 9 | Direction médicale, validation, statistiques globales |

### Pôle Médical (niveaux 8-1)

| Rôle | Code | Niveau | Accès |
|------|------|--------|-------|
| **MEDECIN_CHEF_SERVICE** | `MEDECIN_CHEF_SERVICE` | 8 | Chef de service : supervision équipe, approbation |
| **MEDECIN_SUPERVISEUR** | `MEDECIN_SUPERVISEUR` | 7 | Praticien superviseur : formation internes |
| **MEDECIN_SIMPLE** | `MEDECIN_SIMPLE` | 4 | Praticien : consultations, prescriptions, examens |
| **MEDECIN_STAGIAIRE** | `MEDECIN_STAGIAIRE` | 1 | Interne/FFI : lecture + création sous supervision |

### Pôle Soins Infirmiers (niveaux 6-1)

| Rôle | Code | Niveau | Accès |
|------|------|--------|-------|
| **INFIRMIER_CHEF** | `INFIRMIER_CHEF` | 6 | Cadre de santé : coordination équipe, validation |
| **INFIRMIER_SUPERVISEUR** | `INFIRMIER_SUPERVISEUR` | 5 | IDE coordinateur : supervision soins |
| **INFIRMIER_SIMPLE** | `INFIRMIER_SIMPLE` | 3 | IDE : soins, administration médicaments |
| **INFIRMIER_STAGIAIRE** | `INFIRMIER_STAGIAIRE` | 1 | Élève infirmier : sous supervision |
| **AIDE_SOIGNANT** | `AIDE_SOIGNANT` | 2 | Aide-soignant : soins de base |

### Pôle Médico-Technique (niveaux 5-3)

| Rôle | Code | Niveau | Accès |
|------|------|--------|-------|
| **PHARMACIEN** | `PHARMACIEN` | 5 | Gestion médicaments, stocks, dispensations, ventes |
| **LABORANTIN** | `LABORANTIN` | 3 | Biologiste : validation résultats, rapports |
| **TECHNICIEN_LABO** | `TECHNICIEN_LABO` | 3 | Technicien : saisie résultats, exécution |

### Pôle Administratif (niveaux 3-2)

| Rôle | Code | Niveau | Accès |
|------|------|--------|-------|
| **SECRETAIRE** | `SECRETAIRE` | 2 | Gestion administrative, rendez-vous, dossiers |
| **RECEPTIONNISTE** | `RECEPTIONNISTE` | 2 | Accueil, orientation, caisse |
| **CAISSIER** | `CAISSIER` | 2 | Encaissements, caisse, reçus |
| **COMPTABLE** | `COMPTABLE` | 3 | Comptabilité, rapports financiers, clôtures |

---

## 2. Permissions par module

### Consultation

| Action | Rôles autorisés |
|--------|----------------|
| Créer | `SUPER_ADMIN`, Médecins seniors (4), Infirmiers seniors (3) |
| Lire | Tous les rôles cliniques (19) |
| Modifier | Médecins seniors (4), Infirmiers seniors (3) |
| Valider | `SUPER_ADMIN`, Médecins seniors (4) |
| Supprimer | `SUPER_ADMIN`, `ADMIN_HOPITAL`, `MEDECIN_DIRECTEUR` |

### Ordonnance

| Action | Rôles autorisés |
|--------|----------------|
| Créer | `SUPER_ADMIN`, Médecins seniors (4), Infirmiers seniors (3), `PHARMACIEN` |
| Lire | Tous les rôles cliniques (19) |
| Modifier | Créateurs |
| Supprimer | `SUPER_ADMIN`, `ADMIN_HOPITAL`, `MEDECIN_DIRECTEUR` |
| Prescrire | `SUPER_ADMIN`, Médecins seniors (4) |

### Examens (Labo + Imagerie)

| Action | Rôles autorisés |
|--------|----------------|
| Créer | `SUPER_ADMIN`, Médecins (4), Infirmiers seniors (3) |
| Lire | Tous les rôles cliniques (19) |
| Modifier | `SUPER_ADMIN`, Médecins (4), Infirmiers seniors (3), `LABORANTIN`, `TECHNICIEN_LABO` |
| Supprimer | `SUPER_ADMIN`, `ADMIN_HOPITAL`, `MEDECIN_DIRECTEUR` |
| Analyser | `SUPER_ADMIN`, Admin/Direction (3), Médecins (4), `LABORANTIN` |

### Hospitalisation

| Action | Rôles autorisés |
|--------|----------------|
| Créer | `SUPER_ADMIN`, Médecins (4) |
| Lire | Tous les rôles cliniques (19) |
| Modifier | `SUPER_ADMIN`, Médecins (4), Infirmiers seniors (3) |
| Supprimer | `SUPER_ADMIN`, `ADMIN_HOPITAL`, `MEDECIN_DIRECTEUR` |

### Suivis d'hospitalisation

| Action | Rôles autorisés |
|--------|----------------|
| Créer | `SUPER_ADMIN`, Médecins seniors (4), Infirmiers seniors (3), `PHARMACIEN` |
| Lire | Tous les rôles cliniques (19) |
| Modifier | Créateurs |

### Pharmacie

| Action | Rôles autorisés |
|--------|----------------|
| Créer médicament | `SUPER_ADMIN`, `MEDECIN_DIRECTEUR`, Infirmiers chefs (2), `PHARMACIEN` |
| Lire | Tous les rôles cliniques (19) |
| Modifier | `SUPER_ADMIN`, `MEDECIN_DIRECTEUR`, `PHARMACIEN` |
| Supprimer | **`SUPER_ADMIN` uniquement** |
| Gérer stocks | `SUPER_ADMIN`, `ADMIN_HOPITAL`, `MEDECIN_DIRECTEUR`, `PHARMACIEN`, `SECRETAIRE` |
| Dispenser | `SUPER_ADMIN`, Tous infirmiers (4), `PHARMACIEN` |

### Finances & Facturation

| Action | Rôles autorisés |
|--------|----------------|
| Créer | `SUPER_ADMIN`, `ADMIN_HOPITAL`, `CAISSIER`, `COMPTABLE`, `PHARMACIEN`, `RECEPTIONNISTE`, `SECRETAIRE` |
| Lire | `SUPER_ADMIN`, `ADMIN_HOPITAL`, `MEDECIN_DIRECTEUR`, `COMPTABLE`, `CAISSIER`, `PHARMACIEN`, `RECEPTIONNISTE`, `SECRETAIRE` |
| Modifier | `SUPER_ADMIN`, `ADMIN_HOPITAL`, `COMPTABLE`, `CAISSIER`, `PHARMACIEN`, `RECEPTIONNISTE`, `SECRETAIRE` |
| Valider | `SUPER_ADMIN`, `ADMIN_HOPITAL`, `COMPTABLE`, `CAISSIER` |
| Remise | `SUPER_ADMIN`, `ADMIN_HOPITAL`, `MEDECIN_DIRECTEUR`, `COMPTABLE` |
| Supprimer | **`SUPER_ADMIN` uniquement** |
| Rembourser | `SUPER_ADMIN`, `ADMIN_HOPITAL`, `COMPTABLE` |
| Gérer cautions | `SUPER_ADMIN`, `ADMIN_HOPITAL`, `COMPTABLE`, `CAISSIER` |
| Rapports | `SUPER_ADMIN`, `ADMIN_HOPITAL`, `COMPTABLE`, `MEDECIN_DIRECTEUR` |
| Exporter | `SUPER_ADMIN`, `ADMIN_HOPITAL`, `COMPTABLE` |

### Personnel (Staff)

| Action | Rôles autorisés |
|--------|----------------|
| Gérer | `SUPER_ADMIN`, `ADMIN_HOPITAL`, `MEDECIN_DIRECTEUR` |
| Lire | `SUPER_ADMIN`, `ADMIN_HOPITAL`, `MEDECIN_DIRECTEUR` |

---

## 3. Permissions métier (résumé par rôle)

| Rôle | Consultations | Ordonnances | Examens | Hospitalisation | Pharmacie | Finances | Staff |
|------|:---:|:---:|:---:|:---:|:---:|:---:|:---:|
| **SUPER_ADMIN** | ✅✅✅✅✅ | ✅✅✅✅✅ | ✅✅✅✅✅ | ✅✅✅✅ | ✅✅✅✅✅ | ✅✅✅✅✅✅✅✅✅ | ✅✅ |
| ADMIN_HOPITAL | ❌✅❌✅❌ | ❌✅❌✅❌ | ❌✅❌✅❌ | ❌✅❌✅ | ❌✅❌❌✅ | ✅✅✅✅❌✅✅✅ | ✅✅ |
| MEDECIN_DIRECTEUR | ✅✅✅✅✅ | ✅✅✅✅✅ | ✅✅✅✅✅ | ✅✅✅✅ | ✅✅✅❌✅ | ❌✅❌✅❌❌✅❌ | ✅✅ |
| MEDECIN_CHEF_SERVICE | ✅✅✅❌✅ | ✅✅✅❌✅ | ✅✅✅❌✅ | ✅✅✅❌ | ❌✅❌❌❌ | ❌✅❌❌❌❌❌❌ | ❌❌ |
| MEDECIN_SUPERVISEUR | ✅✅✅❌✅ | ✅✅✅❌✅ | ✅✅✅❌✅ | ✅✅✅❌ | ❌✅❌❌❌ | ❌✅❌❌❌❌❌❌ | ❌❌ |
| MEDECIN_SIMPLE | ✅✅✅❌✅ | ✅✅✅❌✅ | ✅✅✅❌✅ | ✅✅✅❌ | ❌✅❌❌❌ | ❌✅❌❌❌❌❌❌ | ❌❌ |
| MEDECIN_STAGIAIRE | ❌✅❌❌❌ | ❌✅❌❌❌ | ❌✅❌❌❌ | ❌✅❌❌ | ❌✅❌❌❌ | ❌✅❌❌❌❌❌❌ | ❌❌ |
| INFIRMIER_CHEF | ✅✅✅❌❌ | ✅✅✅❌❌ | ✅✅✅❌❌ | ❌✅✅❌ | ✅✅✅❌✅ | ❌✅❌❌❌❌❌❌ | ❌❌ |
| INFIRMIER_SUPERVISEUR | ✅✅✅❌❌ | ✅✅✅❌❌ | ✅✅✅❌❌ | ❌✅✅❌ | ✅✅✅❌✅ | ❌✅❌❌❌❌❌❌ | ❌❌ |
| INFIRMIER_SIMPLE | ✅✅✅❌❌ | ✅✅✅❌❌ | ✅✅✅❌❌ | ❌✅✅❌ | ❌✅❌❌✅ | ❌✅❌❌❌❌❌❌ | ❌❌ |
| INFIRMIER_STAGIAIRE | ❌✅❌❌❌ | ❌✅❌❌❌ | ❌✅❌❌❌ | ❌✅❌❌ | ❌✅❌❌✅ | ❌✅❌❌❌❌❌❌ | ❌❌ |
| AIDE_SOIGNANT | ❌✅❌❌❌ | ❌✅❌❌❌ | ❌✅❌❌❌ | ❌✅❌❌ | ❌✅❌❌❌ | ❌✅❌❌❌❌❌❌ | ❌❌ |
| PHARMACIEN | ❌✅❌❌❌ | ✅✅✅❌❌ | ❌✅❌❌❌ | ❌✅❌❌ | ✅✅✅✅✅ | ✅✅✅❌❌❌✅❌ | ❌❌ |
| LABORANTIN | ❌✅❌❌❌ | ❌✅❌❌❌ | ❌✅✅❌✅ | ❌✅❌❌ | ❌✅❌❌❌ | ❌✅❌❌❌❌❌❌ | ❌❌ |
| TECHNICIEN_LABO | ❌✅❌❌❌ | ❌✅❌❌❌ | ❌✅✅❌❌ | ❌✅❌❌ | ❌✅❌❌❌ | ❌✅❌❌❌❌❌❌ | ❌❌ |
| SECRETAIRE | ❌✅❌❌❌ | ❌✅❌❌❌ | ❌✅❌❌❌ | ❌✅❌❌ | ❌✅❌❌✅ | ✅✅✅❌❌❌❌❌ | ❌❌ |
| RECEPTIONNISTE | ❌✅❌❌❌ | ❌✅❌❌❌ | ❌✅❌❌❌ | ❌✅❌❌ | ❌✅❌❌❌ | ✅✅✅❌❌❌❌❌ | ❌❌ |
| CAISSIER | ❌✅❌❌❌ | ❌✅❌❌❌ | ❌✅❌❌❌ | ❌✅❌❌ | ❌✅❌❌❌ | ✅✅✅✅❌✅✅❌ | ❌❌ |
| COMPTABLE | ❌✅❌❌❌ | ❌✅❌❌❌ | ❌✅❌❌❌ | ❌✅❌❌ | ❌✅❌❌❌ | ✅✅✅✅✅✅✅✅ | ❌❌ |

**Légende :** Créer · Lire · Modifier · Supprimer · Valider · Prescrire · Analyser · Admin · Dispenser · Stocks · Rembourser · Cautions · Rapports · Exporter · Staff

---

## 4. Architecture technique

### Backend

```
app.module.ts
  └── EventEmitterModule.forRoot()  (global unique)
  └── FacturationModule

Chaque controller utilise :
  @RequiredRoles(...BILLING_CREATE_ROLES)

Guards :
  RoleBasedGuard   → Vérifie @RequiredRoles() + bypass SUPER_ADMIN
  RolesInternesGuard → Vérifie @RolesInternes() + bypass SUPER_ADMIN
  StaffUnifiedGuard → Vérifie staff JWT + rôles
```

### Frontend

```
usePermissions()  → Hook central avec bypass SUPER_ADMIN
useFacturationPermissions() → Vérifications BILLING_*_ROLES
PermissionGuard   → Wrapper UI (boutons, sections)
ProtectedRoute    → Vérifie token + canAccessRoute()
Sidebar           → Menu filtré par rôle
```

### Source de vérité

| Fichier | Rôle |
|---------|------|
| `backend: src/staff/entities/membership-role.entity.ts` | Enum `StaffRole` (19 rôles) |
| `backend: src/staff/permissions/role-groups.ts` | Groupes `BILLING_*_ROLES`, `CLINICAL_*_ROLES`... |
| `frontend: src/types/permissions.ts` | Enum `StaffRole` synchronisée |
| `frontend: src/types/roleGroups.ts` | Groupes synchronisés avec le backend |

---

## 5. Règles d'or

1. **SUPER_ADMIN bypass** — Le `SUPER_ADMIN` a accès à TOUT sans vérification de groupe. Implémenté dans les guards backend ET le hook frontend.
2. **Aucune route accessible sans @RequiredRoles()** — Toute nouvelle route DOIT avoir un décorateur de rôles.
3. **Boutons masqués côté frontend** — Utiliser `usePermissions().hasPermission()` ou `<PermissionGuard>`.
4. **Backend toujours protégé** — Même si le bouton est masqué, la route API DOIT vérifier les rôles.
5. **Un seul rôle actif par membership** — On remplace, on n'empile pas.
6. **Groupes centralisés** — Jamais de rôle en dur dans les controllers, utiliser les constantes `*_ROLES`.