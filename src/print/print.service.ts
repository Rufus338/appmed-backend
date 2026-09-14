import {
  Injectable,
  Logger,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { User } from '../user/user.entity';
import { Facture } from '../facturation/facture.entity';
import { LigneFacture } from '../facturation/ligne-facture.entity';
import { Paiement } from '../facturation/paiement.entity';
import { Assurance } from '../facturation/assurance.entity';
import { Consultation } from '../consultation/consultation.entity';
import { Examen } from '../examens/examens.entity';
import { Ordonnance } from '../ordonnance/ordonnance.entity';
import { Patient } from '../patient/patient.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { FacturationService } from '../facturation/facturation.service';

/**
 * PrintService
 * ---------------------------------------------------------------
 * Construit les données JSON attendues par les composants React de
 * documents (src/documents/*) — y compris le branding de la structure
 * (logo, couleurs navy/blue/gold, infos légales). Le branding est
 * dérivé de l'entité User (la "structure" dans MediQora), qui porte
 * legalName, address, phone, email, profilePhoto, etc.
 *
 * Le thème (couleurs) n'étant pas encore persisté en base, on fournit
 * des valeurs par défaut MediQora ; DocumentShell applique ces couleurs
 * automatiquement, et elles seront personnalisables plus tard sans
 * toucher aux composants.
 */

@Injectable()
export class PrintService {
  private readonly logger = new Logger(PrintService.name);

  constructor(
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(Facture)
    private readonly factureRepo: Repository<Facture>,
    @InjectRepository(Paiement)
    private readonly paiementRepo: Repository<Paiement>,
    @InjectRepository(Consultation)
    private readonly consultationRepo: Repository<Consultation>,
    @InjectRepository(Examen)
    private readonly examenRepo: Repository<Examen>,
    @InjectRepository(Ordonnance)
    private readonly ordonnanceRepo: Repository<Ordonnance>,
    @InjectRepository(Patient)
    private readonly patientRepo: Repository<Patient>,
    @InjectRepository(StaffMembership)
    private readonly membershipRepo: Repository<StaffMembership>,
    private readonly facturationService: FacturationService,
  ) {}

  /** Construit l'objet `structure` attendu par DocumentShell. */
  private buildStructure(user?: User | null) {
    if (!user) {
      return {
        nom: 'Établissement de santé',
        theme: { navy: '#1A3A5C', blue: '#2563A8', gold: '#C9A84C' },
      };
    }
    return {
      nom: user.legalName || user.name || 'Établissement de santé',
      adresse: user.address ? `${user.address}, ${user.city}`.trim() : user.city,
      telephone: user.phone,
      email: user.email,
      rccm: user.registrationNumber,
      idnat: user.taxId || user.licenseNumber,
      logoUrl: user.profilePhoto || null,
      theme: { navy: '#1A3A5C', blue: '#2563A8', gold: '#C9A84C' },
    };
  }

  private fmtDate(d?: Date | string | null): string {
    if (!d) return '';
    const date = d instanceof Date ? d : new Date(d);
    if (isNaN(date.getTime())) return String(d);
    return date.toLocaleDateString('fr-FR');
  }

  private fmtDateTime(d?: Date | string | null): string {
    if (!d) return '';
    const date = d instanceof Date ? d : new Date(d);
    if (isNaN(date.getTime())) return String(d);
    return date.toLocaleDateString('fr-FR', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  /** Résout le userId (structure) depuis le membership staff. */
  async resolveUserId(structureId: string): Promise<number> {
    const user = await this.userRepo.findOne({
      where: { publicId: structureId },
      select: ['id'],
    });
    if (!user) {
      throw new NotFoundException(`Structure non trouvée: ${structureId}`);
    }
    return user.id;
  }

  // ============ FACTURE ============

  async getFactureData(id: number, userId: number) {
    // ✅ Même logique tolérante que l'ordonnance : on charge la facture par
    // son ID, puis on vérifie l'appartenance à la structure. Cela évite le
    // 404/erreur quand le userId strict ne correspond pas exactement
    // (facture créée via un membership dont le user diffère, migration, etc.).
    const facture = await this.factureRepo.findOne({
      where: { id },
      relations: [
        'patient',
        'assurance',
        'lignes',
        'paiements',
        'remises',
        'creeParMembership',
        'creeParMembership.identity',
      ],
    });
    if (!facture) {
      throw new NotFoundException('Facture introuvable ou accès refusé');
    }
    // Isolation tenant : la facture doit appartenir à la structure.
    if (facture.userId !== userId) {
      throw new NotFoundException('Facture introuvable ou accès refusé');
    }
    const user = await this.userRepo.findOne({ where: { id: userId } });

    // ✅ Nom du caissier (jamais un UUID) : résolu depuis l'identity du
    // membership qui a créé la facture.
    const creeParIdentity = (facture as any).creeParMembership?.identity;
    const caissierNom = creeParIdentity
      ? [creeParIdentity.prenom, creeParIdentity.postnom, creeParIdentity.nom]
          .filter(Boolean)
          .join(' ') || creeParIdentity.fullName
      : '';

    const montantHT = Number(facture.montantHT || 0);
    const montantTVA = Number(facture.montantTVA || 0);
    const montantTTC = Number(facture.montantTTC || 0);
    const remise = Number(facture.montantRemise || 0);
    const net = Number(facture.montantNet || 0);
    const paye = Number(facture.montantPaye || 0);
    const restant = Number(facture.montantRestant || 0);
    const assuranceMontant = Number(facture.montantAssurance || 0);

    const lignes = (facture.lignes || []).map((l: LigneFacture) => ({
      description: l.description,
      quantite: l.quantite,
      prixUnitaire: Number(l.prixUnitaire || 0),
      tauxTVA: Number(l.tauxTVA || 0),
      montantHT: Number(l.montantHT ?? l.prixUnitaire * l.quantite),
      montantTVA: Number(l.montantTVA || 0),
      montantTTC: Number(l.montantTTC ?? l.montantHT ?? l.prixUnitaire * l.quantite),
    }));

    return {
      structure: this.buildStructure(user),
      factureNumero: facture.numeroFacture,
      factureDate: this.fmtDate(facture.dateFacture),
      factureEcheance: facture.dateEcheance ? this.fmtDate(facture.dateEcheance) : '',
      patient: facture.patient
        ? {
            firstName: facture.patient.firstName,
            lastName: facture.patient.lastName,
            id: facture.patient.id,
            phone: facture.patient.phone,
          }
        : undefined,
      nomClient: facture.nomClient,
      assuranceNom: facture.assurance?.nom,
      assuranceTaux: facture.assurance ? Number(facture.assurance.tauxPriseEnCharge) : undefined,
      lignes,
      sousTotal: montantHT,
      remise,
      montantAssurancePriseEnCharge: assuranceMontant,
      totalAPayer: net,
      montantPaye: paye,
      soldeDu: restant,
      modePaiement: '',
      statutPaiement: facture.statut,
      // ✅ Nom réel du caissier (jamais un UUID).
      caissierNom,
      notes: facture.notes,
      conditionsPaiement: (facture as any).conditionsPaiement,
      appVersion: process.env.APP_VERSION || '2.4.1',
    };
  }

  // ============ FACTURES GROUPÉES D'UN PATIENT ============

  /**
   * Impression groupée : toutes les factures d'un patient dans un seul
   * document (avec détail des lignes et totaux).
   */
  async getFacturesPatientData(patientId: number, userId: number) {
    const patient = await this.patientRepo.findOne({
      where: { id: patientId },
    });
    const factures = await this.factureRepo.find({
      where: { patientId, userId },
      relations: ['lignes', 'paiements', 'remises', 'assurance'],
      order: { dateFacture: 'DESC' },
    });
    if (!factures.length) {
      throw new NotFoundException(
        'Aucune facture à imprimer pour ce patient',
      );
    }
    const user = await this.userRepo.findOne({ where: { id: userId } });

    const facturesData = factures.map((f) => ({
      numeroFacture: f.numeroFacture,
      date: this.fmtDate(f.dateFacture),
      statut: f.statut,
      assuranceNom: f.assurance?.nom,
      montantTTC: Number(f.montantTTC || 0),
      montantRemise: Number(f.montantRemise || 0),
      montantNet: Number(f.montantNet || 0),
      montantPaye: Number(f.montantPaye || 0),
      montantRestant: Number(f.montantRestant || 0),
      lignes: (f.lignes || []).map((l: LigneFacture) => ({
        description: l.description,
        quantite: l.quantite,
        prixUnitaire: Number(l.prixUnitaire || 0),
        montantTTC: Number(
          l.montantTTC ?? l.montantHT ?? Number(l.prixUnitaire) * Number(l.quantite),
        ),
      })),
    }));

    const totaux = facturesData.reduce(
      (s, f) => ({
        ttc: s.ttc + f.montantTTC,
        remise: s.remise + f.montantRemise,
        net: s.net + f.montantNet,
        paye: s.paye + f.montantPaye,
        restant: s.restant + f.montantRestant,
      }),
      { ttc: 0, remise: 0, net: 0, paye: 0, restant: 0 },
    );

    return {
      structure: this.buildStructure(user),
      documentNumero: `FACT-${patientId}`,
      documentDate: this.fmtDate(new Date()),
      patient: patient
        ? {
            firstName: patient.firstName,
            lastName: patient.lastName,
            id: patient.id,
            phone: patient.phone,
          }
        : undefined,
      nombreFactures: facturesData.length,
      factures: facturesData,
      totaux,
      appVersion: process.env.APP_VERSION || '2.4.1',
    };
  }

  // ============ CONSULTATION ============

  async getConsultationData(id: number, userId: number) {
    const consultation = await this.consultationRepo.findOne({
      where: { id, userId },
      relations: [
        'patient',
        'medecin',
        'medecin.identity',
        'medecin.roles',
        'user',
        'createdByMembership',
        'createdByMembership.identity',
        'ordonnances',
        'examens',
      ],
    });
    if (!consultation) {
      throw new NotFoundException('Consultation introuvable ou accès refusé');
    }

    const medecinIdentity =
      (consultation as any).medecin?.identity ||
      (consultation as any).createdByMembership?.identity;

    const medecinNom = medecinIdentity
      ? [medecinIdentity.prenom, medecinIdentity.postnom, medecinIdentity.nom]
          .filter(Boolean)
          .join(' ') || medecinIdentity.fullName
      : null;

    const specialite = (consultation as any).medecin?.roles?.[0]?.role || '';

    const sv = (consultation as any).signesVitaux || {};

    return {
      structure: this.buildStructure((consultation as any).user),
      consultationId: consultation.id,
      consultationDate: this.fmtDate(consultation.createdAt),
      consultationHeure: this.fmtDateTime(consultation.createdAt).split(' à ')[1] || '',
      patient: consultation.patient
        ? {
            firstName: consultation.patient.firstName,
            lastName: consultation.patient.lastName,
            gender: consultation.patient.gender,
            age: consultation.patient.dateOfBirth
              ? Math.max(
                  0,
                  Math.floor(
                    (Date.now() - new Date(consultation.patient.dateOfBirth).getTime()) /
                      (365.25 * 24 * 3600 * 1000),
                  ),
                )
              : undefined,
            id: consultation.patient.id,
          }
        : undefined,
      medecin: {
        nom: medecinNom || '',
        specialite,
      },
      motifEtPlaintes: (consultation as any).motifEtPlaintes,
      histoireMaladie: (consultation as any).histoireMaladie,
      antecedents: (consultation as any).antecedents,
      etatGeneral: (consultation as any).etatGeneral,
      signesVitaux: {
        tensionArterielle: sv.tensionArterielle,
        frequenceCardiaque: sv.frequenceCardiaque,
        frequenceRespiratoire: sv.frequenceRespiratoire,
        temperature: sv.temperature,
        saturationOxygene: sv.saturationOxygene,
        poids: sv.poids,
        taille: sv.taille,
      },
      // ✅ Valeurs formatées (évite « [object Object] » à l'impression).
      signesVitauxFormates: this.formaterSignesVitaux(sv),
      examenClinique: [
        { label: 'Tête et cou', valeur: (consultation as any).teteEtCou },
        { label: 'Thorax', valeur: (consultation as any).thorax },
        { label: 'Abdomen', valeur: (consultation as any).abdomen },
        { label: 'Membre supérieur', valeur: (consultation as any).membreSuperieur },
        { label: 'Membre inférieur', valeur: (consultation as any).membreInferieur },
        { label: 'Autres particularités', valeur: (consultation as any).autresParticularites },
        { label: 'Complément anamnèse', valeur: (consultation as any).complementAnamnese },
      ].filter((x) => x.valeur),
      scoresCliniques: this.objetVersPaires((consultation as any).scoresCliniques),
      examenNeurologique: this.objetVersPaires(
        (consultation as any).examenNeurologiqueComplet,
      ),
      examenPsychiatrique: this.objetVersPaires(
        (consultation as any).examenPsychiatrique,
      ),
      hypotheseDiagnostique: (consultation as any).hypotheseDiagnostique,
      priseEnCharge: (consultation as any).priseEnCharge,
      suiviConsultation: (consultation as any).suiviConsultation,
      niveauUrgence: (consultation as any).niveauUrgence,
      // ✅ Pièces attachées à la consultation.
      ordonnances: ((consultation as any).ordonnances || []).map((o: any) => ({
        id: o.id,
        date: this.fmtDate(o.createdAt),
        medicaments: Array.isArray(o.medicaments) ? o.medicaments : [],
        remarques: o.remarques,
      })),
      examensDemandes: ((consultation as any).examens || []).map((e: any) => ({
        id: e.id,
        nature: e.nature,
        type: e.type,
        code: e.code,
        status: e.status,
        datePrescription: this.fmtDate(e.datePrescription),
      })),
      appVersion: process.env.APP_VERSION || '2.4.1',
    };
  }

  // ============ RÉSULTATS LABO ============

  async getExamensData(id: number, userId: number) {
    // Un "id" peut être un examen (résultat) ou une consultation.
    const examenRelations = [
      'patient',
      'prescripteurMembership',
      'prescripteurMembership.identity',
      'technicienMembership',
      'technicienMembership.identity',
      'validatedByMembership',
      'validatedByMembership.identity',
      'consultation',
      'hospitalization',
      'user',
    ];
    const examen = await this.examenRepo.findOne({
      where: { id, userId },
      relations: examenRelations,
    });
    if (examen) {
      return this.buildExamenPrint(examen);
    }

    // Sinon : tous les examens d'une consultation
    const consultation = await this.consultationRepo.findOne({
      where: { id, userId },
      relations: ['patient', 'user'],
    });
    if (!consultation) {
      throw new NotFoundException('Examen ou consultation introuvable');
    }
    const examens = await this.examenRepo.find({
      where: { consultationId: id, userId },
      relations: [
        'patient',
        'prescripteurMembership',
        'prescripteurMembership.identity',
        'technicienMembership',
        'technicienMembership.identity',
        'validatedByMembership',
        'validatedByMembership.identity',
        'consultation',
        'hospitalization',
        'user',
      ],
    });
    return this.buildExamensFromConsultation(consultation, examens);
  }

  /**
   * Impression groupée d'un ensemble d'examens (bon) à partir de leurs ids.
   * Utilisé quand un bon n'est rattaché à aucune consultation (hospitalisation,
   * imagerie, patient direct).
   */
  async getExamensParIds(ids: number[], userId: number) {
    const uniques = [...new Set(ids.filter((n) => Number.isFinite(n)))];
    if (!uniques.length) {
      throw new NotFoundException('Aucun examen sélectionné');
    }
    const examens = await this.examenRepo.find({
      where: { id: In(uniques), userId },
      relations: [
        'patient',
        'prescripteurMembership',
        'prescripteurMembership.identity',
        'technicienMembership',
        'technicienMembership.identity',
        'validatedByMembership',
        'validatedByMembership.identity',
        'consultation',
        'hospitalization',
        'user',
      ],
    });
    if (!examens.length) {
      throw new NotFoundException('Examens introuvables');
    }
    const built = examens.map((e) => this.buildExamenPrint(e));
    const premier = built[0];
    return {
      structure: premier?.structure,
      documentType: 'labo',
      documentNumero: `BON-${uniques.join('-')}`,
      documentDate: this.fmtDate(new Date()),
      patient: premier?.patient,
      prescripteurNom: premier?.prescripteurNom || '',
      saisiPar: premier?.saisiPar || null,
      validePar: premier?.validePar || null,
      source: premier?.source,
      examens: built.map((b) => b.examens![0]),
      appVersion: process.env.APP_VERSION || '2.4.1',
    };
  }

  private identName(membership?: any): string | null {
    const id = membership?.identity;
    if (!id) return null;
    return (
      [id.prenom, id.postnom, id.nom].filter(Boolean).join(' ') ||
      id.fullName ||
      null
    );
  }

  private ageFromDate(dateOfBirth?: Date | string | null): number | undefined {
    if (!dateOfBirth) return undefined;
    return Math.max(
      0,
      Math.floor(
        (Date.now() - new Date(dateOfBirth).getTime()) /
          (365.25 * 24 * 3600 * 1000),
      ),
    );
  }

  private humaniser(cle: string): string {
    return cle
      .replace(/([A-Z])/g, ' $1')
      .replace(/[_-]/g, ' ')
      .replace(/^./, (c) => c.toUpperCase())
      .trim();
  }

  private valeurTexte(v: any): string {
    if (v === null || v === undefined) return '';
    if (v === true) return 'Oui';
    if (v === false) return 'Non';
    if (Array.isArray(v)) return v.map((x) => this.valeurTexte(x)).join(', ');
    if (typeof v === 'object') {
      return Object.entries(v)
        .filter(([, x]) => x !== null && x !== undefined && x !== '')
        .map(([k, x]) => `${this.humaniser(k)} : ${this.valeurTexte(x)}`)
        .join(' ; ');
    }
    return String(v);
  }

  /** Convertit un objet JSON en liste { label, valeur } lisible à l'impression. */
  private objetVersPaires(obj?: any): Array<{ label: string; valeur: string }> {
    if (!obj || typeof obj !== 'object') return [];
    return Object.entries(obj)
      .filter(
        ([, v]) =>
          v !== null &&
          v !== undefined &&
          v !== '' &&
          !(Array.isArray(v) && v.length === 0),
      )
      .map(([k, v]) => ({ label: this.humaniser(k), valeur: this.valeurTexte(v) }));
  }

  /** Formate les signes vitaux (objets `{ valeur }`) en chaînes affichables. */
  private formaterSignesVitaux(sv: any = {}) {
    const val = (o: any): string => {
      if (o === null || o === undefined) return '';
      if (typeof o === 'object') return o.valeur !== undefined ? String(o.valeur) : '';
      return String(o);
    };
    const ta = sv.tensionArterielle;
    return {
      tensionArterielle:
        ta && (ta.systolique || ta.diastolique)
          ? `${ta.systolique ?? ''}/${ta.diastolique ?? ''}`
          : '',
      frequenceCardiaque: val(sv.frequenceCardiaque),
      frequenceRespiratoire: val(sv.frequenceRespiratoire),
      temperature: val(sv.temperature),
      saturationOxygene: val(sv.saturationOxygene),
      glycemie: val(sv.glycemie),
      poids: sv.poids !== undefined && sv.poids !== null ? String(sv.poids) : '',
      taille: sv.taille !== undefined && sv.taille !== null ? String(sv.taille) : '',
      imc: sv.imc !== undefined && sv.imc !== null ? String(sv.imc) : '',
    };
  }

  /** Type + référence de la source de l'examen (consultation / hospitalisation…). */
  private buildExamenSource(examen: Examen) {
    if (examen.consultationId) {
      return {
        type: 'consultation',
        libelle: 'Consultation',
        reference: `CONS-${examen.consultationId}`,
      };
    }
    if (examen.hospitalisationId) {
      return {
        type: 'hospitalisation',
        libelle: 'Hospitalisation',
        reference: `HOSP-${examen.hospitalisationId}`,
      };
    }
    if (examen.estPrescriptionExterne || examen.sourceExterne) {
      return {
        type: 'externe',
        libelle: 'Prescription externe',
        reference: examen.sourceExterne || 'Externe',
      };
    }
    return {
      type: 'direct',
      libelle: 'Patient direct',
      reference: examen.patientId ? `PAT-${examen.patientId}` : '—',
    };
  }

  /**
   * Normalise les résultats en lignes du tableau officiel de laboratoire :
   * Prélèvement | Paramètre | Val. Trouvée | Val. de référence | Unité | Observation.
   */
  private normaliserLignesResultats(examen: Examen) {
    const rs: any = examen.resultatsStructures || {};
    const source: any[] =
      Array.isArray(rs.parametresResultats) && rs.parametresResultats.length
        ? rs.parametresResultats
        : Array.isArray(rs.parametres)
          ? rs.parametres
          : [];
    const observation = (statut?: string) => {
      switch (statut) {
        case 'ELEVE':
          return 'Haut';
        case 'FAIBLE':
        case 'DIMINUE':
          return 'Bas';
        case 'CRITIQUE':
          return 'Critique';
        default:
          return 'Normal';
      }
    };
    return source.map((p: any) => ({
      // ✅ Première colonne = CODE (paramètre sinon examen), comme demandé.
      code: p.code || p.codeParametre || examen.code || '',
      prelevement: p.prelevement || p.echantillon || rs.prelevement || '',
      parametre: p.nom || p.parametre || '',
      valeur: p.valeur ?? '',
      valeurReference: p.valeurNormale || p.valeurReference || '',
      unite: p.unite || '',
      observation: observation(p.statutBiologique || p.statut),
      interpretation: p.interpretation || '',
    }));
  }

  private buildExamenPrint(examen: Examen) {
    const prescripteurNom = this.identName(
      (examen as any).prescripteurMembership,
    );
    // ✅ Personne qui a SAISI les résultats (technicien).
    const saisiPar = this.identName((examen as any).technicienMembership);
    // ✅ Personne qui a VALIDÉ les résultats (biologiste).
    const validePar = this.identName((examen as any).validatedByMembership);
    const source = this.buildExamenSource(examen);

    return {
      structure: this.buildStructure((examen as any).user),
      documentType: 'labo',
      documentNumero: examen.id ? `EX-${examen.id}` : '',
      documentDate: this.fmtDate(
        examen.validatedAt || examen.dateRealisation || examen.datePrescription,
      ),
      patient: examen.patient
        ? {
            firstName: examen.patient.firstName,
            lastName: examen.patient.lastName,
            gender: examen.patient.gender,
            age: this.ageFromDate(examen.patient.dateOfBirth),
            id: examen.patient.id,
            phone: (examen.patient as any).phone,
          }
        : examen.nomClient
          ? {
              firstName: examen.nomClient,
              lastName: '',
              id: '—',
              phone: examen.telephoneClient,
            }
          : undefined,
      prescripteurNom,
      saisiPar,
      validePar,
      source,
      // ✅ Signature : celui qui valide, sinon celui qui a saisi, sinon le prescripteur.
      biologiste: validePar || saisiPar || prescripteurNom || null,
      preleveLe: examen.dateRealisation
        ? this.fmtDate(examen.dateRealisation)
        : '',
      recuLe: examen.dateReceptionResultats
        ? this.fmtDate(examen.dateReceptionResultats)
        : '',
      valideLe: examen.validatedAt ? this.fmtDateTime(examen.validatedAt) : '',
      examens: [
        {
          id: examen.id,
          nature: examen.nature,
          type: examen.type,
          code: examen.code,
          // ✅ Titre de section : évite « ASAT (ASAT) » quand nature === code.
          titre:
            examen.code && examen.code !== (examen.nature || examen.type)
              ? `${examen.nature || examen.type} (${examen.code})`
              : examen.nature || examen.type || '',
          description: examen.description,
          resultatsStructures: examen.resultatsStructures || undefined,
          lignes: this.normaliserLignesResultats(examen),
          resultats: examen.resultats || '',
          compteRendu:
            (examen as any).compteRendu ||
            examen.resultatsStructures?.compteRendu,
          conclusion:
            (examen as any).conclusion ||
            examen.resultatsStructures?.conclusion,
          interpretation:
            (examen as any).interpretation ||
            examen.resultatsStructures?.interpretation,
          dateRealisation: examen.dateRealisation
            ? this.fmtDate(examen.dateRealisation)
            : '',
          datePrescription: examen.datePrescription
            ? this.fmtDate(examen.datePrescription)
            : '',
          isValidated: examen.isValidated,
        },
      ],
      appVersion: process.env.APP_VERSION || '2.4.1',
    };
  }

  private buildExamensFromConsultation(consultation: Consultation, examens: Examen[]) {
    const built = examens.map((examen) => this.buildExamenPrint(examen));
    const premier = built[0];
    return {
      structure: this.buildStructure((consultation as any).user),
      documentType: 'labo',
      documentNumero: `CONS-${consultation.id}`,
      documentDate: this.fmtDate(consultation.createdAt),
      patient: consultation.patient
        ? {
            firstName: consultation.patient.firstName,
            lastName: consultation.patient.lastName,
            gender: consultation.patient.gender,
            age: this.ageFromDate(consultation.patient.dateOfBirth),
            id: consultation.patient.id,
            phone: (consultation.patient as any).phone,
          }
        : undefined,
      prescripteurNom: premier?.prescripteurNom || '',
      saisiPar: premier?.saisiPar || null,
      validePar: premier?.validePar || null,
      source: {
        type: 'consultation',
        libelle: 'Consultation',
        reference: `CONS-${consultation.id}`,
      },
      examens: built.map((b) => b.examens![0]),
      appVersion: process.env.APP_VERSION || '2.4.1',
    };
  }

  // ============ ORDONNANCE ============

  async getOrdonnanceData(id: number, userId: number) {
    const ordonnance = await this.ordonnanceRepo.findOne({
      where: { id },
      relations: [
        'patient',
        'consultation',
        'consultation.patient',
        'consultation.user',
        'consultation.medecin',
        'consultation.medecin.identity',
        'createdByMembership',
        'createdByMembership.identity',
        'createdByMembership.roles',
        'user',
      ],
    });
    if (!ordonnance) {
      throw new NotFoundException('Ordonnance introuvable');
    }

    // Isolation tenant : ordonnance doit appartenir à la structure
    const belongs =
      ordonnance.userId === userId ||
      (ordonnance as any).consultation?.user?.id === userId;
    if (!belongs) {
      throw new ForbiddenException(
        "Accès refusé : cette ordonnance n'appartient pas à votre structure",
      );
    }

    const patient =
      ordonnance.patient ||
      (ordonnance as any).consultation?.patient;
    const prescriberMembership =
      (ordonnance as any).createdByMembership ||
      (ordonnance as any).consultation?.medecin;
    const prescriberIdentity = prescriberMembership?.identity;
    const prescriberFullName = prescriberIdentity
      ? [prescriberIdentity.prenom, prescriberIdentity.postnom, prescriberIdentity.nom]
          .filter(Boolean)
          .join(' ') || prescriberIdentity.fullName
      : null;
    const prescriberRole = prescriberMembership?.roles?.[0]?.role || '';

    return {
      structure: this.buildStructure((ordonnance as any).user || (ordonnance as any).consultation?.user),
      ordonnanceId: ordonnance.id,
      ordonnanceDate: this.fmtDate(ordonnance.createdAt),
      patient: patient
        ? {
            firstName: patient.firstName,
            lastName: patient.lastName,
            id: patient.id,
            age: patient.dateOfBirth
              ? Math.max(
                  0,
                  Math.floor(
                    (Date.now() - new Date(patient.dateOfBirth).getTime()) /
                      (365.25 * 24 * 3600 * 1000),
                  ),
                )
              : undefined,
          }
        : undefined,
      patientFullName: patient ? `${patient.firstName || ''} ${patient.lastName || ''}`.trim() : undefined,
      prescriberFullName: prescriberFullName || undefined,
      prescriberRole: prescriberRole || undefined,
      consultationId: ordonnance.consultationId,
      medicaments: Array.isArray(ordonnance.medicaments) ? ordonnance.medicaments : [],
      remarques: ordonnance.remarques,
      isValidated: Boolean(ordonnance.validatedAt),
      validatedAt: ordonnance.validatedAt ? this.fmtDate(ordonnance.validatedAt) : '',
      appVersion: process.env.APP_VERSION || '2.4.1',
    };
  }

  // ============ RAPPORT FINANCIER ============

  async getRapportFinancierData(
    userId: number,
    query: { startDate?: string; endDate?: string } = {},
  ) {
    const user = await this.userRepo.findOne({ where: { id: userId } });
    const startDate = query.startDate ? new Date(query.startDate) : undefined;
    const endDate = query.endDate ? new Date(query.endDate) : undefined;

    const stats = await this.facturationService.getStatistiquesFacturation(
      userId,
      startDate,
      endDate,
    );

    const resume = stats?.resume || {};
    const montants = stats?.montants || {};
    const statsParMois = stats?.statsParMois || [];
    const remises = stats?.remises || {
      nombreRemises: 0,
      montantTotalRemises: 0,
      montantMoyenRemise: 0,
      parAuteur: [],
    };

    return {
      structure: this.buildStructure(user),
      rapportNumero: `RF-${Date.now().toString().slice(-6)}`,
      rapportDate: this.fmtDate(new Date()),
      periodeLibelle: startDate && endDate ? `${this.fmtDate(startDate)} → ${this.fmtDate(endDate)}` : 'Toute période',
      periode: {
        startDate: startDate ? this.fmtDate(startDate) : undefined,
        endDate: endDate ? this.fmtDate(endDate) : undefined,
      },
      resume,
      montants,
      remises,
      statsParMois,
      recettesParService: (statsParMois || []).map((m: any) => ({
        service: m.mois,
        montant: Number(m.total || 0),
        pctDuTotal: 0,
      })),
      totalCreances: Number(montants.totalRestant ?? montants.montantNonPaye ?? 0),
      directeurNom: user?.directorName || '',
      comptableNom: user?.billingContactName || '',
      appVersion: process.env.APP_VERSION || '2.4.1',
    };
  }

  // ============ REÇU DE PAIEMENT GROUPÉ ============

  /**
   * Construit le reçu unique d'un paiement groupé à partir de son `groupeId`.
   * Tous les paiements créés lors d'un paiement groupé partagent ce même
   * identifiant (colonne paiement.groupe_id).
   */
  async getPaiementGroupeData(groupeId: string, userId: number) {
    const paiements = await this.paiementRepo.find({
      where: { groupeId },
      relations: [
        'facture',
        'facture.patient',
        'facture.remises',
        'patient',
        'encaisseParMembership',
        'encaisseParMembership.identity',
      ],
      order: { id: 'ASC' },
    });

    if (!paiements.length) {
      throw new NotFoundException('Paiement groupé introuvable ou accès refusé');
    }
    // Isolation tenant : tous les paiements doivent appartenir à la structure.
    if (paiements.some((p) => !p.facture || p.facture.userId !== userId)) {
      throw new NotFoundException('Paiement groupé introuvable ou accès refusé');
    }

    const user = await this.userRepo.findOne({ where: { id: userId } });
    const premier = paiements[0]!;
    const factureRef = premier.facture!;
    const patient = premier.patient || factureRef.patient;

    // Agrégation par facture (un paiement groupé peut créer plusieurs
    // paiements pour une même facture : caution + direct).
    const parFacture = new Map<
      number,
      {
        numeroFacture: string;
        montantEncaisse: number;
        remise: number;
        net: number;
        paye: number;
        restant: number;
        statut: string;
        datePaiement: Date;
      }
    >();
    for (const p of paiements) {
      const f = p.facture;
      if (!f) continue;
      const ligne = parFacture.get(f.id) || {
        numeroFacture: f.numeroFacture,
        montantEncaisse: 0,
        remise: Number(f.montantRemise || 0),
        net: Number(f.montantNet || 0),
        paye: Number(f.montantPaye || 0),
        restant: Number(f.montantRestant || 0),
        statut: f.statut,
        datePaiement: p.datePaiement,
      };
      ligne.montantEncaisse += Number(p.montant || 0);
      ligne.net = Number(f.montantNet || 0);
      ligne.paye = Number(f.montantPaye || 0);
      ligne.restant = Number(f.montantRestant || 0);
      ligne.statut = f.statut;
      parFacture.set(f.id, ligne);
    }

    const encaisseParIdentity = (premier as any).encaisseParMembership?.identity;
    const caissierNom = encaisseParIdentity
      ? [encaisseParIdentity.prenom, encaisseParIdentity.postnom, encaisseParIdentity.nom]
          .filter(Boolean)
          .join(' ') || encaisseParIdentity.fullName
      : '';

    const modes = [
      ...new Set(paiements.map((p) => p.modePaiement).filter(Boolean)),
    ] as string[];

    return {
      structure: this.buildStructure(user),
      recuNumero: `RG-${groupeId.slice(0, 8).toUpperCase()}`,
      groupeId,
      datePaiement: this.fmtDateTime(premier.datePaiement),
      patient: patient
        ? {
            firstName: patient.firstName,
            lastName: patient.lastName,
            phone: patient.phone,
            id: patient.id,
          }
        : undefined,
      caissierNom,
      modePaiement: modes.join(', '),
      reference: premier.reference,
      notes: premier.notes,
      lignes: Array.from(parFacture.values()),
      totalEncaisse: paiements.reduce((s, p) => s + Number(p.montant || 0), 0),
      totalRemises: Array.from(parFacture.values()).reduce(
        (s, l) => s + Number(l.remise || 0),
        0,
      ),
      appVersion: process.env.APP_VERSION || '2.4.1',
    };
  }
}
