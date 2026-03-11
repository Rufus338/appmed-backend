# Configuration des Passerelles de Paiement

## 📋 Variables d'Environnement Requises

Ajoutez ces variables à votre fichier `.env` :

### Stripe (Cartes bancaires internationales)
```env
STRIPE_SECRET_KEY=sk_live_xxx
STRIPE_PUBLIC_KEY=pk_live_xxx
STRIPE_WEBHOOK_SECRET=whsec_xxx
STRIPE_PRICE_STARTER=price_xxx
STRIPE_PRICE_PRO=price_xxx
STRIPE_PRICE_ENTERPRISE=price_xxx
```

### Flutterwave (Mobile Money Afrique)
```env
FLUTTERWAVE_PUBLIC_KEY=FLWPUBK_xxx
FLUTTERWAVE_SECRET_KEY=FLWSECK_xxx
FLUTTERWAVE_WEBHOOK_SECRET=xxx
FLUTTERWAVE_PLAN_STARTER=starter_monthly
FLUTTERWAVE_PLAN_PRO=professional_monthly
FLUTTERWAVE_PLAN_ENTERPRISE=enterprise_monthly
```

### PayPal (Paiements internationaux)
```env
PAYPAL_CLIENT_ID=xxx
PAYPAL_CLIENT_SECRET=xxx
PAYPAL_MODE=live  # ou 'sandbox' pour les tests
PAYPAL_PLAN_STARTER=P-STARTER-MONTHLY
PAYPAL_PLAN_PRO=P-PRO-MONTHLY
PAYPAL_PLAN_ENTERPRISE=P-ENTERPRISE-MONTHLY
```

---

## 🚀 Étapes de Configuration

### 1. Stripe

1. Créer un compte sur [stripe.com](https://stripe.com)
2. Récupérer les clés API dans le dashboard
3. Créer les produits/prix pour chaque plan :
   - Starter: $29/mois
   - Professional: $99/mois
   - Enterprise: $299/mois
4. Configurer le webhook : `https://votre-domaine.com/subscriptions/webhook/stripe`

### 2. Flutterwave

1. Créer un compte sur [flutterwave.com](https://flutterwave.com)
2. Récupérer les clés API dans le dashboard
3. Créer les plans d'abonnement pour chaque plan
4. Configurer le webhook : `https://votre-domaine.com/subscriptions/webhook/flutterwave`

### 3. PayPal

1. Créer un compte développeur sur [developer.paypal.com](https://developer.paypal.com)
2. Créer une application et récupérer les credentials
3. Créer les plans d'abonnement dans le dashboard PayPal
4. Configurer le webhook : `https://votre-domaine.com/subscriptions/webhook/paypal`

---

## 📊 Comparaison des Tarifs

| Provider | Frais | Couverture | Mobile Money |
|----------|-------|------------|--------------|
| **Stripe** | 2.9% + $0.30 | Mondiale | ❌ |
| **Flutterwave** | 1.4% (local) / 3.8% (intl) | 34 pays africains | ✅ |
| **PayPal** | 2.9% + $0.30 | Mondiale | ❌ |

---

## 🔄 Sélection Automatique

Le système sélectionne automatiquement le provider selon le pays :

- **Afrique** (SN, CI, CM, KE, GH, NG, etc.) → **Flutterwave**
- **Autres pays** → **Stripe**

Vous pouvez aussi forcer un provider dans la requête :

```json
{
  "planType": "professional",
  "provider": "paypal"
}
```

