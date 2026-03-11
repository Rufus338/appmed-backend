# 🔒 Sécurité et Permissions - Messages Interstructure

## 📋 Vue d'Ensemble

Le système de messages interstructure implémente **deux niveaux de sécurité critiques** :

1. **Contrôle des permissions** par rôle
2. **Confidentialité des données** du personnel médical

---

## 👥 Permissions par Rôle

### Matrice des Permissions

| Action | ADMIN_LOCAL | MEDECIN | SECRETAIRE | INFIRMIER | LABO |
|--------|-------------|---------|------------|-----------|------|
| **Créer un message** (TRANSFERT/AVIS) | ✅ | ✅ | ❌ | ❌ | ❌ |
| **Répondre à un AVIS** | ✅ | ✅ | ❌ | ❌ | ❌ |
| **Accepter/Refuser** | ✅ | ✅ | ❌ | ❌ | ❌ |
| **Lire les messages** | ✅ | ✅ | ✅ | ✅ | ❌ |

### Justification des Permissions

#### ✅ ADMIN_LOCAL & MEDECIN
**Peuvent :**
- Créer des demandes de transfert ou d'avis
- Répondre aux demandes d'avis
- Accepter ou refuser les transferts entrants

**Raison :** Ce sont les seuls ayant l'autorité médicale et administrative pour prendre ces décisions critiques.

#### ✅ SECRETAIRE & INFIRMIER
**Peuvent :**
- Consulter les messages (lecture seule)
- Voir les notifications

**Raison :** Besoin d'être informés pour la coordination des soins, mais sans pouvoir de décision sur les transferts.

#### ❌ LABO
**Ne peuvent pas :**
- Accéder aux messages interstructure

**Raison :** Pas impliqués dans les décisions de transfert de patients.

---

## 🔐 Protection de la Confidentialité du Staff

### Principe Fondamental

⚠️ **RÈGLE ABSOLUE** : La structure receveuse **NE DOIT JAMAIS** voir les informations du personnel de la structure émettrice.

### Données JAMAIS Partagées

Lors d'un transfert ou d'une demande d'avis, les informations suivantes sont **STRICTEMENT CONFIDENTIELLES** :

❌ **Identité des médecins** (nom, prénom, email)  
❌ **Identité des infirmiers**  
❌ **Numéros de téléphone du staff**  
❌ **Identifiants internes du personnel**  
❌ **Relations staff-consultation**  
❌ **Relations staff-examen**  
❌ **Relations staff-ordonnance**  
❌ **Relations staff-hospitalisation**

### Implémentation Technique

#### 1. Dans le Résumé Médical (AVIS)

```typescript
// ✅ BON - Données partagées
consultations: [{
  date: "2024-01-15",
  motif: "Douleurs thoraciques",
  diagnostic: "Angine de poitrine",
  traitement: "Nitroglycérine"
  // ❌ PAS de staff.nom, staff.id, staff.email
}]

// ❌ MAUVAIS - Ne JAMAIS faire ceci
consultations: [{
  date: "2024-01-15",
  medecin: "Dr. Jean Dupont",  // ❌ INTERDIT
  staffId: 12,                  // ❌ INTERDIT
  staff: {...}                  // ❌ INTERDIT
}]
```

#### 2. Dans le Transfert Complet

```typescript
// Lors de la copie des consultations
const consultations = await this.consultationRepo.find({
  where: { patient: { id: patientId } },
  // ❌ PAS de relations: ['staff', 'department']
  // ✅ Aucune relation chargée = aucune fuite d'info
});

// Copie sans les relations
const newConsultation = this.consultationRepo.create({
  patient: newPatient,
  dateConsultation: c.dateConsultation,
  diagnostic: c.diagnostic,
  // ✅ staff: null (non copié)
  // ✅ department: null (non copié)
});
```

### Zones de Code Sécurisées

| Fichier | Ligne(s) | Protection |
|---------|----------|------------|
| `message-interstructure.service.ts` | 259-296 | Résumé médical anonymisé |
| `message-interstructure.service.ts` | 383-407 | Consultations sans staff |
| `message-interstructure.service.ts` | 409-425 | Examens anonymisés |
| `message-interstructure.service.ts` | 427-443 | Ordonnances sans prescripteur |
| `message-interstructure.service.ts` | 445-460 | Hospitalisations sans staff |

---

## 🛡️ Architecture de Sécurité

### 1. Guards et Decorators

#### TransferPermissionGuard
```typescript
@UseGuards(StaffGuard, TransferPermissionGuard)
```

**Fonction :**
- Vérifie l'authentification (StaffGuard)
- Vérifie les permissions par rôle (TransferPermissionGuard)
- Rejette avec `403 Forbidden` si non autorisé

#### RequireTransferPermission Decorator
```typescript
@RequireTransferPermission(TransferAction.CREATE_MESSAGE)
```

**Actions disponibles :**
- `CREATE_MESSAGE` : Créer TRANSFERT ou AVIS
- `RESPOND_AVIS` : Répondre à un AVIS
- `UPDATE_STATUS` : Accepter/Refuser
- `READ_MESSAGES` : Consultation uniquement

### 2. Validation en Cascade

```
Requête entrante
    ↓
StaffGuard
    → Vérifie JWT valide
    → Extrait staff.role
    ↓
TransferPermissionGuard
    → Lit @RequireTransferPermission
    → Vérifie staff.role dans TRANSFER_PERMISSIONS
    → Autorise ou rejette (403)
    ↓
Controller
    ↓
Service (données anonymisées)
    ↓
Réponse
```

---

## 🚨 Messages d'Erreur

### Pour les Utilisateurs Non Autorisés

```json
{
  "statusCode": 403,
  "message": "Action non autorisée. Rôles autorisés : ADMIN_LOCAL, MEDECIN. Votre rôle : SECRETAIRE",
  "error": "Forbidden"
}
```

### Exemples par Scénario

#### Secrétaire tente de créer un transfert
```
POST /transfers
→ 403 Forbidden
"Action non autorisée. Rôles autorisés : ADMIN_LOCAL, MEDECIN. Votre rôle : SECRETAIRE"
```

#### Infirmier tente d'accepter un transfert
```
PATCH /transfers/123/status
→ 403 Forbidden
"Action non autorisée. Rôles autorisés : ADMIN_LOCAL, MEDECIN. Votre rôle : INFIRMIER"
```

#### Personnel labo tente de lire les messages
```
GET /transfers
→ 403 Forbidden
"Action non autorisée. Rôles autorisés : ADMIN_LOCAL, MEDECIN, SECRETAIRE, INFIRMIER. Votre rôle : LABO"
```

---

## ✅ Tests de Sécurité Recommandés

### 1. Tests de Permissions

```typescript
describe('Permissions de Transfert', () => {
  it('Admin local peut créer un transfert', async () => {
    // Arrange
    const adminStaff = { role: StaffRole.ADMIN_LOCAL };
    
    // Act
    const result = await controller.create(adminStaff, createDto);
    
    // Assert
    expect(result).toBeDefined();
  });

  it('Secrétaire ne peut PAS créer un transfert', async () => {
    // Arrange
    const secretaryStaff = { role: StaffRole.SECRETAIRE };
    
    // Act & Assert
    await expect(
      controller.create(secretaryStaff, createDto)
    ).rejects.toThrow(ForbiddenException);
  });

  it('Secrétaire peut lire les messages', async () => {
    // Arrange
    const secretaryStaff = { role: StaffRole.SECRETAIRE };
    
    // Act
    const result = await controller.findAll(secretaryStaff);
    
    // Assert
    expect(result).toBeDefined();
  });
});
```

### 2. Tests de Confidentialité

```typescript
describe('Confidentialité du Staff', () => {
  it('Résumé médical ne contient PAS de staff.nom', async () => {
    // Act
    const summary = await service.generateMedicalSummary(patientId);
    
    // Assert
    summary.consultations.forEach(c => {
      expect(c).not.toHaveProperty('staff');
      expect(c).not.toHaveProperty('staffId');
      expect(c).not.toHaveProperty('medecin');
    });
  });

  it('Transfert ne copie PAS les relations staff', async () => {
    // Act
    const result = await service.completePatientTransfer(messageId, staffId);
    
    // Assert
    const copiedConsultations = await consultationRepo.find({
      where: { patient: { id: result.newPatient.id } },
      relations: ['staff'],
    });
    
    copiedConsultations.forEach(c => {
      expect(c.staff).toBeNull();
    });
  });
});
```

### 3. Tests d'Isolation

```typescript
describe('Isolation entre structures', () => {
  it('Structure A ne peut PAS voir les messages de Structure B', async () => {
    // Arrange
    const structureAStaff = { userId: 1 };
    const structureBMessage = createMessage({ receiverUserId: 2 });
    
    // Act
    const messages = await service.getIncomingMessages(structureAStaff.userId);
    
    // Assert
    expect(messages).not.toContainEqual(
      expect.objectContaining({ id: structureBMessage.id })
    );
  });
});
```

---

## 📊 Audit et Conformité

### Données Auditables

Pour chaque action critique, le système enregistre :

✅ **Qui** : `staffId` de l'utilisateur  
✅ **Quoi** : Type d'action (CREATE, ACCEPT, REJECT)  
✅ **Quand** : Timestamp (createdAt, updatedAt)  
✅ **Où** : Structure source et destination  
✅ **Pourquoi** : Sujet et contenu du message

### Conformité RGPD

✅ **Minimisation des données** : Seules les données médicales nécessaires sont partagées  
✅ **Confidentialité par défaut** : Aucune info staff partagée  
✅ **Traçabilité** : Tous les transferts sont tracés  
✅ **Droit à l'effacement** : Patient peut être supprimé (soft delete)

---

## 🔧 Maintenance

### Vérifications Régulières

1. **Audit de code** : Vérifier qu'aucune relation staff n'est chargée par erreur
2. **Tests de sécurité** : Exécuter les tests de confidentialité régulièrement
3. **Logs d'accès** : Surveiller les tentatives d'accès non autorisées
4. **Révision des permissions** : S'assurer que la matrice des permissions est toujours appropriée

### Points de Vigilance

⚠️ **Ne JAMAIS ajouter** ces relations lors des requêtes :
```typescript
// ❌ DANGEREUX
relations: ['staff', 'medecin', 'prescripteur', 'createdBy']
```

⚠️ **Ne JAMAIS exposer** ces champs dans les DTOs :
```typescript
// ❌ DANGEREUX
export class ConsultationSummary {
  staffName: string;  // ❌ INTERDIT
  doctorEmail: string; // ❌ INTERDIT
}
```

---

## 📞 Escalade de Sécurité

En cas de découverte d'une faille de sécurité :

1. **Ne PAS** partager publiquement
2. **Documenter** précisément le problème
3. **Contacter** immédiatement l'équipe de sécurité
4. **Patcher** en urgence si nécessaire
5. **Notifier** les structures affectées si données exposées

---

## ✨ Résumé

### ✅ Ce qui est protégé
- Identité complète du staff médical
- Relations staff-consultation/examen/ordonnance
- Emails et téléphones du personnel
- Structure organisationnelle interne

### ✅ Ce qui est partagé
- Données médicales du patient (diagnostics, traitements)
- Résultats d'examens et analyses
- Prescriptions médicamenteuses
- Historique d'hospitalisations
- Nom de la structure et département (mais PAS le staff)

### 🎯 Objectif Final
**Permettre la continuité des soins tout en protégeant rigoureusement la vie privée du personnel médical des deux structures.**


