# 📋 RÉSUMÉ DES PERMISSIONS PAR RÔLE

## 🎭 Rôles Disponibles

1. **ADMIN_LOCAL** - Administrateur local (structure de santé)
2. **MEDECIN** - Médecin
3. **INFIRMIER** - Infirmier/Infirmière
4. **SECRETAIRE** - Secrétaire
5. **LABO** - Personnel de laboratoire
6. **PHARMACIEN** - Pharmacien
7. **ADMIN_GLOBAL** - Administrateur global (système)

---

## 📊 PERMISSIONS PAR MODULE

### 🔐 **AUTHENTIFICATION** (`/api/auth`)
- **Tous les rôles** : Connexion unifiée (`unified-login`), Refresh token (`refresh`)
- **Aucun guard** : Endpoints publics

---

### 👥 **PATIENTS** (`/api/patients`)

| Action | ADMIN_LOCAL | MEDECIN | INFIRMIER | SECRETAIRE | LABO | PHARMACIEN |
|--------|-------------|---------|-----------|------------|------|------------|
| **Créer** | ✅ | ✅ | ❌ | ✅ | ❌ | ❌ |
| **Lister** | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| **Voir détails** | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| **Modifier** | ✅ | ✅ | ❌ | ✅ | ❌ | ❌ |
| **Archiver/Supprimer** | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **Transférer** | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| **Exporter CSV** | ✅ | ✅ | ❌ | ✅ | ❌ | ❌ |
| **Statistiques** | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| **Historique** | ✅ | ✅ | ✅ | ❌ | ✅ | ❌ |
| **Recherche avancée** | ✅ | ✅ | ✅ | ❌ | ✅ | ✅ |

---

### 🏥 **CONSULTATIONS** (`/api/consultations`)

| Action | ADMIN_LOCAL | MEDECIN | INFIRMIER | SECRETAIRE | LABO | PHARMACIEN |
|--------|-------------|---------|-----------|------------|------|------------|
| **Créer** | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ |
| **Lister** | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ |
| **Voir détails** | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| **Modifier** | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ |
| **Supprimer** | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **Valider** | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| **Voir examens** | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| **Voir ordonnances** | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |

---

### 💊 **ORDONNANCES** (`/api/ordonnances`)

| Action | ADMIN_LOCAL | MEDECIN | INFIRMIER | SECRETAIRE | LABO | PHARMACIEN |
|--------|-------------|---------|-----------|------------|------|------------|
| **Créer** | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ |
| **Créer (suivi hosp.)** | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ |
| **Lister** | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| **Voir détails** | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| **Modifier** | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ |
| **Supprimer** | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **Exporter CSV** | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ |
| **Exporter PDF** | ✅ | ✅ | ✅ | ❌ | ✅ | ✅ |
| **Voir médicaments** | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |

---

### 🔬 **EXAMENS** (`/api/examens`)

| Action | ADMIN_LOCAL | MEDECIN | INFIRMIER | SECRETAIRE | LABO | PHARMACIEN |
|--------|-------------|---------|-----------|------------|------|------------|
| **Créer** | ✅ | ✅ | ✅ | ❌ | ✅ | ❌ |
| **Créer (suivi hosp.)** | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ |
| **Lister** | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| **Voir détails** | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| **Modifier** | ✅ | ✅ | ✅ | ❌ | ✅ | ❌ |
| **Supprimer** | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **Valider** | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| **Mettre à jour résultats** | ✅ | ✅ | ✅ | ❌ | ✅ | ❌ |
| **Upload fichiers résultats** | ✅ | ✅ | ✅ | ❌ | ✅ | ❌ |
| **Interprétation IA** | ✅ | ✅ | ❌ | ❌ | ✅ | ❌ |
| **Exporter (CSV/PDF/XLSX)** | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| **Voir fichiers** | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ |
| **Télécharger fichiers** | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ |
| **Supprimer fichiers** | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ |

---

### 🏥 **HOSPITALISATIONS** (`/api/hospitalizations`)

| Action | ADMIN_LOCAL | MEDECIN | INFIRMIER | SECRETAIRE | LABO | PHARMACIEN |
|--------|-------------|---------|-----------|------------|------|------------|
| **Créer** | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ |
| **Lister** | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| **Voir détails** | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| **Modifier** | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ |
| **Supprimer** | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **Statistiques par département** | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| **Patients hospitalisés** | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |

---

### ⚕️ **ACTES CHIRURGICAUX** (`/api/acte-chirurgical`)

| Action | ADMIN_LOCAL | MEDECIN | INFIRMIER | SECRETAIRE | LABO | PHARMACIEN |
|--------|-------------|---------|-----------|------------|------|------------|
| **Créer** | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ |
| **Lister** | ✅ | ✅ | ✅ | ❌ | ❌ | ✅ |
| **Voir détails** | ✅ | ✅ | ✅ | ❌ | ❌ | ✅ |
| **Modifier** | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ |
| **Supprimer** | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **Valider** | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ |

---

### 👨‍⚕️ **STAFF** (`/api/staff`)

| Action | ADMIN_LOCAL | MEDECIN | INFIRMIER | SECRETAIRE | LABO | PHARMACIEN |
|--------|-------------|---------|-----------|------------|------|------------|
| **Créer (register)** | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **Lister** | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| **Voir profil (me)** | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| **Voir détails** | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| **Modifier (self-only)** | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| **Supprimer/Archiver** | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **Statistiques** | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **Changer rôle** | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **Activer/Désactiver** | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **Upload photo** | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| **Supprimer photo** | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |

---

### 🏢 **DÉPARTEMENTS** (`/api/department`)

| Action | ADMIN_LOCAL | MEDECIN | INFIRMIER | SECRETAIRE | LABO | PHARMACIEN |
|--------|-------------|---------|-----------|------------|------|------------|
| **Lister** | ✅ | ✅ | ✅ | ✅ | ❌ | ❌ |
| **Voir détails** | ✅ | ✅ | ✅ | ✅ | ❌ | ❌ |
| **Statistiques hosp.** | ✅ | ✅ | ✅ | ✅ | ❌ | ❌ |
| **Statistiques consultations** | ✅ | ✅ | ✅ | ✅ | ❌ | ❌ |
| **Statistiques file d'attente** | ✅ | ✅ | ✅ | ✅ | ❌ | ❌ |
| **Statistiques complètes** | ✅ | ✅ | ✅ | ✅ | ❌ | ❌ |
| **Consultations par dept** | ✅ | ✅ | ✅ | ✅ | ❌ | ❌ |
| **Toutes consultations** | ✅ | ✅ | ✅ | ✅ | ❌ | ❌ |
| **Initialiser (seed)** | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **Supprimer tous** | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |

---

### 💰 **FACTURATION** (`/api/facturation`)

| Action | ADMIN_LOCAL | MEDECIN | INFIRMIER | SECRETAIRE | LABO | PHARMACIEN |
|--------|-------------|---------|-----------|------------|------|------------|
| **Créer facture** | ✅ | ❌ | ❌ | ✅ | ❌ | ❌ |
| **Lister factures** | ✅ | ✅ | ❌ | ✅ | ❌ | ✅ |
| **Voir détails facture** | ✅ | ✅ | ❌ | ✅ | ❌ | ✅ |
| **Modifier facture** | ✅ | ❌ | ❌ | ✅ | ❌ | ✅ |
| **Supprimer facture** | ✅ | ❌ | ❌ | ❌ | ❌ | ✅ |
| **Valider facture** | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **Générer depuis dispensation** | ✅ | ❌ | ❌ | ✅ | ❌ | ✅ |
| **Enregistrer paiement** | ✅ | ❌ | ❌ | ✅ | ❌ | ✅ |
| **Voir paiements** | ✅ | ❌ | ❌ | ✅ | ❌ | ✅ |
| **Appliquer remise** | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **Exporter PDF** | ✅ | ✅ | ❌ | ✅ | ❌ | ❌ |
| **Voir tarifs** | ✅ | ✅ | ❌ | ✅ | ❌ | ❌ |
| **Voir assurances** | ✅ | ❌ | ❌ | ✅ | ❌ | ✅ |
| **Statistiques** | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |

---

### 💊 **PHARMACIE** (`/api/pharmacie`)

| Action | ADMIN_LOCAL | MEDECIN | INFIRMIER | SECRETAIRE | LABO | PHARMACIEN |
|--------|-------------|---------|-----------|------------|------|------------|
| **Créer médicament** | ✅ | ❌ | ❌ | ✅ | ❌ | ✅ |
| **Lister médicaments** | ✅ | ✅ | ✅ | ✅ | ❌ | ✅ |
| **Voir détails médicament** | ✅ | ✅ | ✅ | ✅ | ❌ | ✅ |
| **Modifier médicament** | ✅ | ❌ | ❌ | ❌ | ❌ | ✅ |
| **Supprimer médicament** | ✅ | ❌ | ❌ | ❌ | ❌ | ✅ |
| **Voir stocks** | ✅ | ✅ | ✅ | ✅ | ❌ | ✅ |
| **Alertes stocks faibles** | ✅ | ❌ | ❌ | ✅ | ❌ | ✅ |
| **Créer entrée stock** | ✅ | ❌ | ❌ | ✅ | ❌ | ✅ |
| **Valider entrée stock** | ✅ | ❌ | ❌ | ❌ | ❌ | ✅ |
| **Créer dispensation** | ✅ | ✅ | ✅ | ❌ | ❌ | ✅ |
| **Effectuer dispensation** | ✅ | ❌ | ✅ | ❌ | ❌ | ✅ |
| **Voir dispensations** | ✅ | ✅ | ✅ | ❌ | ❌ | ✅ |
| **Voir inventaires** | ✅ | ❌ | ❌ | ✅ | ❌ | ✅ |
| **Voir sorties** | ✅ | ❌ | ❌ | ✅ | ❌ | ✅ |

---

### 📊 **DASHBOARD** (`/api/dashboard`)

| Action | ADMIN_LOCAL | MEDECIN | INFIRMIER | SECRETAIRE | LABO | PHARMACIEN |
|--------|-------------|---------|-----------|------------|------|------------|
| **Vue globale** | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| **Activité par rôle** | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **Hospitalisations par dept** | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| **Dashboard principal** | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| **Statistiques** | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |

---

### 📝 **AUDIT** (`/api/audit`)

| Action | ADMIN_LOCAL | MEDECIN | INFIRMIER | SECRETAIRE | LABO | PHARMACIEN |
|--------|-------------|---------|-----------|------------|------|------------|
| **Voir tous les logs** | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **Voir actions personnelles** | ✅ | ✅ | ✅ | ✅ | ❌ | ✅ |

---

## 🔑 RÈGLES GÉNÉRALES

### **ADMIN_LOCAL** (Administrateur local)
- ✅ **Accès complet** à toutes les fonctionnalités de sa structure
- ✅ Peut gérer le personnel (créer, modifier, supprimer, changer rôles)
- ✅ Peut supprimer/archiver des ressources
- ✅ Accès aux statistiques et rapports complets
- ✅ Peut initialiser les départements
- ✅ Accès aux logs d'audit complets

### **MEDECIN** (Médecin)
- ✅ Accès à la plupart des fonctionnalités médicales
- ✅ Peut créer/modifier consultations, examens, ordonnances
- ✅ Peut valider consultations et examens
- ✅ Peut créer des actes chirurgicaux
- ✅ Peut voir la liste du staff
- ❌ Ne peut pas supprimer des ressources (sauf ses propres consultations non validées)
- ❌ Ne peut pas gérer le personnel

### **INFIRMIER** (Infirmier/Infirmière)
- ✅ Accès aux consultations, examens, ordonnances (lecture)
- ✅ Peut créer consultations, examens, ordonnances
- ✅ Peut modifier consultations et ordonnances
- ✅ Peut créer des actes chirurgicaux
- ✅ Peut gérer les hospitalisations
- ❌ Ne peut pas valider consultations/examens
- ❌ Ne peut pas supprimer des ressources
- ❌ Accès limité aux statistiques

### **SECRETAIRE**
- ✅ Accès principalement en lecture
- ✅ Peut créer/modifier patients
- ✅ Peut créer factures et gérer paiements
- ✅ Peut voir consultations, examens, ordonnances
- ✅ Peut gérer les médicaments (création)
- ❌ Ne peut pas créer consultations/examens
- ❌ Ne peut pas valider des ressources
- ❌ Accès limité aux modifications

### **LABO** (Personnel de laboratoire)
- ✅ Accès complet aux examens (création, modification, validation)
- ✅ Peut voir consultations, patients, ordonnances
- ✅ Peut créer et modifier des examens
- ✅ Peut utiliser l'interprétation IA
- ❌ Ne peut pas créer consultations
- ❌ Ne peut pas valider consultations
- ❌ Accès limité aux autres modules

### **PHARMACIEN**
- ✅ Accès complet à la pharmacie (médicaments, stocks, dispensations)
- ✅ Peut voir consultations, ordonnances, examens
- ✅ Peut gérer les factures
- ✅ Peut voir les actes chirurgicaux
- ❌ Ne peut pas créer consultations/examens
- ❌ Ne peut pas valider consultations
- ❌ Accès limité aux modifications médicales

---

## 🚨 NOTES IMPORTANTES

1. **Isolation des données** : Tous les accès sont limités aux données de la structure (`userId`) du staff connecté
2. **Self-only** : Certaines actions (modifier son profil, upload photo) sont limitées à soi-même
3. **Validation** : Seuls les médecins et admins peuvent valider consultations et examens
4. **Suppression** : Seuls les admins locaux peuvent supprimer/archiver des ressources
5. **Audit** : Seuls les admins locaux peuvent voir tous les logs d'audit
6. **Staff virtuel** : Les structures connectées directement (USER tokens) sont traitées comme `ADMIN_LOCAL` virtuel

---

## 📌 ENDPOINTS PUBLICS (Sans authentification)

- `/api/auth/unified-login` - Connexion
- `/api/auth/refresh` - Refresh token
- `/api/health` - Health check
- `/api/docs` - Documentation Swagger

---

*Dernière mise à jour : 2025-11-25*

