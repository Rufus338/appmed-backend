<#
Script PowerShell pour exécuter git-filter-repo sur un clone miroir.
Usage (exemple):
  .\purge-with-git-filter-repo.ps1 -RepoPath "C:\path\to\repo" -MirrorPath "C:\temp\repo-mirror.git" -ReplacementsFile "C:\tmp\replace.txt" -RemovePathsFile "C:\tmp\remove-paths.txt" [-Push]

Le script effectue la réécriture localement et n'exécute pas le push final par défaut.
#>

param(
    [string]$RepoPath = (Get-Location).Path,
    [string]$MirrorPath = "$env:TEMP\repo-mirror.git",
    [Parameter(Mandatory=$false)][string]$ReplacementsFile,
    [Parameter(Mandatory=$false)][string]$RemovePathsFile,
    [switch]$Push
)

function Abort([string]$msg){ Write-Error $msg; exit 1 }

# Vérifications basiques
if (-not (Get-Command "git" -ErrorAction SilentlyContinue)) { Abort "git n'est pas disponible dans le PATH." }
if (-not (Get-Command "git-filter-repo" -ErrorAction SilentlyContinue)) {
    Write-Warning "git-filter-repo ne semble pas installé. Voir https://github.com/newren/git-filter-repo pour l'installation."
}

Write-Host "Création d'un clone miroir dans : $MirrorPath"
if (Test-Path $MirrorPath) { Write-Host "Le miroir existe déjà, suppression de l'ancien dossier..."; Remove-Item -Recurse -Force $MirrorPath }
$cloneCmd = "git clone --mirror `"$RepoPath`" `"$MirrorPath`""
Write-Host $cloneCmd
$rc = cmd /c $cloneCmd
if ($LASTEXITCODE -ne 0) { Abort "Échec du clone miroir (code $LASTEXITCODE)." }

# Construction de la commande filter-repo
Push-Location $MirrorPath
$frCmd = "git filter-repo"
if ($ReplacementsFile) {
    if (-not (Test-Path $ReplacementsFile)) { Abort "Fichier de remplacements introuvable : $ReplacementsFile" }
    $frCmd += " --replace-text `"$ReplacementsFile`""
}
if ($RemovePathsFile) {
    if (-not (Test-Path $RemovePathsFile)) { Abort "Fichier remove-paths introuvable : $RemovePathsFile" }
    $paths = Get-Content $RemovePathsFile | Where-Object { $_ -and -not $_.StartsWith('#') }
    foreach ($p in $paths) { $frCmd += " --path `"$p`"" }
    $frCmd += " --invert-paths"
}

Write-Host "Commande git-filter-repo qui sera exécutée :"
Write-Host $frCmd
if ($ReplacementsFile -or $RemovePathsFile) {
    cmd /c $frCmd
    if ($LASTEXITCODE -ne 0) { Abort "git-filter-repo a échoué (code $LASTEXITCODE)." }
    cmd /c "git reflog expire --expire=now --all"
    cmd /c "git gc --prune=now --aggressive"
    Write-Host "Réécriture terminée (miroir). Inspectez $MirrorPath avant de pousser."
    if ($Push) {
        Write-Host "Push forcé demandé -- exécution du push maintenant (ATTENTION)"
        cmd /c "git push --force"
        if ($LASTEXITCODE -ne 0) { Abort "git push --force a échoué (code $LASTEXITCODE)." }
        cmd /c "git push --force --tags"
        if ($LASTEXITCODE -ne 0) { Abort "git push --force --tags a échoué (code $LASTEXITCODE)." }
        Write-Host "Push terminé. Informez l'équipe et demandez de recloner." 
    } else {
        Write-Host "Le push n'a pas été effectué. Relancer avec -Push pour pousser les modifications réécrites vers l'origine." 
    }
} else {
    Write-Host "Aucune action demandée (pas de fichier de remplacements ni de liste de chemins). Rien fait." 
}
Pop-Location

Write-Host "Script terminé."