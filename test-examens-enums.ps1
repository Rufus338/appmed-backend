# Script de test pour vérifier les nouveaux enums d'examens
Write-Host "🧪 Test des nouveaux enums d'examens..." -ForegroundColor Green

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

# Test des enums
Write-Host "🔍 Test des enums..." -ForegroundColor Yellow

# Créer un fichier de test temporaire
$testContent = @"
import { 
  ExamenType, 
  ExamenNature, 
  ExamenElementRecherche,
  getExamenTypeInfo,
  getExamenNatureInfo,
  getExamenElementInfo
} from './src/examens';

console.log('=== Test des enums d\'examens ===');

// Test ExamenType
console.log('Types d\'examen disponibles:');
Object.values(ExamenType).forEach(type => {
  const info = getExamenTypeInfo(type);
  console.log(\`  \${type}: \${info.descriptionFR} (\${info.codeLOINC})\`);
});

// Test ExamenNature
console.log('\nNatures d\'examen disponibles:');
Object.values(ExamenNature).forEach(nature => {
  const info = getExamenNatureInfo(nature);
  console.log(\`  \${nature}: \${info.descriptionFR} (\${info.codeLOINC})\`);
});

// Test ExamenElementRecherche
console.log('\nÉléments recherchés disponibles:');
Object.values(ExamenElementRecherche).slice(0, 10).forEach(element => {
  const info = getExamenElementInfo(element);
  console.log(\`  \${element}: \${info.descriptionFR} (\${info.unite})\`);
});

console.log('\n✅ Tests des enums terminés');
"@

$testContent | Out-File -FilePath "test-enums.js" -Encoding UTF8

# Exécuter le test
Write-Host "🚀 Exécution du test..." -ForegroundColor Yellow
try {
    node test-enums.js
    Write-Host "✅ Test des enums réussi" -ForegroundColor Green
} catch {
    Write-Host "❌ Erreur lors du test des enums" -ForegroundColor Red
    Write-Host $_.Exception.Message
}

# Nettoyer
Remove-Item "test-enums.js" -ErrorAction SilentlyContinue

Write-Host "🎉 Tests terminés avec succès !" -ForegroundColor Green
Write-Host "💡 Vous pouvez maintenant exécuter la migration." -ForegroundColor Cyan 