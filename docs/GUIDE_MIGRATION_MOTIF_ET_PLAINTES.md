# 🗄️ GUIDE DE MIGRATION : Finalisation de `motifEtPlaintes`

## 🔍 **État Actuel**

Après analyse du code, nous avons identifié que :
- ✅ **Frontend** : Utilise uniquement `motifEtPlaintes`
- ✅ **Backend** : Entité, mapper et DTOs utilisent `motifEtPlaintes`
- ⚠️ **Base de données** : Peut nécessiter une migration pour finaliser la structure

## 📋 **Migration Nécessaire**

### **1. Migration Existante** (`1754861870149-OptimizeDatabase.ts`)
Cette migration fait déjà :
- ✅ Supprime `plaintesPrincipales` et `motifConsultation`
- ✅ Ajoute `motifEtPlaintes`
- ✅ Met à jour la structure générale

### **2. Migration Complémentaire** (`1754862000000-FinalizeMotifEtPlaintes.ts`)
Cette nouvelle migration assure :
- ✅ Vérification de l'existence de `planTraitement`
- ✅ Migration des données existantes
- ✅ Suppression des anciens champs restants
- ✅ Création d'index d'optimisation
- ✅ Vérification de la structure finale

## 🚀 **Étapes de Migration**

### **Étape 1 : Vérifier l'état actuel**
```bash
cd appmed-backend
node check-database-structure.js
```

### **Étape 2 : Exécuter les migrations**
```bash
# Redémarrer le backend pour charger les nouvelles migrations
npm run start:dev

# Ou exécuter manuellement les migrations
npm run migration:run
```

### **Étape 3 : Vérifier le résultat**
```bash
node check-database-structure.js
```

## 🔧 **Structure Finale Attendue**

### **Champs Présents** ✅
- `id` (primary key)
- `patientId` (foreign key)
- `medecinId` (foreign key)
- `userId` (foreign key)
- `departmentId` (foreign key)
- `motifEtPlaintes` (text, nullable)
- `histoireMaladie` (text, nullable)
- `antecedents` (text, nullable)
- `antecedentsStructures` (json, nullable)
- `complementAnamnese` (text, nullable)
- `etatGeneral` (text, nullable)
- `signesVitaux` (text, nullable)
- `signesVitauxStructures` (json, nullable)
- `teteEtCou` (text, nullable)
- `thorax` (text, nullable)
- `abdomen` (text, nullable)
- `membreSuperieur` (text, nullable)
- `membreInferieur` (text, nullable)
- `autresParticularites` (text, nullable)
- `scoresCliniques` (json, nullable)
- `examenNeurologiqueComplet` (json, nullable)
- `examenPsychiatrique` (json, nullable)
- `analyseIA` (json, nullable)
- `analyseClinique` (json, nullable)
- `niveauUrgence` (enum, default: 'FAIBLE')
- `isValidated` (boolean, default: false)
- `dateValidation` (timestamp, nullable)
- `diagnosticsConfirmes` (text, nullable)
- `planTraitement` (text, nullable)
- `tempsConsultation` (integer, nullable)
- `metriquesQualite` (json, nullable)
- `outcome` (enum, nullable)
- `examensSignificatifs` (text, nullable)
- `createdAt` (timestamp)
- `updatedAt` (timestamp)

### **Champs Supprimés** ❌
- ~~`plaintesPrincipales`~~
- ~~`motifConsultation`~~
- ~~`examenCliniqueStructure`~~

## 📊 **Index d'Optimisation**

### **Index Créés**
- `IDX_CONSULTATION_MOTIF_ET_PLAINTES` : Recherche sur motif et plaintes
- `IDX_CONSULTATION_PLAN_TRAITEMENT` : Recherche sur plan de traitement
- `IDX_CONSULTATION_CRITICAL_FIELDS` : Index composite sur champs critiques

## 🧪 **Tests de Vérification**

### **1. Test de Structure**
```bash
node check-database-structure.js
```

### **2. Test de Fonctionnalité**
- Créer une consultation avec `motifEtPlaintes`
- Vérifier que le champ est bien sauvegardé
- Vérifier que le champ est bien récupéré

### **3. Test de Migration des Données**
- Vérifier que les anciennes consultations ont été migrées
- Vérifier que `motifEtPlaintes` contient les bonnes données

## ⚠️ **Points d'Attention**

### **1. Sauvegarde**
```bash
# Toujours faire une sauvegarde avant migration
pg_dump -h localhost -U postgres -d appmed > backup_before_migration.sql
```

### **2. Rollback**
La migration inclut une méthode `down()` pour rollback si nécessaire.

### **3. Données Existantes**
- Les consultations existantes seront automatiquement migrées
- Les anciens champs seront supprimés après migration des données

## 🎯 **Résultat Final**

Après migration, la base de données aura :
- ✅ Structure cohérente avec le code
- ✅ Champs `motifEtPlaintes` et `planTraitement` présents
- ✅ Anciens champs supprimés
- ✅ Index d'optimisation créés
- ✅ Données existantes migrées

## 📋 **Checklist de Migration**

- [ ] Sauvegarde de la base de données
- [ ] Vérification de l'état actuel
- [ ] Exécution des migrations
- [ ] Vérification de la structure finale
- [ ] Test de fonctionnalité
- [ ] Vérification des données migrées
- [ ] Test de performance avec les nouveaux index

## 🚨 **En Cas de Problème**

### **1. Erreur de Migration**
- Vérifier les logs du backend
- Vérifier la connectivité à la base de données
- Vérifier les permissions utilisateur

### **2. Données Manquantes**
- Vérifier que la migration s'est bien exécutée
- Vérifier les contraintes de base de données
- Restaurer depuis la sauvegarde si nécessaire

### **3. Performance Dégradée**
- Vérifier que les index ont été créés
- Analyser les requêtes lentes
- Optimiser si nécessaire

## 📞 **Support**

En cas de problème lors de la migration :
1. Consulter les logs du backend
2. Vérifier la structure avec `check-database-structure.js`
3. Consulter la documentation TypeORM
4. Restaurer depuis la sauvegarde si nécessaire
