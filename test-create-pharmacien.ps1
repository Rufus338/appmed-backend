# Script de test pour créer un pharmacien
# Utilisez ce script après avoir démarré le serveur avec: npm run start:dev

$token = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOjEyLCJ1c2VySWQiOjEsInJvbGUiOiJBRE1JTl9MT0NBTCIsInR5cGUiOiJzdGFmZiIsImVtYWlsIjoidHJ5cGhlbWFzYW5rQGdtYWlsLmNvbSIsImlhdCI6MTc2MzYyODQwNSwiZXhwIjoxNzYzNjMyMDA1LCJqdGkiOiI0OTEyOTlmZS1lODFlLTRmMjEtOGU5Ni00NTkyNzA5MjdkN2QifQ.MUDD40rZ4lomYH47sIo5pae_wzOyj6DRu91U3Wz7bN8"

$headers = @{
    "Content-Type" = "application/json"
    "Authorization" = "Bearer $token"
}

$body = @{
    nom = "Pharmacien Test"
    prenom = "Jean"
    email = "pharmacien.test@example.com"
    password = "Pharmacien123!"
    telephone = "+243900000001"
    positionTitle = "Pharmacien Principal"
    matricule = "PHARM-001"
    role = "PHARMACIEN"
    numeroOrdre = "ORD-PHARM-12345"
} | ConvertTo-Json

Write-Host "Création d'un pharmacien avec le token admin local..." -ForegroundColor Cyan
Write-Host "Endpoint: http://localhost:3000/api/staff/register" -ForegroundColor Yellow
Write-Host ""

try {
    $response = Invoke-RestMethod -Uri "http://localhost:3000/api/staff/register" -Method Post -Headers $headers -Body $body
    
    Write-Host "✅ SUCCÈS - Pharmacien créé !" -ForegroundColor Green
    Write-Host ""
    Write-Host "Réponse:" -ForegroundColor Cyan
    $response | ConvertTo-Json -Depth 10 | Write-Host
} catch {
    Write-Host "❌ ERREUR" -ForegroundColor Red
    Write-Host ""
    Write-Host "Status Code: $($_.Exception.Response.StatusCode.value__)" -ForegroundColor Red
    Write-Host "Message: $($_.Exception.Message)" -ForegroundColor Red
    
    if ($_.ErrorDetails.Message) {
        Write-Host ""
        Write-Host "Détails:" -ForegroundColor Yellow
        $_.ErrorDetails.Message | Write-Host
    }
}

