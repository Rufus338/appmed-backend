// src/ia/ia.service.ts

import {
  Injectable,
  NotFoundException,
  InternalServerErrorException,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Consultation } from '../consultation/consultation.entity';
import { Examen, ExamenType } from '../examens/examens.entity';
import { DossierMedical } from '../dossier-medical/dossier-medical.entity';
import { Patient } from '../patient/patient.entity';
import axios from 'axios';
import { ConfigService } from '@nestjs/config';
import { AppLogger } from '../common/logger/logger.service'; // Ajout de l'import

@Injectable()
export class IAService {
  private readonly openAIUrl = 'https://api.openai.com/v1/chat/completions';
  private readonly headers: Record<string, string>;

  // Remplace le logger Nest natif par AppLogger
  constructor(
    private readonly configService: ConfigService,
    @InjectRepository(Consultation)
    private readonly consultationRepo: Repository<Consultation>,
    @InjectRepository(Examen)
    private readonly examensRepo: Repository<Examen>,
    @InjectRepository(DossierMedical)
    private readonly dossierRepo: Repository<DossierMedical>,
    @InjectRepository(Patient)
    private readonly patientRepo: Repository<Patient>,
    private readonly logger: AppLogger, // Injection du logger personnalisé
  ) {
    const apiKey = this.configService.get<string>('OPENAI_API_KEY');
    if (!apiKey) {
      throw new Error(
        'Clé API OpenAI manquante dans les variables d’environnement.',
      );
    }
    this.headers = {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    };
  }

  /**
   * Centralise l'appel à l'API OpenAI avec GPT-3.5-turbo
   */
  private async callIAAndSaveConsultation(
    consultation: Consultation,
    prompt: string,
  ): Promise<{ prompt: string; resultatIA: string }> {
    try {
      this.logger.debug(`Prompt IA envoyé : ${prompt}`); // Log du prompt
      const response = await axios.post(
        this.openAIUrl,
        {
          model: 'gpt-3.5-turbo',
          messages: [
            { role: 'system', content: 'Tu es un médecin spécialiste.' },
            { role: 'user', content: prompt },
          ],
          temperature: 0.5,
        },
        { headers: this.headers },
      );
      const iaResponse =
        response.data.choices?.[0]?.message?.content?.trim() || '';
      this.logger.debug(`Réponse IA brute : ${iaResponse}`); // Log de la réponse brute
      return { prompt, resultatIA: iaResponse };
    } catch (error) {
      this.logger.error('Erreur lors de l’appel à OpenAI', error?.toString() ?? '');
      throw new InternalServerErrorException('Analyse IA échouée.');
    }
  }

  private calculerAge(dateOfBirth: Date): number {
    const diff = Date.now() - new Date(dateOfBirth).getTime();
    return Math.floor(diff / (1000 * 60 * 60 * 24 * 365.25));
  }

  private formaterHistoriqueDossiers(dossiers: DossierMedical[]): string {
    return dossiers
      .map(
        (d) =>
          `- ${d.updatedAt.toLocaleDateString()} : ${
            d.resume || '...'
          }\nPrise en charge : ${d.priseEnCharge || '...'}`,
      )
      .join('\n');
  }

  /**
   * Génère le prompt pour analyser une consultation complète
   */
  private buildConsultationPrompt(
    consultation: Consultation,
    historique: string,
    consultationsPrecedentes: Consultation[],
    agePatient: number,
  ): string {
    const dateNaissance = new Date(consultation.patient.dateOfBirth);
    return `Agis comme un médecin expert en Afrique centrale dans le département suivant : ${
      consultation.departement
    }.

=== Informations patient ===
Nom : ${consultation.patient.firstName} ${consultation.patient.lastName}
Date de naissance : ${dateNaissance.toLocaleDateString()} (Âge estimé : ${agePatient} ans)

=== Historique médical récent ===
${historique}

=== Motif de consultation ===
${consultation.plaintesPrincipales || 'Non renseigné'}

=== Anamnèse ===
Antécédents : ${consultation.antecedents || 'Non renseigné'}
Histoire de la maladie : ${consultation.histoireMaladie || 'Non renseigné'}
Complément d’anamnèse : ${consultation.complementAnamnese || 'Non renseigné'}
État général : ${consultation.etatGeneral || 'Non renseigné'}
Signes vitaux : ${consultation.signesVitaux || 'Non renseigné'}

=== Examen physique ===
Tête et cou : ${consultation.teteEtCou || 'Non renseigné'}
Thorax : ${consultation.thorax || 'Non renseigné'}
Abdomen : ${consultation.abdomen || 'Non renseigné'}
Membres supérieurs : ${consultation.membreSuperieur || 'Non renseigné'}
Membres inférieurs : ${consultation.membreInferieur || 'Non renseigné'}
Autres particularités : ${consultation.autresParticularites || 'Non renseigné'}

=== Résumé attendu ===
- Résume la situation clinique en quelques lignes
- Propose des hypothèses diagnostiques probables
- Liste des examens complémentaires utiles dans la forme : type(ex: labo, imagerie…), nature(ex: Hématologie, Scanner…), élément recherché
- Propose une prise en charge immédiate
- Propose une ordonnance dans la forme : nom, forme, dose, fréquence, durée

Utilise un format clair, concis et médical.`;
  }

  /**
   * Analyse IA d’une consultation et injection dans DossierMedical
   */
  async analyseConsultationComplete(
    consultationId: number,
    userId: number,
  ): Promise<{ prompt: string; resultatIA: string }> {
    const consultation = await this.consultationRepo.findOne({
      where: { id: consultationId, patient: { user: { id: userId } } },
      relations: ['patient', 'patient.user'],
    });
    if (!consultation) {
      throw new NotFoundException('Consultation introuvable ou accès refusé.');
    }

    const [dernieresMajDossier, consultationsPrecedentes] = await Promise.all([
      this.dossierRepo.find({
        where: { patient: { id: consultation.patient.id } },
        order: { updatedAt: 'DESC' },
        take: 3,
      }),
      this.consultationRepo.find({
        where: { patient: { id: consultation.patient.id } },
        order: { createdAt: 'DESC' },
        take: 3,
      }),
    ]);

    const agePatient = this.calculerAge(consultation.patient.dateOfBirth);
    const prompt = this.buildConsultationPrompt(
      consultation,
      this.formaterHistoriqueDossiers(dernieresMajDossier),
      consultationsPrecedentes,
      agePatient,
    );

    const result = await this.callIAAndSaveConsultation(consultation, prompt);

    // Injection dans DossierMedical
    await this.dossierRepo.save({
      patient: { id: consultation.patient.id } as any,
      userId,
      typeSource: 'Consultation',
      source: `Consultation: ${consultation.nomMedecin}`,
      resume: result.resultatIA,
      priseEnCharge: '',
      ordonnance: [],
      diagnosticsConfirmes: [],
      isArchived: false,
    });

    return result;
  }

  /**
   * Analyse IA d’un examen, parse JSON, mise à jour Examen + injection DossierMedical
   */
  async analyseExamens(
    examenId: number,
    userId: number,
  ): Promise<{ interpretation: any }> {
    const examen = await this.examensRepo.findOne({
      where: { id: examenId },
      relations: [
        'consultation',
        'consultation.patient',
        'consultation.patient.user',
      ],
    });
    if (!examen || examen.consultation.patient.user.id !== userId) {
      throw new ForbiddenException('Accès interdit à cet examen.');
    }

    const prompt = `
Tu es un médecin spécialiste du département ${examen.consultation.departement}.
Examen :
- Type : ${examen.type}
- Nature : ${examen.nature}
- Élément recherché : ${examen.elementRecherche}
Données supplémentaires : ${examen.resultats || examen.description || ''}
Réponds en JSON avec les clés : resume, examensComplementaires, ordonnanceProposee
`;

    const { resultatIA } = await this.callIAAndSaveConsultation(
      examen.consultation,
      prompt,
    );

    let interpretationObj: any;
    try {
      interpretationObj = JSON.parse(resultatIA);
    } catch {
      throw new InternalServerErrorException(
        'La réponse IA n’est pas un JSON valide.',
      );
    }

    examen.interpretationIA = interpretationObj;
    examen.isValidated = false;
    await this.examensRepo.save(examen);

    await this.dossierRepo.save({
      patient: { id: examen.consultation.patient.id } as any,
      userId,
      typeSource: 'Examen',
      source: `Examen: ${examen.type} - ${examen.nature}`,
      resume: interpretationObj.resume || '',
      priseEnCharge: examen.priseEnChargeManuelle || '',
      ordonnance: examen.ordonnanceValidee || [],
      diagnosticsConfirmes: examen.diagnosticsConfirmes
        ? examen.diagnosticsConfirmes
        : [],
      isArchived: false,
    });

    return { interpretation: interpretationObj };
  }

  /**
   * Génère directement un JSON structuré depuis l’IA pour un examen
   */
  async generateInterpretationExamenJson(
    examenId: number,
    userId: number,
  ): Promise<{ resultatIA: any }> {
    const { interpretation } = await this.analyseExamens(examenId, userId);
    return { resultatIA: interpretation };
  }
}
