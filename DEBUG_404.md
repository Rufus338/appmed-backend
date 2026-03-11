# 🔍 Debug 404 - Cannot POST /api/periodic-schedules

## 📖 Qu'est-ce qu'un 404 ?

**404 = "Not Found"** = La route demandée n'existe pas ou n'est pas enregistrée dans le serveur.

Dans votre cas, cela signifie que NestJS **ne trouve pas** la route `POST /api/periodic-schedules`.

---

## 🔍 Causes Possibles

### 1. Le serveur n'a pas été redémarré ⚠️ (Le plus probable)

**Symptôme** : Le serveur tourne mais la nouvelle route n'est pas disponible.

**Solution** :
```bash
# 1. Arrêter le serveur (Ctrl+C)
# 2. Redémarrer
npm run start:dev
```

**Comment vérifier** :
- Regardez les logs au démarrage
- Cherchez "Mapped {/api/periodic-schedules, POST}" dans les logs
- Si vous ne voyez pas cette ligne, le controller n'est pas chargé

---

### 2. Erreur de compilation TypeScript

**Symptôme** : Le serveur démarre mais il y a des erreurs TypeScript.

**Solution** :
```bash
# Vérifier les erreurs de compilation
npm run build

# Ou regarder les logs du serveur au démarrage
npm run start:dev
```

**Erreurs à chercher** :
- `Error: Cannot find module`
- `Type error`
- `Syntax error`
- `Duplicate identifier`

---

### 3. Module non importé dans AppModule

**Vérification** : Vérifiez que `ScheduleModule` est bien dans `app.module.ts`

**Où vérifier** :
```typescript
// src/app.module.ts
imports: [
  // ... autres modules
  ScheduleModule,  // ← Doit être présent
]
```

---

### 4. Controller non déclaré dans PeriodicModule

**Vérification** : Vérifiez que `PeriodicScheduleController` est bien déclaré

**Où vérifier** :
```typescript
// src/schedule/periodic/periodic.module.ts
@Module({
  controllers: [PeriodicScheduleController],  // ← Doit être présent
  providers: [PeriodicScheduleService],
  // ...
})
```

---

### 5. Erreur d'import de dépendances

**Symptôme** : Le module ne peut pas se charger à cause d'une dépendance manquante.

**Solution** : Vérifier les imports dans `periodic.module.ts`

---

## 🛠️ Checklist de Diagnostic

### ✅ Étape 1 : Vérifier la structure

```bash
# Vérifier que les fichiers existent
ls src/schedule/periodic/controllers/periodic-schedule.controller.ts
ls src/schedule/periodic/periodic.module.ts
ls src/schedule/schedule.module.ts
```

### ✅ Étape 2 : Vérifier les imports

**Fichier**: `src/schedule/periodic/periodic.module.ts`
```typescript
import { PeriodicScheduleController } from './controllers/periodic-schedule.controller'; // ← Doit exister

@Module({
  controllers: [PeriodicScheduleController], // ← Doit être présent
  // ...
})
```

**Fichier**: `src/schedule/schedule.module.ts`
```typescript
import { PeriodicModule } from './periodic/periodic.module'; // ← Doit exister

@Module({
  imports: [
    // ...
    PeriodicModule, // ← Doit être présent
  ],
  // ...
})
```

**Fichier**: `src/app.module.ts`
```typescript
import { ScheduleModule } from './schedule/schedule.module'; // ← Doit exister

@Module({
  imports: [
    // ...
    ScheduleModule, // ← Doit être présent
  ],
  // ...
})
```

### ✅ Étape 3 : Vérifier la compilation

```bash
# Compiler le projet pour voir les erreurs
npm run build
```

### ✅ Étape 4 : Redémarrer le serveur

```bash
# 1. Arrêter (Ctrl+C)
# 2. Démarrer
npm run start:dev

# 3. Regarder les logs attentivement
# Cherchez :
# - "Nest application successfully started"
# - "Mapped {/api/periodic-schedules, POST}"
# - Erreurs TypeScript
```

### ✅ Étape 5 : Vérifier les routes enregistrées

**Option 1** : Regarder les logs au démarrage
```
[Nest] INFO  [RoutesResolver] Mapped {/api/periodic-schedules, POST} route
```

**Option 2** : Utiliser Swagger
```
http://localhost:3000/api/docs
```
Cherchez "Programmes Périodiques" dans la liste des endpoints.

---

## 🔧 Solution Rapide

### Si le serveur tourne déjà :

1. **Arrêter le serveur** (Ctrl+C dans le terminal)

2. **Nettoyer et redémarrer** :
```bash
# Option 1 : Simple redémarrage
npm run start:dev

# Option 2 : Nettoyer le cache et redémarrer
rm -rf dist node_modules/.cache
npm run start:dev

# Option 3 : Rebuild complet
npm run build
npm run start:dev
```

3. **Vérifier les logs** :
   - Si vous voyez des erreurs, les corriger
   - Si le serveur démarre sans erreur, chercher "periodic-schedules" dans les logs

---

## 📊 Test Rapide

Après redémarrage, testez :

```bash
# Test 1 : Vérifier que le serveur répond
curl http://localhost:3000/api/health

# Test 2 : Vérifier les routes (si vous avez un endpoint de listing des routes)
# Ou allez sur http://localhost:3000/api/docs pour voir Swagger
```

---

## 🚨 Si ça ne marche toujours pas

### Vérifier les logs détaillés

Activez les logs détaillés dans `main.ts` :

```typescript
const app = await NestFactory.create(AppModule, {
  logger: ['error', 'warn', 'log', 'debug', 'verbose'], // ← Ajouter tous les niveaux
});
```

### Vérifier les dépendances circulaires

Les `forwardRef` sont correctement placés ? Vérifiez :
- `PeriodicModule` utilise `forwardRef(() => StaffModule)`
- `ScheduleModule` utilise `forwardRef(() => StaffModule)`

---

## 💡 Résumé

**404 = Route non trouvée**

**Cause la plus probable** : Le serveur n'a pas été redémarré après l'ajout du module.

**Solution** :
1. ✅ Arrêter le serveur (Ctrl+C)
2. ✅ Redémarrer (npm run start:dev)
3. ✅ Vérifier les logs pour "Mapped {/api/periodic-schedules"
4. ✅ Vérifier Swagger (http://localhost:3000/api/docs)

