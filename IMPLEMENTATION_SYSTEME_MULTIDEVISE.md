# 💰 Système Multi-Devises Backend - Plan d'Implémentation

## 🎯 Objectif

Permettre au backend de retourner les montants dans **plusieurs devises simultanément** (FC, FCFA, USD, EUR) pour la facturation et la pharmacie.

---

## 📋 Ce qui a été Créé

### **1. Migration Database** ✅

**Fichier** : `src/migrations/1764836000000-AddCurrencySupport.ts`

**Actions** :
- ✅ Créé table `currency_rates` (taux de change)
- ✅ Ajouté colonne `default_currency` dans `user`
- ✅ Ajouté colonne `currency` dans `facture`, `paiement`, `stock`
- ✅ Inséré les taux de change par défaut
- ✅ Créé les index pour performance

**Taux par défaut** :
```
FC  → FC    : 1.000000
FC  → FCFA  : 0.220000
FC  → USD   : 0.000400
FC  → EUR   : 0.000370
```

---

### **2. Entité `CurrencyRate`** ✅

**Fichier** : `src/common/currency/currency-rate.entity.ts`

**Colonnes** :
- `id` (PK)
- `base_currency` (ex: FC)
- `target_currency` (ex: USD)
- `rate` (taux de conversion)
- `updated_at` (dernière mise à jour)
- `is_active` (actif/inactif)

---

### **3. Service `CurrencyService`** ✅

**Fichier** : `src/common/currency/currency.service.ts`

**Méthodes** :

#### **A. `getRate(from, to)`**
Récupère le taux de change avec cache Redis (TTL: 1h)

#### **B. `convert(amount, from, to)`**
Convertit un montant d'une devise vers une autre

#### **C. `convertToAll(amount, fromCurrency)`**
Convertit un montant vers **toutes les devises**

**Exemple** :
```typescript
await currencyService.convertToAll(100000, 'FC')

// Retourne :
{
  FC: 100000,
  FCFA: 22000,
  USD: 40,
  EUR: 37
}
```

#### **D. `formatAmount(amount, currency)`**
Formate un montant (K, M) avec le symbole de devise

**Exemple** :
```typescript
formatAmount(125500, 'FC')  // → "125.5K FC"
formatAmount(40, 'USD')     // → "40.00 $"
```

---

### **4. Controller `CurrencyController`** ✅

**Fichier** : `src/common/currency/currency.controller.ts`

**Endpoints** :

#### **A. GET `/currency/rates`**
Récupère tous les taux de change actifs

#### **B. GET `/currency/convert/:from/:to/:amount`**
Convertit un montant

**Exemple** :
```
GET /api/currency/convert/FC/USD/100000

Response:
{
  "from": { "amount": 100000, "currency": "FC", "formatted": "100.0K FC" },
  "to": { "amount": 40, "currency": "USD", "formatted": "40.00 $" },
  "rate": 0.0004
}
```

#### **C. POST `/currency/rates/update`** (ADMIN seulement)
Met à jour un taux de change

**Body** :
```json
{
  "from": "FC",
  "to": "USD",
  "rate": 0.00042
}
```

---

### **5. Module `CurrencyModule`** ✅

**Fichier** : `src/common/currency/currency.module.ts`

Exporte `CurrencyService` pour utilisation dans d'autres modules.

---

## 🔧 Prochaines Étapes

### **Étape 1 : Importer CurrencyModule dans AppModule**

```typescript
// src/app.module.ts
import { CurrencyModule } from './common/currency/currency.module';

@Module({
  imports: [
    // ... autres modules
    CurrencyModule,
  ],
})
```

### **Étape 2 : Exécuter la Migration**

```bash
npm run migration:run
```

Cela va :
- ✅ Créer la table `currency_rates`
- ✅ Ajouter les colonnes `currency` et `default_currency`
- ✅ Insérer les taux par défaut

---

### **Étape 3 : Modifier les Services Dashboard, Facturation, Pharmacie**

#### **A. Dashboard Service**

```typescript
// src/dashboard/dashboard.service.ts

constructor(
  // ... autres deps
  private readonly currencyService: CurrencyService,
) {}

async getGlobalStats(userId: number, startDate?: string, endDate?: string) {
  // ... calculs existants
  
  const result = {
    patients,
    consultations,
    examens,
    ordonnances,
    hospitalisations,
  };

  return result;
}
```

---

#### **B. Facturation Service**

Modifier `getStatistiquesFacturation()` :

```typescript
async getStatistiquesFacturation(userId: number, start?: Date, end?: Date) {
  // ... calculs existants
  
  const montants = {
    totalGenere: parseFloat(totalGenere || '0'),
    totalPaye: parseFloat(totalPaye || '0'),
    totalRestant: parseFloat(totalRestant || '0'),
  };

  // ✅ NOUVEAU : Ajouter les montants dans toutes les devises
  const montantsMultidevises = {
    totalGenere: await this.currencyService.convertToAll(montants.totalGenere),
    totalPaye: await this.currencyService.convertToAll(montants.totalPaye),
    totalRestant: await this.currencyService.convertToAll(montants.totalRestant),
  };

  return {
    montants,                      // Montants en FC (compatibilité)
    montantsMultidevises,          // ✅ NOUVEAU : Montants dans toutes les devises
    // ... reste des stats
  };
}
```

**Réponse** :
```json
{
  "montants": {
    "totalPaye": 125500
  },
  "montantsMultidevises": {
    "totalPaye": {
      "FC": 125500,
      "FCFA": 27610,
      "USD": 50.2,
      "EUR": 46.44
    }
  }
}
```

---

#### **C. Pharmacie Service**

Modifier `getPharmacieStats()` :

```typescript
async getPharmacieStats(userId: number) {
  // ... calculs existants
  
  const valeurStock = parseFloat(stockValue?.totalValue || '0');

  // ✅ NOUVEAU : Convertir en toutes devises
  const valeurStockMultidevises = await this.currencyService.convertToAll(valeurStock);

  return {
    valeurStock,               // FC (compatibilité)
    valeurStockMultidevises,   // ✅ Toutes devises
    totalMedicaments,
    rupturesStock,
    peremptionsProches,
  };
}
```

**Réponse** :
```json
{
  "valeurStock": 45000,
  "valeurStockMultidevises": {
    "FC": 45000,
    "FCFA": 9900,
    "USD": 18,
    "EUR": 16.65
  }
}
```

---

## 🎨 Frontend : Utilisation Simplifiée

### **Dashboard affichera** :

```typescript
// Accès direct aux montants dans la devise choisie
const montantUSD = facturation?.montantsMultidevises?.totalPaye?.USD;
const stockEUR = pharmacie?.valeurStockMultidevises?.EUR;
```

**Plus besoin de conversion frontend !**

---

## 📊 Exemple Complet de Réponse

### **GET `/api/facturation/statistiques`**

```json
{
  "status": 200,
  "data": {
    "montants": {
      "totalGenere": 250000,
      "totalPaye": 125500,
      "totalRestant": 124500
    },
    "montantsMultidevises": {
      "totalGenere": {
        "FC": 250000,
        "FCFA": 55000,
        "USD": 100,
        "EUR": 92.5
      },
      "totalPaye": {
        "FC": 125500,
        "FCFA": 27610,
        "USD": 50.2,
        "EUR": 46.44
      },
      "totalRestant": {
        "FC": 124500,
        "FCFA": 27390,
        "USD": 49.8,
        "EUR": 46.07
      }
    },
    "nombreFactures": 15,
    "facturesPayees": 8,
    "facturesImpayees": 7
  }
}
```

---

## ⚙️ Configuration des Taux de Change

### **Option 1 : Via API (Recommandé pour ADMIN)**

```http
POST http://localhost:3000/api/currency/rates/update
Authorization: Bearer {admin_token}

{
  "from": "FC",
  "to": "USD",
  "rate": 0.00042
}
```

### **Option 2 : Directement en SQL**

```sql
UPDATE currency_rates 
SET rate = 0.00042, updated_at = NOW()
WHERE base_currency = 'FC' AND target_currency = 'USD';
```

### **Option 3 : API Externe (Automatique)**

Créer un CRON job qui met à jour les taux quotidiennement :

```typescript
@Cron('0 0 * * *') // Tous les jours à minuit
async updateExchangeRates() {
  const response = await fetch('https://api.exchangerate-api.com/v4/latest/CDF');
  const data = await response.json();
  
  await this.currencyService.updateRate('FC', 'USD', data.rates.USD);
  await this.currencyService.updateRate('FC', 'EUR', data.rates.EUR);
  await this.currencyService.updateRate('FC', 'FCFA', data.rates.XAF);
}
```

---

## 🚀 Instructions d'Installation

### **1. Ajouter CurrencyModule dans AppModule**

```typescript
// src/app.module.ts
import { CurrencyModule } from './common/currency/currency.module';

@Module({
  imports: [
    // ... autres modules existants
    CurrencyModule,
  ],
})
export class AppModule {}
```

---

### **2. Exécuter la Migration**

```bash
cd appmed-backend
npm run migration:run
```

**Vérification** :
```sql
SELECT * FROM currency_rates;

-- Résultat attendu :
-- id | base_currency | target_currency | rate     | is_active
-- 1  | FC            | FC              | 1.000000 | true
-- 2  | FC            | FCFA            | 0.220000 | true
-- 3  | FC            | USD             | 0.000400 | true
-- 4  | FC            | EUR             | 0.000370 | true
```

---

### **3. Injecter CurrencyService dans Dashboard, Facturation, Pharmacie**

```typescript
// src/dashboard/dashboard.service.ts
import { CurrencyService } from '../common/currency/currency.service';

constructor(
  // ... autres deps
  private readonly currencyService: CurrencyService,
) {}
```

Pareil pour :
- `src/facturation/facturation.service.ts`
- `src/pharmacie/pharmacie.service.ts`

---

### **4. Modifier les Méthodes de Stats**

Ajouter `convertToAll()` pour chaque montant :

```typescript
// Dans getPharmacieStats()
const valeurStockMultidevises = await this.currencyService.convertToAll(valeurStock);

return {
  valeurStock,                 // FC (compatibilité)
  valeurStockMultidevises,     // Toutes devises
  // ... reste
};
```

---

## ✅ Avantages du Système

| Aspect | Avantage |
|--------|----------|
| **Stockage** | Tout en FC (source unique de vérité) |
| **Conversion** | Backend calcule (précision) |
| **Cache** | Redis (1h) pour performance |
| **Taux** | Mis à jour par ADMIN ou API |
| **Flexibilité** | Ajouter de nouvelles devises facilement |
| **Historique** | Les montants stockés ne changent jamais |
| **Multi-structure** | Chaque USER peut avoir sa devise par défaut |

---

## 🧪 Tests

### **Test 1 : Obtenir les Taux**

```bash
GET /api/currency/rates
```

**Réponse attendue** :
```json
{
  "data": [
    { "baseCurrency": "FC", "targetCurrency": "USD", "rate": 0.0004 },
    { "baseCurrency": "FC", "targetCurrency": "EUR", "rate": 0.00037 },
    { "baseCurrency": "FC", "targetCurrency": "FCFA", "rate": 0.22 }
  ]
}
```

---

### **Test 2 : Convertir un Montant**

```bash
GET /api/currency/convert/FC/USD/100000
```

**Réponse attendue** :
```json
{
  "data": {
    "from": { "amount": 100000, "currency": "FC", "formatted": "100.0K FC" },
    "to": { "amount": 40, "currency": "USD", "formatted": "40.00 $" },
    "rate": 0.0004
  }
}
```

---

### **Test 3 : Stats Facturation avec Multidevises**

```bash
GET /api/facturation/statistiques?startDate=2025-11-04&endDate=2025-12-04
```

**Réponse attendue** :
```json
{
  "data": {
    "montants": {
      "totalPaye": 125500
    },
    "montantsMultidevises": {
      "totalPaye": {
        "FC": 125500,
        "FCFA": 27610,
        "USD": 50.2,
        "EUR": 46.44
      }
    }
  }
}
```

---

## ⚠️ Ajustement des Taux Réels

Les taux par défaut sont **approximatifs**. Pour les vrais taux :

### **Recherchez sur** :
- Google : "1 franc congolais en dollar"
- XE.com : https://www.xe.com/currencyconverter/convert/?From=CDF
- API : https://exchangerate-api.com

### **Exemple de taux réels (04/12/2025 - à vérifier)** :

| De | Vers | Taux Approximatif |
|----|------|-------------------|
| 1 FC | USD | 0.00040 (2500 FC = 1 USD) |
| 1 FC | EUR | 0.00037 (2700 FC = 1 EUR) |
| 1 FC | FCFA | 0.22 (4.5 FC = 1 FCFA) |

Mettez à jour via :
```bash
POST /api/currency/rates/update
{
  "from": "FC",
  "to": "USD",
  "rate": 0.00040
}
```

---

## 🎯 Workflow Complet

### **1. Admin Configure les Taux**

```
ADMIN → POST /api/currency/rates/update
```

### **2. Backend Stocke en FC**

```
Facture créée : 50000 FC (stocké en base)
```

### **3. Frontend Demande les Stats**

```
GET /api/facturation/statistiques
```

### **4. Backend Convertit à la Volée**

```
CurrencyService.convertToAll(50000, 'FC')
→ { FC: 50000, USD: 20, EUR: 18.5, FCFA: 11000 }
```

### **5. Frontend Affiche Selon la Devise Choisie**

```
User sélectionne USD
→ Affiche : 20.00 $
```

---

## 📊 Impact sur les Modules

| Module | Modification | Difficulté |
|--------|-------------|-----------|
| **Dashboard** | Ajouter convertToAll() | Facile |
| **Facturation** | Ajouter montantsMultidevises | Facile |
| **Pharmacie** | Ajouter valeurStockMultidevises | Facile |
| **User** | default_currency dans profil | Facile |
| **Entities** | Ajouter colonne currency | Migration |

---

## ✅ Checklist d'Implémentation

- [x] Migration créée
- [x] Entity CurrencyRate créée
- [x] CurrencyService créé
- [x] CurrencyController créé
- [x] CurrencyModule créé
- [ ] Importer CurrencyModule dans AppModule
- [ ] Exécuter la migration
- [ ] Injecter CurrencyService dans Dashboard
- [ ] Injecter CurrencyService dans Facturation
- [ ] Injecter CurrencyService dans Pharmacie
- [ ] Modifier getStatistiquesFacturation()
- [ ] Modifier getPharmacieStats()
- [ ] Mettre à jour le frontend pour utiliser montantsMultidevises
- [ ] Tester les conversions
- [ ] Ajuster les taux réels

---

## 🎉 Résultat Final

**Backend** :
- ✅ Stocke en FC (source unique)
- ✅ Convertit automatiquement vers toutes les devises
- ✅ Cache les taux (performance)
- ✅ API pour gérer les taux (ADMIN)

**Frontend** :
- ✅ Reçoit les montants dans toutes les devises
- ✅ Affiche selon le choix de l'utilisateur
- ✅ Pas de calcul, juste affichage

**Système professionnel et scalable ! 💰🚀**

---

## 🚦 Voulez-vous que je Continue ?

Pour implémenter complètement le système, je dois :

1. ✅ Importer `CurrencyModule` dans `AppModule`
2. ✅ Modifier `DashboardService` pour utiliser `CurrencyService`
3. ✅ Modifier `FacturationService` pour retourner `montantsMultidevises`
4. ✅ Modifier `PharmacieService` pour retourner `valeurStockMultidevises`
5. ✅ Mettre à jour le frontend pour utiliser les nouvelles données

**Dites "OUI" et je continue l'implémentation complète ! 🚀**

