/**
 * Script de test pour tous les endpoints de l'API AppMed
 * Utilise le token JWT fourni pour tester tous les endpoints
 */

const https = require('https');
const http = require('http');

const BASE_URL = 'http://localhost:3000/api';
const TOKEN = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOjEyLCJyb2xlIjoiQURNSU5fTE9DQUwiLCJzdGFmZlJvbGUiOiJBRE1JTl9MT0NBTCIsInVzZXJJZCI6MSwic3RydWN0dXJlSWQiOjEsInR5cGUiOiJzdGFmZiIsImVtYWlsIjoidHJ5cGhlbWFzYW5rQGdtYWlsLmNvbSIsImlhdCI6MTc2Nzc2OTI1NSwiZXhwIjoxNzY3NzcyODU1LCJqdGkiOiIzMDVlODljNi1mODFjLTQwZmItYTUxYS02NjQxZTIxN2JiZWIifQ.6wryVDtVkW0jBWR2XyzdqXU9IaMEKSnvRtnCyDb7kZ4';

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

// Définition de tous les endpoints à tester
const endpoints = [
  // Health & System
  { method: 'GET', path: '/health', name: 'Health Check', requiresAuth: false },
  { method: 'GET', path: '/health/liveness', name: 'Health Liveness', requiresAuth: false },
  { method: 'GET', path: '/health/readiness', name: 'Health Readiness', requiresAuth: false },
  
  // Auth (certains endpoints ne nécessitent pas d'auth)
  { method: 'POST', path: '/auth/login', name: 'Auth Login', requiresAuth: false, body: { email: 'test@example.com', password: 'test123' } },
  { method: 'POST', path: '/auth/signup', name: 'Auth Signup', requiresAuth: false, body: { email: 'test@example.com', password: 'test123', username: 'testuser' } },
  { method: 'GET', path: '/auth/profile', name: 'Auth Profile', requiresAuth: true },
  { method: 'POST', path: '/auth/refresh', name: 'Auth Refresh', requiresAuth: false },
  { method: 'POST', path: '/auth/logout', name: 'Auth Logout', requiresAuth: true },
  { method: 'POST', path: '/auth/forgot-password', name: 'Auth Forgot Password', requiresAuth: false, body: { email: 'test@example.com' } },
  { method: 'POST', path: '/auth/change-password', name: 'Auth Change Password', requiresAuth: true, body: { oldPassword: 'old', newPassword: 'new' } },
  
  // 2FA
  { method: 'POST', path: '/2fa/setup', name: '2FA Setup', requiresAuth: true },
  { method: 'POST', path: '/2fa/verify', name: '2FA Verify', requiresAuth: true, body: { code: '123456' } },
  { method: 'POST', path: '/2fa/disable', name: '2FA Disable', requiresAuth: true },
  
  // Users
  { method: 'GET', path: '/users', name: 'List Users', requiresAuth: true },
  { method: 'GET', path: '/users/1', name: 'Get User', requiresAuth: true },
  { method: 'POST', path: '/users', name: 'Create User', requiresAuth: true, body: { email: 'new@example.com', password: 'pass123', username: 'newuser' } },
  { method: 'PUT', path: '/users/1', name: 'Update User', requiresAuth: true, body: { email: 'updated@example.com' } },
  { method: 'DELETE', path: '/users/1', name: 'Delete User', requiresAuth: true },
  
  // Staff
  { method: 'GET', path: '/staff', name: 'List Staff', requiresAuth: true },
  { method: 'GET', path: '/staff/1', name: 'Get Staff', requiresAuth: true },
  { method: 'POST', path: '/staff', name: 'Create Staff', requiresAuth: true, body: { email: 'staff@example.com', password: 'pass123', role: 'MEDECIN' } },
  { method: 'PUT', path: '/staff/1', name: 'Update Staff', requiresAuth: true, body: { role: 'INFIRMIER' } },
  { method: 'DELETE', path: '/staff/1', name: 'Delete Staff', requiresAuth: true },
  { method: 'GET', path: '/staff/profile', name: 'Staff Profile', requiresAuth: true },
  
  // Patients
  { method: 'GET', path: '/patients', name: 'List Patients', requiresAuth: true },
  { method: 'GET', path: '/patients/1', name: 'Get Patient', requiresAuth: true },
  { method: 'POST', path: '/patients', name: 'Create Patient', requiresAuth: true, body: { nom: 'Doe', prenom: 'John', dateNaissance: '1990-01-01', sexe: 'M', telephone: '123456789' } },
  { method: 'PUT', path: '/patients/1', name: 'Update Patient', requiresAuth: true, body: { nom: 'Updated' } },
  { method: 'DELETE', path: '/patients/1', name: 'Delete Patient', requiresAuth: true },
  { method: 'GET', path: '/patients/search', name: 'Search Patients', requiresAuth: true, query: '?search=test' },
  
  // Consultations
  { method: 'GET', path: '/consultations', name: 'List Consultations', requiresAuth: true },
  { method: 'GET', path: '/consultations/1', name: 'Get Consultation', requiresAuth: true },
  { method: 'POST', path: '/consultations', name: 'Create Consultation', requiresAuth: true, body: { patientId: 1, dateConsultation: new Date().toISOString(), motif: 'Consultation test' } },
  { method: 'PUT', path: '/consultations/1', name: 'Update Consultation', requiresAuth: true, body: { motif: 'Updated motif' } },
  { method: 'DELETE', path: '/consultations/1', name: 'Delete Consultation', requiresAuth: true },
  { method: 'PATCH', path: '/consultations/1/validate', name: 'Validate Consultation', requiresAuth: true, body: { validated: true } },
  
  // Dossiers Médicaux
  { method: 'GET', path: '/dossiers-medicaux', name: 'List Dossiers', requiresAuth: true },
  { method: 'GET', path: '/dossiers-medicaux/1', name: 'Get Dossier', requiresAuth: true },
  { method: 'POST', path: '/dossiers-medicaux', name: 'Create Dossier', requiresAuth: true, body: { patientId: 1 } },
  { method: 'PUT', path: '/dossiers-medicaux/1', name: 'Update Dossier', requiresAuth: true, body: {} },
  { method: 'GET', path: '/dossier-medical/patient/1', name: 'Get Dossier by Patient', requiresAuth: true },
  
  // Ordonnances
  { method: 'GET', path: '/ordonnances', name: 'List Ordonnances', requiresAuth: true },
  { method: 'GET', path: '/ordonnances/1', name: 'Get Ordonnance', requiresAuth: true },
  { method: 'POST', path: '/ordonnances', name: 'Create Ordonnance', requiresAuth: true, body: { consultationId: 1, medicaments: [] } },
  { method: 'PUT', path: '/ordonnances/1', name: 'Update Ordonnance', requiresAuth: true, body: {} },
  { method: 'DELETE', path: '/ordonnances/1', name: 'Delete Ordonnance', requiresAuth: true },
  
  // Examens
  { method: 'GET', path: '/examens', name: 'List Examens', requiresAuth: true },
  { method: 'GET', path: '/examens/1', name: 'Get Examen', requiresAuth: true },
  { method: 'POST', path: '/examens', name: 'Create Examen', requiresAuth: true, body: { consultationId: 1, type: 'BLOOD_TEST', description: 'Test examen' } },
  { method: 'PUT', path: '/examens/1', name: 'Update Examen', requiresAuth: true, body: { description: 'Updated' } },
  { method: 'DELETE', path: '/examens/1', name: 'Delete Examen', requiresAuth: true },
  
  // Appointments
  { method: 'GET', path: '/appointments', name: 'List Appointments', requiresAuth: true },
  { method: 'GET', path: '/appointments/1', name: 'Get Appointment', requiresAuth: true },
  { method: 'POST', path: '/appointments', name: 'Create Appointment', requiresAuth: true, body: { patientId: 1, date: new Date().toISOString(), type: 'CONSULTATION' } },
  { method: 'PUT', path: '/appointments/1', name: 'Update Appointment', requiresAuth: true, body: {} },
  { method: 'DELETE', path: '/appointments/1', name: 'Delete Appointment', requiresAuth: true },
  
  // Schedules
  { method: 'GET', path: '/schedules', name: 'List Schedules', requiresAuth: true },
  { method: 'GET', path: '/schedules/1', name: 'Get Schedule', requiresAuth: true },
  { method: 'POST', path: '/schedules', name: 'Create Schedule', requiresAuth: true, body: { staffId: 1, date: new Date().toISOString(), startTime: '09:00', endTime: '17:00' } },
  { method: 'PUT', path: '/schedules/1', name: 'Update Schedule', requiresAuth: true, body: {} },
  { method: 'DELETE', path: '/schedules/1', name: 'Delete Schedule', requiresAuth: true },
  
  // Periodic Schedules
  { method: 'GET', path: '/periodic-schedules', name: 'List Periodic Schedules', requiresAuth: true },
  { method: 'GET', path: '/periodic-schedules/1', name: 'Get Periodic Schedule', requiresAuth: true },
  { method: 'POST', path: '/periodic-schedules', name: 'Create Periodic Schedule', requiresAuth: true, body: { staffId: 1, dayOfWeek: 1, startTime: '09:00', endTime: '17:00' } },
  { method: 'PUT', path: '/periodic-schedules/1', name: 'Update Periodic Schedule', requiresAuth: true, body: {} },
  { method: 'DELETE', path: '/periodic-schedules/1', name: 'Delete Periodic Schedule', requiresAuth: true },
  
  // Departments
  { method: 'GET', path: '/department', name: 'List Departments', requiresAuth: true },
  { method: 'GET', path: '/department/1', name: 'Get Department', requiresAuth: true },
  { method: 'POST', path: '/department', name: 'Create Department', requiresAuth: true, body: { nom: 'Cardiologie', description: 'Service de cardiologie' } },
  { method: 'PUT', path: '/department/1', name: 'Update Department', requiresAuth: true, body: { nom: 'Updated' } },
  { method: 'DELETE', path: '/department/1', name: 'Delete Department', requiresAuth: true },
  
  // Hospitalizations
  { method: 'GET', path: '/hospitalizations', name: 'List Hospitalizations', requiresAuth: true },
  { method: 'GET', path: '/hospitalizations/1', name: 'Get Hospitalization', requiresAuth: true },
  { method: 'POST', path: '/hospitalizations', name: 'Create Hospitalization', requiresAuth: true, body: { patientId: 1, dateEntree: new Date().toISOString(), chambre: '101' } },
  { method: 'PUT', path: '/hospitalizations/1', name: 'Update Hospitalization', requiresAuth: true, body: {} },
  { method: 'DELETE', path: '/hospitalizations/1', name: 'Delete Hospitalization', requiresAuth: true },
  
  // Hospitalization Followup
  { method: 'GET', path: '/hospitalization-followup', name: 'List Followups', requiresAuth: true },
  { method: 'GET', path: '/hospitalization-followup/1', name: 'Get Followup', requiresAuth: true },
  { method: 'POST', path: '/hospitalization-followup', name: 'Create Followup', requiresAuth: true, body: { hospitalizationId: 1, notes: 'Suivi test' } },
  
  // Nurse Observations
  { method: 'GET', path: '/nurse-observations', name: 'List Nurse Observations', requiresAuth: true },
  { method: 'GET', path: '/nurse-observations/1', name: 'Get Nurse Observation', requiresAuth: true },
  { method: 'POST', path: '/nurse-observations', name: 'Create Nurse Observation', requiresAuth: true, body: { patientId: 1, observation: 'Observation test' } },
  
  // Nurse Actions
  { method: 'GET', path: '/nurse-actions', name: 'List Nurse Actions', requiresAuth: true },
  { method: 'GET', path: '/nurse-actions/1', name: 'Get Nurse Action', requiresAuth: true },
  { method: 'POST', path: '/nurse-actions', name: 'Create Nurse Action', requiresAuth: true, body: { patientId: 1, action: 'Action test' } },
  
  // Nurse Medication Administrations
  { method: 'GET', path: '/nurse/medication-administrations', name: 'List Medication Administrations', requiresAuth: true },
  { method: 'GET', path: '/nurse/medication-administrations/1', name: 'Get Medication Administration', requiresAuth: true },
  { method: 'POST', path: '/nurse/medication-administrations', name: 'Create Medication Administration', requiresAuth: true, body: { patientId: 1, medicamentId: 1, dose: '10mg' } },
  
  // Nurse Care Sheets
  { method: 'GET', path: '/nurse/care-sheets', name: 'List Care Sheets', requiresAuth: true },
  { method: 'GET', path: '/nurse/care-sheets/1', name: 'Get Care Sheet', requiresAuth: true },
  { method: 'POST', path: '/nurse/care-sheets', name: 'Create Care Sheet', requiresAuth: true, body: { patientId: 1, date: new Date().toISOString() } },
  
  // Actes Chirurgicaux
  { method: 'GET', path: '/acte-chirurgical', name: 'List Actes Chirurgicaux', requiresAuth: true },
  { method: 'GET', path: '/acte-chirurgical/1', name: 'Get Acte Chirurgical', requiresAuth: true },
  { method: 'POST', path: '/acte-chirurgical', name: 'Create Acte Chirurgical', requiresAuth: true, body: { patientId: 1, type: 'CHIRURGIE', description: 'Acte test' } },
  { method: 'PUT', path: '/acte-chirurgical/1', name: 'Update Acte Chirurgical', requiresAuth: true, body: {} },
  { method: 'DELETE', path: '/acte-chirurgical/1', name: 'Delete Acte Chirurgical', requiresAuth: true },
  
  // Pharmacie
  { method: 'GET', path: '/pharmacie', name: 'List Pharmacie', requiresAuth: true },
  { method: 'GET', path: '/pharmacie/1', name: 'Get Pharmacie', requiresAuth: true },
  { method: 'POST', path: '/pharmacie', name: 'Create Pharmacie', requiresAuth: true, body: { nom: 'Medicament Test', quantite: 100, prix: 10.50 } },
  { method: 'PUT', path: '/pharmacie/1', name: 'Update Pharmacie', requiresAuth: true, body: {} },
  { method: 'DELETE', path: '/pharmacie/1', name: 'Delete Pharmacie', requiresAuth: true },
  
  // Facturation
  { method: 'GET', path: '/facturation', name: 'List Facturation', requiresAuth: true },
  { method: 'GET', path: '/facturation/1', name: 'Get Facturation', requiresAuth: true },
  { method: 'POST', path: '/facturation', name: 'Create Facturation', requiresAuth: true, body: { patientId: 1, montant: 100.00, type: 'CONSULTATION' } },
  { method: 'PUT', path: '/facturation/1', name: 'Update Facturation', requiresAuth: true, body: {} },
  { method: 'DELETE', path: '/facturation/1', name: 'Delete Facturation', requiresAuth: true },
  
  // Waiting Queue
  { method: 'GET', path: '/waiting-queue', name: 'List Waiting Queue', requiresAuth: true },
  { method: 'GET', path: '/waiting-queue/1', name: 'Get Waiting Queue', requiresAuth: true },
  { method: 'POST', path: '/waiting-queue', name: 'Create Waiting Queue', requiresAuth: true, body: { patientId: 1, priority: 'NORMAL' } },
  { method: 'PUT', path: '/waiting-queue/1', name: 'Update Waiting Queue', requiresAuth: true, body: {} },
  { method: 'DELETE', path: '/waiting-queue/1', name: 'Delete Waiting Queue', requiresAuth: true },
  
  // Notifications
  { method: 'GET', path: '/notifications', name: 'List Notifications', requiresAuth: true },
  { method: 'GET', path: '/notifications/1', name: 'Get Notification', requiresAuth: true },
  { method: 'POST', path: '/notifications', name: 'Create Notification', requiresAuth: true, body: { userId: 1, message: 'Test notification', type: 'INFO' } },
  { method: 'PUT', path: '/notifications/1/read', name: 'Mark Notification Read', requiresAuth: true },
  
  // Dashboard
  { method: 'GET', path: '/dashboard', name: 'Dashboard', requiresAuth: true },
  { method: 'GET', path: '/dashboard/stats', name: 'Dashboard Stats', requiresAuth: true },
  { method: 'GET', path: '/stats', name: 'Stats', requiresAuth: true },
  
  // Subscriptions
  { method: 'GET', path: '/subscriptions', name: 'List Subscriptions', requiresAuth: true },
  { method: 'GET', path: '/subscriptions/1', name: 'Get Subscription', requiresAuth: true },
  { method: 'POST', path: '/subscriptions', name: 'Create Subscription', requiresAuth: true, body: { plan: 'BASIC', structureId: 1 } },
  { method: 'PUT', path: '/subscriptions/1', name: 'Update Subscription', requiresAuth: true, body: {} },
  
  // Countries
  { method: 'GET', path: '/countries', name: 'List Countries', requiresAuth: true },
  { method: 'GET', path: '/countries/1', name: 'Get Country', requiresAuth: true },
  
  // Currency
  { method: 'GET', path: '/currency', name: 'List Currency', requiresAuth: true },
  { method: 'GET', path: '/currency/1', name: 'Get Currency', requiresAuth: true },
  
  // Transfers (Message InterStructure)
  { method: 'GET', path: '/transfers', name: 'List Transfers', requiresAuth: true },
  { method: 'GET', path: '/transfers/1', name: 'Get Transfer', requiresAuth: true },
  { method: 'POST', path: '/transfers', name: 'Create Transfer', requiresAuth: true, body: { patientId: 1, destinationStructureId: 2, reason: 'Transfer test' } },
  
  // IA
  { method: 'GET', path: '/ia', name: 'IA Endpoints', requiresAuth: true },
  { method: 'POST', path: '/ia/chat', name: 'IA Chat', requiresAuth: true, body: { message: 'Test message' } },
  
  // Queue
  { method: 'GET', path: '/queue', name: 'Queue Status', requiresAuth: true },
  { method: 'POST', path: '/queue/job', name: 'Queue Job', requiresAuth: true, body: { type: 'test', data: {} } },
  
  // Observability
  { method: 'GET', path: '/observability', name: 'Observability', requiresAuth: true },
  { method: 'GET', path: '/observability/metrics', name: 'Observability Metrics', requiresAuth: true },
  
  // Audit
  { method: 'GET', path: '/audit', name: 'List Audit Logs', requiresAuth: true },
  { method: 'GET', path: '/audit/1', name: 'Get Audit Log', requiresAuth: true },
  
  // Protected
  { method: 'GET', path: '/protected', name: 'Protected Endpoint', requiresAuth: true },
  
  // Email
  { method: 'POST', path: '/email/send', name: 'Send Email', requiresAuth: true, body: { to: 'test@example.com', subject: 'Test', body: 'Test email' } },
];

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

// Fonction pour tester un endpoint
async function testEndpoint(endpoint) {
  const url = BASE_URL + endpoint.path + (endpoint.query || '');
  const token = endpoint.requiresAuth ? TOKEN : null;
  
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
  const fs = require('fs');
  
  console.log(`${colors.blue}╔════════════════════════════════════════════════════════════════╗${colors.reset}`);
  console.log(`${colors.blue}║${colors.reset}  ${colors.cyan}Test de tous les endpoints de l'API AppMed${colors.reset}           ${colors.blue}║${colors.reset}`);
  console.log(`${colors.blue}╚════════════════════════════════════════════════════════════════╝${colors.reset}\n`);
  
  console.log(`${colors.gray}URL de base: ${BASE_URL}${colors.reset}`);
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
  console.log(`${colors.blue}════════════════════════════════════════════════════════════════${colors.reset}\n`);
  
  // Sauvegarder le rapport JSON
  const report = {
    timestamp: new Date().toISOString(),
    baseUrl: BASE_URL,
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
  
  fs.writeFileSync('test-report.json', JSON.stringify(report, null, 2));
  console.log(`${colors.green}✓ Rapport JSON sauvegardé dans test-report.json${colors.reset}\n`);
  
  // Afficher les détails des échecs (limité à 20 pour la lisibilité)
  const failures = results.filter(r => !r.success);
  if (failures.length > 0) {
    console.log(`${colors.yellow}Détails des échecs (${failures.length} au total):${colors.reset}\n`);
    failures.slice(0, 20).forEach(failure => {
      console.log(`${colors.red}✗ ${failure.method} ${failure.path}${colors.reset}`);
      if (failure.statusCode) {
        console.log(`  Status: ${failure.statusCode}`);
        if (failure.response && typeof failure.response === 'object' && failure.response.message) {
          const message = Array.isArray(failure.response.message) 
            ? failure.response.message[0]?.constraints || failure.response.message[0]
            : failure.response.message;
          console.log(`  Message: ${typeof message === 'string' ? message : JSON.stringify(message).substring(0, 100)}`);
        }
      } else {
        console.log(`  Erreur: ${failure.error}`);
      }
      console.log('');
    });
    if (failures.length > 20) {
      console.log(`${colors.gray}... et ${failures.length - 20} autres échecs (voir test-report.json pour plus de détails)${colors.reset}\n`);
    }
  }
}

// Exécuter le script
main().catch(error => {
  console.error(`${colors.red}Erreur fatale: ${error.message}${colors.reset}`);
  process.exit(1);
});
