#!/usr/bin/env node

/**
 * 🔥 TEST SIMPLE WORKFLOW SIH - VALIDATION RAPIDE
 */

const axios = require('axios');

const BASE_URL = 'http://localhost:3000/api';
const api = axios.create({
  baseURL: BASE_URL,
  timeout: 30000, // 30 secondes pour signup
  validateStatus: () => true,
});

async function testBasicWorkflow() {
  console.log('🔥 TEST WORKFLOW SIH BASIQUE\n');

  // 1. Test création structure (User)
  console.log('1️⃣ Test création structure...');
  const testEmail = `admin${Date.now()}@chu-test.com`;
  const userRes = await api.post('/auth/signup', {
    email: testEmail,
    password: 'AdminTest@2026!',
    username: `admin_chu_test_${Date.now()}`,
    legalName: 'CHU Test Central',
    registrationNumber: 'CHU-TEST-001',
    structureType: 'HOSPITAL',
    legalForm: 'ASSOCIATION',
    address: '123 Avenue de la Santé, Kinshasa',
    phone: '+243123456789',
    country: 'CD',
    city: 'Kinshasa',
  });
  console.log(`   Status: ${userRes.status}`);
  console.log(`   Data: ${JSON.stringify(userRes.data, null, 2)}`);

  if (userRes.status !== 201) {
    console.log('❌ Échec création structure');
    return;
  }

  // 2. Test login unifié
  console.log('\n2️⃣ Test login unifié...');
  const loginRes = await api.post('/auth/unified-login', {
    email: testEmail,
    password: 'AdminTest@2026!',
  });
  console.log(`   Status: ${loginRes.status}`);
  console.log(`   Data: ${JSON.stringify(loginRes.data, null, 2)}`);

  if (loginRes.status !== 200) {
    console.log('❌ Échec login unifié');
    return;
  }

  // 3. Test sélection structure (si nécessaire)
  let token = loginRes.data.access_token || loginRes.data.accessToken;
  
  if (loginRes.data.requiresStructureSelection) {
    console.log('\n3️⃣ Test sélection structure...');
    const selectRes = await api.post('/auth/select-structure', {
      tempToken: loginRes.data.tempToken,
      membershipId: loginRes.data.availableStructures[0]?.membershipId,
    });
    console.log(`   Status: ${selectRes.status}`);
    console.log(`   Data: ${JSON.stringify(selectRes.data, null, 2)}`);
    
    if (selectRes.status === 200) {
      token = selectRes.data.accessToken;
    }
  }

  if (!token) {
    console.log('❌ Aucun token obtenu');
    return;
  }

  // 4. Test endpoint protégé
  console.log('\n4️⃣ Test endpoint protégé...');
  const protectedRes = await api.get('/staff/me', {
    headers: { Authorization: `Bearer ${token}` }
  });
  console.log(`   Status: ${protectedRes.status}`);
  console.log(`   Data: ${JSON.stringify(protectedRes.data, null, 2)}`);

  // 5. Test invitation staff
  console.log('\n5️⃣ Test invitation staff...');
  const inviteRes = await api.post('/staff/invite', {
    email: 'medecin@test.com',
    nom: 'Test',
    prenom: 'Medecin',
    role: 'MEDECIN',
    numeroOrdre: 'MED-TEST-001',
  }, {
    headers: { Authorization: `Bearer ${token}` }
  });
  console.log(`   Status: ${inviteRes.status}`);
  console.log(`   Data: ${JSON.stringify(inviteRes.data, null, 2)}`);

  // Résumé
  console.log('\n📊 RÉSUMÉ:');
  console.log(`   Création structure: ${userRes.status === 201 ? '✅' : '❌'}`);
  console.log(`   Login unifié: ${loginRes.status === 200 ? '✅' : '❌'}`);
  console.log(`   Token obtenu: ${token ? '✅' : '❌'}`);
  console.log(`   Endpoint protégé: ${protectedRes.status === 200 || protectedRes.status === 404 ? '✅' : '❌'}`);
  console.log(`   Invitation staff: ${inviteRes.status === 200 || inviteRes.status === 201 ? '✅' : '❌'}`);

  const allGood = userRes.status === 201 && 
                  loginRes.status === 200 && 
                  token && 
                  (protectedRes.status === 200 || protectedRes.status === 404) &&
                  (inviteRes.status === 200 || inviteRes.status === 201);

  console.log(`\n🎯 VERDICT: ${allGood ? '✅ WORKFLOW FONCTIONNEL' : '❌ CORRECTIONS NÉCESSAIRES'}`);
}

testBasicWorkflow().catch(console.error);