# 🚀 Guide Rapide : Configuration des Paiements

## 📋 Checklist Rapide

### 1. Stripe (5 minutes)
```
✅ Dashboard → Products → Créer 3 produits ($29, $99, $299)
✅ Copier les Price IDs
✅ Developers → API keys → Copier Secret + Public
✅ Developers → Webhooks → Créer endpoint
✅ Copier Webhook Secret
```

### 2. Flutterwave (5 minutes)
```
✅ Dashboard → Settings → API Keys → Copier Public + Secret
✅ Subscriptions → Plans → Créer 3 plans ($29, $99, $299)
✅ Copier les Plan IDs
✅ Settings → Webhooks → Créer webhook
✅ Copier Webhook Secret
```

### 3. PayPal (5 minutes)
```
✅ Developer Dashboard → Create App
✅ Copier Client ID + Secret
✅ Products → Subscriptions → Créer 3 plans ($29, $99, $299)
✅ Copier les Plan IDs
✅ Add Webhook → Configurer URL
```

---

## 🔑 Variables Minimales Requises

Pour démarrer rapidement, vous avez besoin au minimum de **Stripe** :

```env
# STRIPE (Minimum requis)
STRIPE_SECRET_KEY=sk_test_xxx
STRIPE_PUBLIC_KEY=pk_test_xxx
STRIPE_WEBHOOK_SECRET=whsec_xxx
STRIPE_PRICE_STARTER=price_xxx
STRIPE_PRICE_PRO=price_xxx
STRIPE_PRICE_ENTERPRISE=price_xxx
```

Les autres providers (Flutterwave, PayPal) peuvent être ajoutés plus tard.

---

## 🎯 Ordre Recommandé

1. **Commencer par Stripe** (le plus simple)
2. **Ajouter Flutterwave** (pour l'Afrique)
3. **Ajouter PayPal** (optionnel, pour plus de choix)

---

## ⚡ Test Rapide

Une fois configuré, testez avec :

```bash
# Vérifier que les variables sont chargées
npm run start:dev

# Tester l'endpoint
curl http://localhost:3000/subscriptions/plans
```

Vous devriez voir les 4 plans (Free, Starter, Professional, Enterprise).

---

## 📚 Documentation Complète

Pour les détails complets, consultez :
- `DASHBOARD_CONFIGURATION.md` - Guide détaillé étape par étape
- `PAYMENT_SETUP.md` - Configuration des variables d'environnement
- `src/payment/README.md` - Documentation technique

