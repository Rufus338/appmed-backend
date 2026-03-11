# 📊 Statistiques d'Hospitalisation par Département

## Vue d'ensemble

Ce document décrit les nouvelles fonctionnalités permettant de consulter le nombre de patients hospitalisés par département dans l'application AppMed.

## 🎯 Fonctionnalités Disponibles

### 1. Statistiques Complètes par Département
**Endpoint :** `GET /hospitalization/stats/by-departement`

**Description :** Obtenir des statistiques détaillées d'hospitalisation par département avec filtres de dates.

**Paramètres :**
- `startDate` (optionnel) : Date de début au format YYYY-MM-DD
- `endDate` (optionnel) : Date de fin au format YYYY-MM-DD

**Réponse :**
```json
{
  "period": {
    "startDate": "2024-01-01",
    "endDate": "2024-12-31"
  },
  "summary": {
    "totalDepartments": 5,
    "totalHospitalizations": 150,
    "activeHospitalizations": 45,
    "dischargedHospitalizations": 105
  },
  "byDepartment": [
    {
      "departmentId": 1,
      "departmentName": "Médecine Interne",
      "departmentCode": "MED_INT",
      "totalHospitalizations": 45,
      "byStatus": {
        "admitted": 8,
        "inTreatment": 12,
        "stable": 15,
        "critical": 3,
        "pendingDischarge": 7,
        "discharged": 30,
        "transferred": 2
      },
      "activePatients": 45
    }
  ]
}
```

### 2. Patients Actuellement Hospitalisés
**Endpoint :** `GET /hospitalization/stats/current-patients`

**Description :** Obtenir le nombre de patients actuellement hospitalisés par département.

**Réponse :**
```json
{
  "totalActivePatients": 45,
  "departments": [
    {
      "departmentId": 1,
      "departmentName": "Médecine Interne",
      "departmentCode": "MED_INT",
      "currentPatients": 15
    }
  ]
}
```

### 3. Dashboard - Vue d'Ensemble
**Endpoint :** `GET /dashboard/hospitalisations-par-departement`

**Description :** Vue d'ensemble des hospitalisations par département avec taux d'occupation.

**Paramètres :**
- `startDate` (optionnel) : Date de début au format YYYY-MM-DD
- `endDate` (optionnel) : Date de fin au format YYYY-MM-DD

**Réponse :**
```json
{
  "period": {
    "startDate": "2024-01-01",
    "endDate": "2024-12-31"
  },
  "summary": {
    "totalDepartments": 5,
    "totalHospitalizations": 150,
    "totalActivePatients": 45,
    "totalDischargedPatients": 105,
    "totalCriticalPatients": 8
  },
  "departments": [
    {
      "departmentId": 1,
      "departmentName": "Médecine Interne",
      "departmentCode": "MED_INT",
      "departmentType": "HOSPITALIZATION",
      "totalHospitalizations": 45,
      "activePatients": 15,
      "dischargedPatients": 30,
      "criticalPatients": 3,
      "occupancyRate": 50
    }
  ]
}
```

## 🔐 Autorisations

- **Médecins** : Accès complet à toutes les statistiques
- **Infirmiers** : Accès complet à toutes les statistiques
- **Administrateurs Locaux** : Accès complet à toutes les statistiques

## 📈 Statuts d'Hospitalisation

Les statistiques prennent en compte les statuts suivants :

- **ADMITTED** : Patient admis
- **IN_TREATMENT** : En traitement
- **STABLE** : État stable
- **CRITICAL** : État critique
- **PENDING_DISCHARGE** : En attente de sortie
- **DISCHARGED** : Sortie effectuée
- **TRANSFERRED** : Transféré

## 🏥 Types de Départements

- **CONSULTATION** : Département de consultation uniquement
- **HOSPITALIZATION** : Département d'hospitalisation uniquement
- **BOTH** : Département gérant consultation et hospitalisation

## 📊 Calcul du Taux d'Occupation

Le taux d'occupation est calculé automatiquement pour les départements de type `HOSPITALIZATION` ou `BOTH` :

```typescript
occupancyRate = (patientsActifs / capacitéDépartement) * 100
```

**Capacités par défaut :**
- Médecine Interne : 30 lits
- Pédiatrie : 25 lits
- Chirurgie : 40 lits
- Urgences : 50 lits
- etc.

## 🔧 Utilisation

### Exemple avec cURL

```bash
# Statistiques complètes
curl -X GET "http://localhost:3000/hospitalization/stats/by-departement?startDate=2024-01-01&endDate=2024-12-31" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"

# Patients actuellement hospitalisés
curl -X GET "http://localhost:3000/hospitalization/stats/current-patients" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"

# Dashboard
curl -X GET "http://localhost:3000/dashboard/hospitalisations-par-departement" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"
```

### Exemple avec JavaScript/TypeScript

```typescript
// Statistiques par département
const stats = await fetch('/hospitalization/stats/by-departement?startDate=2024-01-01&endDate=2024-12-31', {
  headers: {
    'Authorization': `Bearer ${token}`
  }
}).then(res => res.json());

// Patients actuellement hospitalisés
const currentPatients = await fetch('/hospitalization/stats/current-patients', {
  headers: {
    'Authorization': `Bearer ${token}`
  }
}).then(res => res.json());

console.log(`Total patients actifs: ${currentPatients.totalActivePatients}`);
console.log(`Département le plus occupé: ${stats.byDepartment[0].departmentName}`);
```

## 🚀 Avantages

1. **Vue d'ensemble** : Visualisation claire de l'occupation par département
2. **Filtres temporels** : Analyse sur des périodes spécifiques
3. **Statuts détaillés** : Répartition par statut d'hospitalisation
4. **Taux d'occupation** : Indicateur de performance par département
5. **Sécurité** : Accès contrôlé par rôles
6. **Performance** : Requêtes optimisées avec TypeORM

## 🔄 Intégration

Ces statistiques s'intègrent parfaitement avec :
- Le système de consultation
- La gestion des files d'attente
- Le module de dashboard
- Les notifications en temps réel
- L'audit des actions médicales 