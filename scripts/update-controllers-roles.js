#!/usr/bin/env node

/**
 * Script pour migrer automatiquement les contrôleurs vers le nouveau système de rôles
 * 
 * Usage: node scripts/update-controllers-roles.js
 */

const fs = require('fs');
const path = require('path');

// Mapping des anciens vers nouveaux imports
const IMPORT_MAPPINGS = {
  "import { Roles } from '../auth/decorators/roles.decorator';": 
    "import { Roles, MedicalAccess, AdminAccess, StaffAccess, PrescriptionAccess } from '../common/permissions/guards/roles.guard.unified';",
  
  "import { RolesInternes } from '../staff/decorators/roles-internes.decorator';":
    "import { Roles, MedicalAccess, AdminAccess, StaffAccess } from '../common/permissions/guards/roles.guard.unified';",
  
  "import { StaffRole } from '../staff/staff.entity';":
    "import { UnifiedRole } from '../common/enums/roles.unified';",
  
  "import { RolesGuard } from '../auth/guards/roles.guard';":
    "import { RolesGuard } from '../common/permissions/guards/roles.guard.unified';"
};

// Mapping des anciens vers nouveaux décorateurs
const DECORATOR_MAPPINGS = [
  // Décorateurs spécialisés
  {
    pattern: /@Roles\(['"]admin['"], ['"]manager['"]\)/g,
    replacement: '@AdminAccess()'
  },
  {
    pattern: /@Roles\(['"]doctor['"], ['"]nurse['"]\)/g,
    replacement: '@MedicalAccess()'
  },
  {
    pattern: /@Roles\(['"]admin['"], ['"]manager['"], ['"]doctor['"], ['"]nurse['"]\)/g,
    replacement: '@StaffAccess()'
  },
  {
    pattern: /@RolesInternes\(StaffRole\.MEDECIN, StaffRole\.INFIRMIER, StaffRole\.ADMIN_LOCAL\)/g,
    replacement: '@MedicalAccess()'
  },
  {
    pattern: /@RolesInternes\(StaffRole\.ADMIN_LOCAL\)/g,
    replacement: '@Roles(UnifiedRole.ADMIN_LOCAL)'
  },
  
  // Rôles individuels
  {
    pattern: /@Roles\(['"]admin['"]\)/g,
    replacement: '@Roles(UnifiedRole.ADMIN)'
  },
  {
    pattern: /@Roles\(['"]manager['"]\)/g,
    replacement: '@Roles(UnifiedRole.ADMIN_LOCAL)'
  },
  {
    pattern: /@Roles\(['"]doctor['"]\)/g,
    replacement: '@Roles(UnifiedRole.MEDECIN)'
  },
  {
    pattern: /@Roles\(['"]nurse['"]\)/g,
    replacement: '@Roles(UnifiedRole.INFIRMIER)'
  },
  {
    pattern: /@RolesInternes\(StaffRole\.MEDECIN\)/g,
    replacement: '@Roles(UnifiedRole.MEDECIN)'
  },
  {
    pattern: /@RolesInternes\(StaffRole\.INFIRMIER\)/g,
    replacement: '@Roles(UnifiedRole.INFIRMIER)'
  },
  {
    pattern: /@RolesInternes\(StaffRole\.SECRETAIRE\)/g,
    replacement: '@Roles(UnifiedRole.SECRETAIRE)'
  },
  {
    pattern: /@RolesInternes\(StaffRole\.LABO\)/g,
    replacement: '@Roles(UnifiedRole.LABO)'
  }
];

// Ajout d'import UnifiedRole si nécessaire
const UNIFIED_ROLE_IMPORT = "import { UnifiedRole } from '../common/enums/roles.unified';";

/**
 * Vérifier si le fichier nécessite l'import UnifiedRole
 */
function needsUnifiedRoleImport(content) {
  return content.includes('UnifiedRole.') && !content.includes("import { UnifiedRole }");
}

/**
 * Ajouter l'import UnifiedRole après les autres imports
 */
function addUnifiedRoleImport(content) {
  // Trouver la dernière ligne d'import
  const lines = content.split('\n');
  let lastImportIndex = -1;
  
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].trim().startsWith('import ')) {
      lastImportIndex = i;
    }
  }
  
  if (lastImportIndex !== -1) {
    lines.splice(lastImportIndex + 1, 0, UNIFIED_ROLE_IMPORT);
    return lines.join('\n');
  }
  
  return content;
}

/**
 * Traiter un fichier contrôleur
 */
function processController(filePath) {
  console.log(`\n🔄 Traitement: ${filePath}`);
  
  if (!fs.existsSync(filePath)) {
    console.log(`❌ Fichier non trouvé: ${filePath}`);
    return;
  }
  
  let content = fs.readFileSync(filePath, 'utf8');
  let modified = false;
  const changes = [];
  
  // 1. Remplacer les imports
  for (const [oldImport, newImport] of Object.entries(IMPORT_MAPPINGS)) {
    if (content.includes(oldImport)) {
      content = content.replace(oldImport, newImport);
      modified = true;
      changes.push(`Import: ${oldImport} → ${newImport}`);
    }
  }
  
  // 2. Remplacer les décorateurs
  for (const mapping of DECORATOR_MAPPINGS) {
    const matches = content.match(mapping.pattern);
    if (matches) {
      content = content.replace(mapping.pattern, mapping.replacement);
      modified = true;
      changes.push(`Décorateur: ${matches[0]} → ${mapping.replacement}`);
    }
  }
  
  // 3. Ajouter l'import UnifiedRole si nécessaire
  if (needsUnifiedRoleImport(content)) {
    content = addUnifiedRoleImport(content);
    modified = true;
    changes.push('Ajout import UnifiedRole');
  }
  
  // 4. Sauvegarder si modifié
  if (modified) {
    fs.writeFileSync(filePath, content, 'utf8');
    console.log(`✅ Modifié avec succès!`);
    changes.forEach(change => console.log(`   - ${change}`));
  } else {
    console.log(`⚪ Aucune modification nécessaire`);
  }
  
  return modified;
}

/**
 * Trouver tous les fichiers contrôleurs
 */
function findControllers(dir = 'src') {
  const controllers = [];
  
  function scanDirectory(currentDir) {
    const items = fs.readdirSync(currentDir);
    
    for (const item of items) {
      const fullPath = path.join(currentDir, item);
      const stat = fs.statSync(fullPath);
      
      if (stat.isDirectory() && !item.startsWith('.') && item !== 'node_modules') {
        scanDirectory(fullPath);
      } else if (item.endsWith('.controller.ts') || item.endsWith('.controller.unified.ts')) {
        controllers.push(fullPath);
      }
    }
  }
  
  scanDirectory(dir);
  return controllers;
}

/**
 * Fonction principale
 */
function main() {
  console.log('🚀 Migration des contrôleurs vers le système de rôles unifié\n');
  
  const controllers = findControllers();
  console.log(`📁 ${controllers.length} contrôleurs trouvés:`);
  controllers.forEach(controller => console.log(`   - ${controller}`));
  
  let totalModified = 0;
  
  for (const controller of controllers) {
    if (processController(controller)) {
      totalModified++;
    }
  }
  
  console.log(`\n🎉 Migration terminée!`);
  console.log(`   - ${totalModified} contrôleurs modifiés`);
  console.log(`   - ${controllers.length - totalModified} contrôleurs inchangés`);
  
  if (totalModified > 0) {
    console.log(`\n📋 Prochaines étapes:`);
    console.log(`   1. Vérifier les modifications avec git diff`);
    console.log(`   2. Tester les endpoints modifiés`);
    console.log(`   3. Exécuter les tests: npm test`);
    console.log(`   4. Valider en développement`);
  }
}

// Exécuter le script
if (require.main === module) {
  main();
}

module.exports = {
  processController,
  findControllers,
  IMPORT_MAPPINGS,
  DECORATOR_MAPPINGS
}; 