# 📖 Guide d'utilisation — Module Pharmacie MediQora

> **Version :** 2.0 — Juillet 2026  
> **Public :** Pharmaciens, Préparateurs, Médecins, Infirmiers, Administrateurs

---

## 🎯 À quoi sert ce module ?

Le module Pharmacie vous permet de gérer l'ensemble du circuit du médicament dans votre établissement :

```
Prescription → Validation → Dispensation → Traçabilité → Facturation
```

Tout est centralisé, tracé, et accessible en quelques clics.

---

## 🧭 Navigation

Le module Pharmacie se trouve dans le menu latéral sous **Pharmacie**. Il contient les onglets suivants :

| Onglet | Rôle | Qui l'utilise ? |
|---|---|---|
| **Tableau de bord** | Vue d'ensemble | Tout le monde |
| **Médicaments** | Catalogue | Pharmacien, Admin |
| **Stocks** | Niveaux de stock | Pharmacien, Préparateur |
| **Dispensations** | Délivrance aux patients | Pharmacien, Préparateur |
| **Ordonnances** | Validation pharmaceutique | Pharmacien |
| **Lots** | Traçabilité des lots | Pharmacien, Admin |
| **Dépôts** | Gestion multi-sites | Admin |
| **Transferts** | Mouvements entre dépôts | Pharmacien |
| **Alertes** | Notifications stock/péremption | Pharmacien |
| **Rapports** | Statistiques | Pharmacien, Admin |

---

## 📊 Tableau de bord

Le tableau de bord vous donne une vue instantanée de l'activité :

- **Ordonnances en attente** — combien d'ordonnances doivent être validées
- **Dispensations du jour** — combien de délivrances ont été faites aujourd'hui
- **Alertes stock** — combien de médicaments sont en stock faible ou en rupture
- **Top médicaments** — les médicaments les plus dispensés

> 💡 **Astuce :** Consultez le tableau de bord chaque matin pour prioriser votre journée.

---

## 💊 Médicaments

### Lister les médicaments

Allez dans l'onglet **Médicaments**. Vous voyez la liste de tous les médicaments de votre catalogue.

- Utilisez la **barre de recherche** pour trouver un médicament par nom ou DCI
- La liste est paginée — utilisez les flèches en bas pour naviguer

### Ajouter un médicament

1. Cliquez sur **+ Nouveau médicament**
2. Remplissez les champs obligatoires :
   - **Nom commercial** (ex : Doliprane)
   - **DCI** (Dénomination Commune Internationale, ex : Paracétamol)
   - **Forme** (comprimé, sirop, injectable...)
   - **Dosage** (ex : 500 mg)
3. Remplissez les champs optionnels : catégorie, voie d'administration, prix, code-barres
4. Cochez **Prescription obligatoire** si le médicament nécessite une ordonnance
5. Cochez **Stupéfiant** ou **Psychotrope** si applicable (traçabilité renforcée)
6. Cliquez sur **Enregistrer**

### Modifier ou supprimer

- Cliquez sur un médicament pour voir ses détails
- Utilisez le bouton **Modifier** pour changer ses informations
- La suppression est réservée aux administrateurs

---

## 📦 Stocks

### Consulter les stocks

L'onglet **Stocks** affiche pour chaque médicament :
- La **quantité disponible**
- La **quantité réservée** (en attente de dispensation)
- Le **seuil minimum** d'alerte
- L'**emplacement** dans la pharmacie
- Le **dépôt** (si multi-dépôt activé)

### Filtrer les stocks faibles

Utilisez le filtre **Stock faible** pour voir uniquement les médicaments dont la quantité est passée sous le seuil minimum.

### Définir un seuil d'alerte

1. Cliquez sur un médicament dans la liste des stocks
2. Définissez un **seuil minimum** (ex : 10 unités)
3. Définissez un **seuil maximum** (optionnel, pour les commandes)
4. Enregistrez

> ⚠️ Quand le stock passe sous le seuil minimum, une **alerte** est générée automatiquement.

---

## 🏥 Dispensations

La dispensation, c'est le moment où vous délivrez un médicament à un patient.

### Créer une dispensation

1. Allez dans **Dispensations** → **+ Nouvelle dispensation**
2. Sélectionnez le **patient**
3. Si la dispensation est liée à une ordonnance, sélectionnez l'**ordonnance**
4. Ajoutez les **lignes de dispensation** (médicament + quantité)
5. Le système sélectionne automatiquement le **meilleur lot** (FEFO : péremption la plus proche)
6. Cliquez sur **Créer**

### Effectuer la dispensation

Une fois la dispensation créée (statut EN_ATTENTE) :
1. Vérifiez les médicaments préparés
2. Cliquez sur **Dispenser**
3. Confirmez

> 🔒 **Stupéfiants :** La quantité délivrée ne peut pas dépasser la quantité prescrite. Une trace est enregistrée dans le registre.

### Historique patient

Pour voir tout l'historique des dispensations d'un patient :
- Allez dans **Dispensations** → filtrez par **Patient**
- Ou depuis la fiche patient → onglet **Pharmacie**

---

## 📋 Ordonnances (Validation pharmaceutique)

C'est ici que le pharmacien valide ou refuse les prescriptions des médecins.

### Valider une ordonnance

1. Allez dans l'onglet **Ordonnances**
2. Vous voyez la liste des ordonnances en attente
3. Cliquez sur **Détail** pour voir chaque ligne
4. Pour chaque ligne :
   - Cliquez sur ✅ **Valider** si le médicament, le dosage et la posologie sont corrects
   - Cliquez sur ❌ **Refuser** si vous estimez qu'il y a un problème (contre-indication, interaction, dosage inapproprié...)
5. En cas de refus, **un motif est obligatoire** — le médecin sera notifié

> 💡 Le système vérifie automatiquement :
> - Les stocks disponibles
> - Les équivalents thérapeutiques (génériques)
> - Les péremptions des lots

---

## 🔢 Lots (Traçabilité)

Un **lot** correspond à une réception physique de médicaments. Chaque lot a :
- Un **numéro de lot** unique
- Une **date de péremption**
- Une **quantité disponible**
- Un **dépôt** de stockage

### Créer un lot

1. Allez dans **Lots** → **+ Nouveau lot**
2. Sélectionnez le **médicament**
3. Sélectionnez le **dépôt** où il sera stocké
4. Entrez le **numéro de lot** (inscrit sur l'emballage)
5. Entrez la **quantité** reçue
6. Entrez la **date de péremption**
7. Entrez la **date de réception**
8. Optionnel : prix d'achat, fournisseur
9. Cliquez sur **Créer**

### Rappel de lot

Si un lot doit être retiré (défaut de fabrication, rappel fournisseur) :
1. Trouvez le lot dans la liste
2. Cliquez sur **Rappeler**
3. Indiquez le **motif** du rappel
4. Confirmez

> 🚫 Un lot rappelé ne peut plus être dispensé.

### FEFO automatique

Lors d'une dispensation, le système choisit automatiquement le lot dont la **péremption est la plus proche** (FEFO : First Expired First Out). Si deux lots ont la même date, le plus ancien est choisi (FIFO). **Vous n'avez rien à faire.**

---

## 🏗️ Dépôts (Multi-site)

Si votre hôpital a plusieurs lieux de stockage (pharmacie centrale, dépôt des urgences, dépôt de pédiatrie...), vous pouvez les gérer ici.

### Créer un dépôt

1. Allez dans **Dépôts** → **+ Nouveau dépôt**
2. Donnez un **nom** (ex : Pharmacie Centrale)
3. Donnez un **code** (ex : PH-CENTRALE)
4. Optionnel : **emplacement** (bâtiment, étage)
5. Cliquez sur **Créer**

> 💡 Un dépôt par défaut "Pharmacie Centrale" est créé automatiquement.

---

## 🔄 Transferts (Inter-dépôts)

Pour déplacer des médicaments d'un dépôt à un autre.

### Créer un transfert

1. Allez dans **Transferts** → **+ Nouveau transfert**
2. Sélectionnez le **dépôt source** (celui qui envoie)
3. Sélectionnez le **dépôt destination** (celui qui reçoit)
4. Ajoutez les **lignes** (médicament + quantité + lot si applicable)
5. Cliquez sur **Créer** (le transfert est en BROUILLON)

### Valider un transfert

1. Vérifiez le transfert
2. Cliquez sur **Valider**
3. Le système décrémente automatiquement le stock du dépôt source et incrémente le dépôt destination

> 🔒 La validation est **transactionnelle** : tout réussit ou tout échoue.

---

## 🚨 Alertes

Les alertes sont générées automatiquement par le système :

| Type | Déclencheur |
|---|---|
| **Stock faible** | Quantité disponible ≤ seuil minimum |
| **Rupture** | Quantité disponible = 0 |
| **Péremption proche** | Un lot périme dans moins de 30 jours |
| **Lot rappelé** | Un lot a été marqué comme rappelé |

### Gérer les alertes

1. Allez dans l'onglet **Alertes**
2. Les alertes non acquittées apparaissent en premier
3. Pour acquitter une alerte, cliquez dessus
4. L'alerte passe en "acquittée" avec votre nom et la date

---

## 📈 Rapports

L'onglet **Rapports** vous donne trois vues :

### Top médicaments
Les médicaments les plus dispensés, par quantité.

### Par service
La consommation de médicaments ventilée par service hospitalier.

### Valorisation
La valeur totale estimée de votre stock (prix d'achat × quantités disponibles).

---

## 🔐 Qui peut faire quoi ?

| Action | Pharmacien | Préparateur | Médecin | Infirmier | Admin | Directeur |
|---|---|---|---|---|---|---|
| Voir médicaments | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Créer/modifier médicament | ✅ | ❌ | ❌ | ❌ | ✅ | ✅ |
| Voir stocks | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Gérer entrées stock | ✅ | ❌ | ❌ | ❌ | ✅ | ✅ |
| Créer dispensation | ✅ | ✅ | ❌ | ❌ | ✅ | ✅ |
| Effectuer dispensation | ✅ | ❌ | ❌ | ❌ | ✅ | ✅ |
| Valider ordonnance | ✅ | ❌ | ❌ | ❌ | ❌ | ✅ |
| Gérer lots | ✅ | ❌ | ❌ | ❌ | ✅ | ✅ |
| Gérer transferts | ✅ | ❌ | ❌ | ❌ | ✅ | ✅ |
| Gérer stupéfiants | ❌ | ❌ | ❌ | ❌ | ✅ | ✅ |
| Rapports | ✅ | ❌ | ❌ | ❌ | ✅ | ✅ |

---

## 🔄 Workflow type : de la prescription à la dispensation

```
1. MÉDECIN
   └─ Crée une ordonnance dans le module Consultation ou Hospitalisation

2. PHARMACIEN
   └─ Ouvre l'onglet "Ordonnances"
   └─ Examine chaque ligne (médicament, dosage, posologie)
   └─ Valide ✅ ou Refuse ❌ (avec motif)
   └─ En cas de rupture, consulte les "Équivalents thérapeutiques"

3. PRÉPARATEUR
   └─ Ouvre "Dispensations" → "+ Nouvelle dispensation"
   └─ Sélectionne le patient et l'ordonnance
   └─ Le système attribue automatiquement le meilleur lot (FEFO)
   └─ Prépare les médicaments

4. PHARMACIEN
   └─ Vérifie la préparation
   └─ Clique sur "Dispenser"
   └─ La facture est générée automatiquement

5. INFIRMIER
   └─ Consulte l'historique des dispensations du patient
   └─ Administre le médicament au patient

6. TRAÇABILITÉ
   └─ Chaque étape est enregistrée (qui, quand, quoi)
   └─ Consultable dans l'historique des mouvements
```

---

## ❓ Questions fréquentes

### Que faire si un médicament est en rupture de stock ?
1. Consultez les **équivalents thérapeutiques** dans la fiche du médicament
2. Si un équivalent existe, le pharmacien peut le proposer au médecin
3. Créez un **transfert** depuis un autre dépôt si disponible

### Comment savoir quels lots vont bientôt périmer ?
Les **alertes de péremption** sont générées automatiquement 30 jours avant la date limite. Consultez l'onglet **Alertes** quotidiennement.

### Un médicament a été rappelé par le fabricant, que faire ?
1. Allez dans l'onglet **Lots**
2. Trouvez le lot concerné
3. Cliquez sur **Rappeler** et indiquez le motif
4. Le lot est immédiatement bloqué — plus aucune dispensation possible

### Puis-je voir l'historique complet d'un patient ?
Oui. Depuis la fiche patient ou l'onglet **Dispensations**, filtrez par patient. Vous verrez toutes les dispensations avec les détails (médicament, quantité, pharmacien, date, lot).

---

> **📌 Pour toute question, contactez l'administrateur de votre établissement.**
