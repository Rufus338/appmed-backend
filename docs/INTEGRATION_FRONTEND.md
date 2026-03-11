# 📱 Documentation d'Intégration Frontend - Modules Pharmacie & Facturation

## 📋 Table des Matières

1. [Vue d'Ensemble](#vue-densemble)
2. [Authentification](#authentification)
3. [API Endpoints](#api-endpoints)
4. [Workflows Complets](#workflows-complets)
5. [Gestion des Erreurs](#gestion-des-erreurs)
6. [Exemples de Code](#exemples-de-code)
7. [Types TypeScript](#types-typescript)

---

## 🎯 Vue d'Ensemble

Cette documentation décrit l'intégration frontend des modules **Pharmacie** et **Facturation** dans l'application AppMed.

### Architecture

```
Frontend (React/Vue/Angular)
    ↓
API Client (Axios/Fetch)
    ↓
Backend NestJS
    ├── Module Pharmacie
    ├── Module Facturation
    └── Module Audit (automatique)
```

### Base URL

```
Production: https://api.appmed.com/api
Développement: http://localhost:3000/api
```

---

## 🔐 Authentification

### Connexion Staff (Pharmacien)

```typescript
// POST /api/staff/login
interface LoginRequest {
  email: string;
  password: string;
}

interface LoginResponse {
  access_token: string;
  staff: {
    id: number;
    nom: string;
    email: string;
    role: 'PHARMACIEN' | 'ADMIN_LOCAL' | 'MEDECIN' | ...;
    userId: number;
  };
}
```

### Utilisation du Token

Tous les endpoints nécessitent un token JWT dans le header :

```typescript
headers: {
  'Authorization': `Bearer ${access_token}`,
  'Content-Type': 'application/json'
}
```

---

## 📡 API Endpoints

### Module Pharmacie

#### 1. Médicaments

##### Créer un médicament
```typescript
POST /api/pharmacie/medicaments
Body: {
  nom: string;
  dci: string;
  forme: string;
  dosage?: string;
  unite?: string;
  type: 'MEDICAMENT' | 'MATERIEL' | 'CONSOMMABLE';
  categorie?: string;
  voieAdministration?: string;
  prescriptionObligatoire?: boolean;
  prixAchat?: number;
  prixVente?: number;
}
```

##### Lister les médicaments
```typescript
GET /api/pharmacie/medicaments?page=1&limit=20&search=paracetamol
Response: {
  items: Medicament[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}
```

##### Obtenir un médicament
```typescript
GET /api/pharmacie/medicaments/:id
```

##### Modifier un médicament
```typescript
PUT /api/pharmacie/medicaments/:id
Body: { /* mêmes champs que création */ }
```

#### 2. Stocks

##### Lister les stocks
```typescript
GET /api/pharmacie/stocks?page=1&limit=20&medicamentId=5&stockFaible=true
Response: {
  items: Stock[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}
```

##### Obtenir un stock
```typescript
GET /api/pharmacie/stocks/:medicamentId
```

##### Stocks faibles (alertes)
```typescript
GET /api/pharmacie/stocks/alertes
Response: Stock[]
```

#### 3. Entrées de Stock

##### Créer une entrée
```typescript
POST /api/pharmacie/entrees
Body: {
  type: 'ACHAT' | 'RETOUR' | 'DON' | 'AUTRE';
  dateEntree: string; // YYYY-MM-DD
  fournisseur?: string;
  numeroFacture?: string;
  numeroBonReception?: string;
  lignes: {
    medicamentId: number;
    quantite: number;
    prixUnitaire?: number;
    lot?: string;
    datePeremption?: string; // YYYY-MM-DD
    emplacement?: string;
  }[];
}
```

##### Valider une entrée
```typescript
PATCH /api/pharmacie/entrees/:id/valider
```

##### Annuler une entrée
```typescript
PATCH /api/pharmacie/entrees/:id/annuler
```

#### 4. Sorties de Stock

##### Créer une sortie
```typescript
POST /api/pharmacie/sorties
Body: {
  type: 'DISPENSATION' | 'PERTE' | 'USAGE_INTERNE' | 'AUTRE';
  dateSortie: string; // YYYY-MM-DD
  motif?: string;
  lignes: {
    medicamentId: number;
    quantite: number;
    motif?: string;
  }[];
}
```

##### Lister les sorties
```typescript
GET /api/pharmacie/sorties?page=1&limit=20&type=DISPENSATION&statut=VALIDEE
```

#### 5. Dispensations

##### Créer une dispensation
```typescript
POST /api/pharmacie/dispensations
Body: {
  patientId: number;
  ordonnanceId?: number;
  consultationId?: number;
  hospitalizationId?: number;
  lignes: {
    medicamentId: number;
    quantitePrescrite: number;
    posologie?: string;
    duree?: string;
  }[];
}
```

##### Effectuer la dispensation
```typescript
POST /api/pharmacie/dispensations/:id/dispenser
Body: {
  lignes: {
    ligneDispensationId: number;
    quantiteDispensée: number;
    notes?: string;
  }[];
}
```

##### Lister les dispensations
```typescript
GET /api/pharmacie/dispensations?page=1&limit=20&patientId=5&statut=COMPLETE
```

##### Dispensations par ordonnance
```typescript
GET /api/pharmacie/dispensations/ordonnance/:ordonnanceId
```

##### Dispensations par patient
```typescript
GET /api/pharmacie/dispensations/patient/:patientId
```

#### 6. Inventaires

##### Créer un inventaire
```typescript
POST /api/pharmacie/inventaires
Body: {
  dateInventaire: string; // YYYY-MM-DD
  type: 'COMPLET' | 'PARTIEL' | 'CYCLIQUE';
  notes?: string;
}
```

##### Ajouter des lignes
```typescript
POST /api/pharmacie/inventaires/:id/lignes
Body: {
  lignes: {
    medicamentId: number;
    quantiteReelle: number;
    notes?: string;
  }[];
}
```

##### Terminer un inventaire
```typescript
PATCH /api/pharmacie/inventaires/:id/terminer
```

##### Valider un inventaire
```typescript
PATCH /api/pharmacie/inventaires/:id/valider
```

##### Lister les inventaires
```typescript
GET /api/pharmacie/inventaires?page=1&limit=20&statut=EN_COURS
```

---

### Module Facturation

#### 1. Factures

##### Créer une facture manuelle
```typescript
POST /api/facturation/factures
Body: {
  patientId: number;
  dateFacture: string; // YYYY-MM-DD
  dateEcheance?: string; // YYYY-MM-DD
  type: 'CONSULTATION' | 'PHARMACIE' | 'HOSPITALISATION' | ...;
  lignes: {
    type: string;
    description: string;
    quantite: number;
    prixUnitaire: number;
    tauxTVA?: number;
  }[];
  assuranceId?: number;
}
```

##### Générer facture depuis dispensation
```typescript
POST /api/facturation/factures/dispensation/:dispensationId
```

##### Lister les factures
```typescript
GET /api/facturation/factures?page=1&limit=20&patientId=5&statut=PAYEE
Response: {
  items: Facture[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}
```

##### Obtenir une facture
```typescript
GET /api/facturation/factures/:id
```

##### Valider une facture
```typescript
PATCH /api/facturation/factures/:id/valider
```

##### Exporter en PDF
```typescript
GET /api/facturation/factures/:id/pdf
Response: Blob (PDF)
```

#### 2. Paiements

##### Enregistrer un paiement
```typescript
POST /api/facturation/paiements
Body: {
  factureId: number;
  datePaiement: string; // YYYY-MM-DD
  montant: number;
  modePaiement: 'ESPECES' | 'CARTE' | 'VIREMENT' | 'CHEQUE' | 'MOBILE_MONEY';
  reference?: string;
  notes?: string;
}
```

##### Lister les paiements
```typescript
GET /api/facturation/paiements?page=1&limit=20
```

##### Paiements d'une facture
```typescript
GET /api/facturation/paiements/facture/:factureId
```

#### 3. Remises

##### Appliquer une remise
```typescript
POST /api/facturation/factures/:factureId/remises
Body: {
  type: 'POURCENTAGE' | 'MONTANT_FIXE';
  valeur: number;
  motif?: string;
}
```

##### Lister les remises d'une facture
```typescript
GET /api/facturation/factures/:factureId/remises
```

#### 4. Tarifs

##### Lister les tarifs
```typescript
GET /api/facturation/tarifs?page=1&limit=20&type=CONSULTATION&isActive=true
Response: {
  items: Tarif[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}
```

#### 5. Assurances

##### Lister les assurances
```typescript
GET /api/facturation/assurances?page=1&limit=20&isActive=true
Response: {
  items: Assurance[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}
```

---

## 🔄 Workflows Complets

### Workflow 1 : Dispensation Complète

```typescript
// 1. Créer une dispensation
const dispensation = await api.post('/pharmacie/dispensations', {
  patientId: 123,
  ordonnanceId: 456,
  lignes: [
    {
      medicamentId: 1,
      quantitePrescrite: 10,
      posologie: '1 comprimé 3 fois par jour',
      duree: '5 jours'
    }
  ]
});

// 2. Effectuer la dispensation
await api.post(`/pharmacie/dispensations/${dispensation.data.id}/dispenser`, {
  lignes: [
    {
      ligneDispensationId: dispensation.data.lignes[0].id,
      quantiteDispensée: 10
    }
  ]
});

// 3. Générer la facture
const facture = await api.post(
  `/facturation/factures/dispensation/${dispensation.data.id}`
);

// 4. Enregistrer le paiement
await api.post('/facturation/paiements', {
  factureId: facture.data.id,
  datePaiement: '2024-11-20',
  montant: facture.data.montantTTC,
  modePaiement: 'ESPECES'
});
```

### Workflow 2 : Gestion des Stocks

```typescript
// 1. Créer une entrée de stock
const entree = await api.post('/pharmacie/entrees', {
  type: 'ACHAT',
  dateEntree: '2024-11-20',
  fournisseur: 'Fournisseur ABC',
  numeroFacture: 'FAC-2024-001',
  lignes: [
    {
      medicamentId: 1,
      quantite: 100,
      prixUnitaire: 500,
      lot: 'LOT-2024-001',
      datePeremption: '2025-12-31'
    }
  ]
});

// 2. Valider l'entrée (met à jour le stock automatiquement)
await api.patch(`/pharmacie/entrees/${entree.data.id}/valider`);

// 3. Vérifier le stock
const stock = await api.get(`/pharmacie/stocks?medicamentId=1`);
```

### Workflow 3 : Inventaire

```typescript
// 1. Créer un inventaire
const inventaire = await api.post('/pharmacie/inventaires', {
  dateInventaire: '2024-11-20',
  type: 'COMPLET'
});

// 2. Ajouter les lignes de comptage
await api.post(`/pharmacie/inventaires/${inventaire.data.id}/lignes`, {
  lignes: [
    {
      medicamentId: 1,
      quantiteReelle: 95 // Quantité réelle comptée
    }
  ]
});

// 3. Terminer l'inventaire
await api.patch(`/pharmacie/inventaires/${inventaire.data.id}/terminer`);

// 4. Valider (ajuste automatiquement les stocks)
await api.patch(`/pharmacie/inventaires/${inventaire.data.id}/valider`);
```

---

## ⚠️ Gestion des Erreurs

### Codes d'Erreur HTTP

- `400 Bad Request` : Données invalides
- `401 Unauthorized` : Token manquant ou invalide
- `403 Forbidden` : Permissions insuffisantes
- `404 Not Found` : Ressource introuvable
- `409 Conflict` : Conflit (ex: facture déjà générée)
- `500 Internal Server Error` : Erreur serveur

### Format d'Erreur

```typescript
interface ErrorResponse {
  statusCode: number;
  timestamp: string;
  path: string;
  error: string;
  message?: string | string[];
}
```

### Exemple de Gestion

```typescript
try {
  const response = await api.post('/pharmacie/dispensations', data);
  return response.data;
} catch (error) {
  if (error.response) {
    switch (error.response.status) {
      case 400:
        console.error('Données invalides:', error.response.data.message);
        break;
      case 401:
        // Rediriger vers login
        router.push('/login');
        break;
      case 403:
        console.error('Accès refusé');
        break;
      case 404:
        console.error('Ressource introuvable');
        break;
      default:
        console.error('Erreur serveur');
    }
  }
  throw error;
}
```

---

## 💻 Exemples de Code

### Service API (TypeScript/React)

```typescript
// services/pharmacie.service.ts
import axios from 'axios';

const API_BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:3000/api';

class PharmacieService {
  private getHeaders() {
    const token = localStorage.getItem('access_token');
    return {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json'
    };
  }

  async createMedicament(data: CreateMedicamentDto) {
    const response = await axios.post(
      `${API_BASE_URL}/pharmacie/medicaments`,
      data,
      { headers: this.getHeaders() }
    );
    return response.data;
  }

  async getStocks(params?: {
    page?: number;
    limit?: number;
    medicamentId?: number;
    stockFaible?: boolean;
  }) {
    const response = await axios.get(
      `${API_BASE_URL}/pharmacie/stocks`,
      {
        params,
        headers: this.getHeaders()
      }
    );
    return response.data;
  }

  async createDispensation(data: CreateDispensationDto) {
    const response = await axios.post(
      `${API_BASE_URL}/pharmacie/dispensations`,
      data,
      { headers: this.getHeaders() }
    );
    return response.data;
  }

  async dispenser(id: number, data: DispenserDto) {
    const response = await axios.post(
      `${API_BASE_URL}/pharmacie/dispensations/${id}/dispenser`,
      data,
      { headers: this.getHeaders() }
    );
    return response.data;
  }
}

export const pharmacieService = new PharmacieService();
```

### Hook React

```typescript
// hooks/useDispensation.ts
import { useState } from 'react';
import { pharmacieService } from '../services/pharmacie.service';

export const useDispensation = () => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const createDispensation = async (data: CreateDispensationDto) => {
    setLoading(true);
    setError(null);
    try {
      const result = await pharmacieService.createDispensation(data);
      return result;
    } catch (err: any) {
      setError(err.response?.data?.message || 'Erreur lors de la création');
      throw err;
    } finally {
      setLoading(false);
    }
  };

  const dispenser = async (id: number, data: DispenserDto) => {
    setLoading(true);
    setError(null);
    try {
      const result = await pharmacieService.dispenser(id, data);
      return result;
    } catch (err: any) {
      setError(err.response?.data?.message || 'Erreur lors de la dispensation');
      throw err;
    } finally {
      setLoading(false);
    }
  };

  return {
    createDispensation,
    dispenser,
    loading,
    error
  };
};
```

### Composant React

```typescript
// components/DispensationForm.tsx
import React, { useState } from 'react';
import { useDispensation } from '../hooks/useDispensation';

export const DispensationForm: React.FC<{ patientId: number }> = ({ patientId }) => {
  const { createDispensation, dispenser, loading, error } = useDispensation();
  const [lignes, setLignes] = useState<LigneDispensation[]>([]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      // 1. Créer la dispensation
      const dispensation = await createDispensation({
        patientId,
        lignes
      });

      // 2. Effectuer la dispensation
      await dispenser(dispensation.data.id, {
        lignes: dispensation.data.lignes.map((l: any) => ({
          ligneDispensationId: l.id,
          quantiteDispensée: l.quantitePrescrite
        }))
      });

      alert('Dispensation effectuée avec succès');
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <form onSubmit={handleSubmit}>
      {/* Formulaire */}
      {error && <div className="error">{error}</div>}
      <button type="submit" disabled={loading}>
        {loading ? 'En cours...' : 'Dispenser'}
      </button>
    </form>
  );
};
```

---

## 📝 Types TypeScript

```typescript
// types/pharmacie.types.ts

export interface Medicament {
  id: number;
  nom: string;
  dci: string;
  forme: string;
  dosage?: string;
  unite?: string;
  type: 'MEDICAMENT' | 'MATERIEL' | 'CONSOMMABLE';
  categorie?: string;
  voieAdministration?: string;
  prescriptionObligatoire: boolean;
  prixAchat?: number;
  prixVente?: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Stock {
  id: number;
  medicamentId: number;
  medicament?: Medicament;
  quantiteDisponible: number;
  quantiteReservee: number;
  quantiteEnCommande: number;
  seuilMinimum?: number;
  seuilMaximum?: number;
  emplacement?: string;
  lot?: string;
  datePeremption?: string;
  prixUnitaire?: number;
}

export interface Dispensation {
  id: number;
  patientId: number;
  patient?: Patient;
  ordonnanceId?: number;
  ordonnance?: Ordonnance;
  dateDispensation: string;
  statut: 'EN_ATTENTE' | 'COMPLETE' | 'PARTIELLE' | 'ANNULEE';
  lignes: LigneDispensation[];
  dispensateurId?: number;
  createdAt: string;
  updatedAt: string;
}

export interface LigneDispensation {
  id: number;
  medicamentId: number;
  medicament?: Medicament;
  quantitePrescrite: number;
  quantiteDispensée: number;
  quantiteEnAttente: number;
  posologie?: string;
  duree?: string;
  prixUnitaire?: number;
  prixTotal?: number;
}

// types/facturation.types.ts

export interface Facture {
  id: number;
  numeroFacture: string;
  patientId: number;
  patient?: Patient;
  dateFacture: string;
  dateEcheance?: string;
  type: 'CONSULTATION' | 'PHARMACIE' | 'HOSPITALISATION' | ...;
  statut: 'BROUILLON' | 'VALIDEE' | 'PAYEE' | 'PARTIELLE' | 'ANNULEE' | 'IMPAYEE';
  montantHT: number;
  montantTVA: number;
  montantTTC: number;
  montantRemise: number;
  montantNet: number;
  montantPaye: number;
  montantRestant: number;
  lignes: LigneFacture[];
  paiements?: Paiement[];
  remises?: Remise[];
  createdAt: string;
  updatedAt: string;
}

export interface Paiement {
  id: number;
  factureId: number;
  datePaiement: string;
  montant: number;
  modePaiement: 'ESPECES' | 'CARTE' | 'VIREMENT' | 'CHEQUE' | 'MOBILE_MONEY';
  reference?: string;
  statut: 'VALIDE' | 'ANNULE';
  encaisseParId?: number;
  createdAt: string;
  updatedAt: string;
}
```

---

## 🔍 Audit Automatique

Toutes les actions sont automatiquement enregistrées dans le module d'audit. Aucune action supplémentaire n'est requise côté frontend.

Les logs d'audit incluent :
- Action effectuée (CREATE, UPDATE, DELETE, etc.)
- Ressource concernée (MEDICAMENT, DISPENSATION, FACTURE, etc.)
- Utilisateur/Staff qui a effectué l'action
- Timestamp
- Données avant/après modification
- IP et User-Agent

---

## 📚 Ressources Supplémentaires

- **Documentation API complète** : `http://localhost:3000/api/docs` (Swagger)
- **Architecture détaillée** : Voir `docs/EXPLICATION_ARCHITECTURE_PHARMACIE_FACTURATION.md`
- **Permissions PHARMACIEN** : Voir `docs/ROLE_PHARMACIEN_PERMISSIONS.md`

---

**Version** : 1.0.0  
**Date** : 2024-11-20  
**Auteur** : Équipe Backend AppMed

