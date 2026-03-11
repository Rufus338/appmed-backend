# 📋 Guide d'Utilisation - Système de Messages Interstructure (Approche Hybride)

## 🎯 Vue d'Ensemble

Le système de messages interstructure permet la communication entre différentes structures de santé avec deux modes de fonctionnement :

### **1. AVIS** - Demande d'Avis Médical
- ✅ Partage automatique d'un **résumé médical JSON**
- ✅ Pas de copie de données
- ✅ Réponse directement dans le message
- ✅ Données restent chez la structure d'origine

### **2. TRANSFERT** - Transfert Complet de Patient
- ✅ Copie complète du dossier médical
- ✅ Patient marqué comme "transféré" dans la structure d'origine
- ✅ Traçabilité complète maintenue
- ✅ Nouveau patient créé dans la structure receveuse

---

## 👥 Permissions par Rôle

### Qui peut faire quoi ?

| Action | ADMIN_LOCAL | MEDECIN | SECRETAIRE | INFIRMIER |
|--------|-------------|---------|------------|-----------|
| **Créer un message** (TRANSFERT/AVIS) | ✅ | ✅ | ❌ | ❌ |
| **Répondre à un AVIS** | ✅ | ✅ | ❌ | ❌ |
| **Accepter/Refuser** | ✅ | ✅ | ❌ | ❌ |
| **Lire les messages** | ✅ | ✅ | ✅ | ✅ |

### 🔐 Protection de la Confidentialité

**IMPORTANT** : La structure receveuse **NE VOIT JAMAIS** les informations du personnel de la structure émettrice.

❌ **Jamais partagé :**
- Nom des médecins
- Email/téléphone du staff
- Identité des infirmiers
- Relations staff-consultation/examen

✅ **Partagé :**
- Données médicales du patient
- Diagnostics et traitements
- Résultats d'examens
- Nom de la structure et département (sans le staff)

---

## 📡 Endpoints API

### Base URL : `/transfers`
Tous les endpoints nécessitent une authentification (StaffGuard)

---

## 🔍 1. Lister les Structures Disponibles

**Endpoint :** `GET /transfers/available-structures`

**Description :** Récupère la liste de toutes les structures actives (sauf la vôtre) pour pouvoir leur envoyer des messages.

**Réponse :**
```json
[
  {
    "id": 2,
    "legalName": "Centre Hospitalier de Kinshasa",
    "structureType": "HOSPITAL",
    "city": "Kinshasa",
    "country": "RDC",
    "phone": "+243 123 456 789",
    "address": "123 Avenue de la Paix",
    "email": "contact@chk.cd",
    "website": "https://chk.cd",
    "specialties": "Cardiologie, Pédiatrie",
    "services": "Urgences 24/7, Chirurgie"
  }
]
```

---

## 📨 2. Créer un Message (AVIS ou TRANSFERT)

**Endpoint :** `POST /transfers`

### Pour une Demande d'AVIS

```json
{
  "receiverUserId": 2,
  "patientId": 123,
  "type": "AVIS",
  "subject": "Avis spécialisé en cardiologie",
  "content": "Patient présente des symptômes cardiaques. Besoin d'un avis spécialisé.",
  "receiverStaffId": 45  // Optionnel : cibler un médecin spécifique
}
```

**Ce qui se passe automatiquement :**
- ✅ Un résumé médical complet est généré
- ✅ Inclut : infos patient, consultations récentes, examens, ordonnances, hospitalisations
- ✅ Stocké dans `sharedMedicalData`
- ✅ Notification envoyée à la structure receveuse

### Pour un TRANSFERT

```json
{
  "receiverUserId": 3,
  "patientId": 123,
  "type": "TRANSFERT",
  "subject": "Transfert pour soins spécialisés",
  "content": "Patient nécessite des soins que nous ne pouvons pas fournir."
}
```

**Ce qui se passe :**
- ✅ Message créé avec statut PENDING
- ✅ Pas de copie automatique (attend l'acceptation)

---

## 📥 3. Consulter les Messages

### Messages Reçus
**Endpoint :** `GET /transfers/incoming`

### Messages Envoyés
**Endpoint :** `GET /transfers/outgoing`

### Tous les Messages
**Endpoint :** `GET /transfers`

**Réponse :**
```json
{
  "incoming": [...],
  "outgoing": [...],
  "total": 15
}
```

---

## 💬 4. Répondre à un AVIS

**Endpoint :** `POST /transfers/:id/respond-avis`

**Body :**
```json
{
  "diagnostic": "Insuffisance cardiaque congestive",
  "recommandations": "Traitement diurétique et suivi régulier",
  "traitementPropose": "Furosémide 40mg 2x/jour",
  "needsTransfer": true,
  "urgency": "high"
}
```

**Ce qui se passe :**
- ✅ Réponse stockée dans `avisResponse`
- ✅ Statut du message → COMPLETED
- ✅ Notification envoyée à l'émetteur
- ✅ L'émetteur peut voir la réponse dans le message

---

## ✅ 5. Accepter/Refuser un Message

**Endpoint :** `PATCH /transfers/:id/status`

### Accepter un AVIS
```json
{
  "status": "ACCEPTED"
}
```
→ Simple mise à jour du statut

### Accepter un TRANSFERT
```json
{
  "status": "ACCEPTED"
}
```

**Ce qui se passe AUTOMATIQUEMENT :**
1. ✅ Copie complète du patient vers la nouvelle structure
2. ✅ Copie des 20 dernières consultations
3. ✅ Copie des 20 derniers examens
4. ✅ Copie des 10 dernières ordonnances
5. ✅ Copie des 5 dernières hospitalisations
6. ✅ Patient d'origine marqué comme `isTransferred = true`
7. ✅ Métadonnées du transfert enregistrées
8. ✅ Liens de traçabilité créés

### Refuser un Message
```json
{
  "status": "REJECTED"
}
```

---

## 📊 6. Obtenir le Résumé Médical d'un Patient

**Endpoint :** `GET /transfers/patient/:patientId/medical-summary`

**Réponse :**
```json
{
  "patientInfo": {
    "age": 45,
    "bloodType": "A+",
    "allergies": "Pénicilline",
    "antecedentsMedicaux": "Diabète type 2, Hypertension"
  },
  "consultations": [
    {
      "date": "2024-01-15T10:00:00Z",
      "motif": "Douleurs thoraciques",
      "diagnostic": "Angine de poitrine",
      "traitement": "Nitroglycérine sublingual"
    }
  ],
  "examens": [...],
  "ordonnances": [...],
  "hospitalisations": [...]
}
```

---

## 🔄 Flux de Travail Complet

### Scénario 1 : Demande d'AVIS

```
1. Structure A → POST /transfers (type: AVIS)
   ↓ Résumé médical généré automatiquement
   
2. Structure B → GET /transfers/incoming
   ↓ Consulte le résumé dans sharedMedicalData
   
3. Structure B → POST /transfers/:id/respond-avis
   ↓ Envoie diagnostic et recommandations
   
4. Structure A → GET /transfers/outgoing
   ↓ Lit la réponse dans avisResponse
```

### Scénario 2 : TRANSFERT de Patient

```
1. Structure A → POST /transfers (type: TRANSFERT)
   ↓ Message créé avec statut PENDING
   
2. Structure B → GET /transfers/incoming
   ↓ Consulte la demande
   
3. Structure B → PATCH /transfers/:id/status { status: "ACCEPTED" }
   ↓ TRANSFERT AUTOMATIQUE DÉCLENCHÉ
   ↓ Copie complète du dossier
   ↓ Patient marqué comme transféré
   
4. Structure B → Nouveau patient créé avec tous ses dossiers
```

---

## 📈 Traçabilité du Transfert

### Dans l'entité Patient (structure d'origine)
```typescript
{
  isTransferred: true,
  transferredToStructure: 3,  // ID de la structure receveuse
  lastTransferDate: "2024-01-15T14:30:00Z",
  lastTransferBy: 12,  // ID du staff
  transferMessageId: 45
}
```

### Dans l'entité Patient (structure receveuse)
```typescript
{
  transferredFromStructure: 1,  // ID de la structure d'origine
  originalPatientId: 123,  // ID du patient d'origine
  transferMessageId: 45
}
```

### Dans le Message
```typescript
{
  transferredPatientId: 456,  // Nouveau patient créé
  originalPatientId: 123,
  transferMetadata: {
    copiedConsultations: 15,
    copiedExamens: 12,
    copiedOrdonnances: 8,
    copiedHospitalizations: 3,
    transferReason: "Transfert pour soins spécialisés"
  }
}
```

---

## 🔐 Sécurité

- ✅ Tous les endpoints protégés par `StaffGuard`
- ✅ Un staff ne peut voir que les messages de sa structure
- ✅ Pas d'accès direct aux données d'autres structures
- ✅ Traçabilité complète de tous les transferts

---

## 🎯 Résumé des Différences

| Aspect | AVIS | TRANSFERT |
|--------|------|-----------|
| **Partage de données** | Résumé JSON automatique | Aucun (avant acceptation) |
| **Copie du dossier** | ❌ Non | ✅ Oui (après acceptation) |
| **Réponse** | Dans le message | Via statut |
| **Patient d'origine** | Non modifié | Marqué "transféré" |
| **Nouveau patient** | ❌ Non créé | ✅ Créé dans structure receveuse |
| **Traçabilité** | Minimale | Complète |

---

## 📞 Support

Pour toute question, consultez la documentation du module ou contactez l'équipe technique.

