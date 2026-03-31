<#
Script PowerShell pour exécuter BFG Repo-Cleaner en local sur un clone miroir.
Usage (exemple):
  .\purge-with-bfg.ps1 -RepoPath "C:\Users\Rufus Mutombo\Downloads\Telegram Desktop\Mediqora-backend" -MirrorPath "C:\temp\Mediqora-backend-mirror.git" -ReplacementsFile "C:\tmp\secrets-to-remove.txt" -BFGJar "C:\tools\bfg-1.15.0.jar"

Par défaut le script NE POUSSE PAS les changements. Pour forcer la poussée distante, ajouter le paramètre -Push.
#>

param(
    [string]$RepoPath = (Get-Location).Path,
    [string]$MirrorPath = "$env:TEMP\Mediqora-backend-mirror.git",
    [Parameter(Mandatory=$true)][string]$ReplacementsFile,
    [Parameter(Mandatory=$true)][string]$BFGJar,
    [switch]$Push
)

function Abort([string]$msg){ Write-Error $msg; exit 1 }

if (-not (Test-Path $ReplacementsFile)) { Abort "Fichier de remplacements introuvable : $ReplacementsFile. Créez-le hors du dépôt (ex: C:\tmp\secrets-to-remove.txt) et relancez." }
if (-not (Test-Path $BFGJar)) { Abort "bfg.jar introuvable : $BFGJar. Téléchargez depuis https://repo1.maven.org/maven2/com/madgag/bfg/ et fournissez le chemin au paramètre -BFGJar." }

Write-Host "[1/6] Création d'un clone miroir dans : $MirrorPath"
if (Test-Path $MirrorPath) { Write-Host "Le miroir existe déjà, suppression de l'ancien dossier..."; Remove-Item -Recurse -Force $MirrorPath }

# git clone --mirror fonctionne avec un chemin local
$cloneCmd = "git clone --mirror `"$RepoPath`" `"$MirrorPath`""
Write-Host $cloneCmd
$rc = cmd /c $cloneCmd
if ($LASTEXITCODE -ne 0) { Abort "Échec du clone miroir (code $LASTEXITCODE)." }

Write-Host "[2/6] Exécution de BFG (remplacement des motifs listés)..."
$javaCmd = "java -jar `"$BFGJar`" --replace-text `"$ReplacementsFile`" `"$MirrorPath`""
Write-Host $javaCmd
$rc = cmd /c $javaCmd
if ($LASTEXITCODE -ne 0) { Abort "BFG a échoué (code $LASTEXITCODE)." }

Write-Host "[3/6] Nettoyage git (reflog + gc)..."
Push-Location $MirrorPath
cmd /c "git reflog expire --expire=now --all"
cmd /c "git gc --prune=now --aggressive"
Pop-Location

Write-Host "[4/6] Résultat : inspectez le dépôt miroir dans $MirrorPath. Si tout est OK, vous pouvez pousser les refs réécrites vers l'origine."
Write-Host "Pour pousser (opération destructive) : relancer ce script avec -Push, ou exécuter manuellement :`
  cd $MirrorPath
  git push --force
  git push --force --tags"

if ($Push) {
    Write-Host "[5/6] Push forcé demandé -- exécution du push maintenant (ATTENTION)"
    Push-Location $MirrorPath
    cmd /c "git push --force"
    if ($LASTEXITCODE -ne 0) { Abort "git push --force a échoué (code $LASTEXITCODE)." }
    cmd /c "git push --force --tags"
    if ($LASTEXITCODE -ne 0) { Abort "git push --force --tags a échoué (code $LASTEXITCODE)." }
    Pop-Location
    Write-Host "[6/6] Push terminé. Informez l'équipe et demandez à tout le monde de recloner." 
} else {
    Write-Host "Le push n'a pas été effectué. Relancer avec -Push pour pousser les modifications réécrites vers l'origine." 
}

Write-Host "Script terminé."