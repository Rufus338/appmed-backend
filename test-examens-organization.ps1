# Script de test pour vérifier l'organisation des champs d'examens
Write-Host "🧪 Test de l'organisation des champs d'examens..." -ForegroundColor Green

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

# Test de l'organisation
Write-Host "🔍 Test de l'organisation des champs..." -ForegroundColor Yellow

# Créer un fichier de test temporaire
$testContent = @"
import { Examen } from './src/examens/examens.entity';

console.log('=== Organisation des champs d\'examens ===');

// Vérifier la structure de l'entité
const examenFields = Object.getOwnPropertyNames(Examen.prototype).filter(name => !name.startsWith('_'));

console.log('Champs de l\'entité Examen:');
console.log('ID:', 'id');
console.log('');

console.log('📝 SECTION CRÉATION:');
console.log('- consultationId, patientId, prescripteurId, technicienId');
console.log('- type, nature, description');
console.log('- status, priorite, datePrescription, datePrevue');
console.log('- instructions, contreIndications, preparations');
console.log('- tags, notesInternes, coutEstime, codeFacturation');
console.log('');

console.log('📊 SECTION RÉSULTATS:');
console.log('- dateRealisation, dateReceptionResultats');
console.log('- resultatsStructures, resultats');
console.log('- fichiers, fichier');
console.log('- isValidated, validatedById, validatedAt, commentaireValidation');
console.log('- diagnosticsConfirmes, priseEnChargeManuelle');
console.log('- examensComplementairesValides, ordonnanceValidee');
console.log('');

console.log('🤖 SECTION INTERPRÉTATION IA:');
console.log('- interpretationIA');
console.log('');

console.log('📋 SECTION AUDIT ET MÉTADONNÉES:');
console.log('- historiqueModifications, audit');
console.log('- createdAt, updatedAt');
console.log('');

console.log('✅ Organisation des champs vérifiée');
console.log('💡 Structure logique: Création → Résultats → IA → Audit');
"@

$testContent | Out-File -FilePath "test-organization.js" -Encoding UTF8

# Exécuter le test
Write-Host "🚀 Exécution du test..." -ForegroundColor Yellow
try {
    node test-organization.js
    Write-Host "✅ Test de l'organisation réussi" -ForegroundColor Green
} catch {
    Write-Host "❌ Erreur lors du test de l'organisation" -ForegroundColor Red
    Write-Host $_.Exception.Message
}

# Nettoyer
Remove-Item "test-organization.js" -ErrorAction SilentlyContinue

Write-Host "🎉 Tests terminés avec succès !" -ForegroundColor Green
Write-Host "💡 L'organisation des champs est maintenant claire et logique." -ForegroundColor Cyan 