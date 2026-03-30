# Purge de l'historique Git — Mode d'emploi (FR)

Attention : cette opération réécrit l'historique Git et est irréversible pour les clones existants une fois poussée. Lisez et comprenez toutes les étapes ci‑dessous avant d'exécuter.

But : supprimer/masquer des secrets (mots de passe, clés, fichiers sensibles, caches) de l'historique Git puis forcer la mise à jour du dépôt distant propre.

Prérequis
- Avoir une copie locale propre du dépôt (ou connaître l'URL du dépôt distant).
- Installer Java 11+ (pour BFG) OU installer `git-filter-repo` (préféré) dans le PATH.
- Sauvegarder : faire un `git clone --mirror` et conservez la copie en lieu sûr.
- Informer l'équipe : tout le monde devra recloner après la purge.

Principes sûrs
1. Ne pas committer de fichier contenant les secrets à nettoyer (ex. ne pas ajouter `secrets.txt` au dépôt). Placez le fichier de mots à supprimer en dehors du dépôt (ex. `C:\tmp\secrets-to-remove.txt`).
2. Tester d'abord sur une copie miroir locale. Ne pas pousser tant que vous n'avez pas validé le résultat.
3. Après force-push, demander à toute l'équipe de recloner (ou de suivre la procédure de récupération décrite dans la section "Après la purge").

Fichiers fournis
- `purge-with-bfg.ps1` : script PowerShell (Windows) qui fait un clone miroir et lance BFG (jar). Par défaut il n'exécute PAS le push final; passer le paramètre `-Push` pour activer la poussée forcée.
- `purge-with-git-filter-repo.ps1` : script PowerShell (Windows) pour `git-filter-repo` (plus flexible). Exécute la réécriture localement uniquement.
- `passwords.example.txt` : fichier d'exemple listant les motifs à supprimer (NE PAS mettre les secrets réels dans le dépôt). Copiez et remplacez-localement.
- `remove-paths.example.txt` : liste d'exemples de chemins à supprimer complètement de l'historique (optionnel).

Procédure recommandée (sécurisée)
1. Sanitize (préparer un commit final propre)
  - Dans la branche principale (`main` / `master`) : corrigez les fichiers actuels pour supprimer/masquer les secrets (ex. remplacer `GF_SECURITY_ADMIN_PASSWORD=appmed2024` par `GF_SECURITY_ADMIN_PASSWORD=***REMOVED***`) et `git commit` ces modifications.
   - Poussez ce commit normalement (`git push`) pour que la "tête" du dépôt soit propre.

2. Créer un clone miroir local (exécution dans PowerShell) :
```powershell
cd C:\temp
git clone --mirror "C:\Users\Rufus Mutombo\Downloads\Telegram Desktop\Mediqora-backend" Mediqora-backend-mirror.git
```

3. Exécuter BFG (option simple et rapide)
- Créer un fichier de motifs local (hors dépôt), ex. `C:\tmp\secrets-to-remove.txt`. Chaque ligne contient un motif exact ou préfixez par `regex:` si nécessaire.
- Exemple (fichier local, NE PAS committer) :
```
***REMOVED***
***REMOVED***
<PERSON_NAME_SAMPLE>
```
- Lancer :
```powershell
# adapter le path vers bfg.jar et le repo miroir
java -jar C:\path\to\bfg-1.15.0.jar --replace-text C:\tmp\secrets-to-remove.txt C:\temp\Mediqora-backend-mirror.git
cd C:\temp\Mediqora-backend-mirror.git
git reflog expire --expire=now --all
git gc --prune=now --aggressive
# Inspecter le dépôt miroir, valider les changements
```
- Quand tout est validé, pousser :
```powershell
# ATTENTION : opération destructive pour les clones distants
git push --force
git push --force --tags
```

4. Exécuter `git-filter-repo` (option plus fine)
- Le script `purge-with-git-filter-repo.ps1` montre des exemples avec `--replace-text` et suppression par chemin.
- `git-filter-repo` permet des remplacements plus ciblés (mais nécessite python3 et l'outil installé).

Après la purge
- Informer toute l'équipe. Recommandation : chacun supprime son clone local et reclone proprement.
- Mettre à jour les instructions de CI/CD et secrets (stocker secrets dans GitHub Actions secrets / vaults).

Sécurité et nettoyage des traces locales
- Supprimez le fichier local de motifs (`C:\tmp\secrets-to-remove.txt`) après la purge.
- Supprimez le miroir local si tout est validé.

Questions fréquentes
- Q : Est-ce que je perds les issues/PRs ?
  R : Non, seuls les commits et l'historique Git sont réécrits. Les Issues et PRs sur GitHub restent (mais leur état peut être désynchronisé avec le nouveau historique — préférez informer l'équipe).

Support
- Si vous voulez, je peux préparer et exécuter la purge en dry‑run local (sans push). Répondez `exécuter` pour lancer la simulation, `pousser` pour effectuer l'exécution complète (danger : force-push), ou `annuler` pour arrêter.

