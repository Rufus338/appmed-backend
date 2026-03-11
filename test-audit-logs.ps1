# Script de test pour vérifier les logs d'audit
$token = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOjEyLCJ1c2VySWQiOjEsInJvbGUiOiJBRE1JTl9MT0NBTCIsInR5cGUiOiJzdGFmZiIsImVtYWlsIjoidHJ5cGhlbWFzYW5rQGdtYWlsLmNvbSIsImlhdCI6MTc2MzY1ODkwMiwiZXhwIjoxNzYzNjYyNTAyLCJqdGkiOiJjNzE3NmFiYi01NzJlLTRjMGItOTUwZC0yNjUxY2U2YjFhZjUifQ.vzUVDQVQnCgg-J8Ry7sxGLDjFhvDHn9iQqBQ57gcfjk"

$headers = @{
    "Authorization" = "Bearer $token"
    "Content-Type" = "application/json"
}

Write-Host "=========================================" -ForegroundColor Cyan
Write-Host "TEST AUDIT LOGS ENDPOINT" -ForegroundColor Cyan
Write-Host "=========================================" -ForegroundColor Cyan
Write-Host ""

# Test 1: Récupérer les logs sans filtres
Write-Host "Test 1: GET /api/audit/logs (sans filtres)" -ForegroundColor Yellow
try {
    $response = Invoke-RestMethod -Uri "http://localhost:3000/api/audit/logs?page=1&limit=10" -Method Get -Headers $headers
    Write-Host "✅ Succès!" -ForegroundColor Green
    Write-Host "Réponse:" -ForegroundColor Cyan
    $response | ConvertTo-Json -Depth 10
    Write-Host ""
    Write-Host "Nombre d'items: $($response.data.items.Count)" -ForegroundColor Cyan
    Write-Host "Total: $($response.data.total)" -ForegroundColor Cyan
} catch {
    Write-Host "❌ Erreur: $($_.Exception.Message)" -ForegroundColor Red
    if ($_.Exception.Response) {
        $reader = New-Object System.IO.StreamReader($_.Exception.Response.GetResponseStream())
        $responseBody = $reader.ReadToEnd()
        Write-Host "Réponse d'erreur: $responseBody" -ForegroundColor Red
    }
}

Write-Host ""
Write-Host "=========================================" -ForegroundColor Cyan
Write-Host "FIN DU TEST" -ForegroundColor Cyan
Write-Host "=========================================" -ForegroundColor Cyan

