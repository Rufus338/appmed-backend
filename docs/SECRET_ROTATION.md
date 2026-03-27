# SECRET ROTATION CHECKLIST

This document lists concrete steps to rotate/revoke common secrets that may have been exposed.

1) OpenAI
  - Log in to https://platform.openai.com/account/api-keys
  - Revoke the exposed key and create a new one.
  - Update your secret manager / .env in a secure way.

2) GitHub personal access token
  - Go to https://github.com/settings/tokens
  - Revoke the token (look for token value or name), create a new token with least privileges.
  - Replace token in CI/secret manager.

3) PostgreSQL / DATABASE_URL
  - Change the DB user password immediately (via your DB provider / psql).
  - If using managed DB (Neon/RDS), rotate credentials via the provider console and update the app secrets.

4) SMTP (SMTP_PASS)
  - Revoke the SMTP app password from your email provider and create a new app password.
  - Update secret in secret manager; test sending on staging before production.

5) Stripe
  - Revoke the old secret key in the Stripe Dashboard (Developers → API keys) and create new ones.
  - Update webhooks if needed and verify signatures.

6) Redis / Upstash
  - Rotate the password in your Redis provider console and update the secret.

7) SESSION_SECRET / JWT_SECRET
  - Generate new long random secrets (at least 32 bytes/base64) and update the server config.
  - Consider forcing logout for all users after rotation if feasible.

8) After rotation
  - Validate services can access new secrets.
  - Revoke old tokens/keys and ensure they cannot be used.
  - Inform team and rotate any copies stored locally.
