# Script pour démarrer le backend avec token de 30 secondes
# Permet de tester facilement le refresh automatique

Write-Host "🧪 DÉMARRAGE BACKEND - TOKEN 30 SECONDES" -ForegroundColor Cyan
Write-Host "=========================================`n" -ForegroundColor Cyan

Write-Host "⚙️  Configuration :" -ForegroundColor Yellow
Write-Host "   JWT_EXPIRATION = 30s (au lieu de 1h)" -ForegroundColor Gray
Write-Host "   JWT_REFRESH_EXPIRES_IN = 5m" -ForegroundColor Gray
Write-Host ""

# Définir les variables d'environnement pour cette session
$env:JWT_EXPIRATION = "30s"
$env:JWT_REFRESH_EXPIRES_IN = "5m"
$env:NODE_ENV = "development"

Write-Host "✅ Variables d'environnement configurées" -ForegroundColor Green
Write-Host ""
Write-Host "🚀 Démarrage du serveur..." -ForegroundColor Yellow
Write-Host "   Le token expirera dans 30 secondes après chaque login" -ForegroundColor Gray
Write-Host "   Le refresh token sera valide pendant 5 minutes" -ForegroundColor Gray
Write-Host ""
Write-Host "💡 Pour tester :" -ForegroundColor Cyan
Write-Host "   1. Connectez-vous au frontend" -ForegroundColor White
Write-Host "   2. Attendez 35-40 secondes" -ForegroundColor White
Write-Host "   3. Cliquez sur une page protégée (Examens, Patients, etc.)" -ForegroundColor White
Write-Host "   4. Vérifiez la console : le refresh doit se faire automatiquement ✅" -ForegroundColor White
Write-Host ""
Write-Host "📊 Logs à surveiller :" -ForegroundColor Cyan
Write-Host "   Frontend : '🔄 Token expiré, tentative de refresh...'" -ForegroundColor White
Write-Host "   Frontend : '✅ Token rafraîchi avec succès'" -ForegroundColor White
Write-Host "   Frontend : '♻️ Nouvelle tentative avec le token rafraîchi...'" -ForegroundColor White
Write-Host ""

# Démarrer le serveur
npm run start:dev



