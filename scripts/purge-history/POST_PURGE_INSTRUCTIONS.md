# Après la purge — Instructions pour les contributeurs

La réécriture de l'historique a été effectuée et poussée sur l'origine remote.

Important
- Opération destructive : tous les clones locaux existants conservent l'ancien historique. Chaque contributeur doit recloner le dépôt.
- Une branche de sauvegarde contenant l'état avant la purge a été poussée vers : `backup/backend-before-cleanup`.

Étapes recommandées pour les contributeurs (plus sûr : recloner)

1) Re-cloner proprement (recommandé)

```bash
git clone https://github.com/Rufus338/appmed-backend.git
```

2) Option alternative (si vous devez conserver un travail local non publié)
- Sauvegarder vos branches locales (p.ex. via `git format-patch` ou `git branch -m`).
- Supprimer le clone local et recloner.

3) Remplacer les secrets / rotation
- ROTATEZ immédiatement les secrets compromis : `DATABASE_PASSWORD`, `SMTP_PASS`, `OPENAI_API_KEY`, `GROQ_API_KEY`, `SESSION_SECRET`, `REDIS_URL`, `GITHUB_TOKEN`, etc.
- Mettez à jour les secrets dans vos environnements de production, CI/CD et services externes.

4) Reconfigurer protections
- Si des protections de branche ont été temporairement levées, remettez-les en place (branch protection, required reviews, CI checks).

5) Nettoyage local (après reclone)
- Supprimez les fichiers `.env` locaux contenant des valeurs sensibles s'ils sont présents.
- Nettoyez caches locaux (p.ex. `.jest-cache`) si nécessaire.

Contact & suivi
- Si vous avez besoin d'aide pour récupérer un travail local non poussé ou pour la rotation des secrets, contactez l'équipe de maintenabilité (adresse/contact à compléter).

Remarque
- J'ai créé ce fichier automatiquement pour documenter la procédure — vérifiez son contenu, personnalisez-le puis diffusez-le à votre équipe (Slack / email / issue).