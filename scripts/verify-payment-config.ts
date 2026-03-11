// scripts/verify-payment-config.ts
// Script de vérification de la configuration des passerelles de paiement
import * as dotenv from 'dotenv';
import { resolve } from 'path';

dotenv.config({ path: resolve(__dirname, '../.env') });

interface ConfigCheck {
  provider: string;
  required: string[];
  optional: string[];
  status: 'complete' | 'incomplete' | 'missing';
  missing: string[];
}

const checks: ConfigCheck[] = [
  {
    provider: 'Stripe',
    required: [
      'STRIPE_SECRET_KEY',
      'STRIPE_PUBLIC_KEY',
      'STRIPE_WEBHOOK_SECRET',
      'STRIPE_PRICE_STARTER',
      'STRIPE_PRICE_PRO',
      'STRIPE_PRICE_ENTERPRISE',
    ],
    optional: [],
    status: 'missing',
    missing: [],
  },
  {
    provider: 'Flutterwave',
    required: [
      'FLUTTERWAVE_PUBLIC_KEY',
      'FLUTTERWAVE_SECRET_KEY',
      'FLUTTERWAVE_WEBHOOK_SECRET',
      'FLUTTERWAVE_PLAN_STARTER',
      'FLUTTERWAVE_PLAN_PRO',
      'FLUTTERWAVE_PLAN_ENTERPRISE',
    ],
    optional: [],
    status: 'missing',
    missing: [],
  },
  {
    provider: 'PayPal',
    required: [
      'PAYPAL_CLIENT_ID',
      'PAYPAL_CLIENT_SECRET',
      'PAYPAL_MODE',
      'PAYPAL_PLAN_STARTER',
      'PAYPAL_PLAN_PRO',
      'PAYPAL_PLAN_ENTERPRISE',
    ],
    optional: [],
    status: 'missing',
    missing: [],
  },
];

function verifyConfig(): void {
  console.log('🔍 Vérification de la configuration des passerelles de paiement...\n');

  let totalConfigured = 0;
  let totalProviders = 0;

  checks.forEach((check) => {
    const missing: string[] = [];
    let allPresent = true;

    check.required.forEach((key) => {
      const value = process.env[key];
      if (!value || value.trim() === '' || value.includes('xxx')) {
        missing.push(key);
        allPresent = false;
      }
    });

    check.missing = missing;
    check.status = allPresent ? 'complete' : missing.length === check.required.length ? 'missing' : 'incomplete';

    // Afficher le statut
    const icon = check.status === 'complete' ? '✅' : check.status === 'incomplete' ? '⚠️' : '❌';
    console.log(`${icon} ${check.provider}: ${check.status.toUpperCase()}`);

    if (check.status === 'complete') {
      totalConfigured++;
      totalProviders++;
      console.log(`   Toutes les variables sont configurées\n`);
    } else if (check.status === 'incomplete') {
      totalProviders++;
      console.log(`   Variables manquantes:`);
      missing.forEach((key) => {
        console.log(`     - ${key}`);
      });
      console.log('');
    } else {
      console.log(`   Non configuré (toutes les variables manquantes)\n`);
    }
  });

  // Résumé
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log(`📊 Résumé:`);
  console.log(`   ✅ Configuré complètement: ${totalConfigured}/3`);
  console.log(`   ⚠️  Partiellement configuré: ${totalProviders - totalConfigured}/3`);
  console.log(`   ❌ Non configuré: ${3 - totalProviders}/3`);
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

  // Recommandations
  if (totalConfigured === 0) {
    console.log('⚠️  Aucune passerelle n\'est complètement configurée.');
    console.log('📚 Consultez DASHBOARD_CONFIGURATION.md pour configurer les dashboards.\n');
  } else if (totalConfigured < 3) {
    console.log('💡 Pour activer toutes les passerelles, configurez les dashboards manquants.');
    console.log('📚 Guide: DASHBOARD_CONFIGURATION.md\n');
  } else {
    console.log('🎉 Toutes les passerelles sont configurées !');
    console.log('✅ Vous pouvez maintenant utiliser Stripe, Flutterwave et PayPal.\n');
  }

  // Vérifications spécifiques
  console.log('🔎 Vérifications supplémentaires:\n');

  // Vérifier les formats
  const stripeSecret = process.env.STRIPE_SECRET_KEY;
  if (stripeSecret) {
    if (stripeSecret.startsWith('sk_test_')) {
      console.log('⚠️  Stripe est en mode TEST. Pour la production, utilisez sk_live_');
    } else if (stripeSecret.startsWith('sk_live_')) {
      console.log('✅ Stripe est en mode LIVE (production)');
    }
  }

  const paypalMode = process.env.PAYPAL_MODE;
  if (paypalMode) {
    if (paypalMode === 'sandbox') {
      console.log('⚠️  PayPal est en mode SANDBOX. Pour la production, utilisez "live"');
    } else if (paypalMode === 'live') {
      console.log('✅ PayPal est en mode LIVE (production)');
    }
  }

  console.log('');
}

// Exécuter la vérification
verifyConfig();

