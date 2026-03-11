#!/usr/bin/env node

/**
 * Script de test pour vérifier l'accessibilité de toutes les routes avec un token staff
 * Usage: node scripts/test-all-routes.js
 */

const axios = require('axios');

const BASE_URL = process.env.API_URL || 'http://localhost:3000';

// Token staff généré lors des tests précédents
const STAFF_TOKEN = process.env.STAFF_TOKEN || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOjE2LCJyb2xlIjoiTUVERUNJTiIsInVzZXJJZCI6NywiaWF0IjoxNzUxMDMyNjQ0LCJleHAiOjE3NTEwMzYyNDR9.token';

const routes = [
  { method: 'GET', path: '/staff/me', description: 'Profil du staff' },
  { method: 'GET', path: '/patients', description: 'Liste des patients' },
  { method: 'GET', path: '/consultations', description: 'Liste des consultations' },
  { method: 'GET', path: '/dossiers-medicaux', description: 'Dossiers médicaux' },
  { method: 'GET', path: '/ordonnances', description: 'Ordonnances' },
  { method: 'GET', path: '/examens', description: 'Examens' },
];

async function testRoute(route) {
  try {
    const config = {
      method: route.method,
      url: `${BASE_URL}${route.path}`,
      headers: {
        'Authorization': `Bearer ${STAFF_TOKEN}`,
        'Content-Type': 'application/json'
      }
    };

    const response = await axios(config);
    
    console.log(`✅ ${route.method} ${route.path} - ${response.status} ${response.statusText}`);
    console.log(`   📝 ${route.description}`);
    
    return {
      route: route.path,
      status: response.status,
      success: true
    };
  } catch (error) {
    const status = error.response?.status || 'ERROR';
    const statusText = error.response?.statusText || error.message;
    
    console.log(`❌ ${route.method} ${route.path} - ${status} ${statusText}`);
    console.log(`   📝 ${route.description}`);
    
    if (error.response?.data) {
      console.log(`   🔍 ${JSON.stringify(error.response.data)}`);
    }
    
    return {
      route: route.path,
      status,
      success: false,
      error: statusText
    };
  }
}

async function runTests() {
  console.log('🚀 Test de toutes les routes avec token staff...\n');
  console.log(`📍 Base URL: ${BASE_URL}`);
  console.log(`🔑 Token: ${STAFF_TOKEN.substring(0, 50)}...\n`);

  const results = [];
  
  for (const route of routes) {
    const result = await testRoute(route);
    results.push(result);
    console.log(''); // Ligne vide entre les tests
  }

  // Résumé
  const successful = results.filter(r => r.success).length;
  const total = results.length;
  const percentage = Math.round((successful / total) * 100);

  console.log('📊 RÉSUMÉ DES TESTS');
  console.log('==================');
  console.log(`✅ Routes fonctionnelles: ${successful}/${total} (${percentage}%)`);
  console.log(`❌ Routes en erreur: ${total - successful}/${total}`);

  if (percentage === 100) {
    console.log('\n🎉 TOUS LES TESTS SONT PASSÉS ! L\'API est entièrement fonctionnelle.');
  } else {
    console.log(`\n⚠️  ${total - successful} route(s) nécessite(nt) encore des corrections.`);
  }

  return percentage;
}

// Exécuter les tests
if (require.main === module) {
  runTests()
    .then(percentage => {
      process.exit(percentage === 100 ? 0 : 1);
    })
    .catch(error => {
      console.error('❌ Erreur lors de l\'exécution des tests:', error.message);
      process.exit(1);
    });
}

module.exports = { runTests, testRoute }; 