#!/usr/bin/env node

/**
 * Script pour corriger automatiquement les imports et usages de rôles
 * après la unification du système de rôles
 */

const fs = require('fs');
const path = require('path');

// Configuration des remplacements
const replacements = [
  // Remplacer les imports de StaffRole
  {
    pattern: /import\s*{\s*([^}]*),?\s*StaffRole\s*([^}]*)\s*}\s*from\s*['"]\.\.\/staff\/staff\.entity['"];?/g,
    replacement: 'import { $1$2 } from "../staff/staff.entity";\nimport { StaffRole } from "../staff/staff.entity";'
  },
  
  // Remplacer les imports manquants des décorateurs unifiés
  {
    pattern: /@RolesInternes\(/g,
    replacement: '@MedicalAccess('
  },
  
  // Corriger les erreurs de type UserRole vers UnifiedRole
  {
    pattern: /UserRole\.USER/g,
    replacement: 'UnifiedRole.USER'
  },
  
  // Corriger les erreurs de type UserRole vers UnifiedRole dans les imports
  {
    pattern: /import\s*{\s*([^}]*),?\s*UserRole\s*([^}]*)\s*}\s*from\s*['"]\.\.\/user\/user\.entity['"];?/g,
    replacement: 'import { $1$2 } from "../user/user.entity";\nimport { UnifiedRole } from "../common/enums/roles.unified";'
  }
];

// Fichiers à traiter
const filesToProcess = [
  // Contrôleurs principaux
  'src/auth/auth.controller.ts',
  'src/auth/auth.service.spec.ts',
  'src/auth/strategies/jwt.strategy.spec.ts',
  'src/consultation/consultation.controller.ts',
  'src/dashboard/dashboard.controller.ts',
  'src/dossier-medical/dossier-medical.controller.ts',
  'src/examens/examens.controller.ts',
  'src/hospitalization/hospitalization.service.ts',
  'src/nurse/nurse-action.controller.ts',
  'src/ordonnance/ordonnance.controller.ts',
  'src/patient/patient.controller.ts',
  'src/staff/staff.controller.ts',
  
  // Services et autres fichiers
  'src/patient/patient.service.spec.ts',
  'src/staff/staff.service.spec.ts',
  'src/user/user.service.spec.ts',
  'src/department/department.service.spec.ts',
  'src/hospitalization/hospitalization.service.spec.ts'
];

function processFile(filePath) {
  try {
    if (!fs.existsSync(filePath)) {
      console.log(`⚠️  Fichier non trouvé: ${filePath}`);
      return;
    }

    let content = fs.readFileSync(filePath, 'utf8');
    let modified = false;

    // Appliquer les remplacements
    replacements.forEach(({ pattern, replacement }) => {
      const originalContent = content;
      content = content.replace(pattern, replacement);
      if (content !== originalContent) {
        modified = true;
      }
    });

    // Corrections spécifiques pour les tests
    if (filePath.includes('.spec.ts')) {
      // Corriger les mocks d'utilisateurs dans les tests
      content = content.replace(
        /role:\s*UserRole\.USER,/g,
        'role: UnifiedRole.USER,'
      );
      
      // Ajouter les méthodes manquantes aux mocks User
      const userMockPattern = /const\s+(\w*[Uu]ser\w*)\s*[=:]\s*{([^}]+)}\s*as\s+User;/g;
      content = content.replace(userMockPattern, (match, varName, properties) => {
        if (!properties.includes('isAdmin') && !properties.includes('isStaff')) {
          const mockMethods = `
    isAdmin: () => false,
    isStaff: () => false,
    isPatient: () => true,
    getLegacyRole: () => 'user',`;
          return match.replace('} as User;', `${mockMethods}
  } as User;`);
        }
        return match;
      });
      
      modified = true;
    }

    // Corrections spécifiques pour consultation.controller.ts
    if (filePath.includes('consultation.controller.ts')) {
      // Ajouter l'import des décorateurs unifiés si manquant
      if (!content.includes('MedicalAccess')) {
        const importLine = `import { MedicalAccess, StaffAccess } from '../common/permissions/decorators/roles.decorator.unified';\n`;
        content = content.replace(
          /(import.*staff\.entity.*;\n)/,
          `$1${importLine}`
        );
        modified = true;
      }
      
      // Remplacer les utilisations spécifiques
      content = content.replace(
        /@RolesInternes\(StaffRole\.MEDECIN\)/g,
        '@MedicalAccess() // Équivalent à MEDECIN uniquement'
      );
      
      content = content.replace(
        /@RolesInternes\(StaffRole\.MEDECIN,\s*StaffRole\.INFIRMIER,\s*StaffRole\.ADMIN_LOCAL\)/g,
        '@MedicalAccess() // Personnel médical + admin'
      );
      
      modified = true;
    }

    if (modified) {
      fs.writeFileSync(filePath, content);
      console.log(`✅ Corrigé: ${filePath}`);
    } else {
      console.log(`ℹ️  Aucune modification: ${filePath}`);
    }

  } catch (error) {
    console.error(`❌ Erreur lors du traitement de ${filePath}:`, error.message);
  }
}

// Traitement principal
console.log('🔧 Correction automatique des imports et usages de rôles...\n');

filesToProcess.forEach(processFile);

console.log('\n✨ Correction terminée !');
console.log('\nℹ️  Vérifiez les fichiers modifiés et testez la compilation.');
console.log('ℹ️  Certaines corrections manuelles peuvent encore être nécessaires.'); 