# Script pour corriger les tests du module consultation
# Ce script corrige les problèmes de signature et de types dans les tests

Write-Host "🔧 Correction des tests du module consultation..." -ForegroundColor Yellow

# 1. Créer un mock Department pour les tests
$mockDepartment = @"
const mockDepartment: Department = {
  id: 1,
  name: 'Médecine Générale',
  code: 'MG',
  type: 'MEDICAL',
  description: 'Département de médecine générale'
};
"@

# 2. Corriger les appels à Consultation.create
$consultationCreateFix = @"
// Remplacer les appels Consultation.create avec 3 paramètres par 4 paramètres
// Avant: Consultation.create(mockPatient, mockMedecin, mockUser)
// Après: Consultation.create(mockPatient, mockMedecin, mockUser, mockDepartment)
"@

# 3. Corriger les types dans ConsultationFilters
$consultationFiltersFix = @"
// Remplacer les constructeurs ConsultationFilters avec des nombres par des chaînes
// Avant: new ConsultationFilters(1, 10)
// Après: new ConsultationFilters('search', 'dateDebut', 'dateFin', 1, 1, 'niveauUrgence', 'diagnostic', 1, 10)
"@

# 4. Corriger les exceptions
$exceptionsFix = @"
// Corriger les constructeurs d'exceptions
// Avant: new ConsultationNotFoundException('message')
// Après: new ConsultationNotFoundException(1)

// Avant: new ConsultationAccessDeniedException('message')
// Après: new ConsultationAccessDeniedException(1, 1)
"@

# 5. Corriger les métriques
$metriquesFix = @"
// Créer des mocks corrects pour MetriquesQualiteVO
const mockMetriques = MetriquesQualiteVO.create({
  completudeDonnees: 85,
  coherenceClinicque: 80,
  conformiteGuidelines: 90,
  efficaciteTemporelle: 75
});
"@

Write-Host "📋 Plan de correction:" -ForegroundColor Cyan
Write-Host "1. Ajouter mockDepartment dans tous les fichiers de test" -ForegroundColor White
Write-Host "2. Corriger les appels Consultation.create" -ForegroundColor White
Write-Host "3. Corriger les constructeurs ConsultationFilters" -ForegroundColor White
Write-Host "4. Corriger les constructeurs d'exceptions" -ForegroundColor White
Write-Host "5. Corriger les mocks de métriques" -ForegroundColor White

Write-Host "`n🚀 Début de la correction..." -ForegroundColor Green

# Liste des fichiers à corriger
$testFiles = @(
    "src/consultation/application/use-cases/__tests__/create-consultation.use-case.spec.ts",
    "src/consultation/application/use-cases/__tests__/validate-consultation.use-case.spec.ts",
    "src/consultation/application/use-cases/__tests__/get-consultations.use-case.spec.ts",
    "src/consultation/domain/services/__tests__/consultation-validator.service.spec.ts",
    "src/consultation/domain/entities/__tests__/consultation.entity.spec.ts",
    "src/consultation/presentation/filters/__tests__/consultation-exception.filter.spec.ts",
    "src/consultation/__tests__/consultation.integration.spec.ts"
)

foreach ($file in $testFiles) {
    if (Test-Path $file) {
        Write-Host "📝 Correction de $file" -ForegroundColor Blue
        
        # Lire le contenu du fichier
        $content = Get-Content $file -Raw
        
        # 1. Ajouter mockDepartment si pas présent
        if ($content -notmatch "mockDepartment") {
            $content = $content -replace "const mockUser: User = \{", "const mockDepartment: Department = {
  id: 1,
  name: 'Médecine Générale',
  code: 'MG',
  type: 'MEDICAL',
  description: 'Département de médecine générale'
};

const mockUser: User = {"
        }
        
        # 2. Corriger Consultation.create avec 3 paramètres
        $content = $content -replace "Consultation\.create\(([^,]+),([^,]+),([^,)]+)\)", "Consultation.create(`$1,`$2,`$3, mockDepartment)"
        
        # 3. Corriger Consultation.create avec 4 paramètres (où le 4ème est une string)
        $content = $content -replace "Consultation\.create\(([^,]+),([^,]+),([^,]+),([^,)]+)\)", "Consultation.create(`$1,`$2,`$3, mockDepartment, `$4)"
        
        # 4. Corriger ConsultationFilters avec des nombres
        $content = $content -replace "new ConsultationFilters\((\d+), (\d+)\)", "new ConsultationFilters(undefined, undefined, undefined, undefined, undefined, undefined, undefined, `$1, `$2)"
        
        # 5. Corriger les exceptions
        $content = $content -replace "new ConsultationNotFoundException\('([^']+)'\)", "new ConsultationNotFoundException(1)"
        $content = $content -replace "new ConsultationAccessDeniedException\('([^']+)'\)", "new ConsultationAccessDeniedException(1, 1)"
        $content = $content -replace "new ConsultationAlreadyValidatedException\('([^']+)'\)", "new ConsultationAlreadyValidatedException(1)"
        
        # 6. Corriger les mocks de métriques
        $content = $content -replace "const mockMetriques = \{ toJSON: \(\) => \(\{ scoreGlobal: \d+ \}\) \};", "const mockMetriques = MetriquesQualiteVO.create({
  completudeDonnees: 85,
  coherenceClinicque: 80,
  conformiteGuidelines: 90,
  efficaciteTemporelle: 75
});"
        
        # 7. Corriger les propriétés manquantes
        $content = $content -replace "\.scoresCliniques", ".examenCliniqueStructure"
        $content = $content -replace "\.calculateCompleteness", ".calculateCompletude"
        $content = $content -replace "\.calculateConformity", ".calculateConformite"
        
        # 8. Corriger les propriétés de repository
        $content = $content -replace "consultationRepository", "consultationRepo"
        $content = $content -replace "patientRepository", "patientRepo"
        $content = $content -replace "staffRepository", "staffRepo"
        
        # Écrire le contenu corrigé
        Set-Content $file $content -Encoding UTF8
        Write-Host "✅ $file corrigé" -ForegroundColor Green
    } else {
        Write-Host "⚠️ Fichier $file non trouvé" -ForegroundColor Yellow
    }
}

Write-Host "`n🎉 Correction terminée!" -ForegroundColor Green
Write-Host "Vous pouvez maintenant relancer les tests avec: npm test -- --testPathPattern=consultation" -ForegroundColor Cyan 