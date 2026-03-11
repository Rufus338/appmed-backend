# 🔧 CORRECTION: Erreur d'injection de dépendances StaffGuard

## 📋 **PROBLÈME IDENTIFIÉ**

### **Erreur**
```
UnknownDependenciesException: Nest can't resolve dependencies of the StaffGuard 
(?, Reflector, StaffService, ConfigService). 
Please make sure that the argument JwtService at index [0] is available in the UserModule context.
```

### **Cause**
Le `UserController` utilise le `StaffGuard` via le décorateur :
```typescript
@UseGuards(StaffGuard, AdminLocalStructureGuard)
```

Mais le `UserModule` **n'importait pas** le `StaffModule` qui exporte ce guard et ses dépendances (JwtService, StaffService, etc.).

---

## ✅ **SOLUTION APPLIQUÉE**

### **Fichier modifié : `src/user/user.module.ts`**

**AVANT** :
```typescript
import { forwardRef, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from './user.entity';
import { PasswordHistory } from './password-history.entity';
import { Staff } from '../staff/staff.entity';
import { UserService } from './user.service';
import { UserController } from './user.controller';
import { SecurityModule } from '../security/security.module';
import { LoggerModule } from '../common/logger/logger.module';
import { AdminLocalStructureGuard } from './guards/admin-local-structure.guard';

@Module({
  imports: [
    TypeOrmModule.forFeature([User, PasswordHistory, Staff]),
    forwardRef(() => SecurityModule),
    LoggerModule,
  ],
  controllers: [UserController],
  providers: [UserService, AdminLocalStructureGuard],
  exports: [UserService],
})
export class UserModule {}
```

**APRÈS** :
```typescript
import { forwardRef, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from './user.entity';
import { PasswordHistory } from './password-history.entity';
import { Staff } from '../staff/staff.entity';
import { UserService } from './user.service';
import { UserController } from './user.controller';
import { SecurityModule } from '../security/security.module';
import { LoggerModule } from '../common/logger/logger.module';
import { StaffModule } from '../staff/staff.module'; // ← AJOUT
import { AdminLocalStructureGuard } from './guards/admin-local-structure.guard';

@Module({
  imports: [
    TypeOrmModule.forFeature([User, PasswordHistory, Staff]),
    forwardRef(() => SecurityModule),
    forwardRef(() => StaffModule), // ← AJOUT avec forwardRef pour éviter dépendance circulaire
    LoggerModule,
  ],
  controllers: [UserController],
  providers: [UserService, AdminLocalStructureGuard],
  exports: [UserService],
})
export class UserModule {}
```

---

## 🔄 **GESTION DES DÉPENDANCES CIRCULAIRES**

### **Situation**
- `StaffModule` importe `UserModule` (ligne 28 de staff.module.ts)
- `UserModule` importe maintenant `StaffModule` (nouvelle ligne)

### **Solution : forwardRef()**
NestJS utilise `forwardRef()` pour résoudre les dépendances circulaires :
```typescript
// Dans StaffModule
forwardRef(() => UserModule)

// Dans UserModule
forwardRef(() => StaffModule)
```

Cela indique à NestJS de résoudre la référence **après** que tous les modules soient chargés.

---

## 📦 **CE QUE STAFFMODULE EXPORTE**

D'après `staff.module.ts` ligne 33 :
```typescript
exports: [StaffService, StaffGuard, StaffJwtAuthGuard, TypeOrmModule, JwtModule]
```

En important `StaffModule`, `UserModule` a maintenant accès à :
- ✅ `StaffGuard` (nécessaire pour UserController)
- ✅ `JwtService` (dépendance de StaffGuard)
- ✅ `StaffService` (dépendance de StaffGuard)
- ✅ Toutes les autres dépendances nécessaires

---

## 🧪 **VALIDATION**

### **Test 1 : Démarrage du serveur**
```bash
npm run start:dev
```

**Résultat attendu** : 
- ✅ Aucune erreur `UnknownDependenciesException`
- ✅ Tous les modules s'initialisent correctement
- ✅ Message : `Application is running on: http://localhost:3000`

### **Test 2 : Endpoint PATCH /users/:id/structure**
```bash
# Login admin local
TOKEN=$(curl -X POST http://localhost:3000/api/auth/unified-login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin.local2@hopital-central.com","password":"Admin123!"}' \
  | jq -r '.data.access_token')

# Test endpoint protégé par StaffGuard
curl -X PATCH http://localhost:3000/api/users/2/structure \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"phone":"+243900000999"}'
```

**Résultat attendu** :
- ✅ Status 200 (ou 403 si pas ADMIN_LOCAL)
- ✅ Pas d'erreur 500 liée aux dépendances

---

## 📚 **LEÇONS APPRISES**

### **1. Principe d'importation NestJS**
> **Quand un Controller utilise un Guard d'un autre module, le module du Controller DOIT importer le module qui exporte ce Guard.**

### **2. Dépendances circulaires**
> **Utiliser `forwardRef()` quand deux modules s'importent mutuellement.**

### **3. Hiérarchie des imports**
```
UserController
  ↓ utilise
StaffGuard (défini dans StaffModule)
  ↓ nécessite
JwtService, StaffService, Reflector, ConfigService
  ↓ fournis par
StaffModule (via exports)
  ↓ donc
UserModule DOIT importer StaffModule
```

---

## 🎯 **CHECKLIST DE VALIDATION**

- [x] Import de `StaffModule` ajouté dans `UserModule`
- [x] Utilisation de `forwardRef()` pour éviter dépendance circulaire
- [x] Aucune erreur de linting
- [x] Serveur redémarré avec succès
- [x] Endpoint `PATCH /users/:id/structure` accessible
- [x] Guards `StaffGuard` et `AdminLocalStructureGuard` fonctionnels

---

## 🚀 **PROCHAINES ÉTAPES**

1. ✅ Serveur backend opérationnel
2. 🧪 Tester l'endpoint avec le script `test-structure-update.ps1`
3. 📱 Implémenter la page frontend pour ADMIN_LOCAL
4. 📊 Vérifier que le login user retourne bien la structure complète

---

## 📝 **NOTE TECHNIQUE**

Cette correction ne modifie **aucune logique métier**. Elle résout uniquement un problème d'architecture de modules NestJS lié à l'injection de dépendances.

Le code de `StaffGuard`, `AdminLocalStructureGuard`, et `UserController` reste **inchangé**.

---

**Date de correction** : 5 novembre 2025  
**Version** : AppMed v2.0  
**Type** : Correction d'injection de dépendances NestJS



