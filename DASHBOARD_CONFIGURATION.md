# 📊 Configuration des Dashboards de Paiement

Guide étape par étape pour configurer les produits et plans dans chaque dashboard.

---

## 1️⃣ STRIPE Dashboard

### Étape 1 : Créer les Produits

1. Connectez-vous à [dashboard.stripe.com](https://dashboard.stripe.com)
2. Allez dans **Products** → **Add product**

#### Produit 1 : Starter Plan
- **Name** : `AppMed Starter`
- **Description** : `Plan Starter pour petites structures de santé`
- **Pricing** :
  - **Price** : `$29.00`
  - **Billing period** : `Monthly (recurring)`
  - **Currency** : `USD`
- Cliquez sur **Save product**
- **Copiez le Price ID** (commence par `price_xxx`) → C'est votre `STRIPE_PRICE_STARTER`

#### Produit 2 : Professional Plan
- **Name** : `AppMed Professional`
- **Description** : `Plan Professionnel pour cliniques`
- **Pricing** :
  - **Price** : `$99.00`
  - **Billing period** : `Monthly (recurring)`
  - **Currency** : `USD`
- Cliquez sur **Save product**
- **Copiez le Price ID** → C'est votre `STRIPE_PRICE_PRO`

#### Produit 3 : Enterprise Plan
- **Name** : `AppMed Enterprise`
- **Description** : `Plan Entreprise pour hôpitaux`
- **Pricing** :
  - **Price** : `$299.00`
  - **Billing period** : `Monthly (recurring)`
  - **Currency** : `USD`
- Cliquez sur **Save product**
- **Copiez le Price ID** → C'est votre `STRIPE_PRICE_ENTERPRISE`

### Étape 2 : Récupérer les Clés API

1. Allez dans **Developers** → **API keys**
2. **Secret key** (commence par `sk_live_` ou `sk_test_`) → `STRIPE_SECRET_KEY`
3. **Publishable key** (commence par `pk_live_` ou `pk_test_`) → `STRIPE_PUBLIC_KEY`

### Étape 3 : Configurer le Webhook

1. Allez dans **Developers** → **Webhooks**
2. Cliquez sur **Add endpoint**
3. **Endpoint URL** : `https://votre-domaine.com/subscriptions/webhook/stripe`
4. **Events to send** : Sélectionnez ces événements :
   - `customer.subscription.created`
   - `customer.subscription.updated`
   - `customer.subscription.deleted`
   - `invoice.payment_succeeded`
   - `invoice.payment_failed`
   - `checkout.session.completed`
5. Cliquez sur **Add endpoint**
6. **Copiez le Signing secret** (commence par `whsec_xxx`) → `STRIPE_WEBHOOK_SECRET`

### Étape 4 : Activer le Mode Live

⚠️ **Important** : Pour la production, basculez en mode **Live** :
1. Cliquez sur le toggle **Test mode** en haut à droite
2. Répétez les étapes 1-3 en mode Live
3. Utilisez les clés Live dans votre `.env`

---

## 2️⃣ FLUTTERWAVE Dashboard

### Étape 1 : Créer un Compte

1. Allez sur [dashboard.flutterwave.com](https://dashboard.flutterwave.com)
2. Créez un compte ou connectez-vous

### Étape 2 : Récupérer les Clés API

1. Allez dans **Settings** → **API Keys**
2. **Public Key** (commence par `FLWPUBK_`) → `FLUTTERWAVE_PUBLIC_KEY`
3. **Secret Key** (commence par `FLWSECK_`) → `FLUTTERWAVE_SECRET_KEY`

### Étape 3 : Créer les Plans d'Abonnement

Flutterwave utilise des **Plans** pour les abonnements récurrents.

#### Plan 1 : Starter
1. Allez dans **Subscriptions** → **Plans** → **Create Plan**
2. **Plan Name** : `AppMed Starter Monthly`
3. **Amount** : `2900` (en centimes, donc $29.00)
4. **Currency** : `USD`
5. **Interval** : `Monthly`
6. **Duration** : `Unlimited` (ou le nombre de mois souhaité)
7. Cliquez sur **Create Plan**
8. **Notez le Plan ID** → C'est votre `FLUTTERWAVE_PLAN_STARTER`

#### Plan 2 : Professional
1. **Plan Name** : `AppMed Professional Monthly`
2. **Amount** : `9900` (en centimes, donc $99.00)
3. **Currency** : `USD`
4. **Interval** : `Monthly`
5. **Duration** : `Unlimited`
6. **Notez le Plan ID** → `FLUTTERWAVE_PLAN_PRO`

#### Plan 3 : Enterprise
1. **Plan Name** : `AppMed Enterprise Monthly`
2. **Amount** : `29900` (en centimes, donc $299.00)
3. **Currency** : `USD`
4. **Interval** : `Monthly`
5. **Duration** : `Unlimited`
6. **Notez le Plan ID** → `FLUTTERWAVE_PLAN_ENTERPRISE`

### Étape 4 : Configurer le Webhook

1. Allez dans **Settings** → **Webhooks**
2. Cliquez sur **Add Webhook**
3. **Webhook URL** : `https://votre-domaine.com/subscriptions/webhook/flutterwave`
4. **Events** : Sélectionnez :
   - `subscription.created`
   - `subscription.updated`
   - `subscription.cancelled`
   - `charge.completed`
   - `charge.failed`
5. Cliquez sur **Save**
6. **Copiez le Webhook Secret** → `FLUTTERWAVE_WEBHOOK_SECRET`

### Étape 5 : Activer les Méthodes de Paiement

1. Allez dans **Settings** → **Payment Methods**
2. Activez les méthodes souhaitées :
   - ✅ **Card** (cartes bancaires)
   - ✅ **Mobile Money** (M-Pesa, Orange Money, MTN MoMo, etc.)
   - ✅ **Bank Transfer**
   - ✅ **USSD**

---

## 3️⃣ PAYPAL Dashboard

### Étape 1 : Créer un Compte Développeur

1. Allez sur [developer.paypal.com](https://developer.paypal.com)
2. Créez un compte ou connectez-vous
3. Allez dans **Dashboard**

### Étape 2 : Créer une Application

1. Cliquez sur **Create App**
2. **App Name** : `AppMed Subscriptions`
3. **Merchant** : Sélectionnez votre compte marchand
4. Cliquez sur **Create App**
5. **Client ID** → `PAYPAL_CLIENT_ID`
6. **Secret** → `PAYPAL_CLIENT_SECRET`
7. **Mode** : `Live` (ou `Sandbox` pour les tests) → `PAYPAL_MODE`

### Étape 3 : Créer les Plans d'Abonnement

PayPal utilise des **Billing Plans** pour les abonnements.

#### Plan 1 : Starter
1. Allez dans **Products** → **Subscriptions** → **Create Plan**
2. **Plan Name** : `AppMed Starter Monthly`
3. **Description** : `Plan Starter pour petites structures`
4. **Billing Cycle** :
   - **Frequency** : `Monthly`
   - **Price** : `$29.00`
   - **Currency** : `USD`
5. Cliquez sur **Save Plan**
6. **Copiez le Plan ID** (commence par `P-xxx`) → `PAYPAL_PLAN_STARTER`

#### Plan 2 : Professional
1. **Plan Name** : `AppMed Professional Monthly`
2. **Description** : `Plan Professionnel pour cliniques`
3. **Billing Cycle** :
   - **Frequency** : `Monthly`
   - **Price** : `$99.00`
   - **Currency** : `USD`
4. **Copiez le Plan ID** → `PAYPAL_PLAN_PRO`

#### Plan 3 : Enterprise
1. **Plan Name** : `AppMed Enterprise Monthly`
2. **Description** : `Plan Entreprise pour hôpitaux`
3. **Billing Cycle** :
   - **Frequency** : `Monthly`
   - **Price** : `$299.00`
   - **Currency** : `USD`
4. **Copiez le Plan ID** → `PAYPAL_PLAN_ENTERPRISE`

### Étape 4 : Configurer le Webhook

1. Allez dans **My Apps & Credentials** → Votre application
2. Cliquez sur **Add Webhook**
3. **Webhook URL** : `https://votre-domaine.com/subscriptions/webhook/paypal`
4. **Event Types** : Sélectionnez :
   - `BILLING.SUBSCRIPTION.CREATED`
   - `BILLING.SUBSCRIPTION.UPDATED`
   - `BILLING.SUBSCRIPTION.CANCELLED`
   - `PAYMENT.SALE.COMPLETED`
   - `PAYMENT.SALE.DENIED`
5. Cliquez sur **Save**

---

## 📝 Résumé des Variables à Ajouter dans `.env`

Après avoir configuré les dashboards, ajoutez ces variables :

```env
# ============================================
# STRIPE Configuration
# ============================================
STRIPE_SECRET_KEY=sk_live_xxxxxxxxxxxxx
STRIPE_PUBLIC_KEY=pk_live_xxxxxxxxxxxxx
STRIPE_WEBHOOK_SECRET=whsec_xxxxxxxxxxxxx
STRIPE_PRICE_STARTER=price_xxxxxxxxxxxxx
STRIPE_PRICE_PRO=price_xxxxxxxxxxxxx
STRIPE_PRICE_ENTERPRISE=price_xxxxxxxxxxxxx

# ============================================
# FLUTTERWAVE Configuration
# ============================================
FLUTTERWAVE_PUBLIC_KEY=FLWPUBK_xxxxxxxxxxxxx
FLUTTERWAVE_SECRET_KEY=FLWSECK_xxxxxxxxxxxxx
FLUTTERWAVE_WEBHOOK_SECRET=xxxxxxxxxxxxx
FLUTTERWAVE_PLAN_STARTER=starter_monthly_xxxxxxxxxxxxx
FLUTTERWAVE_PLAN_PRO=professional_monthly_xxxxxxxxxxxxx
FLUTTERWAVE_PLAN_ENTERPRISE=enterprise_monthly_xxxxxxxxxxxxx

# ============================================
# PAYPAL Configuration
# ============================================
PAYPAL_CLIENT_ID=xxxxxxxxxxxxx
PAYPAL_CLIENT_SECRET=xxxxxxxxxxxxx
PAYPAL_MODE=live
PAYPAL_PLAN_STARTER=P-xxxxxxxxxxxxx
PAYPAL_PLAN_PRO=P-xxxxxxxxxxxxx
PAYPAL_PLAN_ENTERPRISE=P-xxxxxxxxxxxxx
```

---

## ✅ Checklist de Vérification

### Stripe
- [ ] 3 produits créés (Starter, Professional, Enterprise)
- [ ] 3 Price IDs copiés
- [ ] Clés API (Secret + Public) récupérées
- [ ] Webhook configuré avec les 6 événements
- [ ] Webhook Secret copié
- [ ] Mode Live activé (pour production)

### Flutterwave
- [ ] Compte créé et vérifié
- [ ] Clés API (Public + Secret) récupérées
- [ ] 3 plans d'abonnement créés
- [ ] Plan IDs copiés
- [ ] Webhook configuré
- [ ] Méthodes de paiement activées (Card + Mobile Money)

### PayPal
- [ ] Compte développeur créé
- [ ] Application créée
- [ ] Client ID et Secret récupérés
- [ ] 3 plans d'abonnement créés
- [ ] Plan IDs copiés
- [ ] Webhook configuré avec les événements

---

## 🧪 Test en Mode Sandbox/Test

Avant de passer en production, testez en mode **Sandbox/Test** :

1. **Stripe** : Utilisez les clés `sk_test_` et `pk_test_`
2. **Flutterwave** : Utilisez le mode Test dans le dashboard
3. **PayPal** : Utilisez `PAYPAL_MODE=sandbox`

Une fois les tests validés, basculez en mode **Live** pour la production.

---

## 📞 Support

Si vous rencontrez des problèmes :

- **Stripe** : [support.stripe.com](https://support.stripe.com)
- **Flutterwave** : [support.flutterwave.com](https://support.flutterwave.com)
- **PayPal** : [developer.paypal.com/support](https://developer.paypal.com/support)

