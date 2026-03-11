# 📋 Priorisation des Entités pour Mode Offline

## 🎯 Critères de Priorisation

1. **Criticité médicale** : Impact sur les soins aux patients
2. **Fréquence d'utilisation** : Utilisation quotidienne vs occasionnelle
3. **Dépendances** : Liens avec Patient/Consultation
4. **Taille des données** : Volume à synchroniser
5. **Besoin de synchronisation** : Urgence de la sync

---

## ✅ PRIORITÉ 1 : CRITIQUE (À Implémenter en Premier)

### **1. NurseObservation (Observations Infirmières)** ⭐⭐⭐⭐⭐ **NOUVEAU**

**Justification** :
- ✅ **Critique médical** : Constantes vitales et observations essentielles pour le suivi
- ✅ **Fréquence très élevée** : Plusieurs fois par jour par patient
- ✅ **Dépendance forte** : Lié à Patient et Staff (infirmier)
- ✅ **Urgence sync** : Données critiques pour le suivi médical
- ✅ **Complémentaire** : Complète HospitalizationFollowUp pour les structures sans hospitalisation

**Relations** :
- `ManyToOne` → Patient
- `ManyToOne` → Staff (infirmier)

**Opérations offline nécessaires** :
- ✅ Enregistrement des constantes vitales (température, tension, pouls, etc.)
- ✅ Observations cliniques
- ✅ Détection de valeurs anormales
- ✅ Alertes médicales
- ✅ Consultation des observations

**Taille estimée** : Petite (données structurées)

**Note** : **NOUVEAU MODULE** - Très pertinent pour le mode offline !

---

### **2. NurseAction (Actions Infirmières)** ⭐⭐⭐⭐⭐ **NOUVEAU**

**Justification** :
- ✅ **Critique médical** : Soins infirmiers essentiels (pansements, injections, etc.)
- ✅ **Fréquence élevée** : Actions quotidiennes multiples
- ✅ **Dépendance forte** : Lié à Patient et Staff
- ✅ **Urgence sync** : Traçabilité des soins importante

**Relations** :
- `ManyToOne` → Patient
- `ManyToOne` → Staff (infirmier)

**Opérations offline nécessaires** :
- ✅ Création d'action infirmière
- ✅ Mise à jour du statut (en cours, terminé, etc.)
- ✅ Enregistrement des complications
- ✅ Consultation des actions

**Taille estimée** : Petite (données textuelles)

**Note** : **NOUVEAU MODULE** - Essentiel pour le suivi des soins !

---

### **3. NurseMedicationAdministration (Administration de Médicaments)** ⭐⭐⭐⭐⭐ **NOUVEAU**

**Justification** :
- ✅ **Critique médical** : Traçabilité de l'administration de médicaments
- ✅ **Fréquence élevée** : Plusieurs fois par jour
- ✅ **Dépendance forte** : Lié à Patient, Ordonnance, Staff
- ✅ **Urgence sync** : Sécurité médicamenteuse critique

**Relations** :
- `ManyToOne` → Patient
- `ManyToOne` → Ordonnance
- `ManyToOne` → Staff (infirmier)

**Opérations offline nécessaires** :
- ✅ Enregistrement de l'administration
- ✅ Statut (administré, refusé, oublié, etc.)
- ✅ Traçabilité (lot, date péremption)
- ✅ Consultation des administrations

**Taille estimée** : Petite (données structurées)

**Note** : **NOUVEAU MODULE** - Sécurité médicamenteuse !

---

### **4. Examen (Examens)** ⭐⭐⭐⭐⭐

**Justification** :
- ✅ **Critique médical** : Résultats d'examens essentiels pour le diagnostic
- ✅ **Fréquence élevée** : Créés à chaque consultation
- ✅ **Dépendance forte** : Lié à Consultation et Patient
- ✅ **Urgence sync** : Résultats doivent être disponibles rapidement

**Relations** :
- `ManyToOne` → Consultation
- `ManyToOne` → Patient
- `ManyToOne` → Staff (prescripteur)

**Opérations offline nécessaires** :
- ✅ Création de demande d'examen
- ✅ Saisie de résultats
- ✅ Validation des résultats
- ✅ Consultation des résultats

**Taille estimée** : Moyenne (résultats textuels + fichiers)

---

### **5. Ordonnance** ⭐⭐⭐⭐⭐

**Justification** :
- ✅ **Critique médical** : Prescriptions essentielles pour le traitement
- ✅ **Fréquence élevée** : Créées à chaque consultation
- ✅ **Dépendance forte** : Lié à Consultation et Patient
- ✅ **Urgence sync** : Prescriptions doivent être disponibles immédiatement

**Relations** :
- `ManyToOne` → Consultation
- `ManyToOne` → Patient
- `ManyToOne` → Staff (prescripteur)

**Opérations offline nécessaires** :
- ✅ Création d'ordonnance
- ✅ Modification d'ordonnance
- ✅ Validation d'ordonnance
- ✅ Consultation des ordonnances

**Taille estimée** : Petite (liste de médicaments JSON)

---

### **6. Hospitalization (Hospitalisation)** ⭐⭐⭐⭐⭐

**Justification** :
- ✅ **Critique médical** : Gestion des hospitalisations essentielles
- ✅ **Fréquence élevée** : Pour les structures avec hospitalisation
- ✅ **Dépendance forte** : Lié à Patient, Consultation, Department
- ✅ **Urgence sync** : Suivi des patients hospitalisés critique

**Relations** :
- `ManyToOne` → Patient
- `ManyToOne` → Consultation (origine)
- `ManyToOne` → Department
- `ManyToOne` → Staff (médecin responsable)

**Opérations offline nécessaires** :
- ✅ Admission d'un patient
- ✅ Mise à jour du statut
- ✅ Ajout de notes médicales
- ✅ Plan de traitement
- ✅ Sortie du patient

**Taille estimée** : Moyenne (notes médicales textuelles)

---

### **7. HospitalizationFollowUp (Suivi d'Hospitalisation)** ⭐⭐⭐⭐⭐

**Justification** :
- ✅ **Critique médical** : Suivi quotidien des patients hospitalisés
- ✅ **Fréquence très élevée** : Plusieurs fois par jour par patient
- ✅ **Dépendance forte** : Lié à Hospitalization
- ✅ **Urgence sync** : Constantes vitales et observations critiques

**Relations** :
- `ManyToOne` → Hospitalization
- `ManyToOne` → Staff (infirmier/médecin)

**Opérations offline nécessaires** :
- ✅ Enregistrement des constantes vitales
- ✅ Notes infirmières
- ✅ Administration de médicaments
- ✅ Soins prodigués

**Taille estimée** : Petite (données structurées)

---

## ⭐ PRIORITÉ 2 : IMPORTANT (À Implémenter en Deuxième)

### **8. DailySchedule (Programme Journalier)** ⭐⭐⭐⭐ **NOUVEAU**

**Justification** :
- ✅ **Important organisationnel** : Planification des équipes et des services
- ✅ **Fréquence modérée** : Création/modification quotidienne
- ✅ **Dépendance forte** : Lié à Department, Staff, User
- ✅ **Urgence sync** : Modérée (peut attendre la reconnexion)

**Relations** :
- `ManyToOne` → User (structure)
- `ManyToOne` → Department
- `ManyToOne` → Staff (superviseur)
- `OneToMany` → ScheduleAssignment
- `OneToMany` → SurgicalBlockSchedule

**Opérations offline nécessaires** :
- ✅ Consultation du programme du jour
- ✅ Consultation des assignations
- ✅ Check-in/Check-out du personnel
- ⚠️ **Création/Modification** : Recommandé ONLINE uniquement (complexité workflow)

**Taille estimée** : Petite (métadonnées)

**Note** : **NOUVEAU MODULE** - Mode **LECTURE** offline recommandé, écriture online uniquement

---

### **9. ScheduleAssignment (Assignation du Personnel)** ⭐⭐⭐ **NOUVEAU**

**Justification** :
- ✅ **Important organisationnel** : Assignation du personnel aux créneaux
- ✅ **Fréquence modérée** : Modifications selon les besoins
- ✅ **Dépendance forte** : Lié à DailySchedule, Staff
- ✅ **Urgence sync** : Faible (peut attendre)

**Relations** :
- `ManyToOne` → DailySchedule
- `ManyToOne` → Staff

**Opérations offline nécessaires** :
- ✅ Consultation des assignations
- ✅ Check-in/Check-out (si programme actif)
- ⚠️ **Création/Modification** : Recommandé ONLINE uniquement

**Taille estimée** : Très petite (données simples)

**Note** : **NOUVEAU MODULE** - Mode **LECTURE** offline recommandé

---

### **10. SurgicalBlockSchedule (Programme Bloc Opératoire)** ⭐⭐⭐⭐ **NOUVEAU**

**Justification** :
- ✅ **Important médical** : Planification des interventions chirurgicales
- ✅ **Fréquence modérée** : Pour les services de chirurgie
- ✅ **Dépendance forte** : Lié à DailySchedule, Patient, Staff
- ✅ **Urgence sync** : Modérée (peut attendre)

**Relations** :
- `ManyToOne` → DailySchedule
- `ManyToOne` → Patient
- `ManyToOne` → Staff (chirurgien, anesthésiste, etc.)

**Opérations offline nécessaires** :
- ✅ Consultation du programme de bloc
- ✅ Mise à jour du statut (en cours, terminé)
- ✅ Consultation des horaires réels
- ⚠️ **Création/Modification** : Recommandé ONLINE uniquement (complexité)

**Taille estimée** : Petite (métadonnées)

**Note** : **NOUVEAU MODULE** - Mode **LECTURE** offline recommandé, écriture limitée

---

### **11. ActeChirurgical (Acte Chirurgical)** ⭐⭐⭐⭐

**Justification** :
- ✅ **Important médical** : Documentation des interventions chirurgicales
- ✅ **Fréquence modérée** : Pour les services de chirurgie
- ✅ **Dépendance forte** : Lié à Patient, Consultation
- ✅ **Urgence sync** : Documentation importante mais pas urgente

**Relations** :
- `ManyToOne` → Patient
- `ManyToOne` → Consultation (optionnel)
- `ManyToOne` → Staff (chirurgien)

**Opérations offline nécessaires** :
- ✅ Création d'acte chirurgical
- ✅ Documentation de l'intervention
- ✅ Validation de l'acte

**Taille estimée** : Grande (textes longs + fichiers)

---

### **12. WaitingQueue (File d'Attente)** ⭐⭐⭐⭐

**Justification** :
- ✅ **Important opérationnel** : Gestion de la file d'attente
- ✅ **Fréquence élevée** : Utilisé toute la journée
- ✅ **Dépendance forte** : Lié à Patient, Department
- ✅ **Urgence sync** : Modérée (peut attendre la reconnexion)

**Relations** :
- `ManyToOne` → Patient
- `ManyToOne` → Department
- `ManyToOne` → Staff (assigné)

**Opérations offline nécessaires** :
- ✅ Ajout d'un patient à la file
- ✅ Mise à jour de la position
- ✅ Changement de statut
- ✅ Consultation de la file

**Taille estimée** : Très petite (données simples)

---

### **13. Appointment (Rendez-vous)** ⭐⭐⭐

**Justification** :
- ✅ **Important organisationnel** : Planification des consultations
- ✅ **Fréquence modérée** : Création/modification de RDV
- ✅ **Dépendance forte** : Lié à Patient, Staff, Department
- ✅ **Urgence sync** : Faible (peut attendre)

**Relations** :
- `ManyToOne` → Patient
- `ManyToOne` → Staff
- `ManyToOne` → Department

**Opérations offline nécessaires** :
- ✅ Création de RDV
- ✅ Modification de RDV
- ✅ Annulation de RDV
- ✅ Consultation des RDV

**Taille estimée** : Petite (dates + métadonnées)

---

## 📚 PRIORITÉ 3 : RÉFÉRENCE (Lecture Seule - Cache)

### **8. Staff (Personnel)** ⭐⭐⭐

**Justification** :
- ✅ **Référence** : Liste du personnel pour les formulaires
- ✅ **Fréquence élevée** : Consultée souvent (sélection dans formulaires)
- ✅ **Dépendance** : Utilisée dans toutes les entités
- ✅ **Mode** : **LECTURE SEULE** en offline (pas de modification)

**Relations** :
- `ManyToOne` → User (structure)
- `ManyToOne` → Department

**Opérations offline nécessaires** :
- ✅ Consultation de la liste du personnel
- ✅ Recherche par nom/rôle
- ❌ Pas de création/modification offline

**Taille estimée** : Petite (données de référence)

**Note** : Cache complet au démarrage, mise à jour uniquement en online

---

### **9. Department (Département)** ⭐⭐⭐

**Justification** :
- ✅ **Référence** : Liste des départements pour les formulaires
- ✅ **Fréquence élevée** : Consultée souvent (sélection dans formulaires)
- ✅ **Dépendance** : Utilisée dans Consultation, Hospitalization, etc.
- ✅ **Mode** : **LECTURE SEULE** en offline (pas de modification)

**Relations** :
- `ManyToMany` → Staff

**Opérations offline nécessaires** :
- ✅ Consultation de la liste des départements
- ✅ Recherche par nom/type
- ❌ Pas de création/modification offline

**Taille estimée** : Très petite (données de référence)

**Note** : Cache complet au démarrage, mise à jour uniquement en online

---

### **10. DossierMedical (Dossier Médical)** ⭐⭐

**Justification** :
- ✅ **Agrégation** : Vue d'ensemble du patient
- ✅ **Fréquence modérée** : Consulté pour historique
- ✅ **Dépendance** : Agrégation de Consultation, Examen, etc.
- ✅ **Mode** : **LECTURE SEULE** en offline (généré automatiquement)

**Relations** :
- `ManyToOne` → Patient

**Opérations offline nécessaires** :
- ✅ Consultation du dossier médical
- ✅ Recherche dans l'historique
- ❌ Pas de création/modification offline (généré automatiquement)

**Taille estimée** : Grande (agrégation de toutes les données)

**Note** : Généré à la volée depuis les données locales

---

## ⚠️ PRIORITÉ 4 : NON RECOMMANDÉ (Trop Complexe ou Non Critique)

### **11. Facturation (Facture, Paiement)** ❌

**Justification** :
- ❌ **Non critique médical** : Gestion financière
- ❌ **Complexité** : Calculs de tarifs, remises, assurances
- ❌ **Risque** : Erreurs de facturation si offline
- ✅ **Recommandation** : **ONLINE UNIQUEMENT**

**Alternative** : Créer les factures en différé après reconnexion

---

### **12. Pharmacie (Stock, Dispensation)** ❌

**Justification** :
- ❌ **Non critique médical** : Gestion de stock
- ❌ **Complexité** : Inventaires, ruptures de stock, alertes
- ❌ **Risque** : Incohérences de stock si offline
- ✅ **Recommandation** : **ONLINE UNIQUEMENT** (ou mode lecture seule)

**Alternative** : Consultation du stock en lecture seule, pas de modification

---

### **13. MessageInterStructure (Messages Inter-Structures)** ❌

**Justification** :
- ❌ **Nécessite réseau** : Communication entre structures
- ❌ **Non critique** : Pas essentiel pour les soins directs
- ✅ **Recommandation** : **ONLINE UNIQUEMENT**

---

### **14. Audit (Audit Log)** ❌

**Justification** :
- ❌ **Non critique** : Traçabilité (peut être reconstruite)
- ❌ **Taille** : Volume important
- ✅ **Recommandation** : **ONLINE UNIQUEMENT** (ou queue de sync)

---

## 📊 Tableau Récapitulatif

| Entité | Priorité | Criticité | Fréquence | Taille | Mode Offline |
|--------|----------|-----------|-----------|--------|--------------|
| **Patient** | ✅ P1 | ⭐⭐⭐⭐⭐ | Élevée | Moyenne | Lecture/Écriture |
| **Consultation** | ✅ P1 | ⭐⭐⭐⭐⭐ | Élevée | Grande | Lecture/Écriture |
| **NurseObservation** | ✅ P1 | ⭐⭐⭐⭐⭐ | Très élevée | Petite | Lecture/Écriture | **NOUVEAU** |
| **NurseAction** | ✅ P1 | ⭐⭐⭐⭐⭐ | Élevée | Petite | Lecture/Écriture | **NOUVEAU** |
| **NurseMedicationAdministration** | ✅ P1 | ⭐⭐⭐⭐⭐ | Élevée | Petite | Lecture/Écriture | **NOUVEAU** |
| **Examen** | ✅ P1 | ⭐⭐⭐⭐⭐ | Élevée | Moyenne | Lecture/Écriture |
| **Ordonnance** | ✅ P1 | ⭐⭐⭐⭐⭐ | Élevée | Petite | Lecture/Écriture |
| **Hospitalization** | ✅ P1 | ⭐⭐⭐⭐⭐ | Élevée* | Moyenne | Lecture/Écriture |
| **HospitalizationFollowUp** | ✅ P1 | ⭐⭐⭐⭐⭐ | Très élevée* | Petite | Lecture/Écriture |
| **DailySchedule** | ⭐ P2 | ⭐⭐⭐⭐ | Modérée | Petite | **Lecture seule** | **NOUVEAU** |
| **ScheduleAssignment** | ⭐ P2 | ⭐⭐⭐ | Modérée | Très petite | **Lecture seule** | **NOUVEAU** |
| **SurgicalBlockSchedule** | ⭐ P2 | ⭐⭐⭐⭐ | Modérée | Petite | **Lecture seule** | **NOUVEAU** |
| **ActeChirurgical** | ⭐ P2 | ⭐⭐⭐⭐ | Modérée | Grande | Lecture/Écriture |
| **WaitingQueue** | ⭐ P2 | ⭐⭐⭐⭐ | Élevée | Très petite | Lecture/Écriture |
| **Appointment** | ⭐ P2 | ⭐⭐⭐ | Modérée | Petite | Lecture/Écriture |
| **Staff** | 📚 P3 | ⭐⭐⭐ | Élevée | Petite | **Lecture seule** |
| **Department** | 📚 P3 | ⭐⭐⭐ | Élevée | Très petite | **Lecture seule** |
| **DossierMedical** | 📚 P3 | ⭐⭐ | Modérée | Grande | **Lecture seule** |
| **Facturation** | ❌ P4 | ⭐ | Faible | Moyenne | **Non recommandé** |
| **Pharmacie** | ❌ P4 | ⭐ | Faible | Grande | **Non recommandé** |
| **MessageInterStructure** | ❌ P4 | ⭐ | Faible | Petite | **Non recommandé** |

*Pour les structures avec hospitalisation uniquement

---

## 🎯 Recommandation Finale

### **Phase 1 : Implémentation Initiale** (Priorité 1)

1. ✅ **Patient** (déjà confirmé)
2. ✅ **Consultation** (déjà confirmé)
3. ✅ **NurseObservation** (critique - **NOUVEAU**) 🆕
4. ✅ **NurseAction** (critique - **NOUVEAU**) 🆕
5. ✅ **NurseMedicationAdministration** (critique - **NOUVEAU**) 🆕
6. ✅ **Examen** (critique)
7. ✅ **Ordonnance** (critique)
8. ✅ **Hospitalization** (si structure avec hospitalisation)
9. ✅ **HospitalizationFollowUp** (si structure avec hospitalisation)

### **Phase 2 : Extension** (Priorité 2)

10. ⭐ **DailySchedule** (lecture seule - **NOUVEAU**) 🆕
11. ⭐ **ScheduleAssignment** (lecture seule - **NOUVEAU**) 🆕
12. ⭐ **SurgicalBlockSchedule** (lecture seule - **NOUVEAU**) 🆕
13. ⭐ **ActeChirurgical** (pour services chirurgicaux)
14. ⭐ **WaitingQueue** (gestion file d'attente)
15. ⭐ **Appointment** (planification)

### **Phase 3 : Références** (Priorité 3)

16. 📚 **Staff** (cache lecture seule)
17. 📚 **Department** (cache lecture seule)
18. 📚 **DossierMedical** (génération à la volée)

### **Phase 4 : Exclusion** (Priorité 4)

19. ❌ **Facturation** (online uniquement)
20. ❌ **Pharmacie** (online uniquement ou lecture seule)
21. ❌ **MessageInterStructure** (online uniquement)
22. ❌ **Audit** (online uniquement)
23. ❌ **ScheduleChangeLog** (online uniquement - **NOUVEAU**) 🆕

---

## 🆕 Nouveaux Modules Identifiés

### **Module Nurse** (3 entités - **TOUTES PRIORITÉ 1**)

Le module **Nurse** est **CRITIQUE** pour le mode offline car il gère :
- ✅ **Observations infirmières** : Constantes vitales essentielles
- ✅ **Actions infirmières** : Soins quotidiens (pansements, injections, etc.)
- ✅ **Administration de médicaments** : Traçabilité médicamenteuse

**Recommandation** : **TOUTES les 3 entités en PRIORITÉ 1** car elles sont :
- Utilisées très fréquemment (plusieurs fois par jour)
- Critiques pour le suivi médical
- Complémentaires aux consultations et hospitalisations

### **Module Schedule** (4 entités - **MIXTE**)

Le module **Schedule** gère la planification :
- ✅ **DailySchedule** : Programme journalier (lecture offline recommandée)
- ✅ **ScheduleAssignment** : Assignations personnel (lecture offline recommandée)
- ✅ **SurgicalBlockSchedule** : Programme bloc opératoire (lecture offline recommandée)
- ❌ **ScheduleChangeLog** : Audit (online uniquement)

**Recommandation** : 
- **LECTURE SEULE** en mode offline pour consultation des programmes
- **ÉCRITURE ONLINE UNIQUEMENT** (workflow complexe avec validations)

---

## 💡 Notes Importantes

### **Entités de Référence (Lecture Seule)**

Les entités **Staff** et **Department** doivent être **cachées localement** mais en **lecture seule** :
- ✅ Cache complet au démarrage de l'app
- ✅ Mise à jour uniquement en mode online
- ✅ Utilisation pour les formulaires (sélection)
- ❌ Pas de création/modification en mode offline

### **Entités Agrégées**

**DossierMedical** est une agrégation de données :
- ✅ Généré à la volée depuis les données locales
- ✅ Pas besoin de stockage séparé
- ✅ Consultation uniquement

### **Entités Exclues**

Certaines entités sont **trop complexes** ou **non critiques** pour le mode offline :
- ❌ **Facturation** : Risque d'erreurs, calculs complexes
- ❌ **Pharmacie** : Gestion de stock complexe, risque d'incohérences
- ❌ **MessageInterStructure** : Nécessite réseau par définition

---

## 📝 Prochaines Étapes

1. ✅ Confirmer la liste des entités à implémenter
2. ✅ Créer les entités SQLite pour chaque entité
3. ✅ Implémenter le routage automatique
4. ✅ Créer les services de synchronisation
5. ✅ Tester chaque entité en mode offline

**Quelle phase souhaitez-vous implémenter en premier ?** 🚀

---

## 📊 Résumé des Nouveaux Modules

### **🆕 Module Nurse (3 entités - TOUTES PRIORITÉ 1)**

| Entité | Priorité | Mode Offline | Justification |
|--------|----------|--------------|---------------|
| **NurseObservation** | ✅ P1 | Lecture/Écriture | Constantes vitales critiques |
| **NurseAction** | ✅ P1 | Lecture/Écriture | Soins infirmiers quotidiens |
| **NurseMedicationAdministration** | ✅ P1 | Lecture/Écriture | Traçabilité médicamenteuse |

**Impact** : Ces 3 entités sont **ESSENTIELLES** pour le mode offline car elles sont utilisées plusieurs fois par jour et sont critiques pour le suivi médical.

### **🆕 Module Schedule (4 entités - MIXTE)**

| Entité | Priorité | Mode Offline | Justification |
|--------|----------|--------------|---------------|
| **DailySchedule** | ⭐ P2 | **Lecture seule** | Consultation programmes |
| **ScheduleAssignment** | ⭐ P2 | **Lecture seule** | Consultation assignations |
| **SurgicalBlockSchedule** | ⭐ P2 | **Lecture seule** | Consultation bloc opératoire |
| **ScheduleChangeLog** | ❌ P4 | **Non recommandé** | Audit uniquement |

**Impact** : Les 3 premières entités sont utiles en **lecture seule** pour consulter les programmes, mais la création/modification nécessite un workflow complexe (validation, confirmation) donc **ONLINE UNIQUEMENT**.

---

## 🎯 Recommandation Finale Mise à Jour

### **Phase 1 : Implémentation Initiale** (9 entités)

1. ✅ **Patient** (déjà confirmé)
2. ✅ **Consultation** (déjà confirmé)
3. ✅ **NurseObservation** 🆕 **NOUVEAU - CRITIQUE**
4. ✅ **NurseAction** 🆕 **NOUVEAU - CRITIQUE**
5. ✅ **NurseMedicationAdministration** 🆕 **NOUVEAU - CRITIQUE**
6. ✅ **Examen** (critique)
7. ✅ **Ordonnance** (critique)
8. ✅ **Hospitalization** (si structure avec hospitalisation)
9. ✅ **HospitalizationFollowUp** (si structure avec hospitalisation)

**Total Phase 1** : **9 entités** (dont 3 nouvelles du module Nurse)

### **Phase 2 : Extension** (6 entités)

10. ⭐ **DailySchedule** 🆕 (lecture seule)
11. ⭐ **ScheduleAssignment** 🆕 (lecture seule)
12. ⭐ **SurgicalBlockSchedule** 🆕 (lecture seule)
13. ⭐ **ActeChirurgical** (pour services chirurgicaux)
14. ⭐ **WaitingQueue** (gestion file d'attente)
15. ⭐ **Appointment** (planification)

**Total Phase 2** : **6 entités** (dont 3 nouvelles du module Schedule en lecture seule)

---

## ✅ Conclusion

Les **nouveaux modules identifiés** ajoutent **6 nouvelles entités** à la liste :

- ✅ **3 entités Nurse** : **TOUTES en PRIORITÉ 1** (critiques)
- ⭐ **3 entités Schedule** : **PRIORITÉ 2** (lecture seule offline)
- ❌ **1 entité ScheduleChangeLog** : **Exclue** (audit uniquement)

**Impact total** : **+6 entités** à implémenter, dont **3 critiques** pour le mode offline ! 🚀

