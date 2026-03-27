Rotation des secrets (.env)

But: documenter une procédure sûre pour remplacer les secrets en production sans exposer des valeurs sensibles dans le repo.

Objectif
- Remplacer les secrets (JWT_SECRET, JWT_REFRESH_SECRET, SESSION_SECRET, DB passwords, API keys, etc.) de manière contrôlée et réversible.

Pré-requis
- Accès administrateur aux environnements (staging, production) et au gestionnaire de secrets (Vault / AWS Secrets Manager / Azure KeyVault / GitHub Actions secrets).
- Plan de rollback et backups chiffrés.
- Fenêtre de maintenance si besoin (ou stratégie zero-downtime).

Checklist avant rotation
1. Lister toutes les variables sensibles dans .env (ex: JWT_SECRET, JWT_REFRESH_SECRET, SESSION_SECRET, DATABASE_URL, SMTP_PASSWORD, etc.).
2. Vérifier où elles sont utilisées (services, CI/CD, Kubernetes secrets, Docker compose, process manager, host OS env).
3. Préparer nouveaux secrets (au moins 32 bytes de haute entropie pour JWT secrets).
4. Sauvegarder les .env actuels dans un emplacement chiffré et hors repo.
5. Avoir une sauvegarde de la DB et des snapshots si la rotation impacte la connexion à la DB.

Génération de secrets (exemples)
- OpenSSL (Linux/macOS):
  openssl rand -hex 48

- Node.js (portable):
  node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"

- PowerShell (Windows):
  [Convert]::ToBase64String((New-Object System.Security.Cryptography.RNGCryptoServiceProvider).GetBytes(48))

Procédure de rotation (suggestion safe-flow)
1. Générer les nouvelles valeurs et stocker temporairement dans un vault ou fichier chiffré.
2. Déployer les nouvelles valeurs sur un environnement de staging et démarrer l'app pour vérifier que tout fonctionne.
3. Planifier la fenêtre de production (ou utiliser déploiement blue/green).
4. En production, faire un backup timestampé des fichiers .env (ne pas committer):
   cp .env .env.bak.$(date +%Y%m%d%H%M%S)
   # Windows PowerShell equivalent (example below)
5. Mettre à jour les variables dans le gestionnaire de secrets (recommandé) et/ou directement dans les fichiers .env sur les hosts.
6. Redémarrer les services de manière contrôlée (pm2, systemd, docker-compose, kubectl rollout restart) selon la stratégie choisie.
7. Valider: santé des endpoints, login utilisateurs, refresh token flows, jobs CRON, connexions DB.
8. Si OK, supprimer les anciens secrets des stores temporaires et révoquer les tokens/sessions si nécessaire (voir note sur refresh tokens).
9. Documenter l'opération, noter les nouvelles valeurs dans le vault et mettre à jour le runbook.

Notes importantes et actions spécifiques
- JWT / Refresh tokens: après rotation du `JWT_REFRESH_SECRET` et `JWT_SECRET`, les anciens refresh tokens / access tokens deviennent invalides. Décider si on force logout de tous les utilisateurs (nécessaire pour sécurité) ou si on effectue une rotation progressive (ex: double-signing window).
- Recommandation: pour sécurité maximale, forcer l'invalidation des refresh tokens après rotation (révoquer en base ou incrémenter token version dans DB).
- Ne jamais committer les secrets dans Git. Remplacer dans les fichiers d'environnement par des placeholders si le repo contient des exemples.

Exemple PowerShell helper (Windows) — crée un backup et remplace des clés simples
> WARNING: teste en staging avant production

powershell script (rotate-secrets.ps1):

$files = @(".env", ".env.production", ".env.development")
$backupDir = "backups_env"
if (-not (Test-Path $backupDir)) { New-Item -ItemType Directory -Path $backupDir }
$ts = Get-Date -Format "yyyyMMddHHmmss"
foreach ($f in $files) {
  if (Test-Path $f) {
    Copy-Item $f "$backupDir\$($f.Replace('.', '_')).$ts.bak"
    Write-Host "Backed up $f to $backupDir"
  }
}

function Replace-EnvValue($file, $key, $value) {
  if (-not (Test-Path $file)) { return }
  $content = Get-Content $file -Raw
  if ($content -match "^$key=.+`r?`n" -or $content -match "^$key=.+$") {
    $escapedVal = [Regex]::Escape($value)
    $new = [Regex]::Replace($content, "(?m)^($key)=.*$", "$1=$value")
  } else {
    $new = $content + "`n$key=$value`n"
  }
  Set-Content -Path $file -Value $new
}

# Exemple d'utilisation: génère un secret et remplace JWT_SECRET et JWT_REFRESH_SECRET
# Générer un secret avec PowerShell
function New-Secret($bytes=48) {
  $rng = New-Object System.Security.Cryptography.RNGCryptoServiceProvider
  $b = New-Object byte[] $bytes
  $rng.GetBytes($b)
  return ([Convert]::ToBase64String($b)) -replace '\\r|\\n',''
}

$newJwt = New-Secret 48
$newRefresh = New-Secret 48
foreach ($f in $files) {
  Replace-EnvValue $f "JWT_SECRET" $newJwt
  Replace-EnvValue $f "JWT_REFRESH_SECRET" $newRefresh
}
Write-Host "Secrets replaced in files. Verify before restarting services."

Recommandations de déploiement
- Si tu utilises Kubernetes: mettre à jour les secrets K8s via `kubectl create secret generic ... --from-literal=JWT_SECRET=... --from-literal=JWT_REFRESH_SECRET=... -o yaml --dry-run=client | kubectl apply -f -` puis `kubectl rollout restart deployment/<app>`.
- Si tu utilises Docker Compose: modifier `.env` ou `docker secret` et `docker-compose up -d --force-recreate`.
- CI/CD: mettre à jour les variables dans GitHub Actions / GitLab CI / Azure DevOps via leur UI ou API.

Rollback
- Si problème: restaurer les backup `.env.bak.*` depuis l'emplacement chiffré et redéployer rapidement.
- Avoir des runbooks pour rollback afin de limiter le downtime.

Checklist post-rotation
- Vérifier logs d'erreurs, endpoints auth (login, refresh), jobs, intégrations externes (SMTP, API clients).
- Notifier équipes opérations & sécurité.

Support
- Si tu veux, je peux:
  - Générer un script PowerShell prêt à l'emploi adapté à tes chemins de fichiers.
  - Générer un script bash/openssl pour Linux.
  - Rédiger une procédure d'invalidation forcée des refresh tokens (si souhaité).


