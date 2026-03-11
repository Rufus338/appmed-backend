# 🏥 Architecture Complète : Modules Pharmacie et Facturation

## 📋 Table des Matières

1. [Analyse de l'Architecture Existante](#1-analyse-de-larchitecture-existante)
2. [Architecture Proposée](#2-architecture-proposée)
3. [Module Pharmacie](#3-module-pharmacie)
4. [Module Facturation](#4-module-facturation)
5. [Intégrations et Workflows](#5-intégrations-et-workflows)
6. [Schéma de Base de Données](#6-schéma-de-base-de-données)
7. [Migrations](#7-migrations)
8. [Endpoints API](#8-endpoints-api)
9. [Règles Métier](#9-règles-métier)
10. [Points Critiques](#10-points-critiques)
11. [Améliorations Structurelles](#11-améliorations-structurelles)

---

## 1. Analyse de l'Architecture Existante

### 1.1 Stack Technologique

- **Framework**: NestJS (TypeScript)
- **ORM**: TypeORM avec PostgreSQL
- **Architecture**: Modulaire, multi-tenant (User = Structure de santé)
- **Sécurité**: JWT, Guards personnalisés (@RolesInternes), Audit trail
- **Patterns**: Repository, Service Layer, DTOs, Domain Events (partiel)

### 1.2 Structure Modulaire Actuelle

```
src/
├── patient/          # Gestion des patients
├── consultation/     # Consultations médicales
├── ordonnance/       # Prescriptions médicales
├── examens/          # Examens de laboratoire/imagerie
├── hospitalization/  # Hospitalisations
├── acte-chirurgical/ # Actes chirurgicaux
├── staff/           # Personnel médical (rôles)
├── user/            # Structures de santé (multi-tenant)
├── audit/           # Traçabilité des actions
└── common/          # Services partagés
```

### 1.3 Modèle de Rôles

**StaffRole** (personnel interne):
- `MEDECIN`: Prescription, validation
- `INFIRMIER`: Soins, dispensation limitée
- `PHARMACIEN`: Gestion pharmacie, dispensation principale, stocks
- `SECRETAIRE`: Saisie, gestion administrative
- `LABO`: Examens, résultats
- `ADMIN_LOCAL`: Administration structure
- `ADMIN_GLOBAL`: Administration système

**UserRole** (structures):
- `ADMIN`: Administration système
- `USER`: Structure de santé standard

### 1.4 Patterns Identifiés

1. **Multi-tenancy**: Isolation par `User` (structure)
2. **Permissions**: Guards `@RolesInternes(StaffRole...)`
3. **Audit**: Service `AuditService` avec actions CREATE/UPDATE/DELETE/VALIDATE
4. **Relations**: TypeORM avec cascades et relations ManyToOne/OneToMany
5. **DTOs**: Transformation avec `class-transformer` et validation
6. **Validation**: Consultation → Ordonnance → Examen (workflow médical)

### 1.5 Points d'Intégration Identifiés

- **Ordonnance** → Pharmacie (dispensation)
- **Consultation** → Facturation (actes médicaux)
- **Hospitalization** → Facturation (séjours, consommables)
- **ActeChirurgical** → Facturation (chirurgies)
- **Examen** → Facturation (examens de laboratoire/imagerie)

---

## 2. Architecture Proposée

### 2.1 Principes DDD (Domain-Driven Design)

#### Bounded Contexts

1. **Pharmacie Context**
   - Gestion des stocks (médicaments, consommables)
   - Entrées/Sorties
   - Prescriptions → Dispensations
   - Inventaires

2. **Facturation Context**
   - Génération de factures
   - Gestion des paiements
   - Remises et assurances
   - Reçus et rapports

#### Aggregates

**Pharmacie**:
- `Medicament` (Aggregate Root)
- `Stock` (Aggregate Root)
- `PrescriptionDispensation` (Aggregate Root)
- `Inventaire` (Aggregate Root)

**Facturation**:
- `Facture` (Aggregate Root)
- `Paiement` (Aggregate Root)
- `LigneFacture` (Entity)
- `Remise` (Value Object)
- `Assurance` (Entity)

### 2.2 Architecture Hexagonale (Ports & Adapters)

```
pharmacie/
├── domain/              # Domain Layer
│   ├── entities/        # Entités métier
│   ├── value-objects/   # Value Objects
│   ├── repositories/    # Interfaces de repositories
│   └── events/          # Domain Events
├── application/         # Application Layer
│   ├── services/        # Services applicatifs
│   ├── dto/            # DTOs
│   └── handlers/       # Event Handlers
├── infrastructure/     # Infrastructure Layer
│   ├── persistence/    # TypeORM entities & repositories
│   └── external/       # Services externes
└── presentation/       # Presentation Layer
    ├── controllers/     # REST Controllers
    └── dto/            # DTOs de présentation
```

---

## 3. Module Pharmacie

### 3.1 Entités Domain

#### 3.1.1 Medicament

```typescript
@Entity('medicament')
export class Medicament {
  @PrimaryGeneratedColumn()
  id!: number;

  // Identification
  @Column({ length: 200, nullable: false })
  nom!: string; // Nom commercial
  
  @Column({ length: 200, nullable: false })
  dci!: string; // Dénomination Commune Internationale
  
  @Column({ length: 50, nullable: false })
  forme!: string; // Comprimé, sirop, injection, etc.
  
  @Column({ length: 100, nullable: true })
  dosage?: string; // 500mg, 250mg/5ml, etc.
  
  @Column({ length: 50, nullable: true })
  unite?: string; // mg, ml, UI, etc.

  // Classification
  @Column({ type: 'enum', enum: MedicamentType, default: MedicamentType.MEDICAMENT })
  type!: MedicamentType; // MEDICAMENT, CONSOMMABLE, MATERIEL
  
  @Column({ type: 'enum', enum: CategorieMedicament, nullable: true })
  categorie?: CategorieMedicament; // ANTIBIOTIQUE, ANALGESIQUE, etc.
  
  @Column({ type: 'enum', enum: VoieAdministration, nullable: true })
  voieAdministration?: VoieAdministration; // ORALE, INJECTABLE, etc.

  // Réglementation
  @Column({ type: 'boolean', default: false })
  prescriptionObligatoire!: boolean;
  
  @Column({ type: 'boolean', default: false })
  stupéfiant!: boolean; // Médicament stupéfiant
  
  @Column({ type: 'boolean', default: false })
  psychotrope!: boolean; // Médicament psychotrope
  
  @Column({ length: 50, nullable: true })
  numeroAutorisation?: string; // Numéro d'autorisation de mise sur le marché

  // Informations commerciales
  @Column({ length: 200, nullable: true })
  laboratoire?: string; // Laboratoire pharmaceutique
  
  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  prixAchat?: number; // Prix d'achat unitaire
  
  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  prixVente?: number; // Prix de vente unitaire
  
  @Column({ length: 50, nullable: true })
  codeBarre?: string; // Code-barres EAN/UPC

  // Gestion
  @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
  user!: User; // Structure propriétaire
  
  @Column({ type: 'boolean', default: true })
  isActive!: boolean;
  
  @Column({ type: 'text', nullable: true })
  notes?: string;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;

  // Relations
  @OneToMany(() => Stock, (stock) => stock.medicament)
  stocks!: Stock[];
  
  @OneToMany(() => LigneEntree, (ligne) => ligne.medicament)
  lignesEntrees!: LigneEntree[];
  
  @OneToMany(() => LigneSortie, (ligne) => ligne.medicament)
  lignesSorties!: LigneSortie[];
  
  @OneToMany(() => LigneDispensation, (ligne) => ligne.medicament)
  lignesDispensations!: LigneDispensation[];
}
```

**Enums**:
```typescript
export enum MedicamentType {
  MEDICAMENT = 'MEDICAMENT',
  CONSOMMABLE = 'CONSOMMABLE', // Seringues, compresses, etc.
  MATERIEL = 'MATERIEL', // Équipements médicaux
}

export enum CategorieMedicament {
  ANTIBIOTIQUE = 'ANTIBIOTIQUE',
  ANALGESIQUE = 'ANALGESIQUE',
  ANTIPYRETIQUE = 'ANTIPYRETIQUE',
  ANTIINFLAMMATOIRE = 'ANTIINFLAMMATOIRE',
  ANTIVIRAL = 'ANTIVIRAL',
  ANTIFONGIQUE = 'ANTIFONGIQUE',
  VITAMINE = 'VITAMINE',
  AUTRE = 'AUTRE',
}

export enum VoieAdministration {
  ORALE = 'ORALE',
  INJECTABLE = 'INJECTABLE',
  TOPIQUE = 'TOPIQUE',
  RECTALE = 'RECTALE',
  NASALE = 'NASALE',
  OCULAIRE = 'OCULAIRE',
  AURICULAIRE = 'AURICULAIRE',
  INHALATION = 'INHALATION',
}
```

#### 3.1.2 Stock

```typescript
@Entity('stock')
@Index(['medicament', 'user'])
@Index(['user', 'quantiteDisponible'])
export class Stock {
  @PrimaryGeneratedColumn()
  id!: number;

  @ManyToOne(() => Medicament, { nullable: false, onDelete: 'CASCADE' })
  medicament!: Medicament;

  @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
  user!: User; // Structure

  // Quantités
  @Column({ type: 'int', default: 0 })
  quantiteDisponible!: number; // Stock disponible
  
  @Column({ type: 'int', default: 0 })
  quantiteReservee!: number; // Quantité réservée (en attente de dispensation)
  
  @Column({ type: 'int', default: 0 })
  quantiteEnCommande!: number; // Quantité en commande

  // Seuils d'alerte
  @Column({ type: 'int', nullable: true })
  seuilMinimum?: number; // Seuil d'alerte minimum
  
  @Column({ type: 'int', nullable: true })
  seuilMaximum?: number; // Stock maximum recommandé

  // Localisation
  @Column({ length: 100, nullable: true })
  emplacement?: string; // Rayon, étagère, etc.
  
  @Column({ length: 50, nullable: true })
  lot?: string; // Numéro de lot
  
  @Column({ type: 'date', nullable: true })
  datePeremption?: Date; // Date de péremption

  // Prix
  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  prixUnitaire?: number; // Prix unitaire actuel

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;

  // Méthodes métier
  getQuantiteTotale(): number {
    return this.quantiteDisponible + this.quantiteReservee;
  }

  isStockFaible(): boolean {
    return this.seuilMinimum !== null && 
           this.quantiteDisponible <= this.seuilMinimum;
  }

  peutReserver(quantite: number): boolean {
    return this.quantiteDisponible >= quantite;
  }
}
```

#### 3.1.3 EntreeStock

```typescript
@Entity('entree_stock')
export class EntreeStock {
  @PrimaryGeneratedColumn()
  id!: number;

  @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
  user!: User;

  @ManyToOne(() => Staff, { nullable: true })
  creePar?: Staff; // Personne qui a créé l'entrée

  @Column({ type: 'enum', enum: TypeEntree, default: TypeEntree.ACHAT })
  type!: TypeEntree;

  @Column({ type: 'date' })
  dateEntree!: Date;

  @Column({ length: 200, nullable: true })
  fournisseur?: string; // Nom du fournisseur

  @Column({ length: 100, nullable: true })
  numeroFacture?: string; // Numéro de facture fournisseur

  @Column({ length: 100, nullable: true })
  numeroBonReception?: string; // Numéro de bon de réception

  @Column({ type: 'text', nullable: true })
  notes?: string;

  @Column({ type: 'enum', enum: StatutEntree, default: StatutEntree.BROUILLON })
  statut!: StatutEntree;

  @OneToMany(() => LigneEntree, (ligne) => ligne.entree, { cascade: true })
  lignes!: LigneEntree[];

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}

export enum TypeEntree {
  ACHAT = 'ACHAT',
  DON = 'DON',
  RETOUR = 'RETOUR', // Retour d'un patient
  TRANSFERT = 'TRANSFERT', // Transfert depuis une autre structure
  INVENTAIRE = 'INVENTAIRE', // Ajustement d'inventaire
  AUTRE = 'AUTRE',
}

export enum StatutEntree {
  BROUILLON = 'BROUILLON',
  VALIDEE = 'VALIDEE',
  ANNULEE = 'ANNULEE',
}
```

#### 3.1.4 LigneEntree

```typescript
@Entity('ligne_entree')
export class LigneEntree {
  @PrimaryGeneratedColumn()
  id!: number;

  @ManyToOne(() => EntreeStock, { nullable: false, onDelete: 'CASCADE' })
  entree!: EntreeStock;

  @ManyToOne(() => Medicament, { nullable: false })
  medicament!: Medicament;

  @Column({ type: 'int' })
  quantite!: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  prixUnitaire?: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  prixTotal?: number; // quantite * prixUnitaire

  @Column({ length: 50, nullable: true })
  lot?: string;

  @Column({ type: 'date', nullable: true })
  datePeremption?: Date;

  @Column({ length: 100, nullable: true })
  emplacement?: string;

  @CreateDateColumn()
  createdAt!: Date;
}
```

#### 3.1.5 SortieStock

```typescript
@Entity('sortie_stock')
export class SortieStock {
  @PrimaryGeneratedColumn()
  id!: number;

  @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
  user!: User;

  @ManyToOne(() => Staff, { nullable: true })
  creePar?: Staff;

  @Column({ type: 'enum', enum: TypeSortie, nullable: false })
  type!: TypeSortie;

  @Column({ type: 'date' })
  dateSortie!: Date;

  @Column({ type: 'text', nullable: true })
  motif?: string;

  @Column({ type: 'enum', enum: StatutSortie, default: StatutSortie.BROUILLON })
  statut!: StatutSortie;

  // Relation avec dispensation (si sortie = dispensation)
  @ManyToOne(() => Dispensation, { nullable: true })
  dispensation?: Dispensation;

  @OneToMany(() => LigneSortie, (ligne) => ligne.sortie, { cascade: true })
  lignes!: LigneSortie[];

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}

export enum TypeSortie {
  DISPENSATION = 'DISPENSATION', // Dispensation à un patient
  USAGE_INTERNE = 'USAGE_INTERNE', // Usage interne (service, bloc opératoire)
  PERDU = 'PERDU', // Perte, casse
  EXPIRE = 'EXPIRE', // Périmé
  TRANSFERT = 'TRANSFERT', // Transfert vers autre structure
  AUTRE = 'AUTRE',
}

export enum StatutSortie {
  BROUILLON = 'BROUILLON',
  VALIDEE = 'VALIDEE',
  ANNULEE = 'ANNULEE',
}
```

#### 3.1.6 Dispensation

```typescript
@Entity('dispensation')
export class Dispensation {
  @PrimaryGeneratedColumn()
  id!: number;

  @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
  user!: User;

  @ManyToOne(() => Patient, { nullable: false })
  patient!: Patient;

  // Source de la prescription
  @ManyToOne(() => Ordonnance, { nullable: true })
  ordonnance?: Ordonnance;

  @ManyToOne(() => Consultation, { nullable: true })
  consultation?: Consultation;

  @ManyToOne(() => Hospitalization, { nullable: true })
  hospitalization?: Hospitalization;

  // Personnel
  @ManyToOne(() => Staff, { nullable: true })
  prescripteur?: Staff; // Médecin prescripteur

  @ManyToOne(() => Staff, { nullable: true })
  dispensateur?: Staff; // Pharmacien/infirmier qui dispense

  @Column({ type: 'date' })
  dateDispensation!: Date;

  @Column({ type: 'enum', enum: StatutDispensation, default: StatutDispensation.EN_ATTENTE })
  statut!: StatutDispensation;

  @Column({ type: 'text', nullable: true })
  notes?: string;

  @OneToMany(() => LigneDispensation, (ligne) => ligne.dispensation, { cascade: true })
  lignes!: LigneDispensation[];

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}

export enum StatutDispensation {
  EN_ATTENTE = 'EN_ATTENTE', // En attente de dispensation
  PARTIELLE = 'PARTIELLE', // Dispensation partielle
  COMPLETE = 'COMPLETE', // Dispensation complète
  ANNULEE = 'ANNULEE',
}
```

#### 3.1.7 LigneDispensation

```typescript
@Entity('ligne_dispensation')
export class LigneDispensation {
  @PrimaryGeneratedColumn()
  id!: number;

  @ManyToOne(() => Dispensation, { nullable: false, onDelete: 'CASCADE' })
  dispensation!: Dispensation;

  @ManyToOne(() => Medicament, { nullable: false })
  medicament!: Medicament;

  // Quantités
  @Column({ type: 'int' })
  quantitePrescrite!: number; // Quantité prescrite dans l'ordonnance

  @Column({ type: 'int', default: 0 })
  quantiteDispensée!: number; // Quantité réellement dispensée

  @Column({ type: 'int', default: 0 })
  quantiteEnAttente!: number; // Quantité en attente (stock insuffisant)

  // Informations de prescription
  @Column({ type: 'text', nullable: true })
  posologie?: string; // Posologie (ex: "1 comprimé matin et soir")

  @Column({ type: 'text', nullable: true })
  duree?: string; // Durée (ex: "7 jours")

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  prixUnitaire?: number; // Prix unitaire au moment de la dispensation

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  prixTotal?: number; // quantiteDispensée * prixUnitaire

  @Column({ type: 'text', nullable: true })
  notes?: string;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}
```

#### 3.1.8 Inventaire

```typescript
@Entity('inventaire')
export class Inventaire {
  @PrimaryGeneratedColumn()
  id!: number;

  @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
  user!: User;

  @ManyToOne(() => Staff, { nullable: true })
  creePar?: Staff;

  @Column({ type: 'date' })
  dateInventaire!: Date;

  @Column({ type: 'enum', enum: TypeInventaire, default: TypeInventaire.COMPLET })
  type!: TypeInventaire;

  @Column({ type: 'enum', enum: StatutInventaire, default: StatutInventaire.EN_COURS })
  statut!: StatutInventaire;

  @Column({ type: 'text', nullable: true })
  notes?: string;

  @OneToMany(() => LigneInventaire, (ligne) => ligne.inventaire, { cascade: true })
  lignes!: LigneInventaire[];

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}

export enum TypeInventaire {
  COMPLET = 'COMPLET', // Inventaire complet de tous les médicaments
  PARTIEL = 'PARTIEL', // Inventaire partiel (certaines catégories)
  CYCLIQUE = 'CYCLIQUE', // Inventaire cyclique (ABC)
}

export enum StatutInventaire {
  EN_COURS = 'EN_COURS',
  TERMINE = 'TERMINE',
  VALIDE = 'VALIDE',
  ANNULE = 'ANNULE',
}
```

#### 3.1.9 LigneInventaire

```typescript
@Entity('ligne_inventaire')
export class LigneInventaire {
  @PrimaryGeneratedColumn()
  id!: number;

  @ManyToOne(() => Inventaire, { nullable: false, onDelete: 'CASCADE' })
  inventaire!: Inventaire;

  @ManyToOne(() => Medicament, { nullable: false })
  medicament!: Medicament;

  @Column({ type: 'int' })
  quantiteTheorique!: number; // Quantité selon le système

  @Column({ type: 'int' })
  quantiteReelle!: number; // Quantité réellement comptée

  @Column({ type: 'int' })
  ecart!: number; // quantiteReelle - quantiteTheorique

  @Column({ type: 'text', nullable: true })
  notes?: string;

  @CreateDateColumn()
  createdAt!: Date;
}
```

### 3.2 Services

#### 3.2.1 PharmacieService

```typescript
@Injectable()
export class PharmacieService {
  constructor(
    @InjectRepository(Medicament)
    private medicamentRepo: Repository<Medicament>,
    @InjectRepository(Stock)
    private stockRepo: Repository<Stock>,
    @InjectRepository(EntreeStock)
    private entreeRepo: Repository<EntreeStock>,
    @InjectRepository(SortieStock)
    private sortieRepo: Repository<SortieStock>,
    @InjectRepository(Dispensation)
    private dispensationRepo: Repository<Dispensation>,
    @InjectRepository(Inventaire)
    private inventaireRepo: Repository<Inventaire>,
    private auditService: AuditService,
    private notificationService: NotificationService,
  ) {}

  // Gestion des médicaments
  async createMedicament(dto: CreateMedicamentDto, userId: number): Promise<Medicament> {}
  async updateMedicament(id: number, dto: UpdateMedicamentDto, userId: number): Promise<Medicament> {}
  async getMedicaments(userId: number, filters: GetMedicamentsDto): Promise<PaginatedResponse<Medicament>> {}
  async getMedicament(id: number, userId: number): Promise<Medicament> {}

  // Gestion des stocks
  async getStock(medicamentId: number, userId: number): Promise<Stock> {}
  async getStocks(userId: number, filters: GetStocksDto): Promise<PaginatedResponse<Stock>> {}
  async getStocksFaibles(userId: number): Promise<Stock[]> {} // Alertes stock faible

  // Entrées de stock
  async createEntree(dto: CreateEntreeDto, userId: number, staffId: number): Promise<EntreeStock> {}
  async validerEntree(id: number, userId: number, staffId: number): Promise<EntreeStock> {}
  async annulerEntree(id: number, userId: number, staffId: number): Promise<void> {}

  // Sorties de stock
  async createSortie(dto: CreateSortieDto, userId: number, staffId: number): Promise<SortieStock> {}
  async validerSortie(id: number, userId: number, staffId: number): Promise<SortieStock> {}

  // Dispensations
  async creerDispensation(dto: CreateDispensationDto, userId: number, staffId: number): Promise<Dispensation> {}
  async dispenser(dto: DispenserDto, userId: number, staffId: number): Promise<Dispensation> {}
  async getDispensationsByOrdonnance(ordonnanceId: number, userId: number): Promise<Dispensation[]> {}
  async getDispensationsByPatient(patientId: number, userId: number): Promise<Dispensation[]> {}

  // Inventaires
  async creerInventaire(dto: CreateInventaireDto, userId: number, staffId: number): Promise<Inventaire> {}
  async ajouterLigneInventaire(inventaireId: number, dto: CreateLigneInventaireDto, userId: number): Promise<LigneInventaire> {}
  async terminerInventaire(id: number, userId: number, staffId: number): Promise<Inventaire> {}
  async validerInventaire(id: number, userId: number, staffId: number): Promise<Inventaire> {} // Ajuste les stocks
}
```

### 3.3 Contrôleur

```typescript
@Controller('pharmacie')
@UseGuards(StaffGuard)
export class PharmacieController {
  constructor(private readonly pharmacieService: PharmacieService) {}

  // Médicaments
  @Post('medicaments')
  @RolesInternes(StaffRole.PHARMACIEN, StaffRole.ADMIN_LOCAL, StaffRole.SECRETAIRE)
  async createMedicament(@Body() dto: CreateMedicamentDto, @CurrentStaff() staff: Staff) {}

  @Get('medicaments')
  @RolesInternes(StaffRole.PHARMACIEN, StaffRole.MEDECIN, StaffRole.INFIRMIER, StaffRole.SECRETAIRE, StaffRole.ADMIN_LOCAL)
  async getMedicaments(@Query() dto: GetMedicamentsDto, @CurrentStaff() staff: Staff) {}

  // Stocks
  @Get('stocks')
  @RolesInternes(StaffRole.PHARMACIEN, StaffRole.MEDECIN, StaffRole.INFIRMIER, StaffRole.SECRETAIRE, StaffRole.ADMIN_LOCAL)
  async getStocks(@Query() dto: GetStocksDto, @CurrentStaff() staff: Staff) {}

  @Get('stocks/alertes')
  @RolesInternes(StaffRole.PHARMACIEN, StaffRole.ADMIN_LOCAL, StaffRole.SECRETAIRE)
  async getStocksFaibles(@CurrentStaff() staff: Staff) {}

  // Entrées
  @Post('entrees')
  @RolesInternes(StaffRole.PHARMACIEN, StaffRole.ADMIN_LOCAL, StaffRole.SECRETAIRE)
  async createEntree(@Body() dto: CreateEntreeDto, @CurrentStaff() staff: Staff) {}

  @Patch('entrees/:id/valider')
  @RolesInternes(StaffRole.PHARMACIEN, StaffRole.ADMIN_LOCAL)
  async validerEntree(@Param('id') id: number, @CurrentStaff() staff: Staff) {}

  // Dispensations
  @Post('dispensations')
  @RolesInternes(StaffRole.PHARMACIEN, StaffRole.MEDECIN, StaffRole.INFIRMIER, StaffRole.ADMIN_LOCAL)
  async creerDispensation(@Body() dto: CreateDispensationDto, @CurrentStaff() staff: Staff) {}

  @Post('dispensations/:id/dispenser')
  @RolesInternes(StaffRole.PHARMACIEN, StaffRole.INFIRMIER, StaffRole.ADMIN_LOCAL)
  async dispenser(@Param('id') id: number, @Body() dto: DispenserDto, @CurrentStaff() staff: Staff) {}

  // Inventaires
  @Post('inventaires')
  @RolesInternes(StaffRole.PHARMACIEN, StaffRole.ADMIN_LOCAL)
  async creerInventaire(@Body() dto: CreateInventaireDto, @CurrentStaff() staff: Staff) {}
}
```

---

## 4. Module Facturation

### 4.1 Entités Domain

#### 4.1.1 Facture

```typescript
@Entity('facture')
@Index(['user', 'numeroFacture'])
@Index(['patient', 'dateFacture'])
export class Facture {
  @PrimaryGeneratedColumn()
  id!: number;

  @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
  user!: User; // Structure

  @ManyToOne(() => Patient, { nullable: false })
  patient!: Patient;

  // Numérotation
  @Column({ length: 50, unique: true })
  numeroFacture!: string; // Format: FACT-YYYY-XXXXX

  @Column({ type: 'date' })
  dateFacture!: Date;

  @Column({ type: 'date', nullable: true })
  dateEcheance?: Date; // Date d'échéance de paiement

  // Source de facturation
  @ManyToOne(() => Consultation, { nullable: true })
  consultation?: Consultation;

  @ManyToOne(() => Hospitalization, { nullable: true })
  hospitalization?: Hospitalization;

  @ManyToOne(() => ActeChirurgical, { nullable: true })
  acteChirurgical?: ActeChirurgical;

  // Montants
  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  montantHT!: number; // Montant hors taxes

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  montantTVA!: number; // Montant TVA

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  montantTTC!: number; // Montant toutes taxes comprises

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  montantRemise!: number; // Montant de remise totale

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  montantNet!: number; // Montant net à payer (TTC - remise)

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  montantPaye!: number; // Montant déjà payé

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  montantRestant!: number; // Montant restant à payer

  // Assurance
  @ManyToOne(() => Assurance, { nullable: true })
  assurance?: Assurance;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  montantAssurance!: number; // Montant pris en charge par l'assurance

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  montantPatient!: number; // Montant à la charge du patient

  // Statut
  @Column({ type: 'enum', enum: StatutFacture, default: StatutFacture.BROUILLON })
  statut!: StatutFacture;

  @Column({ type: 'enum', enum: TypeFacture, default: TypeFacture.CONSULTATION })
  type!: TypeFacture;

  // Personnel
  @ManyToOne(() => Staff, { nullable: true })
  creePar?: Staff;

  @ManyToOne(() => Staff, { nullable: true })
  valideePar?: Staff;

  @Column({ type: 'timestamp', nullable: true })
  dateValidation?: Date;

  // Informations
  @Column({ type: 'text', nullable: true })
  notes?: string;

  @Column({ type: 'text', nullable: true })
  conditionsPaiement?: string; // Conditions de paiement

  // Relations
  @OneToMany(() => LigneFacture, (ligne) => ligne.facture, { cascade: true })
  lignes!: LigneFacture[];

  @OneToMany(() => Paiement, (paiement) => paiement.facture)
  paiements!: Paiement[];

  @OneToMany(() => Remise, (remise) => remise.facture)
  remises!: Remise[];

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;

  // Méthodes métier
  calculerMontants(): void {
    // Calcul automatique des montants
    this.montantHT = this.lignes.reduce((sum, ligne) => sum + ligne.montantHT, 0);
    this.montantTVA = this.lignes.reduce((sum, ligne) => sum + ligne.montantTVA, 0);
    this.montantTTC = this.montantHT + this.montantTVA;
    this.montantRemise = this.remises.reduce((sum, remise) => sum + remise.montant, 0);
    this.montantNet = this.montantTTC - this.montantRemise;
    this.montantPaye = this.paiements.reduce((sum, p) => sum + p.montant, 0);
    this.montantRestant = this.montantNet - this.montantPaye;
  }

  isPayee(): boolean {
    return this.montantRestant <= 0;
  }

  isEnRetard(): boolean {
    return this.dateEcheance && new Date() > this.dateEcheance && !this.isPayee();
  }
}

export enum StatutFacture {
  BROUILLON = 'BROUILLON',
  VALIDEE = 'VALIDEE',
  ENVOYEE = 'ENVOYEE', // Envoyée au patient
  PAYEE = 'PAYEE',
  PARTIELLE = 'PARTIELLE', // Paiement partiel
  ANNULEE = 'ANNULEE',
  IMPAYEE = 'IMPAYEE', // En retard
}

export enum TypeFacture {
  CONSULTATION = 'CONSULTATION',
  HOSPITALISATION = 'HOSPITALISATION',
  ACTE_CHIRURGICAL = 'ACTE_CHIRURGICAL',
  EXAMEN = 'EXAMEN',
  PHARMACIE = 'PHARMACIE',
  MIXTE = 'MIXTE', // Plusieurs types
}
```

#### 4.1.2 LigneFacture

```typescript
@Entity('ligne_facture')
export class LigneFacture {
  @PrimaryGeneratedColumn()
  id!: number;

  @ManyToOne(() => Facture, { nullable: false, onDelete: 'CASCADE' })
  facture!: Facture;

  // Type de ligne
  @Column({ type: 'enum', enum: TypeLigneFacture, nullable: false })
  type!: TypeLigneFacture;

  // Description
  @Column({ type: 'text', nullable: false })
  description!: string; // Description de la prestation

  // Source (optionnel)
  @ManyToOne(() => Consultation, { nullable: true })
  consultation?: Consultation;

  @ManyToOne(() => Examen, { nullable: true })
  examen?: Examen;

  @ManyToOne(() => ActeChirurgical, { nullable: true })
  acteChirurgical?: ActeChirurgical;

  @ManyToOne(() => Dispensation, { nullable: true })
  dispensation?: Dispensation;

  // Quantité et prix
  @Column({ type: 'int', default: 1 })
  quantite!: number;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  prixUnitaire!: number; // Prix unitaire HT

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  tauxTVA!: number; // Taux de TVA (ex: 18 pour 18%)

  @Column({ type: 'decimal', precision: 12, scale: 2 })
  montantHT!: number; // quantite * prixUnitaire

  @Column({ type: 'decimal', precision: 12, scale: 2 })
  montantTVA!: number; // montantHT * tauxTVA / 100

  @Column({ type: 'decimal', precision: 12, scale: 2 })
  montantTTC!: number; // montantHT + montantTVA

  @Column({ type: 'text', nullable: true })
  notes?: string;

  @CreateDateColumn()
  createdAt!: Date;
}

export enum TypeLigneFacture {
  CONSULTATION = 'CONSULTATION',
  ACTE_MEDICAL = 'ACTE_MEDICAL',
  EXAMEN_LABO = 'EXAMEN_LABO',
  EXAMEN_IMAGERIE = 'EXAMEN_IMAGERIE',
  ACTE_CHIRURGICAL = 'ACTE_CHIRURGICAL',
  HOSPITALISATION = 'HOSPITALISATION', // Séjour
  CONSOMMABLE = 'CONSOMMABLE', // Consommables médicaux
  MEDICAMENT = 'MEDICAMENT',
  MATERIEL = 'MATERIEL',
  AUTRE = 'AUTRE',
}
```

#### 4.1.3 Paiement

```typescript
@Entity('paiement')
@Index(['facture', 'datePaiement'])
export class Paiement {
  @PrimaryGeneratedColumn()
  id!: number;

  @ManyToOne(() => Facture, { nullable: false, onDelete: 'CASCADE' })
  facture!: Facture;

  @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
  user!: User;

  @ManyToOne(() => Patient, { nullable: false })
  patient!: Patient;

  @Column({ type: 'date' })
  datePaiement!: Date;

  @Column({ type: 'decimal', precision: 12, scale: 2 })
  montant!: number;

  @Column({ type: 'enum', enum: ModePaiement, nullable: false })
  modePaiement!: ModePaiement;

  @Column({ length: 100, nullable: true })
  reference?: string; // Numéro de chèque, référence virement, etc.

  @ManyToOne(() => Staff, { nullable: true })
  encaissePar?: Staff; // Personne qui a encaissé

  @Column({ type: 'text', nullable: true })
  notes?: string;

  @Column({ type: 'enum', enum: StatutPaiement, default: StatutPaiement.VALIDE })
  statut!: StatutPaiement;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}

export enum ModePaiement {
  ESPECES = 'ESPECES',
  CHEQUE = 'CHEQUE',
  VIREMENT = 'VIREMENT',
  CARTE_BANCAIRE = 'CARTE_BANCAIRE',
  MOBILE_MONEY = 'MOBILE_MONEY', // Mobile Money (Orange Money, M-Pesa, etc.)
  ASSURANCE = 'ASSURANCE', // Prise en charge par assurance
  AUTRE = 'AUTRE',
}

export enum StatutPaiement {
  VALIDE = 'VALIDE',
  ANNULE = 'ANNULE',
  REMBOURSE = 'REMBOURSE',
}
```

#### 4.1.4 Remise

```typescript
@Entity('remise')
export class Remise {
  @PrimaryGeneratedColumn()
  id!: number;

  @ManyToOne(() => Facture, { nullable: false, onDelete: 'CASCADE' })
  facture!: Facture;

  @Column({ type: 'enum', enum: TypeRemise, nullable: false })
  type!: TypeRemise; // POURCENTAGE ou MONTANT_FIXE

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  valeur!: number; // Pourcentage (ex: 10) ou montant fixe

  @Column({ type: 'decimal', precision: 12, scale: 2 })
  montant!: number; // Montant calculé de la remise

  @Column({ type: 'text', nullable: true })
  motif?: string; // Motif de la remise

  @ManyToOne(() => Staff, { nullable: true })
  accordeePar?: Staff; // Personne qui a accordé la remise

  @Column({ type: 'text', nullable: true })
  notes?: string;

  @CreateDateColumn()
  createdAt!: Date;
}

export enum TypeRemise {
  POURCENTAGE = 'POURCENTAGE',
  MONTANT_FIXE = 'MONTANT_FIXE',
}
```

#### 4.1.5 Assurance

```typescript
@Entity('assurance')
export class Assurance {
  @PrimaryGeneratedColumn()
  id!: number;

  @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
  user!: User;

  @Column({ length: 200, nullable: false })
  nom!: string; // Nom de l'assurance

  @Column({ length: 100, nullable: true })
  numeroContrat?: string; // Numéro de contrat

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  tauxPriseEnCharge!: number; // Taux de prise en charge (ex: 80 pour 80%)

  @Column({ type: 'boolean', default: true })
  isActive!: boolean;

  @Column({ type: 'text', nullable: true })
  notes?: string;

  @OneToMany(() => Facture, (facture) => facture.assurance)
  factures!: Facture[];

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}
```

#### 4.1.6 Tarif

```typescript
@Entity('tarif')
@Index(['user', 'type', 'code'])
export class Tarif {
  @PrimaryGeneratedColumn()
  id!: number;

  @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
  user!: User;

  @Column({ type: 'enum', enum: TypeTarif, nullable: false })
  type!: TypeTarif;

  @Column({ length: 50, nullable: false })
  code!: string; // Code de la prestation

  @Column({ length: 200, nullable: false })
  libelle!: string; // Libellé de la prestation

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: false })
  prixHT!: number; // Prix hors taxes

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  tauxTVA!: number; // Taux de TVA

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  prixTTC!: number; // Prix TTC (calculé)

  @Column({ type: 'date', nullable: true })
  dateDebut?: Date; // Date de début de validité

  @Column({ type: 'date', nullable: true })
  dateFin?: Date; // Date de fin de validité

  @Column({ type: 'boolean', default: true })
  isActive!: boolean;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}

export enum TypeTarif {
  CONSULTATION = 'CONSULTATION',
  ACTE_MEDICAL = 'ACTE_MEDICAL',
  EXAMEN_LABO = 'EXAMEN_LABO',
  EXAMEN_IMAGERIE = 'EXAMEN_IMAGERIE',
  ACTE_CHIRURGICAL = 'ACTE_CHIRURGICAL',
  HOSPITALISATION = 'HOSPITALISATION', // Par jour
  CONSOMMABLE = 'CONSOMMABLE',
  MEDICAMENT = 'MEDICAMENT',
  AUTRE = 'AUTRE',
}
```

### 4.2 Services

#### 4.2.1 FacturationService

```typescript
@Injectable()
export class FacturationService {
  constructor(
    @InjectRepository(Facture)
    private factureRepo: Repository<Facture>,
    @InjectRepository(LigneFacture)
    private ligneFactureRepo: Repository<LigneFacture>,
    @InjectRepository(Paiement)
    private paiementRepo: Repository<Paiement>,
    @InjectRepository(Remise)
    private remiseRepo: Repository<Remise>,
    @InjectRepository(Tarif)
    private tarifRepo: Repository<Tarif>,
    @InjectRepository(Assurance)
    private assuranceRepo: Repository<Assurance>,
    private auditService: AuditService,
    private notificationService: NotificationService,
  ) {}

  // Factures
  async createFacture(dto: CreateFactureDto, userId: number, staffId: number): Promise<Facture> {}
  async updateFacture(id: number, dto: UpdateFactureDto, userId: number, staffId: number): Promise<Facture> {}
  async validerFacture(id: number, userId: number, staffId: number): Promise<Facture> {}
  async annulerFacture(id: number, userId: number, staffId: number): Promise<void> {}
  async getFacture(id: number, userId: number): Promise<Facture> {}
  async getFactures(userId: number, filters: GetFacturesDto): Promise<PaginatedResponse<Facture>> {}

  // Génération automatique
  async genererFactureConsultation(consultationId: number, userId: number, staffId: number): Promise<Facture> {}
  async genererFactureHospitalisation(hospitalizationId: number, userId: number, staffId: number): Promise<Facture> {}
  async genererFactureActeChirurgical(acteId: number, userId: number, staffId: number): Promise<Facture> {}
  async genererFactureDispensation(dispensationId: number, userId: number, staffId: number): Promise<Facture> {}

  // Lignes de facture
  async ajouterLigneFacture(factureId: number, dto: CreateLigneFactureDto, userId: number): Promise<LigneFacture> {}
  async modifierLigneFacture(id: number, dto: UpdateLigneFactureDto, userId: number): Promise<LigneFacture> {}
  async supprimerLigneFacture(id: number, userId: number): Promise<void> {}

  // Paiements
  async enregistrerPaiement(dto: CreatePaiementDto, userId: number, staffId: number): Promise<Paiement> {}
  async annulerPaiement(id: number, userId: number, staffId: number): Promise<void> {}
  async getPaiementsByFacture(factureId: number, userId: number): Promise<Paiement[]> {}

  // Remises
  async appliquerRemise(factureId: number, dto: CreateRemiseDto, userId: number, staffId: number): Promise<Remise> {}
  async supprimerRemise(id: number, userId: number, staffId: number): Promise<void> {}

  // Tarifs
  async createTarif(dto: CreateTarifDto, userId: number): Promise<Tarif> {}
  async updateTarif(id: number, dto: UpdateTarifDto, userId: number): Promise<Tarif> {}
  async getTarifs(userId: number, filters: GetTarifsDto): Promise<PaginatedResponse<Tarif>> {}

  // Assurances
  async createAssurance(dto: CreateAssuranceDto, userId: number): Promise<Assurance> {}
  async updateAssurance(id: number, dto: UpdateAssuranceDto, userId: number): Promise<Assurance> {}

  // Rapports
  async getRapportVentes(userId: number, filters: RapportVentesDto): Promise<RapportVentes> {}
  async getRapportImpayes(userId: number, filters: RapportImpayesDto): Promise<RapportImpayes> {}
  async exporterFacturePDF(factureId: number, userId: number): Promise<Buffer> {}
}
```

### 4.3 Contrôleur

```typescript
@Controller('facturation')
@UseGuards(StaffGuard)
export class FacturationController {
  constructor(private readonly facturationService: FacturationService) {}

  // Factures
  @Post('factures')
  @RolesInternes(StaffRole.SECRETAIRE, StaffRole.ADMIN_LOCAL)
  async createFacture(@Body() dto: CreateFactureDto, @CurrentStaff() staff: Staff) {}

  @Get('factures')
  @RolesInternes(StaffRole.PHARMACIEN, StaffRole.MEDECIN, StaffRole.SECRETAIRE, StaffRole.ADMIN_LOCAL)
  async getFactures(@Query() dto: GetFacturesDto, @CurrentStaff() staff: Staff) {}

  @Patch('factures/:id/valider')
  @RolesInternes(StaffRole.ADMIN_LOCAL)
  async validerFacture(@Param('id') id: number, @CurrentStaff() staff: Staff) {}

  // Génération automatique
  @Post('factures/consultation/:consultationId')
  @RolesInternes(StaffRole.SECRETAIRE, StaffRole.ADMIN_LOCAL)
  async genererFactureConsultation(@Param('consultationId') consultationId: number, @CurrentStaff() staff: Staff) {}

  @Post('factures/dispensation/:dispensationId')
  @RolesInternes(StaffRole.PHARMACIEN, StaffRole.SECRETAIRE, StaffRole.ADMIN_LOCAL)
  async genererFactureDispensation(@Param('dispensationId') dispensationId: number, @CurrentStaff() staff: Staff) {}

  // Paiements
  @Post('paiements')
  @RolesInternes(StaffRole.PHARMACIEN, StaffRole.SECRETAIRE, StaffRole.ADMIN_LOCAL)
  async enregistrerPaiement(@Body() dto: CreatePaiementDto, @CurrentStaff() staff: Staff) {}

  // Tarifs
  @Post('tarifs')
  @RolesInternes(StaffRole.ADMIN_LOCAL)
  async createTarif(@Body() dto: CreateTarifDto, @CurrentStaff() staff: Staff) {}
}
```

---

## 5. Intégrations et Workflows

### 5.1 Workflow Complet : Patient → Acte → Prescription → Dispensation → Facturation → Paiement

```
1. CONSULTATION
   └─> Consultation créée par MEDECIN
   └─> Diagnostic posé
   └─> Ordonnance prescrite

2. ORDONNANCE
   └─> Ordonnance liée à Consultation
   └─> Médicaments prescrits

3. DISPENSATION
   └─> Dispensation créée depuis Ordonnance
   └─> Vérification stock disponible
   └─> Dispensation partielle ou complète
   └─> Sortie de stock automatique

4. FACTURATION
   └─> Facture générée automatiquement
   ├─> Ligne: Consultation
   ├─> Ligne: Examens (si prescrits)
   └─> Ligne: Médicaments dispensés

5. PAIEMENT
   └─> Paiement enregistré
   └─> Facture marquée comme payée
```

### 5.2 Hooks avec Modules Existants

#### 5.2.1 Consultation → Facturation

```typescript
// Dans ConsultationService, après validation
async validerConsultation(id: number, staff: Staff, dto: any) {
  // ... validation existante ...
  
  // Hook: Génération automatique de facture (optionnel)
  if (dto.autoFacturer) {
    await this.facturationService.genererFactureConsultation(
      consultation.id,
      userId,
      staff.id
    );
  }
}
```

#### 5.2.2 Ordonnance → Dispensation → Facturation

```typescript
// Dans OrdonnanceService, après création
async create(createDto: CreateOrdonnanceDto, userId: number) {
  // ... création existante ...
  
  // Hook: Création automatique de dispensation
  if (dto.autoDispenser) {
    await this.pharmacieService.creerDispensation({
      ordonnanceId: ordonnance.id,
      patientId: ordonnance.consultation.patientId,
      // ...
    }, userId, staffId);
  }
}

// Dans PharmacieService, après dispensation
async dispenser(dto: DispenserDto, userId: number, staffId: number) {
  // ... dispensation ...
  
  // Hook: Génération automatique de facture pharmacie
  await this.facturationService.genererFactureDispensation(
    dispensation.id,
    userId,
    staffId
  );
}
```

#### 5.2.3 Hospitalization → Facturation

```typescript
// Dans HospitalizationService, après sortie
async discharge(id: number, dto: DischargeDto, staff: Staff) {
  // ... sortie existante ...
  
  // Hook: Génération automatique de facture hospitalisation
  await this.facturationService.genererFactureHospitalisation(
    hospitalization.id,
    userId,
    staff.id
  );
}
```

#### 5.2.4 Examen → Facturation

```typescript
// Dans ExamensService, après validation
async validerExamen(id: number, dto: ValiderExamenDto, staff: Staff) {
  // ... validation existante ...
  
  // Hook: Ajout à facture existante ou création nouvelle
  await this.facturationService.ajouterLigneFactureExamen(
    examen.id,
    userId,
    staff.id
  );
}
```

### 5.3 Domain Events

```typescript
// Events à émettre
export class OrdonnanceCreeeEvent {
  constructor(
    public readonly ordonnanceId: number,
    public readonly patientId: number,
    public readonly consultationId: number,
  ) {}
}

export class DispensationCompleteeEvent {
  constructor(
    public readonly dispensationId: number,
    public readonly patientId: number,
    public readonly montantTotal: number,
  ) {}
}

export class FactureGenereeEvent {
  constructor(
    public readonly factureId: number,
    public readonly patientId: number,
    public readonly montantNet: number,
  ) {}
}

export class PaiementEnregistreEvent {
  constructor(
    public readonly paiementId: number,
    public readonly factureId: number,
    public readonly montant: number,
  ) {}
}
```

---

## 6. Schéma de Base de Données

### 6.1 Diagramme ER Simplifié

```
User (Structure de santé)
  ├── Patient
  │   ├── Consultation
  │   │   ├── Ordonnance ──┐
  │   │   ├── Examen       │
  │   │   └── ActeChirurgical
  │   └── Hospitalization
  │       ├── Ordonnance ──┤
  │       └── Examen       │
  │                        │
  ├── Staff                │
  │                        │
  └── Medicament           │
      └── Stock            │
          ├── EntreeStock  │
          ├── SortieStock  │
          └── Inventaire   │
                          │
                    Dispensation
                          │
                    ┌─────┘
                    │
              Facture
                    ├── LigneFacture
                    ├── Paiement
                    ├── Remise
                    └── Assurance
```

### 6.2 Tables Principales

#### Module Pharmacie

1. **medicament**
   - `id`, `user_id`, `nom`, `dci`, `forme`, `dosage`, `type`, `categorie`
   - `prixAchat`, `prixVente`, `codeBarre`, `isActive`
   - Index: `user_id`, `nom`, `dci`, `codeBarre`

2. **stock**
   - `id`, `medicament_id`, `user_id`
   - `quantiteDisponible`, `quantiteReservee`, `quantiteEnCommande`
   - `seuilMinimum`, `seuilMaximum`, `emplacement`, `lot`, `datePeremption`
   - Index: `(medicament_id, user_id)`, `(user_id, quantiteDisponible)`

3. **entree_stock**
   - `id`, `user_id`, `cree_par_id`, `type`, `dateEntree`
   - `fournisseur`, `numeroFacture`, `statut`
   - Index: `user_id`, `dateEntree`, `statut`

4. **ligne_entree**
   - `id`, `entree_id`, `medicament_id`
   - `quantite`, `prixUnitaire`, `prixTotal`, `lot`, `datePeremption`

5. **sortie_stock**
   - `id`, `user_id`, `cree_par_id`, `type`, `dateSortie`
   - `motif`, `statut`, `dispensation_id`
   - Index: `user_id`, `dateSortie`, `type`

6. **ligne_sortie**
   - `id`, `sortie_id`, `medicament_id`
   - `quantite`, `motif`

7. **dispensation**
   - `id`, `user_id`, `patient_id`
   - `ordonnance_id`, `consultation_id`, `hospitalization_id`
   - `prescripteur_id`, `dispensateur_id`
   - `dateDispensation`, `statut`
   - Index: `patient_id`, `ordonnance_id`, `dateDispensation`

8. **ligne_dispensation**
   - `id`, `dispensation_id`, `medicament_id`
   - `quantitePrescrite`, `quantiteDispensée`, `quantiteEnAttente`
   - `posologie`, `duree`, `prixUnitaire`, `prixTotal`

9. **inventaire**
   - `id`, `user_id`, `cree_par_id`
   - `dateInventaire`, `type`, `statut`
   - Index: `user_id`, `dateInventaire`

10. **ligne_inventaire**
    - `id`, `inventaire_id`, `medicament_id`
    - `quantiteTheorique`, `quantiteReelle`, `ecart`

#### Module Facturation

1. **facture**
   - `id`, `user_id`, `patient_id`
   - `numeroFacture` (unique), `dateFacture`, `dateEcheance`
   - `consultation_id`, `hospitalization_id`, `acteChirurgical_id`
   - `montantHT`, `montantTVA`, `montantTTC`
   - `montantRemise`, `montantNet`, `montantPaye`, `montantRestant`
   - `assurance_id`, `montantAssurance`, `montantPatient`
   - `statut`, `type`, `cree_par_id`, `validee_par_id`, `dateValidation`
   - Index: `(user_id, numeroFacture)`, `(patient_id, dateFacture)`, `statut`

2. **ligne_facture**
   - `id`, `facture_id`
   - `type`, `description`
   - `consultation_id`, `examen_id`, `acteChirurgical_id`, `dispensation_id`
   - `quantite`, `prixUnitaire`, `tauxTVA`
   - `montantHT`, `montantTVA`, `montantTTC`
   - Index: `facture_id`

3. **paiement**
   - `id`, `facture_id`, `user_id`, `patient_id`
   - `datePaiement`, `montant`, `modePaiement`
   - `reference`, `encaisse_par_id`, `statut`
   - Index: `(facture_id, datePaiement)`, `patient_id`

4. **remise**
   - `id`, `facture_id`
   - `type`, `valeur`, `montant`
   - `motif`, `accordee_par_id`
   - Index: `facture_id`

5. **assurance**
   - `id`, `user_id`
   - `nom`, `numeroContrat`, `tauxPriseEnCharge`, `isActive`
   - Index: `user_id`

6. **tarif**
   - `id`, `user_id`
   - `type`, `code`, `libelle`
   - `prixHT`, `tauxTVA`, `prixTTC`
   - `dateDebut`, `dateFin`, `isActive`
   - Index: `(user_id, type, code)`

### 6.3 Contraintes et Relations

#### Clés étrangères

- Toutes les tables ont `user_id` → `user.id` (CASCADE)
- `medicament.user_id` → `user.id` (CASCADE)
- `stock.medicament_id` → `medicament.id` (CASCADE)
- `dispensation.patient_id` → `patient.id` (RESTRICT)
- `dispensation.ordonnance_id` → `ordonnance.id` (SET NULL)
- `facture.patient_id` → `patient.id` (RESTRICT)
- `facture.consultation_id` → `consultation.id` (SET NULL)
- `ligne_facture.facture_id` → `facture.id` (CASCADE)
- `paiement.facture_id` → `facture.id` (CASCADE)

#### Contraintes d'intégrité

- `stock.quantiteDisponible >= 0`
- `stock.quantiteReservee >= 0`
- `facture.montantNet >= 0`
- `facture.montantPaye <= facture.montantNet`
- `paiement.montant > 0`
- `remise.montant >= 0`
- `tarif.prixHT > 0`

#### Index de performance

- `stock`: `(medicament_id, user_id)` pour recherche rapide
- `facture`: `(user_id, numeroFacture)` pour unicité et recherche
- `paiement`: `(facture_id, datePaiement)` pour historique
- `dispensation`: `(patient_id, dateDispensation)` pour historique patient

---

## 7. Migrations

### 7.1 Migration Initiale - Module Pharmacie

```typescript
// migrations/XXXXXX-CreatePharmacieModule.ts
export class CreatePharmacieModule implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // Table medicament
    await queryRunner.query(`
      CREATE TABLE "medicament" (
        "id" SERIAL PRIMARY KEY,
        "user_id" INTEGER NOT NULL,
        "nom" VARCHAR(200) NOT NULL,
        "dci" VARCHAR(200) NOT NULL,
        "forme" VARCHAR(50) NOT NULL,
        "dosage" VARCHAR(100),
        "unite" VARCHAR(50),
        "type" VARCHAR(20) DEFAULT 'MEDICAMENT',
        "categorie" VARCHAR(50),
        "voieAdministration" VARCHAR(50),
        "prescriptionObligatoire" BOOLEAN DEFAULT false,
        "stupéfiant" BOOLEAN DEFAULT false,
        "psychotrope" BOOLEAN DEFAULT false,
        "numeroAutorisation" VARCHAR(50),
        "laboratoire" VARCHAR(200),
        "prixAchat" DECIMAL(10,2),
        "prixVente" DECIMAL(10,2),
        "codeBarre" VARCHAR(50),
        "isActive" BOOLEAN DEFAULT true,
        "notes" TEXT,
        "createdAt" TIMESTAMP DEFAULT NOW(),
        "updatedAt" TIMESTAMP DEFAULT NOW(),
        CONSTRAINT "FK_medicament_user" FOREIGN KEY ("user_id") 
          REFERENCES "user"("id") ON DELETE CASCADE
      )
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_medicament_user" ON "medicament"("user_id")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_medicament_nom" ON "medicament"("nom")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_medicament_dci" ON "medicament"("dci")
    `);

    // Table stock
    await queryRunner.query(`
      CREATE TABLE "stock" (
        "id" SERIAL PRIMARY KEY,
        "medicament_id" INTEGER NOT NULL,
        "user_id" INTEGER NOT NULL,
        "quantiteDisponible" INTEGER DEFAULT 0,
        "quantiteReservee" INTEGER DEFAULT 0,
        "quantiteEnCommande" INTEGER DEFAULT 0,
        "seuilMinimum" INTEGER,
        "seuilMaximum" INTEGER,
        "emplacement" VARCHAR(100),
        "lot" VARCHAR(50),
        "datePeremption" DATE,
        "prixUnitaire" DECIMAL(10,2),
        "createdAt" TIMESTAMP DEFAULT NOW(),
        "updatedAt" TIMESTAMP DEFAULT NOW(),
        CONSTRAINT "FK_stock_medicament" FOREIGN KEY ("medicament_id") 
          REFERENCES "medicament"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_stock_user" FOREIGN KEY ("user_id") 
          REFERENCES "user"("id") ON DELETE CASCADE,
        CONSTRAINT "CHK_stock_quantite" CHECK ("quantiteDisponible" >= 0 AND "quantiteReservee" >= 0)
      )
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_stock_medicament_user" 
        ON "stock"("medicament_id", "user_id")
    `);

    // Table entree_stock
    await queryRunner.query(`
      CREATE TABLE "entree_stock" (
        "id" SERIAL PRIMARY KEY,
        "user_id" INTEGER NOT NULL,
        "cree_par_id" INTEGER,
        "type" VARCHAR(20) DEFAULT 'ACHAT',
        "dateEntree" DATE NOT NULL,
        "fournisseur" VARCHAR(200),
        "numeroFacture" VARCHAR(100),
        "numeroBonReception" VARCHAR(100),
        "notes" TEXT,
        "statut" VARCHAR(20) DEFAULT 'BROUILLON',
        "createdAt" TIMESTAMP DEFAULT NOW(),
        "updatedAt" TIMESTAMP DEFAULT NOW(),
        CONSTRAINT "FK_entree_user" FOREIGN KEY ("user_id") 
          REFERENCES "user"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_entree_staff" FOREIGN KEY ("cree_par_id") 
          REFERENCES "staff"("id") ON DELETE SET NULL
      )
    `);

    // Table ligne_entree
    await queryRunner.query(`
      CREATE TABLE "ligne_entree" (
        "id" SERIAL PRIMARY KEY,
        "entree_id" INTEGER NOT NULL,
        "medicament_id" INTEGER NOT NULL,
        "quantite" INTEGER NOT NULL,
        "prixUnitaire" DECIMAL(10,2),
        "prixTotal" DECIMAL(10,2),
        "lot" VARCHAR(50),
        "datePeremption" DATE,
        "emplacement" VARCHAR(100),
        "createdAt" TIMESTAMP DEFAULT NOW(),
        CONSTRAINT "FK_ligne_entree_entree" FOREIGN KEY ("entree_id") 
          REFERENCES "entree_stock"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_ligne_entree_medicament" FOREIGN KEY ("medicament_id") 
          REFERENCES "medicament"("id") ON DELETE RESTRICT
      )
    `);

    // Table dispensation
    await queryRunner.query(`
      CREATE TABLE "dispensation" (
        "id" SERIAL PRIMARY KEY,
        "user_id" INTEGER NOT NULL,
        "patient_id" INTEGER NOT NULL,
        "ordonnance_id" INTEGER,
        "consultation_id" INTEGER,
        "hospitalization_id" INTEGER,
        "prescripteur_id" INTEGER,
        "dispensateur_id" INTEGER,
        "dateDispensation" DATE NOT NULL,
        "statut" VARCHAR(20) DEFAULT 'EN_ATTENTE',
        "notes" TEXT,
        "createdAt" TIMESTAMP DEFAULT NOW(),
        "updatedAt" TIMESTAMP DEFAULT NOW(),
        CONSTRAINT "FK_dispensation_user" FOREIGN KEY ("user_id") 
          REFERENCES "user"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_dispensation_patient" FOREIGN KEY ("patient_id") 
          REFERENCES "patient"("id") ON DELETE RESTRICT,
        CONSTRAINT "FK_dispensation_ordonnance" FOREIGN KEY ("ordonnance_id") 
          REFERENCES "ordonnance"("id") ON DELETE SET NULL,
        CONSTRAINT "FK_dispensation_consultation" FOREIGN KEY ("consultation_id") 
          REFERENCES "consultation"("id") ON DELETE SET NULL,
        CONSTRAINT "FK_dispensation_hospitalization" FOREIGN KEY ("hospitalization_id") 
          REFERENCES "hospitalization"("id") ON DELETE SET NULL
      )
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_dispensation_patient" ON "dispensation"("patient_id")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_dispensation_ordonnance" ON "dispensation"("ordonnance_id")
    `);

    // Table ligne_dispensation
    await queryRunner.query(`
      CREATE TABLE "ligne_dispensation" (
        "id" SERIAL PRIMARY KEY,
        "dispensation_id" INTEGER NOT NULL,
        "medicament_id" INTEGER NOT NULL,
        "quantitePrescrite" INTEGER NOT NULL,
        "quantiteDispensée" INTEGER DEFAULT 0,
        "quantiteEnAttente" INTEGER DEFAULT 0,
        "posologie" TEXT,
        "duree" TEXT,
        "prixUnitaire" DECIMAL(10,2),
        "prixTotal" DECIMAL(10,2),
        "notes" TEXT,
        "createdAt" TIMESTAMP DEFAULT NOW(),
        "updatedAt" TIMESTAMP DEFAULT NOW(),
        CONSTRAINT "FK_ligne_dispensation_dispensation" FOREIGN KEY ("dispensation_id") 
          REFERENCES "dispensation"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_ligne_dispensation_medicament" FOREIGN KEY ("medicament_id") 
          REFERENCES "medicament"("id") ON DELETE RESTRICT
      )
    `);

    // Tables inventaire et ligne_inventaire (similaires)
    // ... (code similaire pour inventaire)
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "ligne_dispensation"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "dispensation"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "ligne_entree"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "entree_stock"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "stock"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "medicament"`);
  }
}
```

### 7.2 Migration Initiale - Module Facturation

```typescript
// migrations/XXXXXX-CreateFacturationModule.ts
export class CreateFacturationModule implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // Table facture
    await queryRunner.query(`
      CREATE TABLE "facture" (
        "id" SERIAL PRIMARY KEY,
        "user_id" INTEGER NOT NULL,
        "patient_id" INTEGER NOT NULL,
        "numeroFacture" VARCHAR(50) UNIQUE NOT NULL,
        "dateFacture" DATE NOT NULL,
        "dateEcheance" DATE,
        "consultation_id" INTEGER,
        "hospitalization_id" INTEGER,
        "acteChirurgical_id" INTEGER,
        "montantHT" DECIMAL(12,2) DEFAULT 0,
        "montantTVA" DECIMAL(12,2) DEFAULT 0,
        "montantTTC" DECIMAL(12,2) DEFAULT 0,
        "montantRemise" DECIMAL(12,2) DEFAULT 0,
        "montantNet" DECIMAL(12,2) DEFAULT 0,
        "montantPaye" DECIMAL(12,2) DEFAULT 0,
        "montantRestant" DECIMAL(12,2) DEFAULT 0,
        "assurance_id" INTEGER,
        "montantAssurance" DECIMAL(12,2) DEFAULT 0,
        "montantPatient" DECIMAL(12,2) DEFAULT 0,
        "statut" VARCHAR(20) DEFAULT 'BROUILLON',
        "type" VARCHAR(20) DEFAULT 'CONSULTATION',
        "cree_par_id" INTEGER,
        "validee_par_id" INTEGER,
        "dateValidation" TIMESTAMP,
        "notes" TEXT,
        "conditionsPaiement" TEXT,
        "createdAt" TIMESTAMP DEFAULT NOW(),
        "updatedAt" TIMESTAMP DEFAULT NOW(),
        CONSTRAINT "FK_facture_user" FOREIGN KEY ("user_id") 
          REFERENCES "user"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_facture_patient" FOREIGN KEY ("patient_id") 
          REFERENCES "patient"("id") ON DELETE RESTRICT,
        CONSTRAINT "FK_facture_consultation" FOREIGN KEY ("consultation_id") 
          REFERENCES "consultation"("id") ON DELETE SET NULL,
        CONSTRAINT "FK_facture_hospitalization" FOREIGN KEY ("hospitalization_id") 
          REFERENCES "hospitalization"("id") ON DELETE SET NULL,
        CONSTRAINT "CHK_facture_montants" CHECK (
          "montantNet" >= 0 AND 
          "montantPaye" >= 0 AND 
          "montantPaye" <= "montantNet"
        )
      )
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_facture_numero" 
        ON "facture"("user_id", "numeroFacture")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_facture_patient_date" 
        ON "facture"("patient_id", "dateFacture")
    `);

    // Table ligne_facture
    await queryRunner.query(`
      CREATE TABLE "ligne_facture" (
        "id" SERIAL PRIMARY KEY,
        "facture_id" INTEGER NOT NULL,
        "type" VARCHAR(30) NOT NULL,
        "description" TEXT NOT NULL,
        "consultation_id" INTEGER,
        "examen_id" INTEGER,
        "acteChirurgical_id" INTEGER,
        "dispensation_id" INTEGER,
        "quantite" INTEGER DEFAULT 1,
        "prixUnitaire" DECIMAL(10,2) NOT NULL,
        "tauxTVA" DECIMAL(5,2) DEFAULT 0,
        "montantHT" DECIMAL(12,2) NOT NULL,
        "montantTVA" DECIMAL(12,2) NOT NULL,
        "montantTTC" DECIMAL(12,2) NOT NULL,
        "notes" TEXT,
        "createdAt" TIMESTAMP DEFAULT NOW(),
        CONSTRAINT "FK_ligne_facture_facture" FOREIGN KEY ("facture_id") 
          REFERENCES "facture"("id") ON DELETE CASCADE
      )
    `);

    // Table paiement
    await queryRunner.query(`
      CREATE TABLE "paiement" (
        "id" SERIAL PRIMARY KEY,
        "facture_id" INTEGER NOT NULL,
        "user_id" INTEGER NOT NULL,
        "patient_id" INTEGER NOT NULL,
        "datePaiement" DATE NOT NULL,
        "montant" DECIMAL(12,2) NOT NULL,
        "modePaiement" VARCHAR(20) NOT NULL,
        "reference" VARCHAR(100),
        "encaisse_par_id" INTEGER,
        "notes" TEXT,
        "statut" VARCHAR(20) DEFAULT 'VALIDE',
        "createdAt" TIMESTAMP DEFAULT NOW(),
        "updatedAt" TIMESTAMP DEFAULT NOW(),
        CONSTRAINT "FK_paiement_facture" FOREIGN KEY ("facture_id") 
          REFERENCES "facture"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_paiement_user" FOREIGN KEY ("user_id") 
          REFERENCES "user"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_paiement_patient" FOREIGN KEY ("patient_id") 
          REFERENCES "patient"("id") ON DELETE RESTRICT,
        CONSTRAINT "CHK_paiement_montant" CHECK ("montant" > 0)
      )
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_paiement_facture_date" 
        ON "paiement"("facture_id", "datePaiement")
    `);

    // Table remise
    await queryRunner.query(`
      CREATE TABLE "remise" (
        "id" SERIAL PRIMARY KEY,
        "facture_id" INTEGER NOT NULL,
        "type" VARCHAR(20) NOT NULL,
        "valeur" DECIMAL(10,2) NOT NULL,
        "montant" DECIMAL(12,2) NOT NULL,
        "motif" TEXT,
        "accordee_par_id" INTEGER,
        "notes" TEXT,
        "createdAt" TIMESTAMP DEFAULT NOW(),
        CONSTRAINT "FK_remise_facture" FOREIGN KEY ("facture_id") 
          REFERENCES "facture"("id") ON DELETE CASCADE,
        CONSTRAINT "CHK_remise_montant" CHECK ("montant" >= 0)
      )
    `);

    // Table assurance
    await queryRunner.query(`
      CREATE TABLE "assurance" (
        "id" SERIAL PRIMARY KEY,
        "user_id" INTEGER NOT NULL,
        "nom" VARCHAR(200) NOT NULL,
        "numeroContrat" VARCHAR(100),
        "tauxPriseEnCharge" DECIMAL(5,2) DEFAULT 0,
        "isActive" BOOLEAN DEFAULT true,
        "notes" TEXT,
        "createdAt" TIMESTAMP DEFAULT NOW(),
        "updatedAt" TIMESTAMP DEFAULT NOW(),
        CONSTRAINT "FK_assurance_user" FOREIGN KEY ("user_id") 
          REFERENCES "user"("id") ON DELETE CASCADE
      )
    `);

    // Table tarif
    await queryRunner.query(`
      CREATE TABLE "tarif" (
        "id" SERIAL PRIMARY KEY,
        "user_id" INTEGER NOT NULL,
        "type" VARCHAR(30) NOT NULL,
        "code" VARCHAR(50) NOT NULL,
        "libelle" VARCHAR(200) NOT NULL,
        "prixHT" DECIMAL(10,2) NOT NULL,
        "tauxTVA" DECIMAL(5,2) DEFAULT 0,
        "prixTTC" DECIMAL(10,2) NOT NULL,
        "dateDebut" DATE,
        "dateFin" DATE,
        "isActive" BOOLEAN DEFAULT true,
        "createdAt" TIMESTAMP DEFAULT NOW(),
        "updatedAt" TIMESTAMP DEFAULT NOW(),
        CONSTRAINT "FK_tarif_user" FOREIGN KEY ("user_id") 
          REFERENCES "user"("id") ON DELETE CASCADE,
        CONSTRAINT "CHK_tarif_prix" CHECK ("prixHT" > 0)
      )
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_tarif_user_type_code" 
        ON "tarif"("user_id", "type", "code")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "tarif"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "assurance"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "remise"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "paiement"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "ligne_facture"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "facture"`);
  }
}
```

### 7.3 Migration - Ajout Relations Manquantes

```typescript
// migrations/XXXXXX-AddPharmacieFacturationRelations.ts
export class AddPharmacieFacturationRelations implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // Ajouter relation sortie_stock -> dispensation
    await queryRunner.query(`
      ALTER TABLE "sortie_stock" 
      ADD COLUMN "dispensation_id" INTEGER,
      ADD CONSTRAINT "FK_sortie_dispensation" 
        FOREIGN KEY ("dispensation_id") 
        REFERENCES "dispensation"("id") ON DELETE SET NULL
    `);

    // Ajouter relation ligne_facture -> dispensation
    await queryRunner.query(`
      ALTER TABLE "ligne_facture" 
      ADD CONSTRAINT "FK_ligne_facture_dispensation" 
        FOREIGN KEY ("dispensation_id") 
        REFERENCES "dispensation"("id") ON DELETE SET NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "sortie_stock" 
      DROP CONSTRAINT "FK_sortie_dispensation",
      DROP COLUMN "dispensation_id"
    `);
    await queryRunner.query(`
      ALTER TABLE "ligne_facture" 
      DROP CONSTRAINT "FK_ligne_facture_dispensation"
    `);
  }
}
```

---

## 8. Endpoints API

### 8.1 Module Pharmacie

#### 8.1.1 Médicaments

| Méthode | Endpoint | Rôles | Description |
|---------|----------|-------|-------------|
| `POST` | `/api/pharmacie/medicaments` | PHARMACIEN, ADMIN_LOCAL, SECRETAIRE | Créer un médicament |
| `GET` | `/api/pharmacie/medicaments` | PHARMACIEN, MEDECIN, INFIRMIER, SECRETAIRE, ADMIN_LOCAL | Lister les médicaments (pagination, recherche) |
| `GET` | `/api/pharmacie/medicaments/:id` | PHARMACIEN, MEDECIN, INFIRMIER, SECRETAIRE, ADMIN_LOCAL | Détails d'un médicament |
| `PUT` | `/api/pharmacie/medicaments/:id` | PHARMACIEN, ADMIN_LOCAL, SECRETAIRE | Modifier un médicament |
| `DELETE` | `/api/pharmacie/medicaments/:id` | PHARMACIEN, ADMIN_LOCAL | Désactiver un médicament |

**Payloads**:

```typescript
// POST /api/pharmacie/medicaments
{
  "nom": "Paracétamol 500mg",
  "dci": "Paracétamol",
  "forme": "Comprimé",
  "dosage": "500mg",
  "type": "MEDICAMENT",
  "categorie": "ANALGESIQUE",
  "voieAdministration": "ORALE",
  "prixAchat": 500.00,
  "prixVente": 750.00,
  "codeBarre": "1234567890123"
}

// GET /api/pharmacie/medicaments?page=1&limit=10&search=paracétamol&type=MEDICAMENT
```

#### 8.1.2 Stocks

| Méthode | Endpoint | Rôles | Description |
|---------|----------|-------|-------------|
| `GET` | `/api/pharmacie/stocks` | PHARMACIEN, MEDECIN, INFIRMIER, SECRETAIRE, ADMIN_LOCAL | Lister les stocks |
| `GET` | `/api/pharmacie/stocks/:medicamentId` | PHARMACIEN, MEDECIN, INFIRMIER, SECRETAIRE, ADMIN_LOCAL | Stock d'un médicament |
| `GET` | `/api/pharmacie/stocks/alertes` | PHARMACIEN, ADMIN_LOCAL, SECRETAIRE | Stocks faibles (alertes) |
| `PATCH` | `/api/pharmacie/stocks/:id` | PHARMACIEN, ADMIN_LOCAL, SECRETAIRE | Modifier seuils d'alerte |

#### 8.1.3 Entrées de Stock

| Méthode | Endpoint | Rôles | Description |
|---------|----------|-------|-------------|
| `POST` | `/api/pharmacie/entrees` | PHARMACIEN, ADMIN_LOCAL, SECRETAIRE | Créer une entrée de stock |
| `GET` | `/api/pharmacie/entrees` | PHARMACIEN, ADMIN_LOCAL, SECRETAIRE | Lister les entrées |
| `GET` | `/api/pharmacie/entrees/:id` | PHARMACIEN, ADMIN_LOCAL, SECRETAIRE | Détails d'une entrée |
| `PATCH` | `/api/pharmacie/entrees/:id/valider` | PHARMACIEN, ADMIN_LOCAL | Valider une entrée (met à jour les stocks) |
| `PATCH` | `/api/pharmacie/entrees/:id/annuler` | PHARMACIEN, ADMIN_LOCAL | Annuler une entrée |

**Payload**:

```typescript
// POST /api/pharmacie/entrees
{
  "type": "ACHAT",
  "dateEntree": "2024-01-15",
  "fournisseur": "Pharmacie Centrale",
  "numeroFacture": "FAC-2024-001",
  "lignes": [
    {
      "medicamentId": 1,
      "quantite": 100,
      "prixUnitaire": 500.00,
      "lot": "LOT-2024-001",
      "datePeremption": "2026-12-31"
    }
  ]
}
```

#### 8.1.4 Dispensations

| Méthode | Endpoint | Rôles | Description |
|---------|----------|-------|-------------|
| `POST` | `/api/pharmacie/dispensations` | PHARMACIEN, MEDECIN, INFIRMIER, ADMIN_LOCAL | Créer une dispensation |
| `GET` | `/api/pharmacie/dispensations` | PHARMACIEN, MEDECIN, INFIRMIER, SECRETAIRE, ADMIN_LOCAL | Lister les dispensations |
| `GET` | `/api/pharmacie/dispensations/:id` | PHARMACIEN, MEDECIN, INFIRMIER, SECRETAIRE, ADMIN_LOCAL | Détails d'une dispensation |
| `POST` | `/api/pharmacie/dispensations/:id/dispenser` | PHARMACIEN, INFIRMIER, ADMIN_LOCAL | Effectuer la dispensation (vérifie stock, met à jour) |
| `GET` | `/api/pharmacie/dispensations/ordonnance/:ordonnanceId` | PHARMACIEN, MEDECIN, INFIRMIER, ADMIN_LOCAL | Dispensations d'une ordonnance |
| `GET` | `/api/pharmacie/dispensations/patient/:patientId` | PHARMACIEN, MEDECIN, INFIRMIER, ADMIN_LOCAL | Historique dispensations patient |

**Payload**:

```typescript
// POST /api/pharmacie/dispensations
{
  "ordonnanceId": 123,
  "patientId": 456,
  "consultationId": 789,
  "lignes": [
    {
      "medicamentId": 1,
      "quantitePrescrite": 20,
      "posologie": "1 comprimé matin et soir",
      "duree": "10 jours"
    }
  ]
}

// POST /api/pharmacie/dispensations/:id/dispenser
{
  "lignes": [
    {
      "ligneDispensationId": 1,
      "quantiteDispensée": 20, // ou moins si stock insuffisant
      "notes": "Dispensation complète"
    }
  ]
}
```

#### 8.1.5 Inventaires

| Méthode | Endpoint | Rôles | Description |
|---------|----------|-------|-------------|
| `POST` | `/api/pharmacie/inventaires` | PHARMACIEN, ADMIN_LOCAL | Créer un inventaire |
| `GET` | `/api/pharmacie/inventaires` | PHARMACIEN, ADMIN_LOCAL, SECRETAIRE | Lister les inventaires |
| `GET` | `/api/pharmacie/inventaires/:id` | PHARMACIEN, ADMIN_LOCAL, SECRETAIRE | Détails d'un inventaire |
| `POST` | `/api/pharmacie/inventaires/:id/lignes` | PHARMACIEN, ADMIN_LOCAL, SECRETAIRE | Ajouter une ligne d'inventaire |
| `PATCH` | `/api/pharmacie/inventaires/:id/terminer` | PHARMACIEN, ADMIN_LOCAL | Terminer l'inventaire |
| `PATCH` | `/api/pharmacie/inventaires/:id/valider` | PHARMACIEN, ADMIN_LOCAL | Valider l'inventaire (ajuste les stocks) |

### 8.2 Module Facturation

#### 8.2.1 Factures

| Méthode | Endpoint | Rôles | Description |
|---------|----------|-------|-------------|
| `POST` | `/api/facturation/factures` | SECRETAIRE, ADMIN_LOCAL | Créer une facture manuelle |
| `GET` | `/api/facturation/factures` | PHARMACIEN, MEDECIN, SECRETAIRE, ADMIN_LOCAL | Lister les factures (filtres: patient, statut, date) |
| `GET` | `/api/facturation/factures/:id` | PHARMACIEN, MEDECIN, SECRETAIRE, ADMIN_LOCAL | Détails d'une facture |
| `PUT` | `/api/facturation/factures/:id` | SECRETAIRE, ADMIN_LOCAL | Modifier une facture (brouillon uniquement) |
| `PATCH` | `/api/facturation/factures/:id/valider` | ADMIN_LOCAL | Valider une facture |
| `PATCH` | `/api/facturation/factures/:id/annuler` | ADMIN_LOCAL | Annuler une facture |
| `GET` | `/api/facturation/factures/:id/pdf` | PHARMACIEN, MEDECIN, SECRETAIRE, ADMIN_LOCAL | Exporter facture en PDF |
| `POST` | `/api/facturation/factures/consultation/:consultationId` | SECRETAIRE, ADMIN_LOCAL | Générer facture depuis consultation |
| `POST` | `/api/facturation/factures/hospitalisation/:hospitalizationId` | SECRETAIRE, ADMIN_LOCAL | Générer facture depuis hospitalisation |
| `POST` | `/api/facturation/factures/dispensation/:dispensationId` | PHARMACIEN, SECRETAIRE, ADMIN_LOCAL | Générer facture depuis dispensation |

**Payloads**:

```typescript
// POST /api/facturation/factures
{
  "patientId": 456,
  "dateFacture": "2024-01-15",
  "dateEcheance": "2024-02-15",
  "assuranceId": 1,
  "lignes": [
    {
      "type": "CONSULTATION",
      "description": "Consultation générale",
      "quantite": 1,
      "prixUnitaire": 5000.00,
      "tauxTVA": 18
    }
  ],
  "notes": "Facture pour consultation"
}

// GET /api/facturation/factures?patientId=456&statut=PAYEE&startDate=2024-01-01&endDate=2024-01-31
```

#### 8.2.2 Lignes de Facture

| Méthode | Endpoint | Rôles | Description |
|---------|----------|-------|-------------|
| `POST` | `/api/facturation/factures/:factureId/lignes` | SECRETAIRE, ADMIN_LOCAL | Ajouter une ligne |
| `PUT` | `/api/facturation/factures/:factureId/lignes/:id` | SECRETAIRE, ADMIN_LOCAL | Modifier une ligne |
| `DELETE` | `/api/facturation/factures/:factureId/lignes/:id` | SECRETAIRE, ADMIN_LOCAL | Supprimer une ligne |

#### 8.2.3 Paiements

| Méthode | Endpoint | Rôles | Description |
|---------|----------|-------|-------------|
| `POST` | `/api/facturation/paiements` | PHARMACIEN, SECRETAIRE, ADMIN_LOCAL | Enregistrer un paiement |
| `GET` | `/api/facturation/paiements` | PHARMACIEN, SECRETAIRE, ADMIN_LOCAL | Lister les paiements |
| `GET` | `/api/facturation/paiements/facture/:factureId` | PHARMACIEN, SECRETAIRE, ADMIN_LOCAL | Paiements d'une facture |
| `PATCH` | `/api/facturation/paiements/:id/annuler` | ADMIN_LOCAL | Annuler un paiement |

**Payload**:

```typescript
// POST /api/facturation/paiements
{
  "factureId": 789,
  "datePaiement": "2024-01-15",
  "montant": 5000.00,
  "modePaiement": "ESPECES",
  "reference": "CHQ-2024-001",
  "notes": "Paiement en espèces"
}
```

#### 8.2.4 Remises

| Méthode | Endpoint | Rôles | Description |
|---------|----------|-------|-------------|
| `POST` | `/api/facturation/factures/:factureId/remises` | ADMIN_LOCAL | Appliquer une remise |
| `DELETE` | `/api/facturation/remises/:id` | ADMIN_LOCAL | Supprimer une remise |

**Payload**:

```typescript
// POST /api/facturation/factures/:factureId/remises
{
  "type": "POURCENTAGE",
  "valeur": 10, // 10%
  "motif": "Remise patient fidèle"
}
```

#### 8.2.5 Tarifs

| Méthode | Endpoint | Rôles | Description |
|---------|----------|-------|-------------|
| `POST` | `/api/facturation/tarifs` | ADMIN_LOCAL | Créer un tarif |
| `GET` | `/api/facturation/tarifs` | PHARMACIEN, MEDECIN, SECRETAIRE, ADMIN_LOCAL | Lister les tarifs |
| `PUT` | `/api/facturation/tarifs/:id` | ADMIN_LOCAL | Modifier un tarif |
| `DELETE` | `/api/facturation/tarifs/:id` | ADMIN_LOCAL | Désactiver un tarif |

#### 8.2.6 Assurances

| Méthode | Endpoint | Rôles | Description |
|---------|----------|-------|-------------|
| `POST` | `/api/facturation/assurances` | ADMIN_LOCAL | Créer une assurance |
| `GET` | `/api/facturation/assurances` | SECRETAIRE, ADMIN_LOCAL | Lister les assurances |
| `PUT` | `/api/facturation/assurances/:id` | ADMIN_LOCAL | Modifier une assurance |

#### 8.2.7 Rapports

| Méthode | Endpoint | Rôles | Description |
|---------|----------|-------|-------------|
| `GET` | `/api/facturation/rapports/ventes` | ADMIN_LOCAL | Rapport des ventes (période, type) |
| `GET` | `/api/facturation/rapports/impayes` | ADMIN_LOCAL | Factures impayées |
| `GET` | `/api/facturation/rapports/recettes` | ADMIN_LOCAL | Recettes par période |

---

## 9. Règles Métier

### 9.1 Module Pharmacie

#### 9.1.1 Gestion des Stocks

1. **Création de Stock**
   - Un stock est créé automatiquement lors de la première entrée d'un médicament
   - Un médicament ne peut avoir qu'un seul stock par structure (contrainte unique)

2. **Entrées de Stock**
   - Une entrée en statut `BROUILLON` n'affecte pas les stocks
   - La validation d'une entrée (`VALIDEE`) :
     - Met à jour `stock.quantiteDisponible += quantite`
     - Met à jour `stock.prixUnitaire` si prix fourni
     - Enregistre lot et date de péremption si fournis
   - Une entrée validée ne peut pas être modifiée (seulement annulée)

3. **Sorties de Stock**
   - Une sortie validée diminue `stock.quantiteDisponible`
   - Vérification que `quantiteDisponible >= quantite` avant validation
   - Les sorties de type `DISPENSATION` sont liées à une dispensation

4. **Dispensations**
   - Création depuis une ordonnance : récupère automatiquement les médicaments prescrits
   - Vérification de stock avant dispensation :
     - Si stock suffisant → dispensation complète
     - Si stock insuffisant → dispensation partielle avec `quantiteEnAttente`
   - Lors de la dispensation :
     - Création automatique d'une sortie de stock
     - Mise à jour des quantités dispensées
     - Calcul automatique du prix total (prix unitaire × quantité)
   - Une dispensation complète peut déclencher la génération automatique d'une facture

5. **Inventaires**
   - Un inventaire en cours bloque les modifications de stock
   - La validation d'un inventaire ajuste les stocks :
     - `stock.quantiteDisponible = quantiteReelle`
     - Création d'une entrée/sortie d'ajustement si écart significatif

6. **Alertes Stock Faible**
   - Notification automatique si `quantiteDisponible <= seuilMinimum`
   - Dashboard avec liste des stocks faibles

#### 9.1.2 Médicaments

1. **Création**
   - DCI (Dénomination Commune Internationale) obligatoire
   - Code-barres unique par structure (si fourni)
   - Validation des champs réglementaires (stupéfiants, psychotropes)

2. **Prix**
   - `prixVente` utilisé pour les dispensations
   - `prixAchat` pour le calcul des marges

### 9.2 Module Facturation

#### 9.2.1 Factures

1. **Numérotation**
   - Format: `FACT-YYYY-XXXXX` (ex: `FACT-2024-00001`)
   - Numéro unique par structure
   - Génération automatique séquentielle

2. **Création**
   - Facture en statut `BROUILLON` par défaut
   - Calcul automatique des montants lors de l'ajout/modification de lignes
   - Une facture validée ne peut plus être modifiée (seulement annulée)

3. **Validation**
   - Vérification que la facture a au moins une ligne
   - Calcul automatique de tous les montants
   - Génération du numéro de facture si brouillon
   - Envoi de notification au patient (optionnel)

4. **Calcul des Montants**
   ```
   montantHT = Σ(ligne.montantHT)
   montantTVA = Σ(ligne.montantTVA)
   montantTTC = montantHT + montantTVA
   montantRemise = Σ(remise.montant)
   montantNet = montantTTC - montantRemise
   montantPaye = Σ(paiement.montant WHERE statut = 'VALIDE')
   montantRestant = montantNet - montantPaye
   ```

5. **Assurance**
   - Si assurance associée :
     - `montantAssurance = montantNet × (tauxPriseEnCharge / 100)`
     - `montantPatient = montantNet - montantAssurance`
   - Sinon : `montantPatient = montantNet`

6. **Statuts**
   - `BROUILLON` → `VALIDEE` → `ENVOYEE` → `PAYEE` ou `PARTIELLE` ou `IMPAYEE`
   - Passage automatique à `PAYEE` si `montantRestant <= 0`
   - Passage automatique à `IMPAYEE` si `dateEcheance` dépassée et non payée

#### 9.2.2 Paiements

1. **Enregistrement**
   - Vérification que `montant <= montantRestant` de la facture
   - Mise à jour automatique de `facture.montantPaye` et `facture.montantRestant`
   - Passage automatique à `PAYEE` si paiement complet

2. **Modes de Paiement**
   - `ESPECES`, `CHEQUE`, `VIREMENT`, `CARTE_BANCAIRE`, `MOBILE_MONEY`, `ASSURANCE`
   - Référence obligatoire pour chèque et virement

3. **Annulation**
   - Seul `ADMIN_LOCAL` peut annuler un paiement
   - Réajustement automatique des montants de la facture

#### 9.2.3 Remises

1. **Application**
   - Remise en pourcentage : `montant = montantTTC × (valeur / 100)`
   - Remise en montant fixe : `montant = valeur`
   - Vérification que `montant <= montantTTC`
   - Recalcul automatique de `montantNet`

2. **Autorisation**
   - Seul `ADMIN_LOCAL` peut appliquer une remise
   - Motif obligatoire pour traçabilité

#### 9.2.4 Génération Automatique

1. **Depuis Consultation**
   - Ligne facture : type `CONSULTATION`
   - Prix depuis tarif de type `CONSULTATION`
   - Ajout automatique des examens prescrits (si facturés)

2. **Depuis Hospitalisation**
   - Ligne facture : type `HOSPITALISATION` (nombre de jours × tarif journalier)
   - Ajout des consommables utilisés
   - Ajout des examens réalisés

3. **Depuis Dispensation**
   - Lignes facture : type `MEDICAMENT`
   - Prix depuis `ligneDispensation.prixTotal`
   - Une dispensation ne peut générer qu'une seule facture

#### 9.2.5 Tarifs

1. **Gestion**
   - Un tarif est actif si `isActive = true` et date dans `[dateDebut, dateFin]`
   - Recherche du tarif le plus récent pour un type/code donné
   - Historique des tarifs (non suppression, désactivation)

---

## 10. Points Critiques

### 10.1 Cohérence des Données

1. **Stocks**
   - **Problème**: Risque de stocks négatifs si validation simultanée
   - **Solution**: Transactions SQL avec verrous (SELECT FOR UPDATE)
   - **Implémentation**:
     ```typescript
     await this.dataSource.transaction(async (manager) => {
       const stock = await manager.findOne(Stock, {
         where: { id: stockId },
         lock: { mode: 'pessimistic_write' }
       });
       if (stock.quantiteDisponible < quantite) {
         throw new BadRequestException('Stock insuffisant');
       }
       stock.quantiteDisponible -= quantite;
       await manager.save(stock);
     });
     ```

2. **Factures**
   - **Problème**: Calculs de montants désynchronisés
   - **Solution**: Recalcul systématique à chaque modification
   - **Implémentation**: Méthode `facture.calculerMontants()` appelée après chaque modification

3. **Numérotation Factures**
   - **Problème**: Risque de doublons en cas de création simultanée
   - **Solution**: Séquence PostgreSQL ou verrou au niveau application
   - **Implémentation**:
     ```typescript
     async genererNumeroFacture(userId: number): Promise<string> {
       const year = new Date().getFullYear();
       const count = await this.factureRepo.count({
         where: { user: { id: userId }, dateFacture: Between(startOfYear, endOfYear) }
       });
       return `FACT-${year}-${String(count + 1).padStart(5, '0')}`;
     }
     ```

### 10.2 Sécurité et Accès

1. **Isolation Multi-tenant**
   - Toutes les requêtes doivent filtrer par `user_id`
   - Vérification systématique dans les services :
     ```typescript
     const facture = await this.factureRepo.findOne({
       where: { id, user: { id: userId } }
     });
     if (!facture) throw new NotFoundException();
     ```

2. **Permissions par Rôle**
   - `ADMIN_LOCAL`: Accès complet (création, modification, validation, annulation)
   - `PHARMACIEN`: Gestion complète pharmacie, dispensation, génération factures depuis dispensations, encaissement paiements
   - `SECRETAIRE`: Création et modification (sauf validation/annulation)
   - `MEDECIN`, `INFIRMIER`: Lecture et création limitée (dispensations)
   - Guards `@RolesInternes()` sur tous les endpoints

3. **Audit Trail**
   - Enregistrement de toutes les actions critiques :
     - Création/modification/validation de factures
     - Enregistrement de paiements
     - Application de remises
     - Validation d'entrées/sorties de stock
   - Utilisation du service `AuditService` existant

### 10.3 Performance

1. **Index de Base de Données**
   - Index sur toutes les clés étrangères
   - Index composites pour recherches fréquentes :
     - `(user_id, numeroFacture)` sur facture
     - `(medicament_id, user_id)` sur stock
     - `(patient_id, dateFacture)` sur facture

2. **Pagination**
   - Toutes les listes sont paginées (par défaut: 10, max: 100)
   - Utilisation de `skip()` et `take()` TypeORM

3. **Cache**
   - Cache des tarifs actifs (TTL: 1 heure)
   - Cache des stocks faibles (TTL: 15 minutes)

### 10.4 Intégrité Transactionnelle

1. **Dispensation**
   - Transaction atomique :
     - Création/mise à jour dispensation
     - Création sortie de stock
     - Mise à jour stock disponible
     - Si échec → rollback complet

2. **Paiement**
   - Transaction atomique :
     - Création paiement
     - Mise à jour facture (montantPaye, montantRestant, statut)
     - Si échec → rollback

3. **Validation Entrée Stock**
   - Transaction atomique :
     - Mise à jour statut entrée
     - Création/mise à jour stock
     - Si échec → rollback

---

## 11. Améliorations Structurelles

### 11.1 Architecture

1. **Event-Driven Architecture**
   - Implémentation d'un bus d'événements (EventEmitter ou RabbitMQ)
   - Émission d'événements domain :
     - `OrdonnanceCreeeEvent` → Création automatique dispensation (optionnel)
     - `DispensationCompleteeEvent` → Génération facture pharmacie
     - `FactureGenereeEvent` → Notification patient
     - `PaiementEnregistreEvent` → Mise à jour statut facture
   - Découplage des modules via événements

2. **CQRS (Command Query Responsibility Segregation)**
   - Séparation des commandes (écriture) et requêtes (lecture)
   - Optimisation des requêtes de lecture (projections dédiées)
   - Exemple: Table `facture_summary` pour rapports rapides

3. **Domain Events**
   - Événements métier dans les entités :
     ```typescript
     class Facture {
       private events: DomainEvent[] = [];
       
       valider() {
         this.statut = StatutFacture.VALIDEE;
         this.events.push(new FactureValideeEvent(this.id));
       }
       
       getUncommittedEvents(): DomainEvent[] {
         return this.events;
       }
     }
     ```

### 11.2 Services Externes

1. **Génération PDF**
   - Service dédié pour factures PDF (Puppeteer ou PDFKit)
   - Templates personnalisables par structure
   - Cache des PDF générés

2. **Notifications**
   - Intégration avec `NotificationService` existant
   - Notifications pour :
     - Stocks faibles
     - Factures impayées
     - Dispensations en attente

3. **Export de Données**
   - Export CSV/Excel pour :
     - Rapports de ventes
     - Historique dispensations
     - État des stocks

### 11.3 Optimisations

1. **Calculs Asynchrones**
   - Calculs de rapports en arrière-plan (jobs)
   - Génération de PDF asynchrone

2. **Batch Operations**
   - Validation groupée d'entrées de stock
   - Génération groupée de factures

3. **Archivage**
   - Archivage automatique des factures payées > 2 ans
   - Archivage des dispensations > 1 an

### 11.4 Tests

1. **Tests Unitaires**
   - Services métier (calculs, validations)
   - Entités (méthodes métier)

2. **Tests d'Intégration**
   - Workflows complets (Consultation → Dispensation → Facture → Paiement)
   - Transactions (rollback en cas d'erreur)

3. **Tests E2E**
   - Scénarios utilisateur complets
   - Tests de performance (charges)

---

## Conclusion

Cette architecture propose une intégration complète et cohérente des modules **Pharmacie** et **Facturation** dans l'application AppMed existante. Elle respecte les patterns et conventions déjà en place, tout en introduisant des améliorations structurelles pour la maintenabilité et l'évolutivité.

Les points clés à retenir :

1. **Cohérence**: Respect de l'architecture NestJS/TypeORM existante
2. **Sécurité**: Isolation multi-tenant et contrôle d'accès par rôles
3. **Intégrité**: Transactions et contraintes de base de données
4. **Performance**: Index, pagination, cache
5. **Évolutivité**: Architecture modulaire et événementielle

L'implémentation peut être faite de manière progressive :
- Phase 1: Module Pharmacie (médicaments, stocks, entrées/sorties)
- Phase 2: Dispensations et inventaires
- Phase 3: Module Facturation (factures, paiements, tarifs)
- Phase 4: Intégrations et automatisations
- Phase 5: Rapports et optimisations