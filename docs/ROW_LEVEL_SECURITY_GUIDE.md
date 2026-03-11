# 🔒 Guide d'Implémentation - Row-Level Security (RLS) PostgreSQL

**Date**: 2025-11-25  
**Version**: 1.0  
**Statut**: 📋 **DOCUMENTATION**

---

## 📊 Vue d'Ensemble

Le **Row-Level Security (RLS)** est une fonctionnalité PostgreSQL qui permet de restreindre l'accès aux lignes d'une table en fonction de l'utilisateur qui exécute la requête. C'est une couche de sécurité supplémentaire au niveau de la base de données.

### ✅ Avantages

- ✅ **Sécurité au niveau base de données** : Protection même si l'application a un bug
- ✅ **Transparent pour l'application** : Fonctionne automatiquement
- ✅ **Performance** : Filtrage au niveau SQL, pas au niveau application
- ✅ **Audit** : Toutes les requêtes sont automatiquement filtrées

### ⚠️ Inconvénients

- ⚠️ **Complexité** : Nécessite une configuration PostgreSQL spécifique
- ⚠️ **Maintenance** : Les politiques doivent être maintenues
- ⚠️ **Debugging** : Plus difficile de déboguer les problèmes de performance

---

## 🚀 Implémentation

### 1. **Activer RLS sur les Tables**

```sql
-- Activer RLS sur la table patients
ALTER TABLE patient ENABLE ROW LEVEL SECURITY;

-- Activer RLS sur la table consultations
ALTER TABLE consultation ENABLE ROW LEVEL SECURITY;

-- Activer RLS sur la table examens
ALTER TABLE examen ENABLE ROW LEVEL SECURITY;

-- Activer RLS sur la table ordonnances
ALTER TABLE ordonnance ENABLE ROW LEVEL SECURITY;

-- Activer RLS sur la table staff
ALTER TABLE staff ENABLE ROW LEVEL SECURITY;

-- Activer RLS sur la table acte_chirurgical
ALTER TABLE acte_chirurgical ENABLE ROW LEVEL SECURITY;

-- Activer RLS sur la table dossier_medical
ALTER TABLE dossier_medical ENABLE ROW LEVEL SECURITY;

-- Activer RLS sur la table hospitalization
ALTER TABLE hospitalization ENABLE ROW LEVEL SECURITY;
```

### 2. **Créer une Fonction pour Extraire le TenantId**

```sql
-- Fonction pour extraire le tenantId depuis la session PostgreSQL
CREATE OR REPLACE FUNCTION get_current_tenant_id()
RETURNS INTEGER AS $$
BEGIN
  -- Récupérer le tenantId depuis la variable de session
  -- Cette variable est définie par l'application avant chaque requête
  RETURN current_setting('app.current_tenant_id', true)::INTEGER;
EXCEPTION
  WHEN OTHERS THEN
    RETURN NULL;
END;
$$ LANGUAGE plpgsql STABLE;
```

### 3. **Créer les Politiques RLS**

#### **Politique pour la Table `patient`**

```sql
-- Politique pour SELECT: Un utilisateur ne peut voir que les patients de son tenant
CREATE POLICY patient_select_policy ON patient
  FOR SELECT
  USING (user_id = get_current_tenant_id());

-- Politique pour INSERT: Un utilisateur ne peut créer que des patients pour son tenant
CREATE POLICY patient_insert_policy ON patient
  FOR INSERT
  WITH CHECK (user_id = get_current_tenant_id());

-- Politique pour UPDATE: Un utilisateur ne peut modifier que les patients de son tenant
CREATE POLICY patient_update_policy ON patient
  FOR UPDATE
  USING (user_id = get_current_tenant_id())
  WITH CHECK (user_id = get_current_tenant_id());

-- Politique pour DELETE: Un utilisateur ne peut supprimer que les patients de son tenant
CREATE POLICY patient_delete_policy ON patient
  FOR DELETE
  USING (user_id = get_current_tenant_id());
```

#### **Politique pour la Table `consultation`**

```sql
CREATE POLICY consultation_select_policy ON consultation
  FOR SELECT
  USING (user_id = get_current_tenant_id());

CREATE POLICY consultation_insert_policy ON consultation
  FOR INSERT
  WITH CHECK (user_id = get_current_tenant_id());

CREATE POLICY consultation_update_policy ON consultation
  FOR UPDATE
  USING (user_id = get_current_tenant_id())
  WITH CHECK (user_id = get_current_tenant_id());

CREATE POLICY consultation_delete_policy ON consultation
  FOR DELETE
  USING (user_id = get_current_tenant_id());
```

#### **Politique pour la Table `staff`**

```sql
CREATE POLICY staff_select_policy ON staff
  FOR SELECT
  USING (user_id = get_current_tenant_id());

CREATE POLICY staff_insert_policy ON staff
  FOR INSERT
  WITH CHECK (user_id = get_current_tenant_id());

CREATE POLICY staff_update_policy ON staff
  FOR UPDATE
  USING (user_id = get_current_tenant_id())
  WITH CHECK (user_id = get_current_tenant_id());

CREATE POLICY staff_delete_policy ON staff
  FOR DELETE
  USING (user_id = get_current_tenant_id());
```

### 4. **Configuration TypeORM pour RLS**

Créer un interceptor TypeORM qui définit le tenantId avant chaque requête :

```typescript
// src/common/interceptors/typeorm-tenant.interceptor.ts
import { Injectable, NestInterceptor, ExecutionContext, CallHandler } from '@nestjs/common';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';
import { DataSource } from 'typeorm';

@Injectable()
export class TypeOrmTenantInterceptor implements NestInterceptor {
  constructor(private dataSource: DataSource) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const request = context.switchToHttp().getRequest();
    const userId = this.extractUserId(request);

    if (userId) {
      // Définir le tenantId dans la session PostgreSQL
      return new Observable((observer) => {
        this.dataSource.query(`SET LOCAL app.current_tenant_id = ${userId}`)
          .then(() => {
            return next.handle().pipe(
              tap(() => {
                // Réinitialiser après la requête
                this.dataSource.query(`RESET app.current_tenant_id`);
              })
            ).subscribe(observer);
          })
          .catch((error) => {
            observer.error(error);
          });
      });
    }

    return next.handle();
  }

  private extractUserId(request: any): number | null {
    if (request.user?.userId) return request.user.userId;
    if (request.user?.sub && request.user?.type === 'user') return request.user.sub;
    if (request.staff?.user?.id) return request.staff.user.id;
    if (request.user?.structureId) return request.user.structureId;
    return null;
  }
}
```

### 5. **Migration TypeORM**

Créer une migration pour activer RLS :

```typescript
// src/migrations/XXXXXX-EnableRowLevelSecurity.ts
import { MigrationInterface, QueryRunner } from 'typeorm';

export class EnableRowLevelSecurity1234567890 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // Activer RLS sur toutes les tables concernées
    await queryRunner.query(`ALTER TABLE patient ENABLE ROW LEVEL SECURITY;`);
    await queryRunner.query(`ALTER TABLE consultation ENABLE ROW LEVEL SECURITY;`);
    await queryRunner.query(`ALTER TABLE examen ENABLE ROW LEVEL SECURITY;`);
    await queryRunner.query(`ALTER TABLE ordonnance ENABLE ROW LEVEL SECURITY;`);
    await queryRunner.query(`ALTER TABLE staff ENABLE ROW LEVEL SECURITY;`);
    await queryRunner.query(`ALTER TABLE acte_chirurgical ENABLE ROW LEVEL SECURITY;`);
    await queryRunner.query(`ALTER TABLE dossier_medical ENABLE ROW LEVEL SECURITY;`);
    await queryRunner.query(`ALTER TABLE hospitalization ENABLE ROW LEVEL SECURITY;`);

    // Créer la fonction get_current_tenant_id
    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION get_current_tenant_id()
      RETURNS INTEGER AS $$
      BEGIN
        RETURN current_setting('app.current_tenant_id', true)::INTEGER;
      EXCEPTION
        WHEN OTHERS THEN
          RETURN NULL;
      END;
      $$ LANGUAGE plpgsql STABLE;
    `);

    // Créer les politiques pour patient
    await queryRunner.query(`
      CREATE POLICY patient_select_policy ON patient
        FOR SELECT
        USING (user_id = get_current_tenant_id());
    `);
    // ... (autres politiques)
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Désactiver RLS
    await queryRunner.query(`ALTER TABLE patient DISABLE ROW LEVEL SECURITY;`);
    // ... (autres tables)

    // Supprimer les politiques
    await queryRunner.query(`DROP POLICY IF EXISTS patient_select_policy ON patient;`);
    // ... (autres politiques)

    // Supprimer la fonction
    await queryRunner.query(`DROP FUNCTION IF EXISTS get_current_tenant_id();`);
  }
}
```

---

## ⚠️ Points d'Attention

### 1. **Performance**

- Les politiques RLS ajoutent une condition `WHERE` à chaque requête
- Assurez-vous que les index sont optimisés pour `user_id`
- Testez les performances avec des charges réelles

### 2. **Connexions Poolées**

- Chaque connexion doit définir le tenantId avant les requêtes
- Utilisez `SET LOCAL` pour éviter les conflits entre requêtes concurrentes

### 3. **Migrations et Seeds**

- Les migrations doivent être exécutées avec un utilisateur PostgreSQL qui a les droits `BYPASS RLS`
- Ou désactiver temporairement RLS pendant les migrations

### 4. **Tests**

- Les tests doivent simuler le tenantId dans la session PostgreSQL
- Ou utiliser un utilisateur PostgreSQL avec `BYPASS RLS` pour les tests

---

## 🧪 Tests

```sql
-- Test: Vérifier que RLS fonctionne
-- 1. Se connecter en tant qu'utilisateur de l'application
SET app.current_tenant_id = 1;

-- 2. Essayer de sélectionner un patient du tenant 1
SELECT * FROM patient WHERE id = 1; -- ✅ Devrait fonctionner

-- 3. Essayer de sélectionner un patient du tenant 2
SET app.current_tenant_id = 1;
SELECT * FROM patient WHERE id = 100; -- ❌ Devrait retourner 0 lignes

-- 4. Changer de tenant
SET app.current_tenant_id = 2;
SELECT * FROM patient WHERE id = 100; -- ✅ Devrait fonctionner maintenant
```

---

## 📋 Checklist d'Implémentation

- [ ] Activer RLS sur toutes les tables concernées
- [ ] Créer la fonction `get_current_tenant_id()`
- [ ] Créer les politiques RLS pour chaque table
- [ ] Créer l'interceptor TypeORM pour définir le tenantId
- [ ] Créer la migration TypeORM
- [ ] Tester les performances
- [ ] Tester avec des charges réelles
- [ ] Documenter les procédures de maintenance
- [ ] Former l'équipe sur RLS

---

## 🔗 Ressources

- [PostgreSQL Row-Level Security Documentation](https://www.postgresql.org/docs/current/ddl-rowsecurity.html)
- [TypeORM Migrations](https://typeorm.io/migrations)
- [NestJS Interceptors](https://docs.nestjs.com/interceptors)

---

**Note**: Cette implémentation est documentée mais **non activée par défaut**. Elle peut être activée progressivement après validation des tests de performance et de sécurité.

