# 💊 Guide utilisateur — Pharmacie MediQora v2.1

> **Conçu pour des pharmaciens, pas des informaticiens.**  
> L'objectif : traiter plus de patients en moins de clics, sans erreur.

**🆕 Nouveautés v2.1 (Juillet 2026) :**
- File de Travail connectée aux vraies données (plus de mock)
- Validation ordonnance : 1 clic
- Dispensation : 1 clic, lot FEFO automatique
- Pagination sur lots et alertes
- Transferts inter-dépôts transactionnels
- Facturation automatique à chaque dispensation

---

## 🧠 Philosophie

| Principe | Application |
|---|---|
| **Moins de clics = moins d'erreurs** | Le logiciel décide, vous validez |
| **1 écran pour 90% du travail** | La **File de Travail** centralise vos tâches quotidiennes |
| **Les décisions automatiques** | FEFO, alerte interactions, substitutions : le système propose |
| **Le complexe est masqué** | Catalogue, dépôts, rapports → paramètres d'administration |
| **Wizards pour les opérations longues** | Réception, transfert, inventaire → guidé étape par étape |

---

## 🏠 L'écran principal : la File de Travail

Quand vous ouvrez la pharmacie, vous voyez **un seul écran** divisé en trois colonnes :

```
┌──────────────────────────────────────────────────────────────────┐
│  🔔 3 alertes stock    📋 5 ordonnances en attente               │
├──────────────────┬──────────────────┬────────────────────────────┤
│   À FAIRE        │   EN COURS       │   TERMINÉ AUJOURD'HUI      │
│                  │                  │                            │
│  📋 Ordo #1204   │  💊 Prep #56     │  ✅ Ordo #1201             │
│  Dr. Mukadi      │  Patient Kasongo │  09:15 - Paracétamol       │
│  Paracétamol     │  Paracétamol     │                            │
│  Amoxicilline    │  500mg x20       │  ✅ Prep #54               │
│  [Valider]       │  [Dispenser]     │  08:30 - Amoxicilline      │
│                  │                  │                            │
│  📋 Ordo #1205   │                  │  ✅ Transfert #12          │
│  Dr. Kalonda     │                  │  07:45 - Urgences          │
│  Ibuprofène      │                  │                            │
│  [Valider]       │                  │                            │
│                  │                  │                            │
├──────────────────┴──────────────────┴────────────────────────────┤
│  + Nouvelle dispensation    📦 Réception    🔄 Transfert          │
└──────────────────────────────────────────────────────────────────┘
```

### Ce que vous faites depuis cet écran :

| Action | Combien de clics |
|---|---|
| Valider une prescription | **1 clic** (bouton Valider) |
| Refuser une prescription | **2 clics** (Refuser → saisir le motif) |
| Dispenser | **1 clic** (bouton Dispenser) |
| Créer une dispensation rapide | **3 clics** (+ Nouvelle → patient → médicament → OK) |
| Voir les alertes | **0 clic** (visibles en haut) |
| Acquitter une alerte | **1 clic** |

---

## 📋 Colonne « À FAIRE »

Tout ce qui attend votre action apparaît ici automatiquement :

- **Ordonnances à valider** — prescrites par les médecins
- **Préparations prêtes** — préparées, en attente de votre vérification

Chaque carte montre :
- Le nom du patient
- Le médecin prescripteur
- Les médicaments avec dosage
- Un **bouton d'action** (Valider / Refuser / Dispenser)

> 💡 **Rien à chercher, rien à filtrer.** Ce qui doit être fait apparaît ici.

---

## ✅ Colonne « TERMINÉ AUJOURD'HUI »

L'historique de votre journée. Pour retrouver rapidement ce qui a été fait et par qui.

---

## ➕ Barre d'actions rapides

| Bouton | Usage |
|---|---|
| **+ Nouvelle dispensation** | Médicament sans ordonnance (vente libre) |
| **📦 Réception** | Wizard de réception de livraison |
| **🔄 Transfert** | Wizard de transfert inter-dépôts |

---

## 🧙 Wizards (opérations guidées)

### 📦 Réceptionner une livraison

```
Étape 1 → Scanner ou sélectionner le bon de livraison
Étape 2 → Scanner les codes-barres ou saisir les quantités
Étape 3 → Vérification automatique (quantités, péremptions, prix)
Étape 4 → Confirmation → lots créés, stock mis à jour
```

> 🤖 Le système crée les lots, détecte les anomalies (péremption trop courte, prix incohérent) et vous alerte.

### 🔄 Transférer des médicaments

```
Étape 1 → Sélectionner dépôt source et destination
Étape 2 → Scanner ou sélectionner les médicaments
Étape 3 → Confirmation → stocks ajustés automatiquement
```

### 🔍 Inventaire

```
Étape 1 → Sélectionner le dépôt
Étape 2 → Scanner chaque médicament présent
Étape 3 → Le système compare avec le stock théorique
Étape 4 → Valider ou corriger les écarts
```

---

## 🤖 Ce que le système fait automatiquement

| Décision automatique | Déclencheur |
|---|---|
| **Choix du lot (FEFO)** | À chaque dispensation — lot le plus proche de la péremption |
| **Alerte interaction** | Deux médicaments prescrits incompatibles → badge rouge |
| **Alerte allergie** | Patient allergique au médicament prescrit → badge rouge |
| **Alerte péremption** | Lot périme dans moins de 30 jours → notification |
| **Alerte stock faible** | Quantité sous le seuil → badge orange |
| **Proposition substitution** | Médicament en rupture → suggestion d'équivalent |
| **Création facture** | À chaque dispensation → automatique |
| **Historique mouvements** | Chaque entrée/sortie/transfert → enregistré |

> 🎯 **Vous n'avez rien à faire.** Si le système détecte un problème, il vous le signale. Sinon, tout roule.

---

## ⚙️ Paramètres (Administration)

Fonctions de configuration, utilisées occasionnellement. Regroupées dans **Paramètres > Pharmacie** :

| Section | Usage | Fréquence |
|---|---|---|
| **Catalogue médicaments** | Ajouter/modifier un médicament | Rare |
| **Règles de substitution** | Définir générique/équivalent/alternatif | Rare |
| **Dépôts** | Gérer les lieux de stockage | Exceptionnel |
| **Seuils d'alerte** | Stock min/max par médicament | Occasionnel |
| **Rapports** | Consommation, valorisation, mouvements | Hebdomadaire |

---

## 🔐 Qui peut faire quoi ?

| Rôle | File de Travail | Valider | Dispenser | Paramètres |
|---|---|---|---|---|
| **Pharmacien** | ✅ Tout | ✅ | ✅ | ⚙️ Catalogue, Substitutions |
| **Préparateur** | ✅ Préparations | ❌ | ❌ | ❌ |
| **Médecin** | ✅ (lecture) | ❌ | ❌ | ❌ |
| **Infirmier** | ✅ (lecture) | ❌ | ❌ | ❌ |
| **Admin** | ✅ Tout | ✅ | ✅ | ⚙️ Tout |
| **Directeur** | ✅ Tout | ✅ | ✅ | ⚙️ Tout |

---

## 🔄 Journée type d'un pharmacien

```
08:00  Ouvrir la pharmacie
       → File de Travail : 5 ordonnances à valider, 2 alertes stock

08:05  Valider les ordonnances (1 clic par ligne)
       → Passent dans « Terminé aujourd'hui »

08:15  Le préparateur crée les dispensations
       → Lots attribués automatiquement (FEFO)

08:30  Vérifier et dispenser (1 clic)
       → Passent dans « Terminé aujourd'hui »

09:00  Réceptionner une livraison (Wizard)
       → Scanner, lots créés automatiquement

10:00  Acquitter les alertes (1 clic)
       → Commander les médicaments en stock faible
```

---

## ❓ Questions fréquentes

**Un médicament est en rupture. Que faire ?**  
→ Le système propose automatiquement un équivalent. Validez ou ignorez.

**Comment savoir quels lots vont périmer ?**  
→ Les alertes apparaissent en haut de la File de Travail, 30 jours avant.

**Un lot doit être rappelé.**  
→ Paramètres > Lots > cliquer sur « Rappeler ». Le lot est immédiatement bloqué.

**Voir l'historique d'un patient ?**  
→ Colonne « Terminé aujourd'hui » ou fiche patient > Pharmacie.

---

> **📌 Le meilleur logiciel est celui qu'on oublie. Il fait le travail. Vous soignez.**
