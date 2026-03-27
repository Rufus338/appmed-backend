# Git hooks for MediQora-backend

This repo includes a sample pre-commit hook in `.githooks/pre-commit` to prevent accidental commits of `.env` files.

Enable hooks locally with:

```bash
git config core.hooksPath .githooks
```

Make the hook executable on Unix/macOS:

```bash
chmod +x .githooks/pre-commit
```
