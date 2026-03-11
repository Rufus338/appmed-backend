# 💳 Fonctionnement du Service de Paiement dans l'Application

## 📋 Vue d'Ensemble

Le système de paiement permet aux structures de santé de s'abonner à AppMed via **3 passerelles de paiement** :
- **Stripe** : Cartes bancaires internationales
- **Flutterwave** : Mobile Money et cartes en Afrique
- **PayPal** : Paiements internationaux

---

## 🏗️ Architecture du Système

```
┌─────────────────────────────────────────────────────────────┐
│                    FRONTEND (React)                         │
│  ┌──────────────────────────────────────────────────────┐  │
│  │  SubscriptionPlansPage.tsx                           │  │
│  │  - Affiche les 4 plans (Free, Starter, Pro, Ent)    │  │
│  │  - Permet de choisir un plan                         │  │
│  └──────────────────────────────────────────────────────┘  │
│                          │                                   │
│                          ▼                                   │
│  ┌──────────────────────────────────────────────────────┐  │
│  │  ProviderSelector.tsx                                │  │
│  │  - Sélection de la méthode de paiement               │  │
│  │  - Sélection automatique selon la région             │  │
│  └──────────────────────────────────────────────────────┘  │
└───────────────────────────┬─────────────────────────────────┘
                            │
                            │ API Call
                            ▼
┌─────────────────────────────────────────────────────────────┐
│                    BACKEND (NestJS)                         │
│  ┌──────────────────────────────────────────────────────┐  │
│  │  SubscriptionController                              │  │
│  │  POST /subscriptions/checkout                        │  │
│  └──────────────────────────────────────────────────────┘  │
│                          │                                   │
│                          ▼                                   │
│  ┌──────────────────────────────────────────────────────┐  │
│  │  SubscriptionService                                 │  │
│  │  - Gère la logique métier                            │  │
│  │  - Détermine le provider à utiliser                  │  │
│  └──────────────────────────────────────────────────────┘  │
│                          │                                   │
│                          ▼                                   │
│  ┌──────────────────────────────────────────────────────┐  │
│  │  PaymentService                                      │  │
│  │  - Service centralisé pour toutes les passerelles    │  │
│  │  - Sélection automatique du provider                 │  │
│  └──────────────────────────────────────────────────────┘  │
│                          │                                   │
│          ┌───────────────┼───────────────┐                  │
│          ▼               ▼               ▼                  │
│  ┌──────────┐    ┌──────────────┐  ┌──────────┐           │
│  │  Stripe  │    │ Flutterwave  │  │  PayPal  │           │
│  │ Gateway  │    │   Gateway    │  │ Gateway  │           │
│  └──────────┘    └──────────────┘  └──────────┘           │
└─────────────────────────────────────────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────────────┐
│              PROVIDERS EXTERNES                             │
│  ┌──────────┐    ┌──────────────┐  ┌──────────┐           │
│  │  Stripe  │    │ Flutterwave  │  │  PayPal  │           │
│  │   API    │    │     API      │  │   API    │           │
│  └──────────┘    └──────────────┘  └──────────┘           │
└─────────────────────────────────────────────────────────────┘
```

---

## 🔄 Flux de Paiement Complet

### Étape 1 : Visualisation des Plans

**Frontend :**
1. L'utilisateur accède à `/subscription/plans`
2. Le composant `SubscriptionPlansPage` charge les plans via `useGetPlansQuery()`
3. Les 4 plans s'affichent avec leurs features et prix

**Backend :**
```
GET /api/subscriptions/plans
→ SubscriptionController.getPlans()
→ SubscriptionService.getPlansInfo()
→ Retourne les 4 plans avec leurs limites
```

---

### Étape 2 : Sélection d'un Plan

**Frontend :**
1. L'utilisateur clique sur "Choisir ce plan" sur un `PlanCard`
2. Si le plan est gratuit → Création directe (pas de paiement)
3. Si le plan est payant → Ouverture d'un dialog avec `ProviderSelector`

**ProviderSelector :**
- Affiche les 3 options de paiement (Stripe, Flutterwave, PayPal)
- **Sélection automatique** selon le pays de l'utilisateur :
  - **Afrique** (SN, CI, CM, KE, GH, NG, etc.) → Flutterwave
  - **Autres pays** → Stripe
- L'utilisateur peut aussi choisir manuellement

---

### Étape 3 : Création de la Session de Checkout

**Frontend :**
```typescript
const [createCheckout] = useCreateCheckoutSessionMutation();
const result = await createCheckout({
  planType: PlanType.PROFESSIONAL,
  provider: PaymentProvider.STRIPE, // Optionnel
}).unwrap();

// Redirection vers l'URL de checkout
window.location.href = result.url;
```

**Backend :**
```
POST /api/subscriptions/checkout
Body: {
  planType: "professional",
  provider: "stripe" // Optionnel
}

→ SubscriptionController.createCheckoutSession()
→ SubscriptionService.createCheckoutSession()
  - Détermine le provider (automatique ou fourni)
  - Récupère/crée le client via PaymentService
  - Appelle la gateway appropriée
→ Gateway.createCheckoutSession()
  - Crée une session de checkout chez le provider
  - Retourne l'URL de redirection
```

---

### Étape 4 : Paiement chez le Provider

L'utilisateur est **redirigé** vers la page de paiement du provider :

**Stripe :**
- Page Stripe Checkout
- Saisie des informations de carte bancaire
- Validation du paiement

**Flutterwave :**
- Page Flutterwave
- Options : Carte bancaire, Mobile Money (M-Pesa, Orange Money, MTN MoMo, etc.)
- Validation du paiement

**PayPal :**
- Page PayPal
- Connexion à PayPal ou saisie des informations de carte
- Validation du paiement

---

### Étape 5 : Retour après Paiement

**Succès :**
```
URL: /subscription/success?session_id=xxx&provider=stripe
→ CheckoutSuccessPage
→ Rafraîchit l'abonnement
→ Affiche le statut de l'abonnement
```

**Annulation :**
```
URL: /subscription/cancel
→ CheckoutCancelPage
→ Message d'annulation
→ Option pour réessayer
```

---

### Étape 6 : Webhook (Traitement Asynchrone)

**Backend :**
Le provider envoie un webhook pour confirmer le paiement :

```
POST /api/subscriptions/webhook/stripe
Header: stripe-signature: xxx
Body: { event type, data }

→ SubscriptionController.handleStripeWebhook()
→ StripeGateway.verifyWebhook()
→ SubscriptionService.handleWebhook()
→ Mise à jour de l'abonnement en base de données
```

**Événements traités :**
- `customer.subscription.created` → Création de l'abonnement
- `customer.subscription.updated` → Mise à jour (changement de plan, etc.)
- `invoice.payment_succeeded` → Paiement réussi
- `invoice.payment_failed` → Échec de paiement
- `checkout.session.completed` → Checkout complété

**⚠️ STATUT D'IMPLÉMENTATION :**
- ✅ **Stripe** : Webhook reçu mais **non connecté** (TODO ligne 220-221 du contrôleur)
- ⚠️ **Flutterwave** : Webhook reçu mais **non implémenté** (TODO ligne 238)
- ⚠️ **PayPal** : Webhook reçu mais **non implémenté** (TODO ligne 256)

**📋 Voir** : `MANQUANTS_PAIEMENT.md` pour la liste complète des fonctionnalités manquantes.

---

## 💾 Gestion de l'Abonnement

### Consultation de l'Abonnement Actuel

**Frontend :**
```typescript
const { data } = useGetSubscriptionQuery();
// Affiche :
// - Plan actuel
// - Statut (actif, en essai, annulé, etc.)
// - Limites (staff, patients, consultations, etc.)
// - Jours restants
```

**Backend :**
```
GET /api/subscriptions
→ SubscriptionController.getSubscription()
→ SubscriptionService.getOrCreateDefaultSubscription()
→ Retourne l'abonnement avec toutes les infos
```

---

### Changement de Plan

**Flux :**
1. Utilisateur va sur `/subscription/manage`
2. Clique sur "Changer de plan"
3. Sélectionne le nouveau plan
4. Backend met à jour l'abonnement
5. Provider ajuste le paiement (pro-ration Stripe)

**Backend :**
```
POST /api/subscriptions/change-plan
Body: { planType: "enterprise" }

→ SubscriptionService.changePlan()
→ Gateway.updateSubscription() (si supporté)
→ Mise à jour des limites dans la base de données
```

---

### Annulation d'Abonnement

**Options :**
1. **Immédiate** → L'abonnement est annulé tout de suite, retour au plan gratuit
2. **À la fin de la période** → L'utilisateur garde l'accès jusqu'à la fin du mois

**Backend :**
```
POST /api/subscriptions/cancel
Body: { immediately: false }

→ SubscriptionService.cancelSubscription()
→ Gateway.cancelSubscription()
→ Mise à jour du statut
```

---

### Portail de Facturation

Pour gérer les factures, méthodes de paiement, etc. :

```
POST /api/subscriptions/portal
→ SubscriptionService.createCustomerPortalSession()
→ Gateway.createPortalSession()
→ Redirection vers le portail du provider
```

---

## 👤 Gestion des Clients (Customers)

### Création Automatique de Client

Lors de la création d'une session de checkout ou d'un abonnement, le système crée automatiquement un client chez le provider si nécessaire :

**Backend :**
```typescript
// Dans SubscriptionService.getOrCreateCustomer()
1. Vérifie si un client existe déjà pour ce userId et ce provider
2. Si oui → Retourne le customerId existant
3. Si non → Crée un nouveau client via la gateway
   - Email de la structure
   - Nom légal (legalName)
   - Téléphone
   - Métadonnées : userId, structureType, country
```

**Métadonnées incluses :**
- `userId` : ID de la structure dans AppMed
- `structureType` : Type de structure (clinique, hôpital, etc.)
- `country` : Pays de la structure (pour sélection automatique du provider)

**Rétrocompatibilité :**
- Les anciens abonnements Stripe utilisent `stripeCustomerId`
- Les nouveaux utilisent `externalCustomerId` (multi-provider)

---

## 📦 Métadonnées dans les Sessions de Checkout

Chaque session de checkout inclut des métadonnées pour le traitement des webhooks :

**Métadonnées standard :**
```json
{
  "userId": "123",
  "planType": "professional",
  "structureType": "clinique",
  "country": "SN"
}
```

**Utilisation :**
- Les webhooks utilisent ces métadonnées pour identifier la structure
- Permet de créer/mettre à jour l'abonnement sans dépendre de l'URL de retour
- Essentiel pour la sécurité et la traçabilité

---

## 🔄 Réactivation d'Abonnement

### Fonctionnalité

Si un utilisateur annule son abonnement mais souhaite le réactiver avant la fin de la période :

**Frontend :**
```typescript
const [reactivate] = useReactivateSubscriptionMutation();
await reactivate().unwrap();
```

**Backend :**
```
POST /api/subscriptions/reactivate
→ SubscriptionService.reactivateSubscription()
→ Annule l'annulation programmée (cancel_at_period_end = false)
→ Met à jour le statut → ACTIVE
```

**Note :** La réactivation dépend du provider :
- **Stripe** : Supporte la réactivation en annulant `cancel_at_period_end`
- **Flutterwave/PayPal** : Peut nécessiter une recréation selon l'implémentation

---

## 💳 Portail de Facturation

### Accès au Portail

Le portail permet aux utilisateurs de :
- Gérer leurs méthodes de paiement
- Consulter leurs factures
- Télécharger des reçus
- Modifier leur abonnement (selon le provider)

**Frontend :**
```typescript
const [createPortal] = useCreatePortalSessionMutation();
const { url } = await createPortal().unwrap();
window.location.href = url; // Redirection vers le portail
```

**Backend :**
```
POST /api/subscriptions/portal
→ SubscriptionService.createCustomerPortalSession()
→ Gateway.createPortalSession()
→ Retourne l'URL du portail du provider
```

**URL de retour :**
- Après gestion dans le portail, l'utilisateur est redirigé vers `/settings/billing`

**Disponibilité par provider :**
- ✅ **Stripe** : Portail complet avec toutes les fonctionnalités
- ⚠️ **Flutterwave** : Portail limité (selon l'API)
- ⚠️ **PayPal** : Portail PayPal standard

---

## 🗄️ Structure de la Base de Données

### Entité Subscription

**Champs principaux :**
```typescript
{
  id: number;                    // ID interne
  userId: number;                // ID de la structure (tenant)
  paymentProvider: PaymentProvider; // Provider utilisé (stripe/flutterwave/paypal)
  
  // Identifiants génériques (multi-provider)
  externalCustomerId: string;    // ID client chez le provider
  externalSubscriptionId: string; // ID abonnement chez le provider
  externalPriceId: string;       // ID prix chez le provider
  
  // Rétrocompatibilité Stripe
  stripeCustomerId?: string;
  stripeSubscriptionId?: string;
  stripePriceId?: string;
  
  // Plan et statut
  planType: PlanType;           // free/starter/professional/enterprise
  status: SubscriptionStatus;   // active/canceled/past_due/trialing/etc.
  
  // Prix et devise
  monthlyPriceCents: number;    // Prix mensuel en centimes
  currency: string;              // USD, EUR, XOF, etc.
  
  // Limites du plan
  maxStaff: number;
  maxPatients: number;
  maxMonthlyConsultations: number;
  maxActiveHospitalizations: number;
  maxMonthlySurgeries: number;
  
  // Features
  hasIAFeatures: boolean;
  hasAdvancedReports: boolean;
  hasMultiDepartment: boolean;
  hasApiAccess: boolean;
  
  // Dates
  trialStart?: Date;
  trialEnd?: Date;
  currentPeriodStart?: Date;
  currentPeriodEnd?: Date;
  canceledAt?: Date;
}
```

**Index :**
- `IDX_SUBSCRIPTION_STRIPE_ID` : Sur `stripeSubscriptionId`
- `IDX_SUBSCRIPTION_STATUS` : Sur `status`
- `IDX_SUBSCRIPTION_USER` : Sur `userId`

---

## 📊 Statuts d'Abonnement

### Énumération SubscriptionStatus

| Statut | Description | Comportement |
|--------|-------------|--------------|
| `ACTIVE` | Abonnement actif | ✅ Toutes les fonctionnalités disponibles |
| `TRIALING` | Période d'essai | ✅ Accès complet, pas de paiement encore |
| `PAST_DUE` | Paiement en retard | ⚠️ Accès limité, retry automatique |
| `CANCELED` | Annulé | ❌ Retour au plan gratuit |
| `UNPAID` | Non payé | ❌ Accès bloqué |
| `INCOMPLETE` | Incomplet | ⚠️ Paiement en cours |
| `INCOMPLETE_EXPIRED` | Incomplet expiré | ❌ Échec définitif |

### Méthodes Utilitaires

**Dans l'entité Subscription :**
```typescript
isActive(): boolean        // ACTIVE ou TRIALING
isTrialing(): boolean      // Statut TRIALING
isCanceled(): boolean      // Statut CANCELED
isPastDue(): boolean       // Statut PAST_DUE
getDaysRemaining(): number // Jours avant fin de période
getTrialDaysRemaining(): number // Jours restants d'essai
canAccessFeature(feature): boolean // Vérifie accès à une feature
```

---

## 🎁 Période d'Essai (Trial)

### Configuration

Par défaut, tous les nouveaux abonnements payants bénéficient d'une **période d'essai de 14 jours** :

**Backend :**
```typescript
// Dans SubscriptionService.createSubscription()
const subscriptionResult = await gateway.createSubscription({
  customerId,
  planType,
  priceId,
  userId,
  trialDays: 14, // ✅ 14 jours d'essai gratuit
});
```

**Comportement :**
- ✅ Accès complet aux fonctionnalités du plan pendant l'essai
- ✅ Pas de paiement immédiat
- ✅ À la fin de l'essai → Paiement automatique
- ✅ Si paiement échoue → Statut `PAST_DUE`

**Gestion :**
- `trialStart` : Date de début de l'essai
- `trialEnd` : Date de fin de l'essai
- `getTrialDaysRemaining()` : Calcule les jours restants

---

## 🔧 Gestion des Erreurs

### Erreurs Communes

**1. Provider non disponible :**
```typescript
BadRequestException: "Passerelle stripe non disponible"
```
- **Cause** : Provider non configuré dans les variables d'environnement
- **Solution** : Vérifier les clés API du provider

**2. Client déjà existant :**
```typescript
BadRequestException: "Un abonnement actif existe déjà"
```
- **Cause** : Tentative de créer un deuxième abonnement
- **Solution** : Utiliser `changePlan()` pour modifier le plan existant

**3. Plan gratuit sans paiement :**
```typescript
BadRequestException: "Le plan gratuit ne nécessite pas de paiement"
```
- **Cause** : Tentative de créer une session de checkout pour le plan gratuit
- **Solution** : Utiliser `createFreeSubscription()` directement

**4. Abonnement non trouvé :**
```typescript
NotFoundException: "Aucun abonnement trouvé"
```
- **Cause** : Structure sans abonnement
- **Solution** : Le système crée automatiquement un plan gratuit via `getOrCreateDefaultSubscription()`

**5. Limite atteinte :**
```typescript
ForbiddenException: "Limite d'hospitalisations actives atteinte (25). 
                    Passez à un plan supérieur pour augmenter cette limite."
```
- **Cause** : Tentative de créer une ressource au-delà de la limite
- **Solution** : Upgrader le plan ou attendre la fin de la période

---

## 🔐 Sécurité et Isolation

### Multi-Tenancy

- Chaque `User` (structure de santé) est un tenant
- Les abonnements sont isolés par `userId`
- Le middleware `TenantMiddleware` filtre automatiquement les requêtes

### Vérification des Limites

Le système vérifie automatiquement les limites lors de :
- **Création d'un staff** → `SubscriptionLimitsService.checkStaffLimit()`
- **Création d'un patient** → `SubscriptionLimitsService.checkPatientLimit()`
- **Création d'une consultation** → Vérification des consultations mensuelles
- **Création d'une hospitalisation** → `SubscriptionLimitsService.checkHospitalizationLimit()`
- **Création d'un acte chirurgical** → `SubscriptionLimitsService.checkSurgeryLimit()`
- **Utilisation de l'IA** → `SubscriptionLimitsService.requireIAFeature()`

**Exemple :**
```typescript
// Dans HospitalizationService.create()
const activeCount = await countActiveHospitalizations(userId);
await subscriptionLimitsService.checkHospitalizationLimit(userId, activeCount);
// Si limite atteinte → ForbiddenException avec message explicite
```

---

## 📊 Plans et Limites

### Plan Gratuit
- **Prix** : $0/mois
- **Limites** :
  - 3 membres du personnel
  - 50 patients
  - 100 consultations/mois
  - 5 hospitalisations actives
  - 10 actes chirurgicaux/mois
- **Features** : ❌ IA, ❌ Rapports avancés

### Plan Starter
- **Prix** : $29/mois
- **Limites** :
  - 10 membres du personnel
  - 500 patients
  - 1000 consultations/mois
  - 25 hospitalisations actives
  - 50 actes chirurgicaux/mois
- **Features** : ❌ IA, ✅ Rapports avancés

### Plan Professional
- **Prix** : $99/mois
- **Limites** :
  - 50 membres du personnel
  - 5000 patients
  - 10000 consultations/mois
  - 100 hospitalisations actives
  - 200 actes chirurgicaux/mois
- **Features** : ✅ IA, ✅ Rapports avancés, ✅ Multi-départements

### Plan Enterprise
- **Prix** : $299/mois
- **Limites** : **Illimité** pour tout
- **Features** : ✅ Toutes les features + Accès API

---

## 🌍 Sélection Automatique du Provider

Le système sélectionne automatiquement le provider selon le pays :

```typescript
// Dans PaymentService.getDefaultGateway()
const africanCountries = ['SN', 'CI', 'CM', 'KE', 'GH', 'NG', 'ZA', ...];
if (country && africanCountries.includes(country)) {
  return FlutterwaveGateway; // Mobile Money disponible
} else {
  return StripeGateway; // Par défaut
}
```

**Pays africains détectés automatiquement :**
- Sénégal (SN)
- Côte d'Ivoire (CI)
- Cameroun (CM)
- Kenya (KE)
- Ghana (GH)
- Nigeria (NG)
- Afrique du Sud (ZA)
- Togo (TG)
- Bénin (BJ)
- Burkina Faso (BF)
- Mali (ML)

---

## 🔔 Notifications et Alertes

### Alertes Utilisateur

**Quand une limite est atteinte :**
```
❌ ForbiddenException
Message: "Limite d'hospitalisations actives atteinte (25). 
         Passez à un plan supérieur pour augmenter cette limite."
```

**Quand l'abonnement expire :**
- Email de rappel (à implémenter)
- Notification dans l'interface

**Quand le paiement échoue :**
- Statut → `PAST_DUE`
- Email de notification
- Tentative automatique de retry (géré par Stripe/Flutterwave/PayPal)

---

## 📈 Tableau de Bord

### Informations Affichées

Sur `/subscription/manage` :
- ✅ Plan actuel et prix
- ✅ Statut (Actif, En essai, Annulé, etc.)
- ✅ Jours restants avant renouvellement
- ✅ Période d'essai (si applicable)
- ✅ Limites actuelles
- ✅ Features activées

### Actions Disponibles

- 🔄 Changer de plan
- ❌ Annuler l'abonnement
- 🔁 Réactiver (si annulé)
- 💳 Accéder au portail de facturation
- 📄 Voir les factures (via le portail)

---

## 🔧 Configuration Requise

### Variables d'Environnement (Backend)

```env
# Stripe (Minimum requis)
STRIPE_SECRET_KEY=sk_test_xxx
STRIPE_PUBLIC_KEY=pk_test_xxx
STRIPE_WEBHOOK_SECRET=whsec_xxx
STRIPE_PRICE_STARTER=price_xxx
STRIPE_PRICE_PRO=price_xxx
STRIPE_PRICE_ENTERPRISE=price_xxx

# Flutterwave (Optionnel)
FLUTTERWAVE_PUBLIC_KEY=FLWPUBK_xxx
FLUTTERWAVE_SECRET_KEY=FLWSECK_xxx
FLUTTERWAVE_WEBHOOK_SECRET=xxx
FLUTTERWAVE_PLAN_STARTER=xxx
FLUTTERWAVE_PLAN_PRO=xxx
FLUTTERWAVE_PLAN_ENTERPRISE=xxx

# PayPal (Optionnel)
PAYPAL_CLIENT_ID=xxx
PAYPAL_CLIENT_SECRET=xxx
PAYPAL_MODE=sandbox
PAYPAL_PLAN_STARTER=P-xxx
PAYPAL_PLAN_PRO=P-xxx
PAYPAL_PLAN_ENTERPRISE=P-xxx
```

---

## 🧪 Tests et Validation

### Scénarios de Test

1. **Création d'abonnement gratuit**
   - ✅ Doit créer directement sans paiement
   - ✅ Doit avoir les limites du plan gratuit

2. **Création d'abonnement payant**
   - ✅ Doit créer une session de checkout
   - ✅ Doit rediriger vers le provider
   - ✅ Après paiement, doit créer l'abonnement

3. **Vérification des limites**
   - ✅ Doit bloquer la création si limite atteinte
   - ✅ Doit afficher un message explicite
   - ✅ Doit proposer d'upgrader

4. **Changement de plan**
   - ✅ Doit mettre à jour les limites
   - ✅ Doit ajuster le paiement (pro-ration)

5. **Annulation**
   - ✅ Doit annuler l'abonnement
   - ✅ Doit revenir au plan gratuit
   - ✅ Doit garder l'accès jusqu'à la fin de la période (option)

---

## 📝 Endpoints API

### Public
- `GET /api/subscriptions/plans` - Liste des plans disponibles

### Authentifié
- `GET /api/subscriptions` - Récupérer l'abonnement actuel
- `POST /api/subscriptions/checkout` - Créer une session de checkout
- `POST /api/subscriptions/create` - Créer un abonnement (Stripe Elements)
- `POST /api/subscriptions/change-plan` - Changer de plan
- `POST /api/subscriptions/cancel` - Annuler l'abonnement
- `POST /api/subscriptions/reactivate` - Réactiver un abonnement
- `POST /api/subscriptions/portal` - Accéder au portail de facturation

### Webhooks (Public, vérifié par signature)
- `POST /api/subscriptions/webhook/stripe` - Webhook Stripe
- `POST /api/subscriptions/webhook/flutterwave` - Webhook Flutterwave
- `POST /api/subscriptions/webhook/paypal` - Webhook PayPal

---

## 🔍 Vérification et Debugging

### Logs Importants

**Backend :**
- `✅ Client {provider} créé: {customerId} pour structure {userId}`
- `📥 Webhook Stripe reçu: {event.type}`
- `✅ Abonnement créé: {subscription.id}`
- `✅ Abonnement mis à jour: {subscription.id}`
- `⚠️ Paiement mensuel échoué: {subscription.id}`

**Vérification d'un abonnement :**
```typescript
// Via l'API
GET /api/subscriptions
→ Retourne toutes les informations de l'abonnement
→ Inclut les jours restants, le statut, les limites, etc.
```

### Debugging des Webhooks

**Stripe :**
```bash
# Tester un webhook localement avec Stripe CLI
stripe listen --forward-to localhost:3000/api/subscriptions/webhook/stripe
stripe trigger customer.subscription.created
```

**Vérifier les métadonnées :**
- Les métadonnées doivent contenir `userId` et `planType`
- Essentiel pour créer/mettre à jour l'abonnement correctement

---

## 🔄 Migration Multi-Provider

### Rétrocompatibilité

Le système supporte à la fois :
- **Anciens abonnements Stripe** : Utilisent `stripeCustomerId`, `stripeSubscriptionId`
- **Nouveaux abonnements multi-provider** : Utilisent `externalCustomerId`, `externalSubscriptionId`

**Migration automatique :**
- Lors de la création d'un nouvel abonnement, les deux formats sont remplis
- Les anciens abonnements continuent de fonctionner sans modification

**Champs de compatibilité :**
```typescript
// Pour Stripe uniquement
stripeCustomerId === externalCustomerId
stripeSubscriptionId === externalSubscriptionId
stripePriceId === externalPriceId
```

---

## 📱 Intégration Frontend

### Hooks RTK Query Disponibles

**Récupération :**
```typescript
const { data, isLoading } = useGetSubscriptionQuery();
const { data: plans } = useGetPlansQuery();
```

**Mutations :**
```typescript
const [createCheckout] = useCreateCheckoutSessionMutation();
const [createSubscription] = useCreateSubscriptionMutation();
const [changePlan] = useChangePlanMutation();
const [cancel] = useCancelSubscriptionMutation();
const [reactivate] = useReactivateSubscriptionMutation();
const [createPortal] = useCreatePortalSessionMutation();
```

**Exemple complet :**
```typescript
const handleSubscribe = async (planType: PlanType, provider?: PaymentProvider) => {
  try {
    if (planType === PlanType.FREE) {
      await createSubscription({ planType }).unwrap();
      toast.success('Plan gratuit activé');
    } else {
      const { url } = await createCheckout({ planType, provider }).unwrap();
      window.location.href = url; // Redirection vers le provider
    }
  } catch (error) {
    toast.error('Erreur lors de la création de l\'abonnement');
  }
};
```

---

## 🚀 Déploiement

### Checklist Production

- [ ] Configuration des clés API en mode **LIVE** (pas test/sandbox)
- [ ] Configuration des webhooks avec URL de production
- [ ] Test de tous les providers
- [ ] Vérification de la sécurité (HTTPS, signatures webhook)
- [ ] Monitoring des erreurs de paiement
- [ ] Configuration des emails de notification

---

## 📚 Documentation Complémentaire

- **Configuration Dashboards** : `DASHBOARD_CONFIGURATION.md`
- **Setup Rapide** : `QUICK_START_PAYMENT.md`
- **Variables d'Environnement** : `PAYMENT_SETUP.md`
- **Fonctionnalités Manquantes** : `MANQUANTS_PAIEMENT.md` ⚠️
- **Documentation Technique Backend** : `src/payment/README.md`
- **Documentation Frontend** : `appmed-frontend/src/features/subscription/README.md`

---

## ❓ FAQ

**Q : Un utilisateur peut-il avoir plusieurs abonnements ?**
R : Non, une structure (User) ne peut avoir qu'un seul abonnement actif à la fois.

**Q : Que se passe-t-il si le paiement échoue ?**
R : L'abonnement passe en statut `PAST_DUE`. Le provider tentera de nouveau automatiquement. Si tous les essais échouent, l'abonnement est annulé.

**Q : Peut-on changer de provider après avoir souscrit ?**
R : Non, mais on peut changer de plan. Pour changer de provider, il faut annuler et recréer.

**Q : Les limites sont-elles vérifiées en temps réel ?**
R : Oui, à chaque création de ressource (staff, patient, consultation, etc.), les limites sont vérifiées.

**Q : Que se passe-t-il si on dépasse une limite ?**
R : Une exception `ForbiddenException` est levée avec un message explicite invitant à upgrader.

**Q : Comment fonctionne la période d'essai ?**
R : Tous les nouveaux abonnements payants bénéficient de 14 jours d'essai gratuit. Aucun paiement n'est effectué pendant cette période. À la fin, le paiement est automatiquement prélevé.

**Q : Peut-on changer de provider après avoir souscrit ?**
R : Non directement. Il faut annuler l'abonnement actuel et en créer un nouveau avec le provider souhaité. Les données sont conservées.

**Q : Que contiennent les métadonnées des sessions de checkout ?**
R : `userId`, `planType`, `structureType`, et `country`. Ces métadonnées sont essentielles pour le traitement des webhooks.

**Q : Comment fonctionne le portail de facturation ?**
R : Il redirige vers le portail du provider (Stripe/Flutterwave/PayPal) où l'utilisateur peut gérer ses méthodes de paiement, consulter ses factures et modifier son abonnement.

**Q : Que se passe-t-il si un webhook échoue ?**
R : Le provider réessaiera automatiquement. Les webhooks sont idempotents, donc les tentatives multiples sont sans danger.

**Q : Les limites sont-elles réinitialisées chaque mois ?**
R : Oui pour les limites mensuelles (consultations, actes chirurgicaux). Les limites globales (staff, patients, hospitalisations actives) sont permanentes.

---

## 📚 Références Techniques

### Fichiers Clés du Backend

- **Service principal** : `src/subscription/subscription.service.ts`
- **Contrôleur** : `src/subscription/subscription.controller.ts`
- **Entité** : `src/subscription/subscription.entity.ts`
- **Service de paiement** : `src/payment/payment.service.ts`
- **Gateways** :
  - `src/payment/gateways/stripe.gateway.ts`
  - `src/payment/gateways/flutterwave.gateway.ts`
  - `src/payment/gateways/paypal.gateway.ts`
- **Interface** : `src/payment/interfaces/payment-gateway.interface.ts`
- **Limites** : `src/subscription/subscription-limits.service.ts`

### Fichiers Clés du Frontend

- **Page des plans** : `appmed-frontend/src/pages/SubscriptionPlansPage.tsx`
- **Sélecteur de provider** : `appmed-frontend/src/components/ProviderSelector.tsx`
- **Gestion d'abonnement** : `appmed-frontend/src/pages/SubscriptionManagePage.tsx`
- **API hooks** : `appmed-frontend/src/services/api/subscriptionApi.ts`

---

*Dernière mise à jour : 2024*

