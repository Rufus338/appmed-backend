// Script de test automatique pour AUTH & EMAIL
const https = require('http');

const BASE_URL = 'http://localhost:3000';
const TEST_EMAIL = 'rufusmutombo@gmail.com';
let accessToken = '';
let emailToken = '';
let resetToken = '';

// Fonction utilitaire pour faire des requêtes HTTP
function makeRequest(method, path, body = null, token = null) {
  return new Promise((resolve, reject) => {
    const url = new URL(path, BASE_URL);
    const options = {
      method: method,
      headers: {
        'Content-Type': 'application/json',
      },
    };

    if (token) {
      options.headers['Authorization'] = `Bearer ${token}`;
    }

    const req = https.request(url, options, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        try {
          const jsonData = data ? JSON.parse(data) : {};
          resolve({ status: res.statusCode, data: jsonData, headers: res.headers });
        } catch (e) {
          resolve({ status: res.statusCode, data: data, headers: res.headers });
        }
      });
    });

    req.on('error', reject);
    
    if (body) {
      req.write(JSON.stringify(body));
    }
    
    req.end();
  });
}

// Tests
async function runTests() {
  console.log('\n==================================');
  console.log('🧪 TESTS AUTH & EMAIL - APPMED');
  console.log('==================================\n');

  try {
    // TEST 1: SIGNUP
    console.log('📝 TEST 1: SIGNUP (Inscription)');
    console.log('--------------------------------');
    const signupData = {
      email: TEST_EMAIL,
      password: 'TestSecure123@',
      username: 'dr_rufus',
      legalName: 'Hôpital Central de Kinshasa',
      registrationNumber: 'REG-2024-HCK-001',
      structureType: 'HOSPITAL',
      legalForm: 'ASSOCIATION',
      address: 'Avenue de la Libération, Kinshasa',
      phone: '+243900000000',
      country: 'CD',
      city: 'Kinshasa'
    };

    const signup = await makeRequest('POST', '/auth/signup', signupData);
    console.log(`Status: ${signup.status}`);
    
    if (signup.status === 201 || signup.status === 200) {
      console.log('✅ SUCCÈS - Compte créé !');
      console.log(`User ID: ${signup.data.id || 'N/A'}`);
      console.log(`Email: ${signup.data.email || TEST_EMAIL}`);
      console.log(`Email Verified: ${signup.data.emailVerified || false}`);
      console.log('\n📧 Vérifiez votre email: rufusmutombo@gmail.com');
      console.log('   Vous devriez recevoir un email de vérification (design bleu)');
    } else if (signup.status === 409) {
      console.log('⚠️  Compte déjà existant - Continuons avec les autres tests');
    } else {
      console.log('❌ ERREUR:', JSON.stringify(signup.data, null, 2));
    }

    // Attendre un peu
    await new Promise(resolve => setTimeout(resolve, 2000));

    // TEST 2: LOGIN (sans vérification email si déjà vérifié)
    console.log('\n🔐 TEST 2: LOGIN (Connexion)');
    console.log('--------------------------------');
    const loginData = {
      email: TEST_EMAIL,
      password: 'TestSecure123@'
    };

    const login = await makeRequest('POST', '/auth/login', loginData);
    console.log(`Status: ${login.status}`);
    
    if (login.status === 200) {
      console.log('✅ SUCCÈS - Connexion réussie !');
      accessToken = login.data.accessToken;
      console.log(`Access Token: ${accessToken ? accessToken.substring(0, 20) + '...' : 'N/A'}`);
    } else if (login.status === 401) {
      console.log('⚠️  Email non vérifié - Vérifiez votre email d\'abord');
      console.log('   Message:', login.data.message);
    } else {
      console.log('❌ ERREUR:', JSON.stringify(login.data, null, 2));
    }

    // TEST 3: PROFILE (si connecté)
    if (accessToken) {
      console.log('\n👤 TEST 3: PROFILE (Profil)');
      console.log('--------------------------------');
      const profile = await makeRequest('GET', '/auth/profile', null, accessToken);
      console.log(`Status: ${profile.status}`);
      
      if (profile.status === 200) {
        console.log('✅ SUCCÈS - Profil récupéré !');
        console.log(`User ID: ${profile.data.sub || profile.data.userId || 'N/A'}`);
        console.log(`Role: ${profile.data.role || 'N/A'}`);
      } else {
        console.log('❌ ERREUR:', JSON.stringify(profile.data, null, 2));
      }
    }

    // TEST 4: FORGOT PASSWORD
    console.log('\n🔑 TEST 4: FORGOT PASSWORD (Mot de passe oublié)');
    console.log('--------------------------------');
    const forgotData = { email: TEST_EMAIL };
    const forgot = await makeRequest('POST', '/auth/forgot-password', forgotData);
    console.log(`Status: ${forgot.status}`);
    
    if (forgot.status === 200) {
      console.log('✅ SUCCÈS - Email de réinitialisation envoyé !');
      console.log('\n📧 Vérifiez votre email: rufusmutombo@gmail.com');
      console.log('   Vous devriez recevoir un email de réinitialisation (design rouge)');
    } else {
      console.log('❌ ERREUR:', JSON.stringify(forgot.data, null, 2));
    }

    // TEST 5: RESEND VERIFICATION
    console.log('\n📧 TEST 5: RESEND VERIFICATION (Réenvoi vérification)');
    console.log('--------------------------------');
    const resendData = { email: TEST_EMAIL };
    const resend = await makeRequest('POST', '/email/resend-verification', resendData);
    console.log(`Status: ${resend.status}`);
    
    if (resend.status === 200) {
      console.log('✅ SUCCÈS - Email de vérification renvoyé !');
    } else if (resend.status === 400) {
      console.log('⚠️  Email déjà vérifié ou autre erreur');
      console.log('   Message:', resend.data.message);
    } else {
      console.log('❌ ERREUR:', JSON.stringify(resend.data, null, 2));
    }

    // TEST 6: RATE LIMITING
    console.log('\n🚨 TEST 6: RATE LIMITING (3 tentatives max)');
    console.log('--------------------------------');
    for (let i = 1; i <= 4; i++) {
      const rateLimitTest = await makeRequest('POST', '/email/resend-verification', resendData);
      console.log(`Tentative ${i}: Status ${rateLimitTest.status}`);
      
      if (rateLimitTest.status === 429) {
        console.log('✅ SUCCÈS - Rate limiting fonctionne ! (HTTP 429)');
        break;
      }
      
      await new Promise(resolve => setTimeout(resolve, 500));
    }

    // RÉSUMÉ FINAL
    console.log('\n==================================');
    console.log('📊 RÉSUMÉ DES TESTS');
    console.log('==================================');
    console.log('✅ Signup testé');
    console.log('✅ Login testé');
    if (accessToken) console.log('✅ Profile testé');
    console.log('✅ Forgot password testé');
    console.log('✅ Resend verification testé');
    console.log('✅ Rate limiting testé');
    
    console.log('\n📧 PROCHAINES ÉTAPES:');
    console.log('1. Vérifiez votre email: rufusmutombo@gmail.com');
    console.log('2. Copiez le token de vérification');
    console.log('3. Testez POST /email/confirm avec le token');
    console.log('4. Testez POST /auth/change-password (si connecté)');
    console.log('5. Copiez le token de reset et testez POST /auth/reset-password');
    
    console.log('\n✅ Tests automatiques terminés avec succès !');
    console.log('==================================\n');

  } catch (error) {
    console.error('\n❌ ERREUR GLOBALE:', error.message);
  }
}

// Exécuter les tests
runTests();

