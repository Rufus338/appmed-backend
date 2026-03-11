# Script pour corriger les imports de consultation.entity vers la nouvelle architecture DDD
# Exécuter depuis la racine du projet appmed-backend

Write-Host "🔧 Correction des imports consultation.entity vers la nouvelle architecture DDD..." -ForegroundColor Yellow

# Liste des fichiers à corriger
$files = @(
    "test/integration/simple-auth.integration.spec.ts",
    "src/queue/queue.module.ts",
    "src/queue/processors/transfer.processor.ts",
    "src/queue/processors/export.processor.ts",
    "src/patient/patient.service.spec.ts",
    "src/patient/patient.module.ts",
    "src/patient/patient.entity.ts",
    "src/ordonnance/ordonnance.module.ts",
    "src/ordonnance/ordonnance.entity.ts",
    "src/ia/ia.service.ts",
    "src/hospitalization/hospitalization.service.ts",
    "src/hospitalization/hospitalization.service.spec.ts",
    "src/hospitalization/hospitalization.entity.ts",
    "src/hospitalization/hospitalization.module.ts",
    "src/ia/ia.service.spec.ts",
    "src/ia/ia.module.ts",
    "src/examens/examens.service.ts",
    "src/examens/examens.module.ts",
    "src/examens/examens.entity.ts",
    "src/examens/examen.service.spec.ts",
    "src/department/department.service.ts",
    "src/department/department.module.ts",
    "src/dashboard/dashboard.service.ts",
    "src/dashboard/stats.service.ts",
    "src/dashboard/stats.service.spec.ts",
    "src/dashboard/dashboard.module.ts",
    "src/consultation/infrastructure/mappers/__tests__/consultation.mapper.spec.ts",
    "src/consultation/infrastructure/repositories/__tests__/consultation-typeorm.repository.spec.ts",
    "src/consultation/infrastructure/repositories/consultation-typeorm.repository.ts",
    "src/consultation/infrastructure/mappers/consultation.mapper.ts",
    "src/config/typeorm.config.ts",
    "src/common/policies/consultation.policy.ts",
    "src/acte-chirurgical/acte-chirurgical.module.ts",
    "src/acte-chirurgical/acte-chirurgical.service.ts",
    "src/acte-chirurgical/acte-chirurgical.service.spec.ts",
    "src/acte-chirurgical/acte-chirurgical.entity.ts"
)

$successCount = 0
$errorCount = 0

foreach ($file in $files) {
    if (Test-Path $file) {
        try {
            $content = Get-Content $file -Raw -Encoding UTF8
            
            # Remplacer les différents patterns d'imports
            $content = $content -replace "from ['`"]\.\./consultation/consultation\.entity['`"]", "from '../consultation/domain/entities/consultation.entity'"
            $content = $content -replace "from ['`"]\.\./\.\./consultation/consultation\.entity['`"]", "from '../../consultation/domain/entities/consultation.entity'"
            $content = $content -replace "from ['`"]\.\./\.\./\.\./consultation/consultation\.entity['`"]", "from '../../../consultation/domain/entities/consultation.entity'"
            $content = $content -replace "from ['`"]\.\./\.\./\.\./\.\./consultation/consultation\.entity['`"]", "from '../../../../consultation/domain/entities/consultation.entity'"
            $content = $content -replace "from ['`"]\.\./\.\./\.\./\.\./\.\./src/consultation/consultation\.entity['`"]", "from '../../../../src/consultation/domain/entities/consultation.entity'"
            $content = $content -replace "from ['`"]\.\./\.\./\.\./\.\./\.\./\.\./src/consultation/consultation\.entity['`"]", "from '../../../../../src/consultation/domain/entities/consultation.entity'"
            
            # Sauvegarder le fichier modifié
            Set-Content $file $content -Encoding UTF8
            Write-Host "✅ Corrigé: $file" -ForegroundColor Green
            $successCount++
        }
        catch {
            Write-Host "❌ Erreur lors de la correction de $file : $($_.Exception.Message)" -ForegroundColor Red
            $errorCount++
        }
    }
    else {
        Write-Host "⚠️ Fichier non trouvé: $file" -ForegroundColor Yellow
    }
}

Write-Host "`n📊 Résumé:" -ForegroundColor Cyan
Write-Host "   ✅ Fichiers corrigés: $successCount" -ForegroundColor Green
Write-Host "   ❌ Erreurs: $errorCount" -ForegroundColor Red
Write-Host "   ⚠️ Fichiers non trouvés: $($files.Count - $successCount - $errorCount)" -ForegroundColor Yellow

Write-Host "`n🎉 Correction des imports terminée!" -ForegroundColor Green 