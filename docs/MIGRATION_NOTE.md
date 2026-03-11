# Note sur la Migration de la Colonne analyseIA

## ⚠️ Important

La structure de la colonne `analyseIA` dans la table `hospitalization_followup` a été modifiée pour s'aligner avec la nouvelle architecture d'analyse IA contextuelle.

## Ancien Format

```json
{
  "resumeCas": "...",
  "evaluation": {
    "gravite": "MODEREE",
    "urgence": "MOYENNE",
    "evolution": "AMELIORATION"
  },
  "diagnosticsSuggeres": [...],
  "recommandations": [
    {
      "action": "...",
      "priorite": "HAUTE",
      "delai": "24h"
    }
  ],
  "alertes": ["..."],
  "versionAlgorithme": "1.0.0",
  "dateAnalyse": "2025-01-15T...",
  "scoreConfiance": 85
}
```

## Nouveau Format

```json
{
  "synthese": "...",
  "evaluation": {
    "gravite": "MODEREE",
    "urgence": "MODEREE",
    "evolution": "AMELIORATION",
    "tendance": "..."
  },
  "recommandations": [
    "Action 1",
    "Action 2"
  ],
  "alertes": ["..."],
  "examensRecommandes": ["..."],
  "surveillanceParticuliere": ["..."],
  "contexteHistorique": "..."
}
```

## Changements Principaux

1. **`resumeCas` → `synthese`** : Renommage pour cohérence
2. **`urgence`** : Valeurs changées
   - Ancien: `BASSE`, `MOYENNE`, `HAUTE`, `CRITIQUE`
   - Nouveau: `AUCUNE`, `FAIBLE`, `MODEREE`, `ELEVEE`
3. **`evolution`** : Valeurs changées
   - Ancien: `AMELIORATION`, `STABILISATION`, `AGGRAVATION`
   - Nouveau: `AMELIORATION`, `STABLE`, `DETERIORATION`, `CRITIQUE`
4. **`recommandations`** : Structure simplifiée
   - Ancien: Array d'objets `{action, priorite, delai}`
   - Nouveau: Array de strings simples
5. **Nouveaux champs** :
   - `examensRecommandes`: Liste d'examens suggérés
   - `surveillanceParticuliere`: Points de surveillance
   - `contexteHistorique`: Résumé historique
   - `evaluation.tendance`: Description de la tendance
6. **Champs supprimés** :
   - `diagnosticsSuggeres`
   - `versionAlgorithme`
   - `dateAnalyse`
   - `scoreConfiance`

## Migration des Données Existantes

### Option 1 : Migration Automatique (Recommandé pour Production)

Si vous avez des données existantes avec l'ancien format, vous devez créer une migration pour les convertir :

```typescript
// src/migrations/XXXXXX-MigrateAnalyseIAFormat.ts
import { MigrationInterface, QueryRunner } from 'typeorm';

export class MigrateAnalyseIAFormat1234567890 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // Récupérer tous les suivis avec analyseIA
    const followups = await queryRunner.query(`
      SELECT id, "analyseIA" 
      FROM hospitalization_followup 
      WHERE "analyseIA" IS NOT NULL
    `);

    for (const followup of followups) {
      const oldAnalyse = JSON.parse(followup.analyseIA);
      
      // Convertir au nouveau format
      const newAnalyse = {
        synthese: oldAnalyse.resumeCas || 'Analyse migré',
        evaluation: {
          gravite: oldAnalyse.evaluation?.gravite || 'MODEREE',
          urgence: this.convertUrgence(oldAnalyse.evaluation?.urgence),
          evolution: this.convertEvolution(oldAnalyse.evaluation?.evolution),
          tendance: 'Données migrées'
        },
        recommandations: this.convertRecommandations(oldAnalyse.recommandations),
        alertes: oldAnalyse.alertes || [],
        examensRecommandes: [],
        surveillanceParticuliere: [],
        contexteHistorique: 'Analyse générée avant migration'
      };

      await queryRunner.query(
        `UPDATE hospitalization_followup 
         SET "analyseIA" = $1 
         WHERE id = $2`,
        [JSON.stringify(newAnalyse), followup.id]
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Retour à l'ancien format si nécessaire
  }

  private convertUrgence(oldUrgence: string): string {
    const mapping = {
      'BASSE': 'FAIBLE',
      'MOYENNE': 'MODEREE',
      'HAUTE': 'ELEVEE',
      'CRITIQUE': 'ELEVEE'
    };
    return mapping[oldUrgence] || 'FAIBLE';
  }

  private convertEvolution(oldEvolution: string): string {
    const mapping = {
      'AMELIORATION': 'AMELIORATION',
      'STABILISATION': 'STABLE',
      'AGGRAVATION': 'DETERIORATION'
    };
    return mapping[oldEvolution] || 'STABLE';
  }

  private convertRecommandations(oldRecommandations: any[]): string[] {
    if (!Array.isArray(oldRecommandations)) return [];
    return oldRecommandations.map(r => r.action || String(r));
  }
}
```

### Option 2 : Suppression des Anciennes Analyses (Développement)

Si vous êtes en développement et n'avez pas besoin de conserver les anciennes analyses :

```sql
UPDATE hospitalization_followup SET "analyseIA" = NULL;
```

### Option 3 : Régénération (Meilleure Option)

Laissez les anciennes analyses et régénérez-les avec le nouveau système :

1. Les anciennes analyses restent en base (même si le format est différent)
2. Les utilisateurs peuvent cliquer sur "Analyser avec IA" pour régénérer
3. La nouvelle analyse remplacera l'ancienne avec le bon format

## Vérification Post-Migration

Après la migration, vérifiez que :

```sql
-- Vérifier le format des analyses
SELECT 
  id, 
  "analyseIA"::text 
FROM hospitalization_followup 
WHERE "analyseIA" IS NOT NULL 
LIMIT 5;
```

## Notes Techniques

- Le type de colonne reste `simple-json` (pas de migration de schéma nécessaire)
- TypeORM gère automatiquement la sérialisation/désérialisation JSON
- Pas d'impact sur les performances
- Rétrocompatibilité : les anciennes analyses peuvent être affichées (avec adaptation frontend)

## Recommandation

Pour une mise en production :
1. ✅ **Créer la migration** de conversion de format
2. ✅ **Tester** sur une copie de la base de données
3. ✅ **Backup** avant la migration
4. ✅ **Exécuter** la migration
5. ✅ **Vérifier** quelques analyses converties
6. ✅ **Informer** les utilisateurs de la possibilité de régénérer les analyses

Pour le développement :
- Option la plus simple : `UPDATE hospitalization_followup SET "analyseIA" = NULL;`
- Toutes les nouvelles analyses utiliseront le bon format






