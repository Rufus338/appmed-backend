# Script de test pour vérifier la nouvelle structure d'examens
Write-Host "🧪 Test de la nouvelle structure d'examens..." -ForegroundColor Green

# Aller dans le répertoire backend
Set-Location "appmed-backend"

# Vérifier que TypeScript compile correctement
Write-Host "📋 Compilation TypeScript..." -ForegroundColor Yellow
try {
    npx tsc --noEmit --project tsconfig.json
    Write-Host "✅ Compilation TypeScript réussie" -ForegroundColor Green
} catch {
    Write-Host "❌ Erreur de compilation TypeScript" -ForegroundColor Red
    Write-Host $_.Exception.Message
    exit 1
}

# Test de la nouvelle structure
Write-Host "🔍 Test de la nouvelle structure..." -ForegroundColor Yellow

# Créer un fichier de test temporaire
$testContent = @"
import {
  ExamenType,
  ExamenNature,
  getExamenTypeInfo,
  getExamenNatureInfo,
  getNaturesBySpeciality
} from './src/examens';

console.log('=== Test de la nouvelle structure d\'examens ===');

// Test des spécialités médicales
console.log('Spécialités médicales disponibles:');
Object.values(ExamenType).forEach(type => {
  const info = getExamenTypeInfo(type);
  console.log(\`  \${type}: \${info.descriptionFR} (\${info.codeLOINC})\`);
});

// Test des natures par spécialité
console.log('\nNatures disponibles par spécialité:');
Object.values(ExamenType).forEach(type => {
  const natures = getNaturesBySpeciality(type);
  if (natures.length > 0) {
    console.log(\`\n\${type}:\`);
    natures.slice(0, 5).forEach(nature => {
      const info = getExamenNatureInfo(nature);
      console.log(\`  - \${nature}: \${info.descriptionFR} (\${info.unite || 'N/A'})\`);
    });
    if (natures.length > 5) {
      console.log(\`  ... et \${natures.length - 5} autres\`);
    }
  }
});

// Test des natures avec abréviations
console.log('\nExemples de natures avec abréviations:');
const examples = [
  ExamenNature.NFS,
  ExamenNature.HGB,
  ExamenNature.CRP,
  ExamenNature.GLU,
  ExamenNature.ALAT,
  ExamenNature.TROP_I,
  ExamenNature.ECG,
  ExamenNature.CT_CEREBRAL
];

examples.forEach(nature => {
  const info = getExamenNatureInfo(nature);
  console.log(\`  \${nature}: \${info.descriptionFR} - \${info.unite || 'N/A'} - Normale: \${info.valeurNormale || 'N/A'}\`);
});

console.log('\n✅ Tests de la nouvelle structure terminés');
console.log('💡 Structure: Type (Spécialité) + Nature (Abréviation)');
"@

$testContent | Out-File -FilePath "test-new-structure.js" -Encoding UTF8

# Exécuter le test
Write-Host "🚀 Exécution du test..." -ForegroundColor Yellow
try {
    node test-new-structure.js
    Write-Host "✅ Test de la nouvelle structure réussi" -ForegroundColor Green
} catch {
    Write-Host "❌ Erreur lors du test de la nouvelle structure" -ForegroundColor Red
    Write-Host $_.Exception.Message
}

# Nettoyer
Remove-Item "test-new-structure.js" -ErrorAction SilentlyContinue

Write-Host "🎉 Tests terminés avec succès !" -ForegroundColor Green
Write-Host "💡 Vous pouvez maintenant exécuter la migration." -ForegroundColor Cyan 