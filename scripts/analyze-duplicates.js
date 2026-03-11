#!/usr/bin/env node

/**
 * Script d'analyse des doublons dans le projet AppMed
 * 
 * Usage: node scripts/analyze-duplicates.js
 */

const fs = require('fs');
const path = require('path');

// Configuration
const SRC_DIR = path.join(__dirname, '../src');
const IGNORE_PATTERNS = [
  /\.spec\.ts$/,
  /\.test\.ts$/,
  /\.d\.ts$/,
  /node_modules/,
  /dist/,
  /coverage/,
  /\.git/,
];

/**
 * Analyse les fichiers pour détecter les doublons potentiels
 */
function analyzeDuplicates() {
  console.log('🔍 Analyse des doublons dans le projet AppMed...\n');

  const results = {
    duplicateFiles: [],
    duplicateClasses: [],
    duplicateInterfaces: [],
    duplicateFunctions: [],
    duplicateImports: [],
    summary: {
      totalFiles: 0,
      duplicatesFound: 0,
      cleanupSuggestions: []
    }
  };

  // Analyser les fichiers
  const files = getAllTypeScriptFiles(SRC_DIR);
  results.summary.totalFiles = files.length;

  console.log(`📁 Analyse de ${files.length} fichiers TypeScript...\n`);

  // Détecter les fichiers avec des noms similaires
  const fileGroups = groupSimilarFiles(files);
  results.duplicateFiles = fileGroups.filter(group => group.files.length > 1);

  // Analyser le contenu des fichiers
  const allClasses = [];
  const allInterfaces = [];
  const allFunctions = [];
  const allImports = [];

  files.forEach(file => {
    try {
      const content = fs.readFileSync(file, 'utf8');
      
      // Extraire les classes
      const classes = extractClasses(content, file);
      allClasses.push(...classes);

      // Extraire les interfaces
      const interfaces = extractInterfaces(content, file);
      allInterfaces.push(...interfaces);

      // Extraire les fonctions
      const functions = extractFunctions(content, file);
      allFunctions.push(...functions);

      // Extraire les imports
      const imports = extractImports(content, file);
      allImports.push(...imports);

    } catch (error) {
      console.warn(`⚠️  Erreur lors de la lecture de ${file}: ${error.message}`);
    }
  });

  // Détecter les doublons
  results.duplicateClasses = findDuplicates(allClasses, 'name');
  results.duplicateInterfaces = findDuplicates(allInterfaces, 'name');
  results.duplicateFunctions = findDuplicates(allFunctions, 'name');
  results.duplicateImports = findDuplicateImports(allImports);

  // Calculer le total des doublons
  results.summary.duplicatesFound = 
    results.duplicateFiles.length +
    results.duplicateClasses.length +
    results.duplicateInterfaces.length +
    results.duplicateFunctions.length +
    results.duplicateImports.length;

  // Générer les suggestions de nettoyage
  results.summary.cleanupSuggestions = generateCleanupSuggestions(results);

  // Afficher les résultats
  displayResults(results);

  return results;
}

/**
 * Récupère tous les fichiers TypeScript du projet
 */
function getAllTypeScriptFiles(dir) {
  const files = [];

  function scanDirectory(currentDir) {
    try {
      const items = fs.readdirSync(currentDir);

      items.forEach(item => {
        const fullPath = path.join(currentDir, item);
        const stat = fs.statSync(fullPath);

        if (stat.isDirectory()) {
          // Ignorer certains dossiers
          if (!IGNORE_PATTERNS.some(pattern => pattern.test(fullPath))) {
            scanDirectory(fullPath);
          }
        } else if (stat.isFile() && item.endsWith('.ts')) {
          // Ignorer certains fichiers
          if (!IGNORE_PATTERNS.some(pattern => pattern.test(fullPath))) {
            files.push(fullPath);
          }
        }
      });
    } catch (error) {
      console.warn(`⚠️  Impossible de lire le dossier ${currentDir}: ${error.message}`);
    }
  }

  scanDirectory(dir);
  return files;
}

/**
 * Groupe les fichiers avec des noms similaires
 */
function groupSimilarFiles(files) {
  const groups = {};

  files.forEach(file => {
    const basename = path.basename(file, '.ts');
    const cleanName = basename
      .replace(/\.(controller|service|module|entity|dto|spec|test)$/, '')
      .replace(/\.(modern|improved|optimized|unified|enhanced)$/, '');

    if (!groups[cleanName]) {
      groups[cleanName] = { name: cleanName, files: [] };
    }
    groups[cleanName].files.push(file);
  });

  return Object.values(groups);
}

/**
 * Extrait les classes d'un fichier
 */
function extractClasses(content, file) {
  const classes = [];
  const classRegex = /export\s+(?:abstract\s+)?class\s+(\w+)/g;
  let match;

  while ((match = classRegex.exec(content)) !== null) {
    classes.push({
      name: match[1],
      file: file,
      type: 'class'
    });
  }

  return classes;
}

/**
 * Extrait les interfaces d'un fichier
 */
function extractInterfaces(content, file) {
  const interfaces = [];
  const interfaceRegex = /export\s+interface\s+(\w+)/g;
  let match;

  while ((match = interfaceRegex.exec(content)) !== null) {
    interfaces.push({
      name: match[1],
      file: file,
      type: 'interface'
    });
  }

  return interfaces;
}

/**
 * Extrait les fonctions d'un fichier
 */
function extractFunctions(content, file) {
  const functions = [];
  const functionRegex = /export\s+(?:async\s+)?function\s+(\w+)/g;
  let match;

  while ((match = functionRegex.exec(content)) !== null) {
    functions.push({
      name: match[1],
      file: file,
      type: 'function'
    });
  }

  return functions;
}

/**
 * Extrait les imports d'un fichier
 */
function extractImports(content, file) {
  const imports = [];
  const importRegex = /import\s+.*\s+from\s+['"]([^'"]+)['"]/g;
  let match;

  while ((match = importRegex.exec(content)) !== null) {
    imports.push({
      path: match[1],
      file: file,
      type: 'import'
    });
  }

  return imports;
}

/**
 * Trouve les doublons dans un tableau d'objets
 */
function findDuplicates(items, key) {
  const groups = {};
  
  items.forEach(item => {
    const value = item[key];
    if (!groups[value]) {
      groups[value] = [];
    }
    groups[value].push(item);
  });

  return Object.values(groups).filter(group => group.length > 1);
}

/**
 * Trouve les imports dupliqués
 */
function findDuplicateImports(imports) {
  const suspiciousImports = [];
  const importCounts = {};

  imports.forEach(imp => {
    // Ignorer les imports relatifs normaux
    if (imp.path.startsWith('./') || imp.path.startsWith('../')) {
      return;
    }

    if (!importCounts[imp.path]) {
      importCounts[imp.path] = [];
    }
    importCounts[imp.path].push(imp);
  });

  // Chercher les imports suspects (même module importé de différentes façons)
  Object.entries(importCounts).forEach(([path, imps]) => {
    if (imps.length > 3) { // Seuil arbitraire
      suspiciousImports.push({
        path: path,
        count: imps.length,
        files: imps.map(imp => imp.file)
      });
    }
  });

  return suspiciousImports;
}

/**
 * Génère des suggestions de nettoyage
 */
function generateCleanupSuggestions(results) {
  const suggestions = [];

  if (results.duplicateFiles.length > 0) {
    suggestions.push('🗂️  Consolider les fichiers avec des noms similaires');
  }

  if (results.duplicateClasses.length > 0) {
    suggestions.push('🏗️  Fusionner ou renommer les classes dupliquées');
  }

  if (results.duplicateInterfaces.length > 0) {
    suggestions.push('📋 Consolider les interfaces similaires');
  }

  if (results.duplicateFunctions.length > 0) {
    suggestions.push('⚙️  Factoriser les fonctions dupliquées');
  }

  if (results.duplicateImports.length > 0) {
    suggestions.push('📦 Optimiser les imports redondants');
  }

  if (suggestions.length === 0) {
    suggestions.push('✅ Aucun doublon détecté - code bien optimisé !');
  }

  return suggestions;
}

/**
 * Affiche les résultats de l'analyse
 */
function displayResults(results) {
  console.log('📊 RÉSULTATS DE L\'ANALYSE DES DOUBLONS\n');
  console.log('=' .repeat(50));

  // Résumé
  console.log(`\n📈 RÉSUMÉ:`);
  console.log(`   📁 Fichiers analysés: ${results.summary.totalFiles}`);
  console.log(`   🔍 Doublons trouvés: ${results.summary.duplicatesFound}`);
  console.log(`   🎯 Statut: ${results.summary.duplicatesFound === 0 ? '✅ PROPRE' : '⚠️  NÉCESSITE ATTENTION'}`);

  // Fichiers dupliqués
  if (results.duplicateFiles.length > 0) {
    console.log(`\n🗂️  FICHIERS SIMILAIRES (${results.duplicateFiles.length}):`);
    results.duplicateFiles.forEach(group => {
      console.log(`   📂 ${group.name}:`);
      group.files.forEach(file => {
        console.log(`      - ${path.relative(process.cwd(), file)}`);
      });
    });
  }

  // Classes dupliquées
  if (results.duplicateClasses.length > 0) {
    console.log(`\n🏗️  CLASSES DUPLIQUÉES (${results.duplicateClasses.length}):`);
    results.duplicateClasses.forEach(group => {
      console.log(`   🏷️  ${group[0].name}:`);
      group.forEach(cls => {
        console.log(`      - ${path.relative(process.cwd(), cls.file)}`);
      });
    });
  }

  // Interfaces dupliquées
  if (results.duplicateInterfaces.length > 0) {
    console.log(`\n📋 INTERFACES DUPLIQUÉES (${results.duplicateInterfaces.length}):`);
    results.duplicateInterfaces.forEach(group => {
      console.log(`   🏷️  ${group[0].name}:`);
      group.forEach(iface => {
        console.log(`      - ${path.relative(process.cwd(), iface.file)}`);
      });
    });
  }

  // Fonctions dupliquées
  if (results.duplicateFunctions.length > 0) {
    console.log(`\n⚙️  FONCTIONS DUPLIQUÉES (${results.duplicateFunctions.length}):`);
    results.duplicateFunctions.forEach(group => {
      console.log(`   🏷️  ${group[0].name}:`);
      group.forEach(func => {
        console.log(`      - ${path.relative(process.cwd(), func.file)}`);
      });
    });
  }

  // Imports suspects
  if (results.duplicateImports.length > 0) {
    console.log(`\n📦 IMPORTS FRÉQUENTS (${results.duplicateImports.length}):`);
    results.duplicateImports.forEach(imp => {
      console.log(`   📦 ${imp.path} (${imp.count} fois)`);
    });
  }

  // Suggestions
  console.log(`\n💡 SUGGESTIONS D'AMÉLIORATION:`);
  results.summary.cleanupSuggestions.forEach(suggestion => {
    console.log(`   ${suggestion}`);
  });

  console.log('\n' + '=' .repeat(50));
  console.log('✨ Analyse terminée !\n');
}

// Exécution du script
if (require.main === module) {
  try {
    analyzeDuplicates();
  } catch (error) {
    console.error('❌ Erreur lors de l\'analyse:', error);
    process.exit(1);
  }
}

module.exports = { analyzeDuplicates }; 