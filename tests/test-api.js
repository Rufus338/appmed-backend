#!/usr/bin/env node

/**
 * Script de test automatisé pour l'API AppMed
 * Utilise Newman (CLI Postman) pour exécuter les tests
 * 
 * Installation: npm install -g newman
 * Usage: node test-api.js
 */

const newman = require('newman');
const fs = require('fs');
const path = require('path');

// Configuration
const config = {
  baseUrl: process.env.API_URL || 'http://localhost:3000',
  timeout: 30000,
  environment: {
    baseUrl: process.env.API_URL || 'http://localhost:3000',
    accessToken: '',
    staffToken: '',
    userId: '',
    patientId: '',
    consultationId: ''
  }
};

// Tests de base pour vérifier que l'API fonctionne
const basicTests = [
  {
    name: "Health Check",
    request: {
      url: `${config.baseUrl}/`,
      method: 'GET'
    },
    expect: {
      status: 200,
      body: { should_contain: 'Hello' }
    }
  },
  {
    name: "Health Status",
    request: {
      url: `${config.baseUrl}/health`,
      method: 'GET'
    },
    expect: {
      status: 200,
      body: { should_contain: 'ok' }
    }
  }
];

// Tests d'authentification
const authTests = [
  {
    name: "Inscription Utilisateur",
    request: {
      url: `${config.baseUrl}/auth/signup`,
      method: 'POST',
      header: {
        'Content-Type': 'application/json'
      },
      body: {
        mode: 'raw',
        raw: JSON.stringify({
          username: `test_${Date.now()}`,
          email: `test${Date.now()}@hopital.com`,
          password: 'MotdePasse123!',
          country: 'CD',
          city: 'Kinshasa'
        })
      }
    },
    expect: {
      status: 201
    }
  },
  {
    name: "Connexion Utilisateur",
    request: {
      url: `${config.baseUrl}/auth/login`,
      method: 'POST',
      header: {
        'Content-Type': 'application/json'
      },
      body: {
        mode: 'raw',
        raw: JSON.stringify({
          email: `test${Date.now()}@hopital.com`,
          password: 'MotdePasse123!'
        })
      }
    },
    expect: {
      status: 200,
      body: { should_contain: 'access_token' }
    }
  }
];

/**
 * Crée une collection Postman dynamiquement
 */
function createTestCollection(tests, environment) {
  return {
    info: {
      name: "AppMed API Tests",
      schema: "https://schema.getpostman.com/json/collection/v2.1.0/collection.json"
    },
    variable: Object.keys(environment).map(key => ({
      key,
      value: environment[key],
      type: "string"
    })),
    item: tests.map(test => ({
      name: test.name,
      request: {
        method: test.request.method,
        header: test.request.header ? Object.keys(test.request.header).map(key => ({
          key,
          value: test.request.header[key]
        })) : [],
        url: {
          raw: test.request.url,
          host: [test.request.url]
        },
        body: test.request.body
      },
      event: [{
        listen: "test",
        script: {
          exec: [
            `pm.test("Status code is ${test.expect.status}", function () {`,
            `    pm.response.to.have.status(${test.expect.status});`,
            `});`,
            ...(test.expect.body ? [
              `pm.test("Response contains expected content", function () {`,
              `    pm.expect(pm.response.text()).to.include("${test.expect.body.should_contain}");`,
              `});`
            ] : [])
          ]
        }
      }]
    }))
  };
}

/**
 * Exécute les tests avec Newman
 */
function runTests(collection, environment) {
  return new Promise((resolve, reject) => {
    newman.run({
      collection: collection,
      environment: {
        name: "Test Environment",
        values: Object.keys(environment).map(key => ({
          key,
          value: environment[key],
          enabled: true
        }))
      },
      reporters: ['cli', 'json'],
      reporter: {
        json: {
          export: './test-results.json'
        }
      },
      timeout: config.timeout
    }, function (err, summary) {
      if (err) {
        reject(err);
      } else {
        resolve(summary);
      }
    });
  });
}

/**
 * Affiche les résultats des tests
 */
function displayResults(summary) {
  console.log('\n📊 RÉSULTATS DES TESTS');
  console.log('========================');
  
  const stats = summary.run.stats;
  const failures = summary.run.failures;
  
  console.log(`✅ Tests exécutés: ${stats.tests.total}`);
  console.log(`✅ Tests réussis: ${stats.tests.total - stats.tests.failed}`);
  console.log(`❌ Tests échoués: ${stats.tests.failed}`);
  console.log(`📝 Assertions: ${stats.assertions.total}`);
  console.log(`⏱️  Durée: ${summary.run.timings.completed - summary.run.timings.started}ms`);
  
  if (failures.length > 0) {
    console.log('\n❌ ÉCHECS:');
    failures.forEach(failure => {
      console.log(`- ${failure.source.name}: ${failure.error.message}`);
    });
  }
  
  return stats.tests.failed === 0;
}

/**
 * Tests spécifiques pour AppMed
 */
async function runAppMedTests() {
  console.log('🏥 Démarrage des tests AppMed API...\n');
  
  try {
    // 1. Tests de base
    console.log('🔍 Tests de connectivité...');
    const basicCollection = createTestCollection(basicTests, config.environment);
    const basicResults = await runTests(basicCollection, config.environment);
    
    if (!displayResults(basicResults)) {
      console.log('❌ Tests de base échoués. Arrêt.');
      return false;
    }
    
    // 2. Tests d'authentification
    console.log('\n🔐 Tests d\'authentification...');
    const authCollection = createTestCollection(authTests, config.environment);
    const authResults = await runTests(authCollection, config.environment);
    
    if (!displayResults(authResults)) {
      console.log('❌ Tests d\'authentification échoués.');
      return false;
    }
    
    console.log('\n✅ Tous les tests sont passés avec succès!');
    return true;
    
  } catch (error) {
    console.error('❌ Erreur lors de l\'exécution des tests:', error.message);
    return false;
  }
}

/**
 * Teste une collection Postman existante
 */
async function runPostmanCollection(collectionPath, environmentPath) {
  try {
    console.log(`📁 Exécution de la collection: ${collectionPath}`);
    
    const collection = JSON.parse(fs.readFileSync(collectionPath, 'utf8'));
    const environment = environmentPath ? 
      JSON.parse(fs.readFileSync(environmentPath, 'utf8')) : 
      { values: [] };
    
    const summary = await runTests(collection, environment);
    return displayResults(summary);
    
  } catch (error) {
    console.error('❌ Erreur:', error.message);
    return false;
  }
}

// Script principal
async function main() {
  const args = process.argv.slice(2);
  
  if (args.length >= 1) {
    // Mode collection Postman
    const collectionPath = args[0];
    const environmentPath = args[1];
    
    if (!fs.existsSync(collectionPath)) {
      console.error(`❌ Collection non trouvée: ${collectionPath}`);
      process.exit(1);
    }
    
    const success = await runPostmanCollection(collectionPath, environmentPath);
    process.exit(success ? 0 : 1);
    
  } else {
    // Mode tests intégrés
    const success = await runAppMedTests();
    process.exit(success ? 0 : 1);
  }
}

// Gestion des erreurs
process.on('unhandledRejection', (reason, promise) => {
  console.error('❌ Erreur non gérée:', reason);
  process.exit(1);
});

// Informations d'aide
if (process.argv.includes('--help') || process.argv.includes('-h')) {
  console.log(`
🏥 AppMed API Test Runner

USAGE:
  node test-api.js                                    # Tests intégrés
  node test-api.js <collection.json> [environment.json]  # Collection Postman

EXEMPLES:
  node test-api.js
  node test-api.js AppMed_API_Collection.postman_collection.json
  node test-api.js AppMed_API_Collection.postman_collection.json AppMed_Environment.postman_environment.json

VARIABLES D'ENVIRONNEMENT:
  API_URL    URL de base de l'API (défaut: http://localhost:3000)

DÉPENDANCES:
  npm install -g newman
  `);
  process.exit(0);
}

// Exécution
if (require.main === module) {
  main();
}

module.exports = {
  runAppMedTests,
  runPostmanCollection,
  createTestCollection
}; 