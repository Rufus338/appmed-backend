# 🔗 Association Consultation/Hospitalisation - Module Examens

## 🎯 **Vue d'ensemble**

Un examen doit **toujours** être lié soit à une **consultation**, soit à une **hospitalisation**. Cette logique métier garantit la traçabilité et le contexte clinique de chaque examen. Le module est maintenant **entièrement intégré** avec le module Hospitalization existant.

## 📋 **Règles d'Association**

### ✅ **Règles Obligatoires**
1. **Un examen doit être lié à une source** : consultation OU hospitalisation
2. **Exclusivité** : un examen ne peut pas être lié aux deux en même temps
3. **Validation automatique** : vérification au niveau de l'entité et du service
4. **Intégration complète** : support des hospitalisations existantes

### ❌ **Cas Interdits**
- Examen sans consultation ni hospitalisation
- Examen lié à la fois à une consultation ET une hospitalisation

## 🏗️ **Structure de l'Entité**

### **Champs d'Association**
```typescript
@Entity('examens')
export class Examen {
  // Association avec Consultation (optionnelle)
  @ManyToOne(() => Consultation, { nullable: true })
  @JoinColumn({ name: 'consultationId' })
  consultation?: Consultation;

  @Column({ name: 'consultationId', nullable: true })
  consultationId?: number;

  // Association avec Hospitalization (optionnelle)
  @ManyToOne(() => Hospitalization, { nullable: true })
  @JoinColumn({ name: 'hospitalisationId' })
  hospitalization?: Hospitalization;

  @Column({ name: 'hospitalisationId', nullable: true })
  hospitalisationId?: number;

  // Validation automatique
  @BeforeInsert()
  @BeforeUpdate()
  validateAssociations() {
    if (!this.consultationId && !this.hospitalisationId) {
      throw new Error('Un examen doit être lié soit à une consultation, soit à une hospitalisation');
    }
    
    if (this.consultationId && this.hospitalisationId) {
      throw new Error('Un examen ne peut pas être lié à la fois à une consultation et à une hospitalisation');
    }
  }
}
```

### **Relation dans Hospitalization**
```typescript
@Entity('hospitalization')
export class Hospitalization {
  // ... autres champs

  @OneToMany(() => Examen, (examen) => examen.hospitalization)
  examens!: Examen[];
}
```

## 🔧 **API et DTOs**

### **CreateExamenDto**
```typescript
export class CreateExamenDto {
  // Consultation OU Hospitalisation (obligatoire)
  @ValidateIf(o => !o.hospitalisationId)
  @IsInt()
  consultationId?: number;

  @ValidateIf(o => !o.consultationId)
  @IsInt()
  hospitalisationId?: number;
}
```

### **Validation dans le Service**
```typescript
async create(dto: CreateExamenDto, userId: number) {
  // Validation : un examen doit être lié soit à une consultation, soit à une hospitalisation
  if (!dto.consultationId && !dto.hospitalisationId) {
    throw new BadRequestException('Un examen doit être lié soit à une consultation, soit à une hospitalisation');
  }

  if (dto.consultationId && dto.hospitalisationId) {
    throw new BadRequestException('Un examen ne peut pas être lié à la fois à une consultation et à une hospitalisation');
  }

  // Logique spécifique selon le type d'association
  if (dto.consultationId) {
    const consultation = await this.consultationRepo.findOne({
      where: { id: dto.consultationId, patient: { user: { id: userId } } },
      relations: ['patient', 'patient.user'],
    });
    if (!consultation) throw new NotFoundException('Consultation non trouvée');
  } else if (dto.hospitalisationId) {
    const hospitalization = await this.hospitalizationRepo.findOne({
      where: { id: dto.hospitalisationId, user: { id: userId } },
      relations: ['patient', 'patient.user'],
    });
    if (!hospitalization) throw new NotFoundException('Hospitalisation non trouvée');
  }
}
```

## 🎨 **Utilisation par Type**

### **🔬 Examens de Consultation**
- **Contexte** : Examens prescrits lors d'une consultation
- **Exemples** : Analyses sanguines, radiographies, ECG
- **Workflow** : Prescription → Réalisation → Résultats → Validation
- **Accès** : Patient et médecin de la consultation

### **🏥 Examens d'Hospitalisation**
- **Contexte** : Examens réalisés pendant une hospitalisation
- **Exemples** : Examens de surveillance, examens d'urgence
- **Workflow** : Prescription → Réalisation → Résultats → Validation
- **Accès** : Patient et médecin responsable de l'hospitalisation
- **Statuts** : Intégré avec les statuts d'hospitalisation (ADMITTED, IN_TREATMENT, etc.)

## 📊 **Méthodes Utilitaires**

### **getSourceId()**
```typescript
getSourceId(): number {
  return this.consultationId || this.hospitalisationId || 0;
}
```

### **getSourceType()**
```typescript
getSourceType(): 'consultation' | 'hospitalisation' {
  return this.consultationId ? 'consultation' : 'hospitalisation';
}
```

### **getSource()**
```typescript
getSource(): Consultation | Hospitalization | undefined {
  return this.consultation || this.hospitalization;
}
```

## 🔍 **Recherche et Filtrage**

### **Par Consultation**
```typescript
// Récupérer tous les examens d'une consultation
const examens = await examenRepo.find({
  where: { consultationId: consultationId }
});
```

### **Par Hospitalisation**
```typescript
// Récupérer tous les examens d'une hospitalisation
const examens = await examenRepo.find({
  where: { hospitalisationId: hospitalisationId }
});
```

### **Par Patient (toutes sources)**
```typescript
// Récupérer tous les examens d'un patient
const examens = await examenRepo.find({
  where: { patientId: patientId }
});
```

### **Recherche Avancée**
```typescript
// Recherche avec relations multiples
const qb = examenRepo.createQueryBuilder('examen')
  .leftJoinAndSelect('examen.consultation', 'consultation')
  .leftJoinAndSelect('examen.hospitalization', 'hospitalization')
  .where('(consultation.patient.id = :patientId OR hospitalization.patient.id = :patientId)', { patientId });
```

## 🛡️ **Sécurité et Permissions**

### **Contrôle d'Accès**
- **Consultation** : Vérification du patient et du médecin
- **Hospitalisation** : Vérification du patient et du médecin responsable
- **Validation** : Seuls les médecins peuvent valider les examens

### **Vérification d'Accès**
```typescript
async getExamenById(id: number, userId: number) {
  const examen = await this.examenRepo.findOne({
    where: { id },
    relations: [
      'consultation', 'consultation.patient', 'consultation.medecin',
      'hospitalization', 'hospitalization.patient', 'hospitalization.responsibleDoctor',
    ],
  });
  
  // Vérifier que l'utilisateur a accès à cet examen
  if (examen.consultation) {
    if (examen.consultation.patient?.user?.id !== userId && 
        examen.consultation.medecin?.id !== userId) {
      throw new ForbiddenException('Accès refusé');
    }
  } else if (examen.hospitalization) {
    if (examen.hospitalization.patient?.user?.id !== userId && 
        examen.hospitalization.responsibleDoctor?.id !== userId) {
      throw new ForbiddenException('Accès refusé');
    }
  }
  
  return examen;
}
```

### **Audit Trail**
- **Création** : Horodatage et utilisateur
- **Modification** : Historique des changements
- **Validation** : Médecin validateur et date

## 🔮 **Intégration Complète**

### **✅ Fonctionnalités Implémentées**
- [x] Relation bidirectionnelle avec Hospitalization
- [x] Validation automatique des associations
- [x] Contrôle d'accès pour les hospitalisations
- [x] Recherche et filtrage multi-sources
- [x] Export et reporting intégrés
- [x] Gestion des fichiers de résultats
- [x] Intégration avec le dossier médical

### **🎯 Avantages de l'Intégration**
- **Traçabilité complète** : Chaque examen a un contexte clair
- **Flexibilité** : Support des deux types de sources
- **Sécurité** : Contrôle d'accès approprié selon le contexte
- **Performance** : Index optimisés pour les requêtes
- **Maintenabilité** : Code propre et bien structuré

## 📝 **Exemples d'Usage**

### **Créer un Examen de Consultation**
```typescript
const examen = await examenService.create({
  consultationId: 123,
  type: ExamenType.BIOLOGIE,
  nature: ExamenNature.CRP,
  description: "Analyse CRP de routine"
}, userId);
```

### **Créer un Examen d'Hospitalisation**
```typescript
const examen = await examenService.create({
  hospitalisationId: 456,
  type: ExamenType.IMAGERIE,
  nature: ExamenNature.RADIO_THORAX,
  description: "Radiographie thorax d'urgence"
}, userId);
```

### **Lister les Examens d'une Hospitalisation**
```typescript
const examens = await examenRepo.find({
  where: { hospitalisationId: 456 },
  relations: ['hospitalization', 'hospitalization.patient']
});
```

### **Recherche Multi-Sources**
```typescript
const examens = await examenService.findByUser(userId, {
  type: ExamenType.BIOLOGIE,
  page: 1,
  limit: 10
});
```

## 🚀 **Workflow Typique**

### **1. Hospitalisation d'un Patient**
```typescript
// 1. Créer l'hospitalisation
const hospitalization = await hospitalizationService.create({
  patientId: 123,
  responsibleDoctorId: 456,
  departmentId: 1,
  admissionReason: "Pneumonie sévère"
}, userId);

// 2. Prescrire des examens
const examen = await examenService.create({
  hospitalisationId: hospitalization.id,
  type: ExamenType.BIOLOGIE,
  nature: ExamenNature.NFS,
  description: "Numération formule sanguine"
}, userId);
```

### **2. Suivi d'Hospitalisation**
```typescript
// 3. Réaliser l'examen
await examenService.update(examen.id, userId, {
  resultats: "NFS normale",
  status: ExamenStatus.TERMINE
});

// 4. Valider l'examen
await examenService.validerExamen(examen.id, userId, {
  diagnosticsConfirmes: ["Pneumonie bactérienne"],
  priseEnCharge: "Antibiothérapie IV"
});
```

---

## 📞 **Support**

Pour toute question sur l'association consultation/hospitalisation :
- 📖 **Documentation API** : `/api/docs`
- 🐛 **Issues** : GitHub repository
- 💬 **Chat** : Slack channel #appmed-dev
