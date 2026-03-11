# Script de test pour le transfert de patient
$ErrorActionPreference = "Continue"
$baseUrl = "http://localhost:3000/api"
$email = "tryphemasank@gmail.com"
$password = "Tryphene2024."

# PublicId de la structure cible
$targetPublicId = "07f4163c-fc20-4c69-821d-624f8da9ae20"

$headers = @{
    "Content-Type" = "application/json"
    "X-Device-Fingerprint" = "test-fingerprint-123"
    "X-Session-ID" = "test-session-456"
}

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "TEST TRANSFERT PATIENT" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

# ETAPE 1: CONNEXION
Write-Host "ETAPE 1: Connexion" -ForegroundColor Yellow
try {
    $loginBody = @{ email = $email; password = $password } | ConvertTo-Json
    $loginResponse = Invoke-RestMethod -Uri "$baseUrl/auth/unified-login" -Method Post -Headers $headers -Body $loginBody
    $tempToken = $loginResponse.data.tempToken
    $membershipId = $loginResponse.data.availableStructures[0].membershipId
    Write-Host "OK - Structure: $($loginResponse.data.availableStructures[0].structureName)" -ForegroundColor Green
    Write-Host ""
}
catch {
    Write-Host "Erreur connexion: $($_.Exception.Message)" -ForegroundColor Red
    exit 1
}

# ETAPE 2: SELECTION STRUCTURE
Write-Host "ETAPE 2: Selection structure" -ForegroundColor Yellow
try {
    $selectBody = @{ tempToken = $tempToken; membershipId = $membershipId } | ConvertTo-Json
    $selectResponse = Invoke-RestMethod -Uri "$baseUrl/auth/select-structure" -Method Post -Headers $headers -Body $selectBody
    $accessToken = $selectResponse.data.accessToken
    $authHeaders = $headers.Clone()
    $authHeaders["Authorization"] = "Bearer $accessToken"
    Write-Host "OK - Token recu" -ForegroundColor Green
    Write-Host ""
}
catch {
    Write-Host "Erreur selection: $($_.Exception.Message)" -ForegroundColor Red
    exit 1
}

# ETAPE 3: Trouver le userId depuis le publicId
Write-Host "ETAPE 3: Recherche userId depuis publicId" -ForegroundColor Yellow
Write-Host "PublicId cible: $targetPublicId" -ForegroundColor Cyan
Write-Host "Note: Le transfert necessite un userId (number), pas un publicId (UUID)" -ForegroundColor Yellow
Write-Host "Il faut interroger la base de donnees ou utiliser un endpoint pour convertir" -ForegroundColor Yellow
Write-Host ""

# ETAPE 4: Creer un patient de test
Write-Host "ETAPE 4: Creation patient de test" -ForegroundColor Yellow
$newPatient = @{
    firstName = "Transfer"
    lastName = "Test"
    dateOfBirth = "1990-01-01"
    gender = "male"
    phone = "+243900000000"
    address = "Test transfert"
} | ConvertTo-Json

try {
    $response = Invoke-WebRequest -Uri "$baseUrl/patients" -Method Post -Headers $authHeaders -Body ([System.Text.Encoding]::UTF8.GetBytes($newPatient)) -UseBasicParsing
    $content = $response.Content | ConvertFrom-Json
    $patientId = $content.data.data.id
    Write-Host "Status: $($response.StatusCode)" -ForegroundColor Green
    Write-Host "Patient ID: $patientId" -ForegroundColor Cyan
    Write-Host ""
}
catch {
    Write-Host "Erreur creation: $($_.Exception.Message)" -ForegroundColor Red
    exit 1
}

# ETAPE 5: Transfert patient avec publicId
Write-Host "ETAPE 5: Transfert patient" -ForegroundColor Yellow
Write-Host "PublicId cible: $targetPublicId" -ForegroundColor Cyan
Write-Host "Le DTO accepte maintenant targetPublicId (UUID)" -ForegroundColor Green
Write-Host ""

$transferBody = @{
    targetPublicId = $targetPublicId
    message = "Transfert de test vers structure cible (publicId: $targetPublicId)"
} | ConvertTo-Json

try {
    $transferResponse = Invoke-WebRequest -Uri "$baseUrl/patients/$patientId/transfer" -Method Post -Headers $authHeaders -Body ([System.Text.Encoding]::UTF8.GetBytes($transferBody)) -UseBasicParsing
    $transferContent = $transferResponse.Content | ConvertFrom-Json
    Write-Host "Status: $($transferResponse.StatusCode)" -ForegroundColor Green
    Write-Host "Transfert reussi!" -ForegroundColor Green
    Write-Host "Reponse:" -ForegroundColor Cyan
    $transferContent | ConvertTo-Json -Depth 10
}
catch {
    Write-Host "Erreur transfert: $($_.Exception.Message)" -ForegroundColor Red
    if ($_.Exception.Response) {
        $statusCode = $_.Exception.Response.StatusCode.value__
        Write-Host "Status Code: $statusCode" -ForegroundColor Red
        try {
            $stream = $_.Exception.Response.GetResponseStream()
            $reader = New-Object System.IO.StreamReader($stream)
            $responseBody = $reader.ReadToEnd()
            Write-Host "Reponse: $responseBody" -ForegroundColor Red
        }
        catch {
            Write-Host "Impossible de lire la reponse" -ForegroundColor Yellow
        }
    }
}

Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "TEST TERMINE" -ForegroundColor Green
Write-Host "========================================" -ForegroundColor Cyan
