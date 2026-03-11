/**
 * Script de test pour tous les endpoints de schedules
 * Utilise les publicIds de staff fournis pour créer des assignations
 */

const https = require('https');
const http = require('http');
const fs = require('fs');

const BASE_URL = 'http://localhost:3000/api';
const LOGIN_EMAIL = 'tryphemasank@gmail.com';
const LOGIN_PASSWORD = 'Tryphene2024.';

// Liste des staff avec leurs publicIds
const STAFF_LIST = [
  {
    "publicId": "80cad01a-dc9c-4c60-a7f0-45fe50ab3bc6",
    "nom": "Pharmacien Test",
    "prenom": "Jean",
    "role": "PHARMACIEN"
  },
  {
    "publicId": "af70b965-cd0d-4c5f-b69d-d3c2357de5ca",
    "nom": "Masanka",
    "prenom": "Tryphene",
    "role": "ADMIN_LOCAL"
  },
  {
    "publicId": "de7baf45-7591-4d18-ad2b-ed9b95bbb817",
    "nom": "Admin",
    "prenom": "Local",
    "role": "ADMIN_LOCAL"
  },
  {
    "publicId": "524d4ea0-6266-44b0-8910-7c849ab028cf",
    "nom": "Martin",
    "prenom": "Marie",
    "role": "INFIRMIER"
  },
  {
    "publicId": "d29e8aa3-950d-4672-b992-2282026efc1c",
    "nom": "Dupont",
    "prenom": "Jean",
    "role": "SECRETAIRE"
  }
];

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
let STAFF_IDS = {}; // Map publicId -> numeric id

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
    
    const token = response.body.access_token || (response.body.data && response.body.data.access_token);
    
    if (response.statusCode === 200 && token) {
      AUTH_TOKEN = token;
      console.log(`${colors.green}✓ Connexion réussie${colors.reset}\n`);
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

// Fonction pour récupérer les IDs numériques des staff
async function getStaffIds() {
  console.log(`${colors.cyan}Récupération des IDs des staff...${colors.reset}`);
  
  try {
    const response = await makeRequest('GET', BASE_URL + '/staff', AUTH_TOKEN);
    
    if (response.statusCode === 200) {
      const staffList = response.body.data?.data || response.body.data || [];
      
      // Créer une map publicId -> numeric id
      staffList.forEach(staff => {
        if (staff.publicId && staff.id) {
          STAFF_IDS[staff.publicId] = staff.id;
        }
      });
      
      console.log(`${colors.green}✓ ${Object.keys(STAFF_IDS).length} staff IDs récupérés${colors.reset}`);
      console.log(`${colors.gray}IDs mappés: ${JSON.stringify(STAFF_IDS, null, 2)}${colors.reset}\n`);
      return true;
    } else {
      console.log(`${colors.red}✗ Erreur lors de la récupération des staff${colors.reset}`);
      return false;
    }
  } catch (error) {
    console.log(`${colors.red}✗ Erreur: ${error.message}${colors.reset}`);
    return false;
  }
}

// Fonction pour obtenir un ID de département
async function getDepartmentId() {
  try {
    const response = await makeRequest('GET', BASE_URL + '/department', AUTH_TOKEN);
    
    if (response.statusCode === 200) {
      const departments = response.body.data?.data || response.body.data || [];
      if (departments.length > 0) {
        return departments[0].id;
      }
    }
    return 1; // Département par défaut
  } catch (error) {
    return 1; // Département par défaut
  }
}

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
      createdId: response.body.data?.id || response.body.id || null, // Pour récupérer l'ID créé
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
      createdId: null,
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
  
  if (result.createdId) {
    output += ` ${colors.yellow}[ID: ${result.createdId}]${colors.reset}`;
  }
  
  return output;
}

// Fonction principale
async function main() {
  console.log(`${colors.blue}╔════════════════════════════════════════════════════════════════╗${colors.reset}`);
  console.log(`${colors.blue}║${colors.reset}  ${colors.cyan}Test de tous les endpoints de Schedules${colors.reset}                  ${colors.blue}║${colors.reset}`);
  console.log(`${colors.blue}╚════════════════════════════════════════════════════════════════╝${colors.reset}\n`);
  
  // Étape 1: Se connecter
  const loginSuccess = await login();
  if (!loginSuccess) {
    console.log(`${colors.red}Impossible de continuer sans token d'authentification${colors.reset}`);
    process.exit(1);
  }
  
  // Étape 2: Récupérer les IDs des staff
  await getStaffIds();
  
  // Étape 3: Obtenir un département ID
  const departmentId = await getDepartmentId();
  console.log(`${colors.gray}Département ID utilisé: ${departmentId}${colors.reset}\n`);
  
  // Obtenir les IDs numériques des staff pour les tests
  const adminStaffId = STAFF_IDS['af70b965-cd0d-4c5f-b69d-d3c2357de5ca'] || 1;
  const medecinStaffId = STAFF_IDS['de7baf45-7591-4d18-ad2b-ed9b95bbb817'] || 1;
  const infirmierStaffId = STAFF_IDS['524d4ea0-6266-44b0-8910-7c849ab028cf'] || 1;
  
  // Dates pour les tests
  const today = new Date();
  const startDate = new Date(today);
  startDate.setDate(today.getDate() - today.getDay() + 1); // Lundi de cette semaine
  const endDate = new Date(startDate);
  endDate.setDate(startDate.getDate() + 6); // Dimanche
  
  const startDateStr = startDate.toISOString().split('T')[0];
  const endDateStr = endDate.toISOString().split('T')[0];
  const testDayStr = startDateStr; // Premier jour (lundi)
  
  console.log(`${colors.gray}Période de test: ${startDateStr} à ${endDateStr}${colors.reset}`);
  console.log(`${colors.gray}Jour de test: ${testDayStr}${colors.reset}\n`);
  
  // Définition de tous les endpoints à tester
  const endpoints = [
    // CRUD Programmes
    {
      method: 'GET',
      path: '/schedules',
      name: 'List Schedules',
      requiresAuth: true,
      query: '?page=1&limit=10'
    },
    {
      method: 'GET',
      path: '/schedules/today',
      name: 'Get Today Schedule',
      requiresAuth: true
    },
    {
      method: 'GET',
      path: '/schedules/week',
      name: 'Get Week Schedule',
      requiresAuth: true,
      query: `?weekStart=${startDateStr}`
    },
    {
      method: 'GET',
      path: '/schedules/month',
      name: 'Get Month Schedule',
      requiresAuth: true,
      query: `?monthStart=${startDateStr}`
    },
    {
      method: 'POST',
      path: '/schedules',
      name: 'Create Schedule (PERMANENCE)',
      requiresAuth: true,
      body: {
        periodType: 'WEEKLY',
        startDate: startDateStr,
        endDate: endDateStr,
        type: 'PERMANENCE',
        departmentId: departmentId,
        notes: 'Programme de test créé via script'
      }
    },
    // Note: On utilisera l'ID créé dans les endpoints suivants
  ];
  
  const results = [];
  let scheduleId = null;
  
  // Tester les endpoints de base d'abord
  for (let i = 0; i < endpoints.length; i++) {
    const endpoint = endpoints[i];
    process.stdout.write(`\r${colors.gray}Test ${i + 1}/${endpoints.length}...${colors.reset}`);
    
    const result = await testEndpoint(endpoint);
    results.push(result);
    
    // Si c'est la création d'un schedule, récupérer l'ID
    if (endpoint.name === 'Create Schedule (PERMANENCE)' && result.success && result.createdId) {
      scheduleId = result.createdId;
    }
    
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  
  // Si on a créé un schedule, tester les endpoints qui nécessitent un ID
  if (scheduleId) {
    console.log(`\r${' '.repeat(50)}\r`);
    console.log(`${colors.green}✓ Schedule créé avec ID: ${scheduleId}${colors.reset}\n`);
    
    const scheduleEndpoints = [
      {
        method: 'GET',
        path: `/schedules/${scheduleId}`,
        name: 'Get Schedule Details',
        requiresAuth: true
      },
      {
        method: 'POST',
        path: `/schedules/${scheduleId}/days`,
        name: 'Add Daily Assignment (PERMANENCE with Slots)',
        requiresAuth: true,
        body: {
          date: testDayStr,
          slots: [
            {
              code: 'A', // Matin
              supervisorId: adminStaffId,
              collaborators: [
                {
                  staffId: infirmierStaffId,
                  notes: 'Infirmier assigné au créneau matin'
                }
              ],
              notes: 'Créneau matin - Test'
            },
            {
              code: 'B', // Midi
              supervisorId: medecinStaffId,
              collaborators: [],
              notes: 'Créneau midi - Test'
            }
          ]
        }
      },
      {
        method: 'PATCH',
        path: `/schedules/${scheduleId}/status`,
        name: 'Update Status to CONFIRMED',
        requiresAuth: true,
        query: '?status=CONFIRMED'
      },
      {
        method: 'GET',
        path: `/schedules/${scheduleId}/rotation-patterns`,
        name: 'Get Rotation Patterns',
        requiresAuth: true
      }
    ];
    
    for (let i = 0; i < scheduleEndpoints.length; i++) {
      const endpoint = scheduleEndpoints[i];
      process.stdout.write(`\r${colors.gray}Test schedule ${i + 1}/${scheduleEndpoints.length}...${colors.reset}`);
      
      const result = await testEndpoint(endpoint);
      results.push(result);
      
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    
    console.log(`\r${' '.repeat(50)}\r`);
  } else {
    console.log(`\r${' '.repeat(50)}\r`);
    console.log(`${colors.yellow}⚠ Aucun schedule créé, impossible de tester les endpoints nécessitant un ID${colors.reset}\n`);
  }
  
  // Afficher les résultats
  console.log(`\n${colors.blue}════════════════════════════════════════════════════════════════${colors.reset}\n`);
  
  results.forEach(result => {
    console.log(formatResult(result));
  });
  
  // Résumé
  const successCount = results.filter(r => r.success).length;
  const failCount = results.filter(r => !r.success).length;
  
  console.log(`\n${colors.blue}════════════════════════════════════════════════════════════════${colors.reset}`);
  console.log(`${colors.green}✓ Succès: ${successCount}${colors.reset}`);
  console.log(`${colors.red}✗ Échecs: ${failCount}${colors.reset}`);
  console.log(`${colors.cyan}Total: ${results.length}${colors.reset}`);
  console.log(`${colors.cyan}Taux de succès: ${((successCount / results.length) * 100).toFixed(2)}%${colors.reset}`);
  console.log(`${colors.blue}════════════════════════════════════════════════════════════════${colors.reset}\n`);
  
  // Sauvegarder le rapport JSON
  const report = {
    timestamp: new Date().toISOString(),
    baseUrl: BASE_URL,
    scheduleId: scheduleId,
    departmentId: departmentId,
    staffIds: STAFF_IDS,
    summary: {
      total: results.length,
      success: successCount,
      failed: failCount,
      successRate: ((successCount / results.length) * 100).toFixed(2) + '%'
    },
    results: results.map(r => ({
      endpoint: r.endpoint,
      method: r.method,
      path: r.path,
      statusCode: r.statusCode,
      success: r.success,
      duration: r.duration,
      error: r.error,
      createdId: r.createdId,
      response: r.response && typeof r.response === 'object' ? r.response : null
    }))
  };
  
  fs.writeFileSync('test-schedules-report.json', JSON.stringify(report, null, 2));
  console.log(`${colors.green}✓ Rapport JSON sauvegardé dans test-schedules-report.json${colors.reset}\n`);
  
  // Afficher les détails des échecs
  const failures = results.filter(r => !r.success);
  if (failures.length > 0) {
    console.log(`${colors.yellow}Détails des échecs (${failures.length} au total):${colors.reset}\n`);
    failures.forEach(failure => {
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
  }
}

// Exécuter le script
main().catch(error => {
  console.error(`${colors.red}Erreur fatale: ${error.message}${colors.reset}`);
  process.exit(1);
});








