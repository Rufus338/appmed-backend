# Runbook — Catalogues cliniques & protocoles thérapeutiques

Périmètre : `catalogue_plainte`, `treatment_protocol`, `treatment_protocol_item`,
colonnes snapshot protocole sur `ordonnance`, et recherche trigram (`pg_trgm`).

> ⚠️ La génération automatique des factures et le comportement des ordonnances
> sans protocole ne sont PAS impactés par cette fonctionnalité.

## 1. Migrations (ordre obligatoire)

`src/migrations/` :

1. `20260915000000-AddClinicalCatalogAndTreatmentProtocols`
2. `20260915010000-AddClinicalCatalogUniqueness`

Exécution :

```bash
npm run migration:run
```

`data-source.ts` a `synchronize: false` et `migrationsRun: false` : les migrations
sont appliquées explicitement (CLI / étape de déploiement), jamais automatiquement.

## 2. Extension `pg_trgm` (étape d'exploitation)

La migration n°1 tente `CREATE EXTENSION IF NOT EXISTS pg_trgm`. Selon les privilèges
du rôle applicatif, cette instruction peut échouer : la migration **retombe alors
proprement sur une recherche `ILIKE`** (fonctionnelle, mais sans index trigram, donc
plus lente à grande échelle).

Recommandation : faire créer l'extension par un rôle propriétaire (DBA) **avant**
d'exécuter la migration, ou vérifier après déploiement puis la créer manuellement :

```sql
-- À exécuter par un rôle autorisé (propriétaire de la base)
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Index de recherche (idempotents)
CREATE INDEX IF NOT EXISTS "IDX_catalogue_plainte_search_trgm"
  ON "catalogue_plainte" USING gin ("search_index" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "IDX_treatment_protocol_search_trgm"
  ON "treatment_protocol" USING gin ("search_index" gin_trgm_ops);
```

## 3. Vérification post-déploiement

```sql
-- Extension présente ?
SELECT extname FROM pg_extension WHERE extname = 'pg_trgm';

-- Index trigram présents ?
SELECT indexname FROM pg_indexes
WHERE tablename IN ('catalogue_plainte', 'treatment_protocol')
  AND indexdef ILIKE '%gin_trgm_ops%';

-- Index d'unicité présents ?
SELECT indexname FROM pg_indexes
WHERE indexname IN (
  'UQ_catalogue_plainte_global_code',
  'UQ_catalogue_plainte_structure_label',
  'UQ_treatment_protocol_global_code',
  'UQ_treatment_protocol_structure_nom'
);

-- Snapshot protocole sur ordonnance
SELECT column_name, data_type FROM information_schema.columns
WHERE table_name = 'ordonnance'
  AND column_name IN ('protocol_id', 'protocol_version', 'protocol_snapshot');
```

Test fonctionnel de recherche (insensible accents via `search_index` normalisé) :

```sql
SELECT "label" FROM "catalogue_plainte"
WHERE "is_active" = true
  AND "search_index" LIKE '%cephalee%'
ORDER BY "ordre", "usage_count" DESC
LIMIT 15;
```

## 4. Comportement attendu

- **Sans `pg_trgm`** : recherche `LIKE '%terme%'` sur `search_index` (scan), résultats
  corrects et limités (≤ 15). Aucune erreur, uniquement une latence accrue.
- **Avec `pg_trgm`** : le même `LIKE` utilise l'index GIN trigram.
- Le `search_index` est calculé en application (minuscules, sans accents) : les
  recherches « ce » / « cé » matchent « Céphalée ».

## 4bis. Modification des entrées système (copie-sur-écriture)

Une entrée système/globale (`userId IS NULL`) n'est **jamais** modifiée en place par
un hôpital. Lorsqu'un gestionnaire enregistre une modification :

- une **copie propre à la structure** est créée (ou mise à jour si elle existe déjà,
  repérée par `code` sinon `nom_normalise`/`label_normalise`) ;
- la copie a `is_system = false` et `userId = <structure>` ; elle écrase la version
  globale dans le catalogue de cet hôpital (déduplication par `code`) ;
- le catalogue des autres hôpitaux reste inchangé.

La **désactivation** reste réservée aux entrées propres à la structure (on ne peut pas
retirer une entrée globale pour tout le monde).

## 5. Idempotence & multi-réplicas

- Les seeds système (`userId IS NULL`) sont exécutés au démarrage (`OnModuleInit`) et
  protégés par les index d'unicité :
  - `UQ_catalogue_plainte_global_code` (code unique global)
  - `UQ_treatment_protocol_global_code` (code unique global)
- Doublons par structure empêchés par :
  - `UQ_catalogue_plainte_structure_label` `(userId, label_normalise)`
  - `UQ_treatment_protocol_structure_nom` `(userId, nom_normalise)`
- En cas de déploiement multi-réplicas simultané, ces contraintes garantissent qu'un
  seul insert aboutit ; les autres échouent silencieusement (le seed est enveloppé et
  logué, sans interrompre le démarrage).

## 6. Sécurité / audit

Groupes réutilisés (backend `src/staff/permissions/role-groups.ts`) :

| Droit | Groupe |
|---|---|
| Lire plaintes | `COMPLAINT_CATALOG_READ_ROLES` |
| Gérer plaintes | `COMPLAINT_CATALOG_MANAGE_ROLES` |
| Désactiver plainte | `COMPLAINT_CATALOG_DELETE_ROLES` |
| Lire protocoles | `TREATMENT_PROTOCOL_READ_ROLES` |
| Gérer protocoles | `TREATMENT_PROTOCOL_MANAGE_ROLES` |
| Désactiver protocole | `TREATMENT_PROTOCOL_DELETE_ROLES` |
| Appliquer protocole | `TREATMENT_PROTOCOL_APPLY_ROLES` (= droit de prescrire) |

Événements audités : `CREATE` / `UPDATE` / `DEACTIVATE` (ressource `CLINICAL_CATALOG`
ou `TREATMENT_PROTOCOL`) et `APPLY_PROTOCOL` (ressource `ORDONNANCE`) avec
`protocolId`, `protocolVersion`, consultation / suivi / ordonnance.

## 7. Rollback

```bash
# Revenir sur les deux migrations (ordre inverse)
npm run migration:revert   # migration n°2 (index + colonne nom_normalise)
npm run migration:revert   # migration n°1 (tables + snapshot + extension)
```

Le rollback n'applique jamais de modification aux mécanismes de facturation ou aux
ordonnances existantes.
