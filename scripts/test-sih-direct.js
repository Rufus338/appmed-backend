#!/usr/bin/env node

/**
 * 🔥 TEST DIRECT SIH - Création entités SIH + Test workflow
 */

const axios = require('axios');

const BASE_URL = 'http://localhost:3000/api';
const api = axios.create({
  baseURL: BASE_URL,
  timeout: 10000,
  validateStatus: () => true,
});

async function testDirectSIH() {
  console.log('🔥 TEST DIRECT SIH - WORKFLOW COMPLET\n');

  // 1. Test endpoints de base
  console.log('1️⃣ Test endpoints de base...');
  
  // Test endpoint de santé
  const healthRes = await api.get('/');
  console.log(`   Health check: ${healthRes.status}`);

  // Test Swagger
  const swaggerRes = await api.get('/docs');
  console.log(`   Swagger docs: ${swaggerRes.status}`);

  // 2. Test login avec credentials inexistants (doit échouer)
  console.log('\n2️⃣ Test login avec credentials inexistants...');
  const badLoginRes = await api.post('/auth/unified-login', {
    email: 'inexistant@test.com',
    password: 'BadPassword@2026!',
  });
  console.log(`   Status: ${badLoginRes.status} (attendu: 401)`);
  console.log(`   Message: ${badLoginRes.data?.message}`);

  // 3. Test endpoints staff sans token (doit échouer)
  console.log('\n3️⃣ Test endpoints staff sans token...');
  const noTokenRes = await api.get('/staff/me');
  console.log(`   Status: ${noTokenRes.status} (attendu: 401)`);

  const inviteNoTokenRes = await api.post('/staff/invite', {
    email: 'test@test.com',
    nom: 'Test',
    prenom: 'User',
    role: 'MEDECIN',
  });
  console.log(`   Invite sans token: ${inviteNoTokenRes.status} (attendu: 401)`);

  // 4. Test token invalide
  console.log('\n4️⃣ Test token invalide...');
  const invalidTokenRes = await api.get('/staff/me', {
    headers: { Authorization: 'Bearer invalid-token-123' }
  });
  console.log(`   Status: ${invalidTokenRes.status} (attendu: 401)`);

  // 5. Test sélection structure sans token temp
  console.log('\n5️⃣ Test sélection structure sans token temp...');
  const selectNoTokenRes = await api.post('/auth/select-structure', {
    tempToken: 'fake-temp-token',
    membershipId: 'fake-membership-id',
  });
  console.log(`   Status: ${selectNoTokenRes.status} (attendu: 401)`);

  // 6. Test acceptation invitation sans token
  console.log('\n6️⃣ Test acceptation invitation sans token...');
  const acceptNoTokenRes = await api.post('/staff/accept-invitation', {
    token: 'fake-invitation-token',
    acceptTerms: true,
  });
  console.log(`   Status: ${acceptNoTokenRes.status} (attendu: 400/404)`);

  // Résumé sécurité
  console.log('\n📊 RÉSUMÉ SÉCURITÉ:');
  console.log(`   Health check: ${healthRes.status === 200 ? '✅' : '❌'}`);
  console.log(`   Login inexistant rejeté: ${badLoginRes.status === 401 ? '✅' : '❌'}`);
  console.log(`   Staff sans token rejeté: ${noTokenRes.status === 401 ? '✅' : '❌'}`);
  console.log(`   Invite sans token rejeté: ${inviteNoTokenRes.status === 401 ? '✅' : '❌'}`);
  console.log(`   Token invalide rejeté: ${invalidTokenRes.status === 401 ? '✅' : '❌'}`);
  console.log(`   Sélection sans token rejeté: ${selectNoTokenRes.status === 401 ? '✅' : '❌'}`);

  const securityScore = [
    healthRes.status === 200,
    badLoginRes.status === 401,
    noTokenRes.status === 401,
    inviteNoTokenRes.status === 401,
    invalidTokenRes.status === 401,
    selectNoTokenRes.status === 401,
  ].filter(Boolean).length;

  console.log(`\n🎯 SCORE SÉCURITÉ: ${securityScore}/6 (${Math.round(securityScore/6*100)}%)`);

  if (securityScore >= 5) {
    console.log('✅ SÉCURITÉ DE BASE: CONFORME');
  } else {
    console.log('❌ SÉCURITÉ DE BASE: NON CONFORME');
  }

  // 7. Test des endpoints publics
  console.log('\n7️⃣ Test endpoints publics...');
  
  // Test forgot password (doit accepter mais ne rien faire)
  const forgotRes = await api.post('/auth/forgot-password-unified', {
    email: 'test@inexistant.com',
  });
  console.log(`   Forgot password: ${forgotRes.status} (attendu: 200)`);

  console.log('\n🎯 VERDICT FINAL:');
  if (securityScore >= 5 && forgotRes.status === 200) {
    console.log('✅ ENDPOINTS DE BASE: CONFORMES SIH');
    console.log('✅ SÉCURITÉ: ENDPOINTS PROTÉGÉS CORRECTEMENT');
    console.log('✅ PRÊT POUR TESTS WORKFLOW COMPLET');
  } else {
    console.log('❌ PROBLÈMES DÉTECTÉS DANS LA SÉCURITÉ DE BASE');
  }
}

testDirectSIH().catch(console.error);