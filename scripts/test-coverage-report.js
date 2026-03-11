#!/usr/bin/env node

const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

console.log('🧪 Génération du rapport de couverture de tests...\n');

// Couleurs pour la console
const colors = {
  reset: '\x1b[0m',
  bright: '\x1b[1m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  magenta: '\x1b[35m',
  cyan: '\x1b[36m',
};

function colorize(text, color) {
  return `${colors[color]}${text}${colors.reset}`;
}

function runCommand(command, description) {
  console.log(colorize(`📋 ${description}...`, 'blue'));
  try {
    const output = execSync(command, { encoding: 'utf8', stdio: 'pipe' });
    console.log(colorize('✅ Terminé', 'green'));
    return output;
  } catch (error) {
    console.log(colorize(`❌ Erreur: ${error.message}`, 'red'));
    return null;
  }
}

// 1. Tests unitaires avec couverture
console.log(colorize('=== TESTS UNITAIRES ===', 'bright'));
runCommand('npm run test:coverage', 'Exécution des tests unitaires avec couverture');

// 2. Tests d'intégration
console.log(colorize('\n=== TESTS D\'INTÉGRATION ===', 'bright'));
runCommand('npm run test:integration', 'Exécution des tests d\'intégration');

// 3. Tests E2E
console.log(colorize('\n=== TESTS E2E ===', 'bright'));
runCommand('npm run test:e2e-full', 'Exécution des tests E2E');

// 4. Tests de performance
console.log(colorize('\n=== TESTS DE PERFORMANCE ===', 'bright'));
runCommand('npm run test:performance', 'Exécution des tests de performance');

// 5. Analyse du rapport de couverture
console.log(colorize('\n=== ANALYSE DE LA COUVERTURE ===', 'bright'));

const coveragePath = path.join(__dirname, '..', 'coverage', 'coverage-summary.json');

if (fs.existsSync(coveragePath)) {
  try {
    const coverageData = JSON.parse(fs.readFileSync(coveragePath, 'utf8'));
    const total = coverageData.total;
    
    console.log(colorize('\n📊 Résumé de la couverture:', 'cyan'));
    console.log(`${colorize('Statements:', 'yellow')} ${total.statements.pct}%`);
    console.log(`${colorize('Branches:', 'yellow')} ${total.branches.pct}%`);
    console.log(`${colorize('Functions:', 'yellow')} ${total.functions.pct}%`);
    console.log(`${colorize('Lines:', 'yellow')} ${total.lines.pct}%`);
    
    // Évaluation de la couverture
    const avgCoverage = (
      total.statements.pct + 
      total.branches.pct + 
      total.functions.pct + 
      total.lines.pct
    ) / 4;
    
    console.log(`\n${colorize('Couverture moyenne:', 'bright')} ${avgCoverage.toFixed(2)}%`);
    
    if (avgCoverage >= 80) {
      console.log(colorize('🎉 Excellente couverture! Objectif atteint.', 'green'));
    } else if (avgCoverage >= 70) {
      console.log(colorize('👍 Bonne couverture, mais peut être améliorée.', 'yellow'));
    } else {
      console.log(colorize('⚠️  Couverture insuffisante. Objectif: 80%', 'red'));
    }
    
    // Recommandations
    console.log(colorize('\n💡 Recommandations:', 'magenta'));
    
    if (total.statements.pct < 80) {
      console.log('- Ajouter des tests pour couvrir plus de statements');
    }
    if (total.branches.pct < 80) {
      console.log('- Tester les différentes branches conditionnelles');
    }
    if (total.functions.pct < 80) {
      console.log('- Ajouter des tests pour les fonctions non testées');
    }
    if (total.lines.pct < 80) {
      console.log('- Augmenter la couverture des lignes de code');
    }
    
  } catch (error) {
    console.log(colorize(`❌ Erreur lors de la lecture du rapport: ${error.message}`, 'red'));
  }
} else {
  console.log(colorize('⚠️  Rapport de couverture non trouvé', 'yellow'));
}

// 6. Génération du rapport HTML
console.log(colorize('\n=== RAPPORT HTML ===', 'bright'));
const htmlReportPath = path.join(__dirname, '..', 'coverage', 'lcov-report', 'index.html');

if (fs.existsSync(htmlReportPath)) {
  console.log(colorize(`📄 Rapport HTML généré: ${htmlReportPath}`, 'green'));
  console.log(colorize('Ouvrez ce fichier dans votre navigateur pour voir le rapport détaillé.', 'cyan'));
} else {
  console.log(colorize('⚠️  Rapport HTML non généré', 'yellow'));
}

// 7. Statistiques des tests
console.log(colorize('\n=== STATISTIQUES ===', 'bright'));

try {
  // Compter les fichiers de test
  const testFiles = execSync('find src -name "*.spec.ts" | wc -l', { encoding: 'utf8' }).trim();
  const integrationTests = execSync('find test/integration -name "*.spec.ts" 2>/dev/null | wc -l || echo 0', { encoding: 'utf8' }).trim();
  const e2eTests = execSync('find test/e2e -name "*.spec.ts" 2>/dev/null | wc -l || echo 0', { encoding: 'utf8' }).trim();
  const performanceTests = execSync('find test/performance -name "*.spec.ts" 2>/dev/null | wc -l || echo 0', { encoding: 'utf8' }).trim();
  
  console.log(`${colorize('Tests unitaires:', 'yellow')} ${testFiles} fichiers`);
  console.log(`${colorize('Tests d\'intégration:', 'yellow')} ${integrationTests} fichiers`);
  console.log(`${colorize('Tests E2E:', 'yellow')} ${e2eTests} fichiers`);
  console.log(`${colorize('Tests de performance:', 'yellow')} ${performanceTests} fichiers`);
  
  const totalTests = parseInt(testFiles) + parseInt(integrationTests) + parseInt(e2eTests) + parseInt(performanceTests);
  console.log(`${colorize('Total:', 'bright')} ${totalTests} fichiers de test`);
  
} catch (error) {
  console.log(colorize('⚠️  Impossible de calculer les statistiques', 'yellow'));
}

console.log(colorize('\n🎯 Rapport de couverture terminé!', 'bright'));
console.log(colorize('Pour améliorer la couverture, consultez le rapport HTML et ajoutez des tests pour les zones non couvertes.', 'cyan')); 