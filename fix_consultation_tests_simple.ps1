Write-Host "🔧 Correction simple des tests consultation..." -ForegroundColor Yellow

# Fonction pour corriger un fichier
function Fix-TestFile {
    param([string]$filePath)
    
    if (-not (Test-Path $filePath)) {
        Write-Host "⚠️ Fichier $filePath non trouvé" -ForegroundColor Yellow
        return
    }
    
    Write-Host "📝 Correction de $filePath" -ForegroundColor Blue
    
    $content = Get-Content $filePath -Raw
    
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
    
    # 4. Corriger Consultation.create avec 5 paramètres (où le 4ème est une string)
    $content = $content -replace "Consultation\.create\(([^,]+),([^,]+),([^,]+),([^,]+),([^,)]+)\)", "Consultation.create(`$1,`$2,`$3, mockDepartment, `$4, `$5)"
    
    # 5. Corriger les exceptions
    $content = $content -replace "new ConsultationNotFoundException\('([^']+)'\)", "new ConsultationNotFoundException(1)"
    $content = $content -replace "new ConsultationAccessDeniedException\('([^']+)'\)", "new ConsultationAccessDeniedException(1, 1)"
    $content = $content -replace "new ConsultationAlreadyValidatedException\('([^']+)'\)", "new ConsultationAlreadyValidatedException(1)"
    
    # 6. Corriger les propriétés manquantes
    $content = $content -replace "\.scoresCliniques", ".examenCliniqueStructure"
    $content = $content -replace "\.calculateCompleteness", ".calculateCompletude"
    $content = $content -replace "\.calculateConformity", ".calculateConformite"
    
    # 7. Corriger les propriétés de repository
    $content = $content -replace "consultationRepository", "consultationRepo"
    $content = $content -replace "patientRepository", "patientRepo"
    $content = $content -replace "staffRepository", "staffRepo"
    
    # 8. Corriger les propriétés glasgow qui n'existent pas
    $content = $content -replace "glasgow: \d+,", ""
    
    # Écrire le contenu corrigé
    Set-Content $filePath $content -Encoding UTF8
    Write-Host "✅ $filePath corrigé" -ForegroundColor Green
}

# Liste des fichiers à corriger
$testFiles = @(
    "src/consultation/application/use-cases/__tests__/create-consultation.use-case.spec.ts",
    "src/consultation/application/use-cases/__tests__/validate-consultation.use-case.spec.ts",
    "src/consultation/application/use-cases/__tests__/get-consultations.use-case.spec.ts",
    "src/consultation/application/use-cases/__tests__/delete-consultation.use-case.spec.ts",
    "src/consultation/application/use-cases/__tests__/export-consultation.use-case.spec.ts",
    "src/consultation/domain/services/__tests__/consultation-validator.service.spec.ts",
    "src/consultation/domain/entities/__tests__/consultation.entity.spec.ts",
    "src/consultation/presentation/filters/__tests__/consultation-exception.filter.spec.ts",
    "src/consultation/presentation/controllers/__tests__/consultation.controller.spec.ts",
    "src/consultation/__tests__/consultation.integration.spec.ts",
    "src/consultation/application/dto/__tests__/create-consultation.command.spec.ts",
    "src/consultation/application/dto/__tests__/validate-consultation.command.spec.ts"
)

foreach ($file in $testFiles) {
    Fix-TestFile $file
}

Write-Host "`n🎉 Correction terminée!" -ForegroundColor Green
Write-Host "Vous pouvez maintenant relancer les tests avec: npm test -- --testPathPattern=consultation" -ForegroundColor Cyan 