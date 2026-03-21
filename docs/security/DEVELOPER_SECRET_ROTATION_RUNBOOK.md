# Developer Platform — Secret Rotation Runbook (API Keys + OAuth)

## Objectif

Effectuer la rotation des peppers de hash **sans downtime** pour :

- `developer_api_keys.key_hash`
- `developer_applications.client_secret_hash`
- `developer_oauth_codes.code_hash`
- `developer_access_tokens.token_hash`

Le backend supporte un modèle **CURRENT + PREVIOUS**.

## Variables d'environnement

- `DEVELOPER_KEYS_PEPPER_CURRENT`
- `DEVELOPER_KEYS_PEPPER_PREVIOUS`
- `OAUTH_APPS_PEPPER_CURRENT`
- `OAUTH_APPS_PEPPER_PREVIOUS`

> Les variables legacy `DEVELOPER_KEYS_PEPPER` et `OAUTH_APPS_PEPPER` restent tolérées pour compatibilité/rollback, mais sont dépréciées.

## Procédure de rotation (sans interruption)

### Phase 0 — Préparation

1. Générer deux nouveaux peppers cryptographiquement aléatoires (>= 64 caractères).
2. Vérifier que la version déployée supporte CURRENT/PREVIOUS.

### Phase 1 — Déploiement dual-pepper

1. Définir :
   - `*_PEPPER_CURRENT = nouveau_pepper`
   - `*_PEPPER_PREVIOUS = ancien_pepper`
2. Redéployer les instances backend.

Effet attendu :

- Lecture: les hashes signés avec CURRENT ou PREVIOUS restent valides.
- Écriture: tous les nouveaux hashes sont produits avec CURRENT.
- Rehash opportuniste: lors d'une validation réussie, le hash peut être migré vers CURRENT.

### Phase 2 — Stabilisation

1. Attendre au moins un cycle de trafic normal (24–72h selon volume).
2. Monitorer :
   - erreurs OAuth invalid client
   - erreurs API key invalid
   - taux d'échec webhooks/auth

### Phase 3 — Finalisation

1. Supprimer `*_PEPPER_PREVIOUS` (laisser vide).
2. Redéployer.

## Rollback

En cas d'incident :

1. Remettre :
   - `*_PEPPER_CURRENT = ancien_pepper`
   - `*_PEPPER_PREVIOUS = nouveau_pepper`
2. Redéployer immédiatement.

## Vérifications post-rotation

- Créer une API key (hash `v2:` attendu).
- Créer une OAuth app + obtenir token (`client_credentials`).
- Introspecter token.
- Vérifier qu'aucun secret brut n'apparaît dans les logs.

## Sécurité opérationnelle

- Ne jamais committer les peppers dans le repository.
- Stocker les peppers dans un secret manager (Vault/KMS/Parameter Store).
- Activer rotation périodique (trimestrielle ou semestrielle).
- L'accès aux variables de secrets doit être restreint (principe du moindre privilège).
