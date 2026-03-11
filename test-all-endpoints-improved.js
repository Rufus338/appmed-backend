/**
 * Script de test amélioré pour tous les endpoints de l'API AppMed
 * - Se connecte d'abord avec unified-login pour obtenir un token frais
 * - Utilise les IDs réels fournis (patient 34, consultation 60)
 * - Utilise les DTOs corrects basés sur la structure réelle
 */

const https = require('https');
const http = require('http');
const fs = require('fs');

const BASE_URL = 'http://localhost:3000/api';
const LOGIN_EMAIL = 'tryphemasank@gmail.com';
const LOGIN_PASSWORD = 'Tryphene2024.';
const PATIENT_ID = 34;
const CONSULTATION_ID = 60;

// Couleurs pour l'affichage
const colors = {
  reset: '\x1b[0m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m',
  gray: '\x1b[90m',
};

let AUTH_TOKEN = null;

// Fonction pour faire une requête HTTP
function makeRequest(method, url, token, body = null, query = '') {
  return new Promise((resolve, reject) => {
    const fullUrl = url + query;
    const urlObj = new URL(fullUrl);
    
    const options = {
      hostname: urlObj.hostname,
      port: urlObj.port || (urlObj.protocol === 'https:' ? 443 : 80),
      path: urlObj.pathname + urlObj.search,
      method: method,
      headers: {
        'Content-Type': 'application/json',
      },
    };

    if (token) {
      options.headers['Authorization'] = `Bearer ${token}`;
    }

    if (body) {
      const bodyString = JSON.stringify(body);
      options.headers['Content-Length'] = Buffer.byteLength(bodyString);
    }

    const protocol = urlObj.protocol === 'https:' ? https : http;
    const req = protocol.request(options, (res) => {
      let data = '';
      
      res.on('data', (chunk) => {
        data += chunk;
      });
      
      res.on('end', () => {
        let parsedData;
        try {
          parsedData = JSON.parse(data);
        } catch (e) {
          parsedData = data;
        }
        
        resolve({
          statusCode: res.statusCode,
          headers: res.headers,
          body: parsedData,
          rawBody: data,
        });
      });
    });

    req.on('error', (error) => {
      reject(error);
    });

    if (body) {
      req.write(JSON.stringify(body));
    }

    req.end();
  });
}

// Fonction pour se connecter et obtenir un token
async function login() {
  console.log(`${colors.cyan}Connexion avec unified-login...${colors.reset}`);
  
  try {
    const response = await makeRequest(
      'POST',
      BASE_URL + '/auth/unified-login',
      null,
      {
        email: LOGIN_EMAIL,
        password: LOGIN_PASSWORD
      }
    );
    
    // La réponse peut avoir access_token directement ou dans data.access_token
    const token = response.body.access_token || (response.body.data && response.body.data.access_token);
    
    if (response.statusCode === 200 && token) {
      AUTH_TOKEN = token;
      console.log(`${colors.green}✓ Connexion réussie${colors.reset}`);
      console.log(`${colors.gray}Token obtenu: ${AUTH_TOKEN.substring(0, 50)}...${colors.reset}`);
      if (response.body.data && response.body.data.staff) {
        console.log(`${colors.gray}Utilisateur: ${response.body.data.staff.prenom} ${response.body.data.staff.nom} (${response.body.data.staff.role})${colors.reset}`);
      }
      console.log('');
      return true;
    } else {
      console.log(`${colors.red}✗ Échec de la connexion${colors.reset}`);
      console.log(`Status: ${response.statusCode}`);
      console.log(`Réponse: ${JSON.stringify(response.body, null, 2)}`);
      return false;
    }
  } catch (error) {
    console.log(`${colors.red}✗ Erreur lors de la connexion: ${error.message}${colors.reset}`);
    return false;
  }
}

// Définition de tous les endpoints à tester avec les bons DTOs
const endpoints = [
  // Health & System
  { method: 'GET', path: '/health', name: 'Health Check', requiresAuth: false },
  { method: 'GET', path: '/health/readiness', name: 'Health Readiness', requiresAuth: false },
  
  // Auth
  { method: 'GET', path: '/auth/profile', name: 'Auth Profile', requiresAuth: true },
  
  // Users
  { method: 'GET', path: '/users', name: 'List Users', requiresAuth: true },
  { method: 'GET', path: '/users/1', name: 'Get User', requiresAuth: true },
  
  // Staff
  { method: 'GET', path: '/staff', name: 'List Staff', requiresAuth: true },
  { method: 'GET', path: '/staff/1', name: 'Get Staff', requiresAuth: true },
  // Note: /staff/profile nécessite un ID numérique valide dans la query, on le teste sans query pour voir l'erreur
  { method: 'GET', path: '/staff/profile', name: 'Staff Profile', requiresAuth: true },
  
  // Patients - Utiliser le patient ID 34
  { method: 'GET', path: '/patients', name: 'List Patients', requiresAuth: true },
  { method: 'GET', path: `/patients/${PATIENT_ID}`, name: 'Get Patient 34', requiresAuth: true },
  { method: 'GET', path: `/patients/${PATIENT_ID}/history`, name: 'Patient History', requiresAuth: true },
  { method: 'GET', path: '/patients/stats/overview', name: 'Patient Stats', requiresAuth: true },
  { 
    method: 'PATCH', 
    path: `/patients/${PATIENT_ID}`, 
    name: 'Update Patient 34', 
    requiresAuth: true,
    body: {
      firstName: 'Updated',
      lastName: 'Patient',
      phone: '+243900000000'
    }
  },
  
  // Consultations - Utiliser la consultation ID 60
  { method: 'GET', path: '/consultations', name: 'List Consultations', requiresAuth: true },
  { method: 'GET', path: `/consultations/${CONSULTATION_ID}`, name: 'Get Consultation 60', requiresAuth: true },
  { method: 'GET', path: `/consultations/${CONSULTATION_ID}/examens`, name: 'Consultation Examens', requiresAuth: true },
  { method: 'GET', path: `/consultations/${CONSULTATION_ID}/ordonnances`, name: 'Consultation Ordonnances', requiresAuth: true },
  {
    method: 'POST',
    path: '/consultations',
    name: 'Create Consultation',
    requiresAuth: true,
    body: {
      patientId: PATIENT_ID,
      medecinId: 1,
      motifEtPlaintes: 'Test consultation créée via script',
      histoireMaladie: 'Histoire de la maladie du patient',
      niveauUrgence: 'NORMAL'
    }
  },
  {
    method: 'PUT',
    path: `/consultations/${CONSULTATION_ID}`,
    name: 'Update Consultation 60',
    requiresAuth: true,
    body: {
      motifEtPlaintes: 'Motif mis à jour',
      histoireMaladie: 'Histoire mise à jour'
    }
  },
  
  // Dossiers Médicaux
  { method: 'GET', path: '/dossiers-medicaux', name: 'List Dossiers', requiresAuth: true },
  { method: 'GET', path: `/dossier-medical/patient/${PATIENT_ID}`, name: 'Get Dossier by Patient', requiresAuth: true },
  
  // Ordonnances
  { method: 'GET', path: '/ordonnances', name: 'List Ordonnances', requiresAuth: true },
  {
    method: 'POST',
    path: '/ordonnances',
    name: 'Create Ordonnance',
    requiresAuth: true,
    body: {
      consultationId: CONSULTATION_ID,
      medicaments: []
    }
  },
  
  // Examens
  { method: 'GET', path: '/examens', name: 'List Examens', requiresAuth: true },
  {
    method: 'POST',
    path: '/examens',
    name: 'Create Examen',
    requiresAuth: true,
    body: {
      consultationId: CONSULTATION_ID,
      type: 'BIOLOGIE',
      nature: 'NFS',
      description: 'Numération Formule Sanguine - Test créé via script',
      status: 'DEMANDE',
      priorite: 'NORMALE'
    }
  },
  
  // Appointments
  { method: 'GET', path: '/appointments', name: 'List Appointments', requiresAuth: true },
  {
    method: 'POST',
    path: '/appointments',
    name: 'Create Appointment',
    requiresAuth: true,
    body: {
      patientId: PATIENT_ID,
      date: new Date().toISOString(),
      type: 'CONSULTATION',
      status: 'SCHEDULED'
    }
  },
  
  // Schedules
  { method: 'GET', path: '/schedules', name: 'List Schedules', requiresAuth: true },
  
  // Periodic Schedules
  { method: 'GET', path: '/periodic-schedules', name: 'List Periodic Schedules', requiresAuth: true },
  
  // Departments
  { method: 'GET', path: '/department', name: 'List Departments', requiresAuth: true },
  
  // Hospitalizations
  { method: 'GET', path: '/hospitalizations', name: 'List Hospitalizations', requiresAuth: true },
  {
    method: 'POST',
    path: '/hospitalizations',
    name: 'Create Hospitalization',
    requiresAuth: true,
    body: {
      patientId: PATIENT_ID,
      responsibleDoctorId: 1,
      departmentId: 1,
      admissionReason: 'Hospitalisation de test créée via script',
      admissionDate: new Date().toISOString(),
      room: '101',
      status: 'ADMITTED'
    }
  },
  
  // Notifications
  { method: 'GET', path: '/notifications', name: 'List Notifications', requiresAuth: true },
  
  // Dashboard
  { method: 'GET', path: '/dashboard', name: 'Dashboard', requiresAuth: true },
  { method: 'GET', path: '/dashboard/stats', name: 'Dashboard Stats', requiresAuth: true },
  { method: 'GET', path: '/stats', name: 'Stats', requiresAuth: true },
  
  // Subscriptions
  { method: 'GET', path: '/subscriptions', name: 'List Subscriptions', requiresAuth: true },
  
  // Countries
  { method: 'GET', path: '/countries', name: 'List Countries', requiresAuth: true },
  
  // Waiting Queue
  { method: 'GET', path: '/waiting-queue', name: 'List Waiting Queue', requiresAuth: true },
  {
    method: 'POST',
    path: '/waiting-queue',
    name: 'Create Waiting Queue',
    requiresAuth: true,
    body: {
      patientId: PATIENT_ID,
      departmentId: 1,
      reasonForVisit: 'Consultation de routine',
      priority: 'NORMAL'
    }
  },
];

// Fonction pour tester un endpoint
async function testEndpoint(endpoint) {
  const url = BASE_URL + endpoint.path + (endpoint.query || '');
  const token = endpoint.requiresAuth ? AUTH_TOKEN : null;
  
  try {
    const startTime = Date.now();
    const response = await makeRequest(endpoint.method, BASE_URL + endpoint.path, token, endpoint.body, endpoint.query || '');
    const duration = Date.now() - startTime;
    
    return {
      endpoint: endpoint.name,
      method: endpoint.method,
      path: endpoint.path,
      statusCode: response.statusCode,
      duration,
      success: response.statusCode >= 200 && response.statusCode < 300,
      error: null,
      response: response.body,
    };
  } catch (error) {
    return {
      endpoint: endpoint.name,
      method: endpoint.method,
      path: endpoint.path,
      statusCode: null,
      duration: null,
      success: false,
      error: error.message,
      response: null,
    };
  }
}

// Fonction pour formater les résultats
function formatResult(result) {
  const statusColor = result.success ? colors.green : colors.red;
  const statusIcon = result.success ? '✓' : '✗';
  const statusText = result.success ? 'SUCCESS' : 'FAILED';
  
  let output = `${statusColor}${statusIcon} ${result.method.padEnd(6)} ${result.path.padEnd(50)} ${statusText.padEnd(8)}`;
  
  if (result.statusCode) {
    output += `${colors.cyan}${result.statusCode}${colors.reset}`;
  } else {
    output += `${colors.red}ERROR${colors.reset}`;
  }
  
  if (result.duration !== null) {
    output += ` ${colors.gray}(${result.duration}ms)${colors.reset}`;
  }
  
  if (result.error) {
    output += ` ${colors.red}${result.error}${colors.reset}`;
  }
  
  return output;
}

// Fonction principale
async function main() {
  console.log(`${colors.blue}╔════════════════════════════════════════════════════════════════╗${colors.reset}`);
  console.log(`${colors.blue}║${colors.reset}  ${colors.cyan}Test amélioré de tous les endpoints de l'API AppMed${colors.reset}    ${colors.blue}║${colors.reset}`);
  console.log(`${colors.blue}╚════════════════════════════════════════════════════════════════╝${colors.reset}\n`);
  
  // Étape 1: Se connecter
  const loginSuccess = await login();
  if (!loginSuccess) {
    console.log(`${colors.red}Impossible de continuer sans token d'authentification${colors.reset}`);
    process.exit(1);
  }
  
  console.log(`${colors.gray}URL de base: ${BASE_URL}${colors.reset}`);
  console.log(`${colors.gray}Patient ID utilisé: ${PATIENT_ID}${colors.reset}`);
  console.log(`${colors.gray}Consultation ID utilisée: ${CONSULTATION_ID}${colors.reset}`);
  console.log(`${colors.gray}Nombre d'endpoints à tester: ${endpoints.length}${colors.reset}\n`);
  
  const results = [];
  let successCount = 0;
  let failCount = 0;
  
  // Tester tous les endpoints
  for (let i = 0; i < endpoints.length; i++) {
    const endpoint = endpoints[i];
    process.stdout.write(`\r${colors.gray}Test ${i + 1}/${endpoints.length}...${colors.reset}`);
    
    const result = await testEndpoint(endpoint);
    results.push(result);
    
    if (result.success) {
      successCount++;
    } else {
      failCount++;
    }
    
    // Petite pause pour éviter de surcharger le serveur
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  
  console.log(`\r${' '.repeat(50)}\r`); // Effacer la ligne de progression
  
  // Afficher les résultats
  console.log(`\n${colors.blue}════════════════════════════════════════════════════════════════${colors.reset}\n`);
  
  results.forEach(result => {
    console.log(formatResult(result));
  });
  
  // Résumé
  console.log(`\n${colors.blue}════════════════════════════════════════════════════════════════${colors.reset}`);
  console.log(`${colors.green}✓ Succès: ${successCount}${colors.reset}`);
  console.log(`${colors.red}✗ Échecs: ${failCount}${colors.reset}`);
  console.log(`${colors.cyan}Total: ${endpoints.length}${colors.reset}`);
  console.log(`${colors.cyan}Taux de succès: ${((successCount / endpoints.length) * 100).toFixed(2)}%${colors.reset}`);
  console.log(`${colors.blue}════════════════════════════════════════════════════════════════${colors.reset}\n`);
  
  // Sauvegarder le rapport JSON
  const report = {
    timestamp: new Date().toISOString(),
    baseUrl: BASE_URL,
    patientId: PATIENT_ID,
    consultationId: CONSULTATION_ID,
    summary: {
      total: endpoints.length,
      success: successCount,
      failed: failCount,
      successRate: ((successCount / endpoints.length) * 100).toFixed(2) + '%'
    },
    results: results.map(r => ({
      endpoint: r.endpoint,
      method: r.method,
      path: r.path,
      statusCode: r.statusCode,
      success: r.success,
      duration: r.duration,
      error: r.error,
      response: r.response && typeof r.response === 'object' ? r.response : null
    }))
  };
  
  fs.writeFileSync('test-report-improved.json', JSON.stringify(report, null, 2));
  console.log(`${colors.green}✓ Rapport JSON sauvegardé dans test-report-improved.json${colors.reset}\n`);
  
  // Afficher les détails des échecs (limité à 30 pour la lisibilité)
  const failures = results.filter(r => !r.success);
  if (failures.length > 0) {
    console.log(`${colors.yellow}Détails des échecs (${failures.length} au total):${colors.reset}\n`);
    failures.slice(0, 30).forEach(failure => {
      console.log(`${colors.red}✗ ${failure.method} ${failure.path}${colors.reset}`);
      if (failure.statusCode) {
        console.log(`  Status: ${failure.statusCode}`);
        if (failure.response && typeof failure.response === 'object') {
          const message = failure.response.message || failure.response.error || failure.response;
          const msgStr = typeof message === 'string' 
            ? message 
            : Array.isArray(message) 
              ? message[0]?.constraints || message[0] || JSON.stringify(message).substring(0, 150)
              : JSON.stringify(message).substring(0, 150);
          console.log(`  Message: ${msgStr}`);
        }
      } else {
        console.log(`  Erreur: ${failure.error}`);
      }
      console.log('');
    });
    if (failures.length > 30) {
      console.log(`${colors.gray}... et ${failures.length - 30} autres échecs (voir test-report-improved.json pour plus de détails)${colors.reset}\n`);
    }
  }
}

// Exécuter le script
main().catch(error => {
  console.error(`${colors.red}Erreur fatale: ${error.message}${colors.reset}`);
  process.exit(1);
});

