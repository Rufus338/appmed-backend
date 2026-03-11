# Module de Paiement Multi-Passerelles

Ce module permet de gérer les abonnements via **3 passerelles de paiement** :

## 🌍 Passerelles Disponibles

### 1. **Stripe** 💳
- **Usage** : Cartes bancaires internationales
- **Couverture** : Mondiale
- **Frais** : 2.9% + $0.30 (US) / 3.9% + frais fixes (international)
- **Idéal pour** : Clients internationaux, cartes bancaires

### 2. **Flutterwave** 🌍
- **Usage** : Mobile Money et cartes en Afrique
- **Couverture** : 34 pays africains
- **Frais** : 1.4% (local) / 3.8% (international)
- **Mobile Money** : M-Pesa, Orange Money, MTN MoMo, Airtel Money, Wave
- **Idéal pour** : Clients africains, Mobile Money

### 3. **PayPal** 💰
- **Usage** : Paiements internationaux
- **Couverture** : Mondiale
- **Frais** : 2.9% + $0.30 (US) / 4.4% + frais fixes (international)
- **Idéal pour** : Clients préférant PayPal

---

## ⚙️ Configuration

### Variables d'environnement

#### Stripe
```env
STRIPE_SECRET_KEY=sk_live_xxx
STRIPE_PUBLIC_KEY=pk_live_xxx
STRIPE_WEBHOOK_SECRET=whsec_xxx
STRIPE_PRICE_STARTER=price_xxx
STRIPE_PRICE_PRO=price_xxx
STRIPE_PRICE_ENTERPRISE=price_xxx
```

#### Flutterwave
```env
FLUTTERWAVE_PUBLIC_KEY=FLWPUBK_xxx
FLUTTERWAVE_SECRET_KEY=FLWSECK_xxx
FLUTTERWAVE_WEBHOOK_SECRET=xxx
FLUTTERWAVE_PLAN_STARTER=starter_monthly
FLUTTERWAVE_PLAN_PRO=professional_monthly
FLUTTERWAVE_PLAN_ENTERPRISE=enterprise_monthly
```

#### PayPal
```env
PAYPAL_CLIENT_ID=xxx
PAYPAL_CLIENT_SECRET=xxx
PAYPAL_MODE=live  # ou 'sandbox' pour les tests
PAYPAL_PLAN_STARTER=P-STARTER-MONTHLY
PAYPAL_PLAN_PRO=P-PRO-MONTHLY
PAYPAL_PLAN_ENTERPRISE=P-ENTERPRISE-MONTHLY
```

---

## 📝 Utilisation

### Créer une session de checkout

```typescript
POST /subscriptions/checkout
{
  "planType": "professional",
  "provider": "flutterwave"  // Optionnel : sélection automatique selon la région
}
```

### Créer un abonnement

```typescript
POST /subscriptions/create
{
  "planType": "professional",
  "provider": "stripe"  // Optionnel
}
```

---

## 🔄 Sélection Automatique du Provider

Le système sélectionne automatiquement le provider selon le pays de l'utilisateur :

- **Afrique** (SN, CI, CM, KE, GH, NG, etc.) → **Flutterwave**
- **Autres pays** → **Stripe** (par défaut)

---

## 📊 Tarifs Mobile Money en Afrique

| Service | Frais collecte | Pays principaux |
|---------|----------------|-----------------|
| M-Pesa | 0.5% - 2% | Kenya, Tanzanie, RDC |
| Orange Money | 0.5% - 3% | Sénégal, Côte d'Ivoire, Mali |
| MTN MoMo | 0.75% - 2.5% | Ghana, Cameroun, Ouganda |
| Wave | 1% fixe | Sénégal, Côte d'Ivoire |
| Airtel Money | 0.5% - 2.5% | Kenya, Ouganda, Tanzanie |

---

## 🏗️ Architecture

```
PaymentService (Service centralisé)
├── StripeGateway
├── FlutterwaveGateway
└── PayPalGateway
```

Chaque gateway implémente `PaymentGatewayInterface` pour une utilisation uniforme.

---

## 🔗 Webhooks

### Stripe
```
POST /subscriptions/webhook/stripe
Header: stripe-signature
```

### Flutterwave
```
POST /subscriptions/webhook/flutterwave
Header: verif-hash
```

### PayPal
```
POST /subscriptions/webhook/paypal
Header: paypal-transmission-id
```

---

## 📚 Documentation

- [Stripe API](https://stripe.com/docs/api)
- [Flutterwave API](https://developer.flutterwave.com/docs)
- [PayPal API](https://developer.paypal.com/docs/api/overview/)

