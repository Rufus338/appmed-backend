import { Injectable, Logger } from '@nestjs/common';
import { DossierMedicalService } from '../dossier-medical/dossier-medical.service';
import { Examen } from './examens.entity';
import { CreateDossierMedicalDto } from '../dossier-medical/dto/create-dossier-medical.dto';

@Injectable()
export class ExamensIntegrationService {
  private readonly logger = new Logger(ExamensIntegrationService.name);

  constructor(
    private readonly dossierMedicalService: DossierMedicalService,
  ) {}

  /**
   * Crée automatiquement un dossier médical à partir d'un examen validé
   */
  async createDossierFromExamen(examen: Examen, userId: number): Promise<void> {
    try {
      const dossierDto = this.prepareDossierMedicalFromExamen(examen);
      await this.dossierMedicalService.create(dossierDto, userId);
      
      this.logger.log(`Dossier médical créé automatiquement pour l'examen ${examen.id}`);
    } catch (error) {
      this.logger.error(`Erreur lors de la création du dossier médical pour l'examen ${examen.id}:`, error);
      // Ne pas faire échouer la validation de l'examen
    }
  }

  /**
   * Prépare les données du dossier médical à partir d'un examen
   */
  private prepareDossierMedicalFromExamen(examen: Examen): CreateDossierMedicalDto {
    // Construction du résumé structuré
    const resumeParts = [];
    
    // Informations de base de l'examen
    resumeParts.push(`🔬 **Examen ${examen.type} - ${examen.nature}**`);
    if (examen.description) {
      resumeParts.push(`📝 Description: ${examen.description}`);
    }
    
    // Résultats de l'examen
    if (examen.resultats) {
      resumeParts.push(`📊 Résultats: ${examen.resultats}`);
    }
    
    // Interprétation IA si disponible
    if (examen.interpretationIA?.resume) {
      resumeParts.push(`🤖 Interprétation IA: ${examen.interpretationIA.resume}`);
    }
    
    // Diagnostics confirmés
    if (examen.diagnosticsConfirmes?.length) {
      resumeParts.push(`🏥 Diagnostics confirmés: ${examen.diagnosticsConfirmes.join(', ')}`);
    }
    
    // Prise en charge
    if (examen.priseEnCharge) {
      resumeParts.push(`💊 Prise en charge: ${examen.priseEnCharge}`);
    }

    // Conversion des ordonnances pour compatibilité avec MedicamentDto (supprimé)
    const ordonnanceConvertie: any[] = [];

    // Conversion des examens complémentaires (supprimé)
    const examensSignificatifs: string[] = [];

    return {
      patientId: examen.patientId!,
      typeSource: 'Examen',
      source: `Examen ${examen.type} - ${examen.nature} (ID: ${examen.id})`,
      resume: resumeParts.join('\n\n'),
      priseEnCharge: examen.priseEnCharge || '',
      ordonnance: ordonnanceConvertie,
      diagnosticsConfirmes: examen.diagnosticsConfirmes || [],
      examensSignificatifs: examensSignificatifs,
    };
  }

  /**
   * Met à jour un dossier médical existant avec les nouvelles données d'un examen
   */
  async updateDossierFromExamen(examen: Examen, dossierId: number, userId: number): Promise<void> {
    try {
      // Pour l'instant, on crée un nouveau dossier
      // TODO: Implémenter la mise à jour d'un dossier existant
      await this.createDossierFromExamen(examen, userId);
      
      this.logger.log(`Dossier médical mis à jour pour l'examen ${examen.id}`);
    } catch (error) {
      this.logger.error(`Erreur lors de la mise à jour du dossier médical pour l'examen ${examen.id}:`, error);
    }
  }

  /**
   * Synchronise les données d'un examen avec le dossier médical correspondant
   */
  async synchronizeExamenWithDossier(examen: Examen, userId: number): Promise<void> {
    try {
      // Vérifier si un dossier existe déjà pour cet examen
      // TODO: Implémenter la recherche de dossier existant
      
      // Pour l'instant, créer un nouveau dossier
      await this.createDossierFromExamen(examen, userId);
      
      this.logger.log(`Synchronisation terminée pour l'examen ${examen.id}`);
    } catch (error) {
      this.logger.error(`Erreur lors de la synchronisation pour l'examen ${examen.id}:`, error);
    }
  }
} 