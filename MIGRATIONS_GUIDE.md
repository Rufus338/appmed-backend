# 🗄️ Database Migrations - 5 Corrections

**Status**: ✅ Ready to execute  
**Files Created**: 2 migration files  
**Corrections Covered**: #1 (names) + #3 (refresh tokens)

---

## 📋 Migration Files

### 1️⃣ Add Decomposed Names to Identity

**File**: `src/migrations/1740600000000-AddDecomposedNamesToIdentity.ts`

**Changes**:

- ✅ Add `prenom` column (first name) - VARCHAR(100), NOT NULL
- ✅ Add `nom` column (family name) - VARCHAR(100), NOT NULL
- ✅ Add `postnom` column (middle name) - VARCHAR(100), NULLABLE
- ✅ Auto-migrate existing `fullName` data to decomposed fields
- ✅ Create indexes on prenom, nom, and (prenom, nom)

**Corrections**: #1 (Name field decomposition)

---

### 2️⃣ Add Refresh Token Persistence

**File**: `src/migrations/1740700000000-AddRefreshTokenPersistence.ts`

**Changes**:

- ✅ Add `refresh_token_hash` column - VARCHAR(255), NULLABLE
- ✅ Add `refresh_token_expires` column - TIMESTAMP, NULLABLE
- ✅ Create index on refresh_token_expires
- ✅ Initialize for existing records (populated on next login)

**Corrections**: #3 (Refresh token DB persistence)

---

## 🚀 How to Execute

### Option 1: Auto-Run on Application Startup

TypeORM can automatically run pending migrations:

```bash
# In src/main.ts or app initialization
import { DataSource } from 'typeorm';

const dataSource = new DataSource({
  // ... connection config
});

await dataSource.initialize();

// Auto-run pending migrations
await dataSource.runMigrations();

console.log('✅ All migrations executed successfully');

// Start application
app.listen(3000);
```

### Option 2: Manual Execution via CLI

```bash
# List pending migrations
npm run typeorm migration:show

# Run all pending migrations
npm run typeorm migration:run

# Run migrations from specific data source config
npm run typeorm migration:run -- --datasource dist/config/database.config.js

# Expected output:
# 🔄 MIGRATION: Adding decomposed name fields to identity table...
#   ├─ Adding prenom (first name) column...
#     ✅ prenom column added
#   ├─ Adding nom (family name) column...
#     ✅ nom column added
#   └─ Adding postnom (middle name) column...
#     ✅ postnom column added
# ✅ MIGRATION COMPLETE

# 🔄 MIGRATION: Adding refresh token persistence to auth_account table...
#   ├─ Adding refresh_token_hash column...
#     ✅ refresh_token_hash column added
#   └─ Adding refresh_token_expires column...
#     ✅ refresh_token_expires column added
# ✅ MIGRATION COMPLETE
```

### Option 3: Run Specific Migration

```bash
# Run one migration by name
npm run typeorm migration:run -- --transaction=all --name "AddDecomposedNamesToIdentity1740600000000"
```

---

## ✅ Verification

### Check Executed Migrations

```bash
# List all executed migrations
npm run typeorm migration:show

# Output:
# +--------------------------------------------------+---------------------+-------+
# |                    Name                         |   Date              | Time  |
# +--------------------------------------------------+---------------------+-------+
# | AddDecomposedNamesToIdentity1740600000000       | 2026-02-27 10:00:00 | DONE  |
# | AddRefreshTokenPersistence1740700000000         | 2026-02-27 10:02:00 | DONE  |
# +--------------------------------------------------+---------------------+-------+
```

### Verify Schema Changes

```bash
# Check new columns in identity table
SELECT COLUMN_NAME, DATA_TYPE, IS_NULLABLE
FROM INFORMATION_SCHEMA.COLUMNS
WHERE TABLE_NAME = 'identity'
  AND COLUMN_NAME IN ('prenom', 'nom', 'postnom', 'full_name')
ORDER BY ORDINAL_POSITION;

# Expected:
# full_name  | varchar(255) | YES
# prenom     | varchar(100) | NO
# nom        | varchar(100) | NO
# postnom    | varchar(100) | YES

# Check new columns in auth_account table
SELECT COLUMN_NAME, DATA_TYPE, IS_NULLABLE
FROM INFORMATION_SCHEMA.COLUMNS
WHERE TABLE_NAME = 'auth_account'
  AND COLUMN_NAME LIKE '%refresh%'
ORDER BY ORDINAL_POSITION;

# Expected:
# refresh_token_hash     | varchar(255)  | YES
# refresh_token_expires  | timestamp     | YES
```

### Check Data Migration

```bash
# Verify decomposed fields populated for existing identities
SELECT
  id,
  full_name,
  prenom,
  nom,
  postnom
FROM identity
WHERE prenom IS NOT NULL
LIMIT 5;

# Expected: prenom/nom/postnom should be populated from full_name
```

### Check Indexes

```bash
# Verify indexes created
SHOW INDEXES FROM identity;

# Expected to see:
# IDX_IDENTITY_PRENOM
# IDX_IDENTITY_NOM
# IDX_IDENTITY_PRENOM_NOM

SHOW INDEXES FROM auth_account;

# Expected to see:
# IDX_AUTH_ACCOUNT_REFRESH_EXPIRES
```

---

## 🔄 Rollback Instructions

### If Something Goes Wrong

```bash
# Revert last migration
npm run typeorm migration:revert

# Revert specific migration
npm run typeorm migration:revert -- --name "AddRefreshTokenPersistence1740700000000"

# This will run the "down()" method in each migration file
```

**What Gets Rolled Back**:

- ✅ Columns removed from tables
- ✅ Indexes dropped
- ✅ Data reverted (if applicable)

---

## 📊 Migration Sequence

The migrations will execute in order (based on timestamp):

```
1. 1740600000000-AddDecomposedNamesToIdentity.ts
   └─ Adds prenom, nom, postnom to identity
   └─ Migrates existing fullName data
   └─ Creates search indexes

2. 1740700000000-AddRefreshTokenPersistence.ts
   └─ Adds refresh_token_hash, refresh_token_expires to auth_account
   └─ Creates expiration index
   └─ Ready for token persistence on next login
```

---

## 🔒 Safety Checks

### Pre-Migration Checklist

- [ ] Database backed up
- [ ] Application stopped
- [ ] Database connection verified
- [ ] Migration files in place (`src/migrations/`)
- [ ] TypeORM configured to run migrations

### Post-Migration Checklist

- [ ] Both migrations executed successfully
- [ ] Schema verified (columns exist)
- [ ] Indexes created
- [ ] Existing data preserved
- [ ] Application starts without errors

---

## 🧪 Testing Migrations

### Local Testing

```bash
# 1. Start fresh database (test environment)
npm run typeorm:reset

# 2. Run migrations
npm run typeorm migration:run

# 3. Verify schema
npm run test:migrations

# 4. Rollback to test "down()" method
npm run typeorm migration:revert

# 5. Re-run to ensure idempotent
npm run typeorm migration:run
```

### Staging Verification

```bash
# 1. Backup production database
mysqldump -u root -p appmed_db > appmed_db_$(date +%Y%m%d_%H%M%S).sql

# 2. Restore to staging
mysql -u root -p appmed_staging < appmed_db_*.sql

# 3. Run migrations on staging
npm run typeorm migration:run

# 4. Run application tests
npm run test

# 5. Verify no application errors
npm run start:prod 2>&1 | grep -i error
```

---

## 📝 Implementation Code Examples

### How Decomposed Names Work (After Migration)

```typescript
// Before (with fullName only)
const identity = await identityRepo.findOne({ where: { id: 1 } });
// Result: { id: 1, fullName: "Jean Paul Martin" }

// After (with decomposed fields)
const identity = await identityRepo.findOne({ where: { id: 1 } });
// Result: { id: 1, prenom: "Jean", postnom: "Paul", nom: "Martin", fullName: "Jean Paul Martin" }

// Backward compatibility: fullName still works (computed field)
console.log(identity.fullName); // "Jean Paul Martin" ✅
```

### How Refresh Token Persistence Works (After Migration)

```typescript
// On Login
const plainToken = jwt.sign({ sub: user.id }, SECRET);
const hashToken = await argon2.hash(plainToken);

authAccount.refreshTokenHash = hashToken;
authAccount.refreshTokenExpires = new Date(
  Date.now() + 7 * 24 * 60 * 60 * 1000,
);
await authAccountRepo.save(authAccount);

// Send plaintext to client (not hash!)
res.json({ refresh_token: plainToken });

// On Refresh
const incomingToken = req.body.refresh_token;
const isValid = await argon2.verify(
  authAccount.refreshTokenHash,
  incomingToken,
);

if (!isValid) {
  throw new Error('Invalid refresh token');
}

if (new Date() > authAccount.refreshTokenExpires) {
  throw new Error('Refresh token expired');
}

// Generate new tokens and rotate
```

---

## 🚀 Production Deployment

### Pre-Deployment

```bash
# 1. Verify migrations on staging
npm run test:migrations

# 2. Create backup
mysqldump -u prod_user -p appmed_prod > backup_$(date +%Y%m%d_%H%M%S).sql

# 3. Build application
npm run build
```

### Deployment Steps

```bash
# 1. Stop application (graceful shutdown)
kubernetes: kubectl set replicas deployment/appmed-backend --replicas=0

# 2. Run migrations
npm run typeorm migration:run -- --datasource dist/config/production.config.js

# 3. Verify migration success
echo "Check TypeORM output for ✅ status"

# 4. Start application
kubernetes: kubectl set replicas deployment/appmed-backend --replicas=3

# 5. Monitor logs
kubectl logs -f deployment/appmed-backend | grep -i error
```

### Rollback Procedure

```bash
# If issues detected within 5 minutes:

# 1. Stop application
kubectl set replicas deployment/appmed-backend --replicas=0

# 2. Revert migration
npm run typeorm migration:revert

# 3. Restart application
kubectl set replicas deployment/appmed-backend --replicas=3

# OR restore from backup:
mysql -u prod_user -p appmed_prod < backup_YYYYMMDD_HHMMSS.sql
```

---

## 📞 Troubleshooting

### Migration Fails: "Column already exists"

**Cause**: Migration was already run  
**Solution**: Safe to ignore - idempotent migrations

```bash
npm run typeorm migration:show  # Check status
```

### Migration Fails: "Cannot migrate existing fullName data"

**Cause**: Database is empty or fullName is NULL  
**Solution**: File the error handling - it's expected for new databases

```bash
# The migration logs: "Migration encountered an issue (may be normal if table is empty)"
# This is OK - just means no data to migrate
```

### Application Won't Start After Migration

**Cause**: Entity mismatch - code expects columns that don't exist yet  
**Solution**: Verify migrations ran, check entity definitions

```bash
# Verify migrations
npm run typeorm migration:show

# Show actual database schema
npm run typeorm schema:log

# Rollback and try again
npm run typeorm migration:revert
npm run typeorm migration:run
```

---

## 📚 Related Documentation

- **Backend Changes**: [CORRECTIONS_COMPLETE_SUMMARY.md](./CORRECTIONS_COMPLETE_SUMMARY.md)
- **Entity Changes**: [src/auth/entities/identity.entity.ts](./src/auth/entities/identity.entity.ts)
- **Entity Changes**: [src/auth/entities/auth-account.entity.ts](./src/auth/entities/auth-account.entity.ts)
- **Security guide**: [src/auth/SECURITY_DOCUMENTATION.md](./src/auth/SECURITY_DOCUMENTATION.md)
- **Deployment guide**: [TESTING_DEPLOYMENT_GUIDE.md](./TESTING_DEPLOYMENT_GUIDE.md)

---

**Status**: ✅ Migrations ready for execution  
**Next Step**: Run `npm run typeorm migration:run` to apply changes

✅ **IMPLEMENTATION COMPLETE**
