// src/message-interstructure/message-interstructure.service.ts

import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Not } from 'typeorm';
import {
  MessageInterStructure,
  MessageStatus,
  MessageType,
} from './message-interstructure.entity';
import { User } from '../user/user.entity';
import { Patient } from '../patient/patient.entity';
import { CreateMessageDto } from './dto/create-message.dto';
import { UpdateStatusDto } from './dto/update-status.dto';
import { NotificationService } from '../notification/notification.service';
import { StructureResponseDto } from './dto/structure-response.dto';
import { MedicalSummaryDto } from './dto/medical-summary.dto';
import { AvisResponseDto } from './dto/avis-response.dto';
import { Consultation } from '../consultation/consultation.entity';
import { Examen } from '../examens/examens.entity';
import { Ordonnance } from '../ordonnance/ordonnance.entity';
import { Hospitalization } from '../hospitalization/hospitalization.entity';
import { PatientStatus } from '../patient/patient.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';

@Injectable()
export class MessageInterStructureService {
  constructor(
    @InjectRepository(MessageInterStructure)
    private messageRepo: Repository<MessageInterStructure>,
    @InjectRepository(User)
    private userRepo: Repository<User>,
    @InjectRepository(Patient)
    private patientRepo: Repository<Patient>,
    @InjectRepository(StaffMembership)
    private membershipRepo: Repository<StaffMembership>,
    @InjectRepository(Consultation)
    private consultationRepo: Repository<Consultation>,
    @InjectRepository(Examen)
    private examenRepo: Repository<Examen>,
    @InjectRepository(Ordonnance)
    private ordonnanceRepo: Repository<Ordonnance>,
    @InjectRepository(Hospitalization)
    private hospitalizationRepo: Repository<Hospitalization>,
    private notificationService: NotificationService,
  ) {}

  async create(senderUserId: number, dto: CreateMessageDto) {
    const [senderUser, receiverUser, patient] = await Promise.all([
      this.userRepo.findOne({
        where: { id: senderUserId },
      }),
      this.userRepo.findOne({
        where: { id: dto.receiverUserId },
      }),
      this.patientRepo.findOne({
        where: { id: dto.patientId },
      }),
    ]);

    if (!senderUser || !receiverUser || !patient) {
      throw new NotFoundException('Données invalides');
    }

    let receiverStaffMembership: StaffMembership | null = null;
    if (dto.receiverStaffMembershipId) {
      receiverStaffMembership = await this.membershipRepo.findOne({
        where: { id: dto.receiverStaffMembershipId },
      });
      // Sécurité: le membership ciblé doit appartenir à la structure receveuse
      if (
        receiverStaffMembership &&
        receiverStaffMembership.structureId !== receiverUser.publicId
      ) {
        throw new BadRequestException(
          'receiverStaffMembershipId ne correspond pas à la structure receveuse',
        );
      }
    }

    const message = this.messageRepo.create({
      senderUser,
      receiverUser,
      patient,
      type: dto.type,
      subject: dto.subject,
      content: dto.content,
      ...(receiverStaffMembership && { receiverStaffMembership }),
      status: MessageStatus.PENDING,
    });

    // ✅ Si c'est un AVIS, générer automatiquement le résumé médical
    if (dto.type === MessageType.AVIS) {
      const medicalSummary = await this.generateMedicalSummary(dto.patientId);
      message.sharedMedicalData = medicalSummary as any;
    }

    await this.messageRepo.save(message);

    // Notifier staff cible
    await this.notificationService.notifyTransferMessage(message);

    return message;
  }

  async getIncomingMessages(receiverUserId: number) {
    return this.messageRepo.find({
      where: { receiverUser: { id: receiverUserId } },
      relations: [
        'senderUser',
        'receiverUser',
        'patient',
        'receiverStaffMembership',
        'receiverStaffMembership.identity',
      ],
      order: { createdAt: 'DESC' },
    });
  }

  async getOutgoingMessages(senderUserId: number) {
    return this.messageRepo.find({
      where: { senderUser: { id: senderUserId } },
      relations: [
        'senderUser',
        'receiverUser',
        'patient',
        'receiverStaffMembership',
        'receiverStaffMembership.identity',
      ],
      order: { createdAt: 'DESC' },
    });
  }

  async findAll(userId: number) {
    // Retourner tous les messages (incoming + outgoing) pour l'utilisateur
    const [incoming, outgoing] = await Promise.all([
      this.getIncomingMessages(userId),
      this.getOutgoingMessages(userId),
    ]);

    return {
      incoming,
      outgoing,
      total: incoming.length + outgoing.length,
    };
  }

  async updateStatus(
    staffMembershipId: string,
    messageId: number,
    dto: UpdateStatusDto,
  ) {
    const message = await this.messageRepo.findOne({
      where: { id: messageId },
      relations: [
        'receiverUser',
        'receiverStaffMembership',
        'patient',
        'senderUser',
      ],
    });
    if (!message) throw new NotFoundException('Message introuvable');

    message.status = dto.status;

    // ✅ Si c'est un TRANSFERT et qu'il est ACCEPTÉ, déclencher le transfert complet
    if (
      dto.status === MessageStatus.ACCEPTED &&
      message.type === MessageType.TRANSFERT
    ) {
      message.transferredAt = new Date();
      await this.messageRepo.save(message);

      // Déclencher le transfert complet automatiquement
      const transferResult = await this.completePatientTransfer(
        messageId,
        staffMembershipId,
      );

      await this.notificationService.notifyStatusUpdate(transferResult.message);

      return transferResult.message;
    }

    // ✅ Pour les autres cas (AVIS, INFORMATION, REJECTED, etc.)
    await this.messageRepo.save(message);
    await this.notificationService.notifyStatusUpdate(message);

    return message;
  }

  async getAvailableStructures(
    currentUserId: number,
  ): Promise<StructureResponseDto[]> {
    // Récupérer toutes les structures actives sauf la structure actuelle
    const structures = await this.userRepo.find({
      where: {
        isActive: true,
        isDeleted: false,
        id: Not(currentUserId),
      },
      select: [
        'id',
        'legalName',
        'structureType',
        'city',
        'country',
        'phone',
        'address',
        'email',
        'website',
        'specialties',
        'services',
      ],
      order: { legalName: 'ASC' },
    });

    // Mapper vers le DTO de réponse
    return structures.map((structure) => ({
      id: structure.id,
      legalName: structure.legalName,
      structureType: structure.structureType,
      city: structure.city,
      country: structure.country,
      phone: structure.phone,
      address: structure.address,
      email: structure.email,
      website: structure.website,
      specialties: structure.specialties,
      services: structure.services,
    }));
  }

  // ✅ RÉCUPÉRER LA LISTE DES PATIENTS DE LA STRUCTURE
  async getPatientsOfStructure(structureUserId: number) {
    const patients = await this.patientRepo.find({
      where: {
        user: { id: structureUserId },
        status: PatientStatus.ACTIVE, // Filtre les patients actifs uniquement
      },
      select: [
        'id',
        'firstName',
        'lastName',
        'dateOfBirth',
        'gender',
        'phone',
        'email',
      ],
      order: { lastName: 'ASC', firstName: 'ASC' },
    });

    return patients.map((patient) => ({
      id: patient.id,
      firstName: patient.firstName,
      lastName: patient.lastName,
      fullName: `${patient.lastName} ${patient.firstName}`,
      dateOfBirth: patient.dateOfBirth,
      gender: patient.gender,
      phone: patient.phone,
      email: patient.email,
    }));
  }

  // ✅ GÉNÉRER LE RÉSUMÉ MÉDICAL (pour AVIS)
  async generateMedicalSummary(patientId: number): Promise<MedicalSummaryDto> {
    try {
      const patient = await this.patientRepo.findOne({
        where: { id: patientId },
      });

      if (!patient) {
        throw new NotFoundException('Patient introuvable');
      }

      // Calculer l'âge
      const today = new Date();
      const birthDate = new Date(patient.dateOfBirth);
      const age = today.getFullYear() - birthDate.getFullYear();

      const [
        consultationsResult,
        examensResult,
        ordonnancesResult,
        hospitalisationsResult,
      ] = await Promise.allSettled([
        this.consultationRepo.find({
          where: {
            patient: { id: patientId },
          },
          order: { createdAt: 'DESC' },
          take: 10,
        }),
        this.examenRepo.find({
          where: {
            patient: { id: patientId },
          },
          order: { createdAt: 'DESC' },
          take: 10,
        }),
        this.ordonnanceRepo.find({
          where: {
            consultation: { patient: { id: patientId } },
          },
          order: { createdAt: 'DESC' },
          take: 5,
        }),
        this.hospitalizationRepo.find({
          where: {
            patient: { id: patientId },
          },
          order: { admissionDate: 'DESC' },
          take: 5,
        }),
      ]);

      const consultations =
        consultationsResult.status === 'fulfilled'
          ? consultationsResult.value
          : [];
      const examens =
        examensResult.status === 'fulfilled' ? examensResult.value : [];
      const ordonnances =
        ordonnancesResult.status === 'fulfilled' ? ordonnancesResult.value : [];
      const hospitalisations =
        hospitalisationsResult.status === 'fulfilled'
          ? hospitalisationsResult.value
          : [];

      if (examensResult.status === 'rejected') {
        console.error(
          'Erreur lors du chargement des examens:',
          examensResult.reason,
        );
      }
      if (ordonnancesResult.status === 'rejected') {
        console.error(
          'Erreur lors du chargement des ordonnances:',
          ordonnancesResult.reason,
        );
      }
      if (hospitalisationsResult.status === 'rejected') {
        console.error(
          'Erreur lors du chargement des hospitalisations:',
          hospitalisationsResult.reason,
        );
      }

      // ✅ SÉCURITÉ : Construire le résumé SANS informations sur les staff
      return {
        patientInfo: {
          age,
          bloodType: patient.bloodType,
          allergies: patient.allergies,
          antecedentsMedicaux: patient.antecedentsMedicaux,
          antecedentsChirurgicaux: patient.antecedentsChirurgicaux,
        },
        consultations: consultations.map((c) => {
          // Construire un résumé de l'examen clinique
          const examensParticuliers = [
            c.teteEtCou ? `Tête et cou: ${c.teteEtCou}` : null,
            c.thorax ? `Thorax: ${c.thorax}` : null,
            c.abdomen ? `Abdomen: ${c.abdomen}` : null,
            c.membreSuperieur
              ? `Membres supérieurs: ${c.membreSuperieur}`
              : null,
            c.membreInferieur
              ? `Membres inférieurs: ${c.membreInferieur}`
              : null,
            c.autresParticularites ? `Autres: ${c.autresParticularites}` : null,
          ]
            .filter(Boolean)
            .join(' | ');

          return {
            date: c.createdAt
              ? c.createdAt.toISOString()
              : new Date().toISOString(),
            motif: c.motifEtPlaintes || 'Non spécifié',
            histoireMaladie: c.histoireMaladie || undefined,
            etatGeneral: c.etatGeneral || undefined,
            signesVitaux: c.signesVitaux
              ? {
                  temperature: c.signesVitaux.temperature?.valeur,
                  pouls: c.signesVitaux.frequenceCardiaque?.valeur,
                  tensionArterielle:
                    c.signesVitaux.tensionArterielle?.systolique &&
                    c.signesVitaux.tensionArterielle?.diastolique
                      ? `${c.signesVitaux.tensionArterielle.systolique}/${c.signesVitaux.tensionArterielle.diastolique}`
                      : undefined,
                  frequenceRespiratoire:
                    c.signesVitaux.frequenceRespiratoire?.valeur,
                  saturationOxygene: c.signesVitaux.saturationOxygene?.valeur,
                  poids: c.signesVitaux.poids,
                  taille: c.signesVitaux.taille,
                }
              : undefined,
            examenClinique: examensParticuliers || undefined,
            hypotheseDiagnostique: c.hypotheseDiagnostique || undefined,
            priseEnCharge: c.priseEnCharge || undefined,
            niveauUrgence: c.niveauUrgence || undefined,
            // ❌ resumeAnalyseIA: RETIRÉ - Ne pas exposer l'analyse IA aux structures externes
          };
        }),
        examens: examens.map((e) => ({
          date: e.createdAt
            ? e.createdAt.toISOString()
            : new Date().toISOString(),
          type: e.type || 'Non spécifié',
          categorie: e.nature || 'Non spécifié',
          resultat: e.resultats || undefined,
          interpretation: e.interpretationIA
            ? typeof e.interpretationIA === 'string'
              ? e.interpretationIA
              : JSON.stringify(e.interpretationIA)
            : undefined,
        })),
        ordonnances: ordonnances.map((o: any) => ({
          date: o.createdAt
            ? o.createdAt.toISOString()
            : new Date().toISOString(),
          medicaments: o.medicaments?.map((m: any) => m.nom || m) || [],
        })),
        hospitalisations: hospitalisations.map((h) => ({
          dateDebut: h.admissionDate
            ? h.admissionDate.toISOString()
            : new Date().toISOString(),
          dateFin: h.dischargeDate ? h.dischargeDate.toISOString() : undefined,
          motif: h.admissionReason || 'Non spécifié',
          departement: h.department?.name || undefined,
        })),
      };
    } catch (error) {
      console.error('Erreur génération résumé médical:', error);
      const errorMessage =
        error instanceof Error ? error.message : 'Erreur inconnue';
      throw new BadRequestException(
        `Impossible de générer le résumé médical: ${errorMessage}`,
      );
    }
  }

  // ✅ RÉPONDRE À UN AVIS
  async respondToAvis(
    messageId: number,
    staffMembershipId: string,
    response: AvisResponseDto,
  ): Promise<MessageInterStructure> {
    const message = await this.messageRepo.findOne({
      where: { id: messageId, type: MessageType.AVIS },
      relations: ['senderUser', 'receiverUser', 'patient'],
    });

    if (!message) {
      throw new NotFoundException('Message AVIS introuvable');
    }

    if (message.status !== MessageStatus.PENDING) {
      throw new BadRequestException('Cet avis a déjà reçu une réponse');
    }

    // Mettre à jour le message avec la réponse
    message.avisResponse = {
      respondedByMembershipId: staffMembershipId,
      respondedAt: new Date().toISOString(),
      ...response,
    };
    message.status = MessageStatus.COMPLETED;

    await this.messageRepo.save(message);

    // Notifier l'émetteur
    await this.notificationService.notifyStatusUpdate(message);

    return message;
  }

  // ✅ TRANSFERT COMPLET DU PATIENT
  async completePatientTransfer(
    messageId: number,
    staffMembershipId: string,
  ): Promise<{ message: MessageInterStructure; newPatient: Patient }> {
    const message = await this.messageRepo.findOne({
      where: { id: messageId, type: MessageType.TRANSFERT },
      relations: ['senderUser', 'receiverUser', 'patient'],
    });

    if (!message) {
      throw new NotFoundException('Message TRANSFERT introuvable');
    }

    if (message.status !== MessageStatus.ACCEPTED) {
      throw new BadRequestException(
        'Le transfert doit être accepté avant la copie des données',
      );
    }

    if (message.transferredPatientId) {
      throw new BadRequestException('Le transfert a déjà été effectué');
    }

    const originalPatient = message.patient;

    // 1. Créer une copie du patient dans la nouvelle structure
    const newPatient = this.patientRepo.create({
      firstName: originalPatient.firstName,
      lastName: originalPatient.lastName,
      dateOfBirth: originalPatient.dateOfBirth,
      gender: originalPatient.gender,
      phone: originalPatient.phone,
      email: originalPatient.email,
      address: originalPatient.address,
      profession: originalPatient.profession,
      bloodType: originalPatient.bloodType,
      antecedentsMedicaux: originalPatient.antecedentsMedicaux,
      antecedentsChirurgicaux: originalPatient.antecedentsChirurgicaux,
      antecedentsFamiliaux: originalPatient.antecedentsFamiliaux,
      allergies: originalPatient.allergies,
      emergencyContactName: originalPatient.emergencyContactName,
      emergencyContactPhone: originalPatient.emergencyContactPhone,
      emergencyContactRelationship:
        originalPatient.emergencyContactRelationship,
      notes: originalPatient.notes,
      user: message.receiverUser,
      transferredFromStructure: message.senderUser.id,
      originalPatientId: originalPatient.id,
      transferMessageId: messageId,
      isTransferred: false, // C'est une copie, pas un transfert
    });

    await this.patientRepo.save(newPatient);

    // 2. Copier les consultations récentes (6 derniers mois)
    // ⚠️ SÉCURITÉ : Les relations staff et department ne sont PAS chargées
    // pour protéger la confidentialité des employés de la structure d'origine
    const consultations = await this.consultationRepo.find({
      where: { patient: { id: originalPatient.id } },
      // ❌ PAS de relations: ['staff', 'department'] pour confidentialité
      order: { createdAt: 'DESC' },
      take: 20,
    });

    const consultationsToSave = consultations.map((c) =>
      this.consultationRepo.create({
        patient: newPatient,
        motifEtPlaintes: c.motifEtPlaintes,
        hypotheseDiagnostique: c.hypotheseDiagnostique,
        priseEnCharge: c.priseEnCharge,
        suiviConsultation: c.suiviConsultation,
        // ✅ SÉCURITÉ : Le staff et le département ne sont JAMAIS copiés
        // La structure receveuse ne doit JAMAIS voir les employés de l'autre structure
      }),
    );
    const copiedConsultations = consultationsToSave.length
      ? await this.consultationRepo.save(consultationsToSave)
      : [];

    // 3. Copier les examens
    const examens = await this.examenRepo.find({
      where: { patient: { id: originalPatient.id } },
      order: { createdAt: 'DESC' },
      take: 20,
    });

    const examensToSave = examens.map((e) =>
      this.examenRepo.create({
        patient: newPatient,
        type: e.type,
        nature: e.nature,
        resultats: e.resultats,
        interpretationIA: e.interpretationIA,
        fichiersResultats: e.fichiersResultats,
      }),
    );
    const copiedExamens = examensToSave.length
      ? await this.examenRepo.save(examensToSave)
      : [];

    // 4. Copier les ordonnances
    const ordonnances = await this.ordonnanceRepo.find({
      where: { consultation: { patient: { id: originalPatient.id } } },
      relations: ['consultation'],
      order: { createdAt: 'DESC' },
      take: 10,
    });

    const ordonnancesToSave = ordonnances.map((o) =>
      this.ordonnanceRepo.create({
        medicaments: o.medicaments,
        remarques: o.remarques,
      }),
    );
    const copiedOrdonnances = ordonnancesToSave.length
      ? await this.ordonnanceRepo.save(ordonnancesToSave)
      : [];

    // 5. Copier les hospitalisations
    const hospitalisations = await this.hospitalizationRepo.find({
      where: { patient: { id: originalPatient.id } },
      order: { admissionDate: 'DESC' },
      take: 5,
    });

    const hospitalizationsToSave = hospitalisations.map((h) =>
      this.hospitalizationRepo.create({
        patient: newPatient,
        admissionDate: h.admissionDate,
        dischargeDate: h.dischargeDate,
        admissionReason: h.admissionReason,
        status: h.status,
      }),
    );
    const copiedHospitalizations = hospitalizationsToSave.length
      ? await this.hospitalizationRepo.save(hospitalizationsToSave)
      : [];

    // 6. Marquer le patient d'origine comme transféré
    originalPatient.isTransferred = true;
    originalPatient.transferredToStructure = message.receiverUser.id;
    originalPatient.lastTransferDate = new Date();
    originalPatient.lastTransferByMembershipId = staffMembershipId;
    originalPatient.transferMessageId = messageId;
    await this.patientRepo.save(originalPatient);

    // 7. Mettre à jour le message avec les métadonnées
    message.transferredPatientId = newPatient.id;
    message.originalPatientId = originalPatient.id;
    message.transferMetadata = {
      copiedConsultations: copiedConsultations.length,
      copiedExamens: copiedExamens.length,
      copiedOrdonnances: copiedOrdonnances.length,
      copiedHospitalizations: copiedHospitalizations.length,
      transferReason: message.subject,
    };
    message.status = MessageStatus.COMPLETED;
    message.transferredAt = new Date();

    await this.messageRepo.save(message);

    // 8. Notifier
    await this.notificationService.notifyStatusUpdate(message);

    return { message, newPatient };
  }
}
