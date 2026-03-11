# 💾 Solutions pour Base de Données Locale (Mode Offline)

## 🎯 Objectif
Permettre à l'application de fonctionner hors ligne avec une base de données locale pour **Patients** et **Consultations**, puis synchroniser avec Neon quand la connexion revient.

## ❓ Question Importante: Comment l'application accède-t-elle à la base hors ligne ?

**Réponse**: Une **couche de routage automatique** redirige toutes les requêtes vers SQLite (offline) ou PostgreSQL (online) de manière transparente. Le code métier ne change pas !

👉 **Voir le document détaillé**: `ARCHITECTURE_OFFLINE_ROUTING.md` pour l'implémentation complète.

---

## 📋 Approches Possibles

### **Option 1: SQLite Local + Synchronisation Bidirectionnelle** ⭐ (Recommandée)

#### Principe
- **Backend**: Utiliser SQLite comme base locale + PostgreSQL (Neon) comme base cloud
- **TypeORM**: Supporte plusieurs connexions simultanées
- **Service de Sync**: Synchronisation automatique quand la connexion revient

#### Architecture
```
┌─────────────────┐
│   Application   │
└────────┬────────┘
         │
    ┌────┴────┐
    │         │
┌───▼───┐ ┌──▼────────┐
│SQLite │ │ PostgreSQL│
│Local  │ │  (Neon)   │
└───┬───┘ └───────────┘
    │         │
    └────┬────┘
         │
    [Service Sync]
```

#### Avantages ✅
- ✅ **Performance locale**: Très rapide (pas de latence réseau)
- ✅ **Fonctionne 100% offline**: Pas besoin d'internet
- ✅ **TypeORM natif**: Supporte déjà SQLite
- ✅ **Synchronisation flexible**: Bidirectionnelle avec résolution de conflits
- ✅ **Données persistantes**: Stockage local fiable
- ✅ **Pas de changement frontend**: Tout se passe au backend

#### Inconvénients ❌
- ❌ **Complexité**: Gestion de 2 bases + sync
- ❌ **Résolution de conflits**: Nécessite une stratégie claire
- ❌ **Stockage limité**: SQLite peut devenir lourd avec beaucoup de données
- ❌ **Migration**: Nécessite une migration des données existantes

#### Implémentation
```typescript
// Configuration TypeORM avec 2 connexions
TypeOrmModule.forRootAsync({
  name: 'local', // Connexion SQLite locale
  useFactory: () => ({
    type: 'sqlite',
    database: './data/appmed-local.db',
    entities: [Patient, Consultation],
    synchronize: true, // Pour développement
  }),
}),
TypeOrmModule.forRootAsync({
  name: 'cloud', // Connexion Neon
  useFactory: (configService: ConfigService) => ({
    type: 'postgres',
    // ... configuration Neon existante
  }),
}),
```

---

### **Option 2: IndexedDB (Frontend) + Service Worker**

#### Principe
- **Frontend**: Utiliser IndexedDB pour stocker patients/consultations localement
- **Service Worker**: Intercepter les requêtes API et servir depuis le cache
- **Sync**: Synchronisation automatique avec le backend

#### Architecture
```
┌─────────────────┐
│   React App     │
│  (Frontend)     │
└────────┬────────┘
         │
    ┌────┴────┐
    │        │
┌───▼───┐ ┌──▼────────┐
│Indexed│ │  API      │
│  DB   │ │  Backend  │
└───┬───┘ └───────────┘
    │         │
    └────┬────┘
         │
  [Service Worker]
```

#### Avantages ✅
- ✅ **PWA Ready**: Transforme l'app en Progressive Web App
- ✅ **Expérience utilisateur**: Fonctionne même si le backend est down
- ✅ **Pas de changement backend**: Backend reste inchangé
- ✅ **Cache intelligent**: Service Worker gère automatiquement

#### Inconvénients ❌
- ❌ **Limite de stockage**: IndexedDB limité (quelques GB)
- ❌ **Complexité frontend**: Plus de logique côté client
- ❌ **Sécurité**: Données sensibles stockées côté client
- ❌ **Synchronisation complexe**: Gestion des conflits côté frontend

---

### **Option 3: Base Hybride avec Fallback Automatique**

#### Principe
- **Backend**: Détecte automatiquement la connexion
- **Mode Online**: Utilise Neon directement
- **Mode Offline**: Bascule automatiquement vers SQLite local
- **Sync**: Synchronisation en arrière-plan quand la connexion revient

#### Architecture
```
┌─────────────────┐
│   Application   │
└────────┬────────┘
         │
    ┌────┴────┐
    │         │
┌───▼───┐ ┌──▼────────┐
│SQLite │ │ PostgreSQL│
│Local  │ │  (Neon)   │
└───┬───┘ └───────────┘
    │         │
    └────┬────┘
         │
  [Connection Manager]
  - Détecte online/offline
  - Bascule automatiquement
  - Sync en arrière-plan
```

#### Avantages ✅
- ✅ **Transparent**: L'application fonctionne sans interruption
- ✅ **Automatique**: Pas d'intervention utilisateur
- ✅ **Robuste**: Gestion des pannes réseau
- ✅ **Performance**: Local quand offline, cloud quand online

#### Inconvénients ❌
- ❌ **Complexité élevée**: Gestion de 2 bases + détection réseau
- ❌ **État de sync**: Nécessite un système de tracking
- ❌ **Résolution de conflits**: Plus complexe avec bascule automatique

---

### **Option 4: Queue de Synchronisation (Simple)**

#### Principe
- **Backend**: Queue locale (fichier JSON ou SQLite) pour les opérations offline
- **Mode Online**: Traite immédiatement
- **Mode Offline**: Stocke dans la queue
- **Sync**: Traite la queue quand la connexion revient

#### Architecture
```
┌─────────────────┐
│   Application   │
└────────┬────────┘
         │
    ┌────┴────┐
    │        │
┌───▼───┐ ┌──▼────────┐
│ Queue │ │ PostgreSQL│
│Local  │ │  (Neon)   │
└───┬───┘ └───────────┘
    │         │
    └────┬────┘
         │
  [Queue Processor]
```

#### Avantages ✅
- ✅ **Simple**: Implémentation rapide
- ✅ **Léger**: Pas besoin de dupliquer toute la base
- ✅ **Fiable**: Garantit que toutes les opérations sont traitées

#### Inconvénients ❌
- ❌ **Lecture limitée**: Ne permet pas de lire les données offline
- ❌ **Pas de cache**: Doit toujours accéder à Neon pour lire
- ❌ **Expérience utilisateur**: Moins fluide en mode offline

---

## 🎯 Recommandation: **Option 1 (SQLite + Sync)**

### Pourquoi ?
1. ✅ **Meilleur compromis**: Performance + fonctionnalité + simplicité
2. ✅ **TypeORM natif**: Supporte déjà SQLite
3. ✅ **Expérience utilisateur**: Fonctionne 100% offline
4. ✅ **Scalable**: Peut être étendu à d'autres entités

### Plan d'Implémentation

#### Phase 1: Configuration SQLite
- [ ] Ajouter connexion SQLite à TypeORM
- [ ] Créer entités locales (Patient, Consultation)
- [ ] Configurer migrations SQLite

#### Phase 2: Service de Synchronisation
- [ ] Créer `SyncService` pour gérer la sync
- [ ] Implémenter détection online/offline
- [ ] Créer système de tracking des changements

#### Phase 3: Résolution de Conflits
- [ ] Stratégie de résolution (Last Write Wins ou Manual)
- [ ] Système de versioning
- [ ] Interface pour résoudre les conflits

#### Phase 4: Tests & Optimisation
- [ ] Tests offline/online
- [ ] Performance de la sync
- [ ] Gestion des erreurs

---

## 📊 Comparaison Rapide

| Critère | Option 1 (SQLite) | Option 2 (IndexedDB) | Option 3 (Hybride) | Option 4 (Queue) |
|---------|------------------|---------------------|-------------------|------------------|
| **Complexité** | Moyenne | Élevée | Très élevée | Faible |
| **Performance Offline** | ⭐⭐⭐⭐⭐ | ⭐⭐⭐⭐ | ⭐⭐⭐⭐⭐ | ⭐⭐ |
| **Lecture Offline** | ✅ Oui | ✅ Oui | ✅ Oui | ❌ Non |
| **Écriture Offline** | ✅ Oui | ✅ Oui | ✅ Oui | ✅ Oui |
| **Synchronisation** | ✅ Bidirectionnelle | ✅ Bidirectionnelle | ✅ Bidirectionnelle | ✅ Unidirectionnelle |
| **Temps d'implémentation** | 2-3 semaines | 3-4 semaines | 4-5 semaines | 1 semaine |

---

## 🚀 Prochaines Étapes

1. **Choisir l'option** qui correspond le mieux à vos besoins
2. **Définir la portée**: Quelles entités doivent être offline ? (Patients, Consultations, etc.)
3. **Stratégie de sync**: Fréquence, résolution de conflits, etc.
4. **Implémentation**: Commencer par la Phase 1

---

## 💡 Questions à Considérer

1. **Quelle est la fréquence d'utilisation offline ?**
   - Si rare → Option 4 (Queue) suffit
   - Si fréquente → Option 1 (SQLite)

2. **Combien de données doivent être disponibles offline ?**
   - Si peu → Option 2 (IndexedDB)
   - Si beaucoup → Option 1 (SQLite)

3. **Quel est le budget temps ?**
   - Si court → Option 4 (Queue)
   - Si moyen → Option 1 (SQLite)

4. **Besoin de PWA ?**
   - Si oui → Option 2 (IndexedDB)
   - Si non → Option 1 (SQLite)

---

**Quelle option préférez-vous ? Je peux commencer l'implémentation dès que vous avez choisi !** 🚀

