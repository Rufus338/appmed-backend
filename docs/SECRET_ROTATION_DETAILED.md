# SECRET ROTATION - DÉTAILLÉ (Actions pas à pas)

Ce document donne des commandes et liens précis pour révoquer/rotater les secrets trouvés dans le projet.

IMPORTANT: exécutez ces étapes immédiatement si vous suspectez que les clés ont été exposées.

1) OpenAI
  - URL: https://platform.openai.com/account/api-keys
  - Actions:
    - Revoke the exposed key (Delete).
    - Create a new key and store it in your secret manager.
  - Notes: rotate any keys embedded in mobile apps or other services.

2) GitHub Personal Access Token
  - URL: https://github.com/settings/tokens
  - Actions:
    - Revoke the old token.
    - Create a new token with minimal scopes (repo: only if needed).
    - Update CI / local secrets.

3) PostgreSQL (self-hosted or Neon/RDS)
  - If using managed provider (Neon/RDS): use provider console to rotate credentials.
  - If you control DB: connect via psql as admin and run:
    ```sql
    ALTER USER neondb_owner WITH PASSWORD 'NEW_STRONG_PASSWORD';
    ```
  - Update `DATABASE_URL` in secret manager and restart services.

4) SMTP (Hostinger / Gmail app password)
  - Hostinger: https://www.hostinger.com/cpanel
  - Gmail app password: https://myaccount.google.com/security → App passwords
  - Revoke the old app password and create a new one.
  - Test with `nodemailer` or `swaks`.

5) Stripe
  - Dashboard: https://dashboard.stripe.com/apikeys
  - Revoke secret keys (Secret key) and create new ones.
  - Update webhook signing secret if webhooks changed.

6) Redis (Upstash etc.)
  - Rotate the password from the provider console and update secrets.

7) SESSION_SECRET / JWT_SECRET
  - Generate a new random secret (at least 32 bytes). Example (Linux/macOS):
    ```bash
    node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
    ```
  - Update the server env and restart services. Optionally force logout users.

8) GitHub Actions / CI secrets
  - Replace secrets stored in GitHub Actions: https://github.com/<org>/<repo>/settings/secrets/actions

9) Validation post-rotation
  - Test application connectivity (DB, SMTP, Redis, Stripe).
  - Inspect logs for failed auth attempts.
  - Revoke any unused keys.

10) Communication
  - Inform teammates of rotation.
  - If keys were leaked publicly, report to services support (Stripe, OpenAI) and consider contacting upstream providers.
