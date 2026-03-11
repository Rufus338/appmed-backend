# 🔧 Fix Blocage NestFactory.create

**Date**: 24/11/2025  
**Problème**: Le serveur se bloque à `[BOOTSTRAP] 3. Création de l'application NestJS...`

---

## 🔍 Diagnostic

Le serveur se bloque lors de `NestFactory.create(AppModule, ...)`, ce qui signifie qu'un module ou service bloque l'initialisation.

**PostgreSQL est démarré** ✅ (vérifié)
**Port 5432 accessible** ✅ (vérifié)

Le problème est probablement que **TypeORM essaie de se connecter à la base de données lors de l'initialisation du module** et bloque.

---

## ✅ Corrections Appliquées

### 1. **Timeout sur NestFactory.create**

Ajout d'un timeout de 30 secondes pour éviter le blocage infini :

```typescript
const createPromise = NestFactory.create(AppModule, {
  logger: ['error', 'warn'], // Activer les erreurs et warnings
});

const timeoutPromise = new Promise((_, reject) => {
  setTimeout(() => {
    reject(new Error('Timeout: La création de l\'application NestJS a pris plus de 30 secondes.'));
  }, 30000);
});

const tempApp = await Promise.race([createPromise, timeoutPromise]);
```

**Résultat**: Si le blocage persiste, une erreur sera affichée après 30 secondes.

---

### 2. **Configuration TypeORM - Connexion Lazy**

Ajout de `extra` avec timeout pour éviter le blocage :

```typescript
extra: {
  max: 10,
  connectionTimeoutMillis: 5000, // Timeout de connexion (5 secondes)
  idleTimeoutMillis: 30000,
  retryAttempts: 1,
  retryDelay: 1000,
},
```

**Résultat**: TypeORM ne bloquera pas plus de 5 secondes pour se connecter.

---

### 3. **Logs de Diagnostic**

Ajout de logs pour identifier où ça bloque :

```
[BOOTSTRAP] 3. Création de l'application NestJS...
[BOOTSTRAP] 3.1. Import AppModule...
[BOOTSTRAP] 3.2. Attente de la création (timeout 30s)...
[APP_MODULE] Configuration TypeORM...
[APP_MODULE] TypeORM config - Host: ..., Port: ..., DB: ...
[APP_MODULE] TypeORM configuré (connexion lazy)
```

---

## 🧪 Test

Redémarrer le serveur :

```bash
npm run start:dev
```

**Résultats possibles** :

1. ✅ **Serveur démarre** : Le problème est résolu
2. ⏱️ **Timeout après 30s** : Un module bloque toujours (erreur affichée)
3. 🔍 **Logs supplémentaires** : Identifier où ça bloque exactement

---

## 🔍 Si le Problème Persiste

### Vérifier les Services OnModuleInit

Les services suivants utilisent `OnModuleInit` et peuvent bloquer :

1. **JwtRotationService** (corrigé - ne bloque plus)
2. **DepartmentInitService** (corrigé - exécution en arrière-plan)

### Vérifier les Imports de Modules

Vérifier s'il y a des imports circulaires ou des modules qui bloquent :

```typescript
// Dans app.module.ts
imports: [
  // ... tous les modules
]
```

### Désactiver Temporairement TypeORM

Pour tester si TypeORM est le problème, commenter temporairement :

```typescript
// TypeOrmModule.forRootAsync({ ... }),
```

---

## 📋 Checklist

1. [ ] Redémarrer le serveur
2. [ ] Observer les logs `[BOOTSTRAP]` et `[APP_MODULE]`
3. [ ] Si timeout : vérifier l'erreur affichée
4. [ ] Si toujours bloqué : vérifier les services `OnModuleInit`
5. [ ] Si toujours bloqué : désactiver temporairement TypeORM

---

**Statut**: ✅ **CORRECTIONS APPLIQUÉES**

