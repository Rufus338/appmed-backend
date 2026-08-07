import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { FacturationService } from './facturation.service';
import {
  CONSULTATION_FACTURABLE,
  ConsultationFacturableEvent,
  HOSPITALISATION_FACTURABLE,
  HOSPITALISATION_JOUR_FACTURABLE,
  HOSPITALISATION_SORTIE,
  SUIVI_HOSPITALISATION_FACTURABLE,
  HospitalisationFacturableEvent,
  HospitalisationJourFacturableEvent,
  HospitalisationSortieEvent,
  SuiviHospitalisationFacturableEvent,
  EXAMEN_FACTURABLE,
  ExamenFacturableEvent,
  DISPENSATION_FACTURABLE,
  DispensationFacturableEvent,
  ACTE_INFIRMIER_FACTURABLE,
  ActeInfirmierFacturableEvent,
  ACTE_CHIRURGICAL_FACTURABLE,
  ActeChirurgicalFacturableEvent,
} from './events/finances.events';

@Injectable()
export class FinancesEventListenerService {
  private readonly logger = new Logger(FinancesEventListenerService.name);

  constructor(
    private readonly facturationService: FacturationService,
  ) {}

  /**
   * Auto-facturation d'une consultation (générale, spécialisée, urgence, suivi)
   */
  @OnEvent(CONSULTATION_FACTURABLE)
  async handleConsultationFacturable(event: ConsultationFacturableEvent) {
    this.logger.log(`Evenement recu: consultation.facturable #${event.consultationId}`);
    try {
      await this.facturationService.genererFactureDepuisConsultation(
        event.consultationId,
        event.patientId,
        event.typeConsultation,
        event.userId,
        event.membershipId,
        event.departmentId,
      );
      this.logger.log(`Facture creee pour consultation #${event.consultationId}`);
    } catch (err: any) {
      this.logger.error(
        `Erreur auto-facturation consultation #${event.consultationId}: ${err.message}`,
        err.stack,
      );
    }
  }

  /**
   * Auto-facturation d'une admission hospitalisation
   */
  @OnEvent(HOSPITALISATION_FACTURABLE)
  async handleHospitalisationFacturable(event: HospitalisationFacturableEvent) {
    this.logger.log(`Evenement recu: hospitalisation.facturable #${event.hospitalizationId}`);
    try {
      await this.facturationService.genererFactureDepuisHospitalisation(
        event.hospitalizationId,
        event.patientId,
        event.typeAdmission,
        event.userId,
        event.membershipId,
        true,
        event.forfaitNuit,
        (event as any).codeChambre,
      );
      this.logger.log(`Facture creee pour hospitalisation #${event.hospitalizationId}`);
    } catch (err: any) {
      this.logger.error(
        `Erreur auto-facturation hospitalisation #${event.hospitalizationId}: ${err.message}`,
        err.stack,
      );
    }
  }

  /**
   * Auto-facturation d'une journée d'hospitalisation
   */
  @OnEvent(HOSPITALISATION_JOUR_FACTURABLE)
  async handleHospitalisationJourFacturable(event: HospitalisationJourFacturableEvent) {
    this.logger.log(
      `Evenement recu: hospitalisation.jour.facturable #${event.hospitalizationId} jour ${event.jourCount}`,
    );
    try {
      await this.facturationService.genererFactureJourHospitalisation(
        event.hospitalizationId,
        event.patientId,
        event.jourCount,
        event.typeChambre,
        event.userId,
        event.membershipId,
      );
      this.logger.log(`Facture jour creee pour hospitalisation #${event.hospitalizationId}`);
    } catch (err: any) {
      this.logger.error(
        `Erreur auto-facturation jour hospitalisation #${event.hospitalizationId}: ${err.message}`,
        err.stack,
      );
    }
  }

  /**
   * Auto-facturation de la sortie d'hospitalisation
   * Déclenche le calcul final des frais (frais supplémentaires, récapitulatif)
   */
  @OnEvent(HOSPITALISATION_SORTIE)
  async handleHospitalisationSortie(event: HospitalisationSortieEvent) {
    this.logger.log(`Evenement recu: hospitalisation.sortie #${event.hospitalizationId}`);
    try {
      // La sortie peut déclencher des frais supplémentaires
      await this.facturationService.genererFactureDepuisHospitalisation(
        event.hospitalizationId,
        event.patientId,
        'SORTIE',
        event.userId,
        event.membershipId,
        false,
      );
      this.logger.log(`Facture sortie creee pour hospitalisation #${event.hospitalizationId}`);
    } catch (err: any) {
      this.logger.error(
        `Erreur auto-facturation sortie hospitalisation #${event.hospitalizationId}: ${err.message}`,
        err.stack,
      );
    }
  }

  /**
   * Auto-facturation d'un examen (labo ou imagerie)
   */
  @OnEvent(EXAMEN_FACTURABLE)
  async handleExamenFacturable(event: ExamenFacturableEvent) {
    this.logger.log(`Evenement recu: examen.facturable #${event.examenId}`);
    try {
      await this.facturationService.genererFactureDepuisExamen(
        event.examenId,
        event.patientId,
        event.codeExamen,
        event.typeExamen,
        event.userId,
        event.membershipId,
        event.consultationId,
        event.hospitalizationId,
        event.prixUnitaire,
        event.quantite,
        event.hospitalizationFollowUpId,
      );
      this.logger.log(`Facture creee pour examen #${event.examenId}`);
    } catch (err: any) {
      this.logger.error(
        `Erreur auto-facturation examen #${event.examenId}: ${err.message}`,
        err.stack,
      );
    }
  }

  /**
   * Auto-facturation d'une dispensation pharmacie
   */
  @OnEvent(DISPENSATION_FACTURABLE)
  async handleDispensationFacturable(event: DispensationFacturableEvent) {
    this.logger.log(`Evenement recu: dispensation.facturable #${event.dispensationId}`);
    try {
      await this.facturationService.genererFactureDispensation(
        event.dispensationId,
        event.userId,
        event.membershipId,
        event.consultationId,
        event.hospitalizationId,
      );
      this.logger.log(`Facture creee pour dispensation #${event.dispensationId}`);
    } catch (err: any) {
      this.logger.error(
        `Erreur auto-facturation dispensation #${event.dispensationId}: ${err.message}`,
        err.stack,
      );
    }
  }

  /**
   * Auto-facturation d'un suivi d'hospitalisation
   */
  @OnEvent(SUIVI_HOSPITALISATION_FACTURABLE)
  async handleSuiviHospitalisationFacturable(event: SuiviHospitalisationFacturableEvent) {
    this.logger.log(`Evenement recu: hospitalisation.suivi.facturable #${event.followupId}`);
    try {
      await this.facturationService.genererFactureDepuisSuiviHospitalisation(
        event.followupId,
        event.hospitalizationId,
        event.patientId,
        event.typeSuivi,
        event.userId,
        event.membershipId,
      );
      this.logger.log(`Facture creee pour suivi hospitalisation #${event.followupId}`);
    } catch (err: any) {
      this.logger.error(
        `Erreur auto-facturation suivi hospitalisation #${event.followupId}: ${err.message}`,
        err.stack,
      );
    }
  }

  /**
   * Auto-facturation d'un acte infirmier
   */
  @OnEvent(ACTE_INFIRMIER_FACTURABLE)
  async handleActeInfirmierFacturable(event: ActeInfirmierFacturableEvent) {
    this.logger.log(`Evenement recu: acte-infirmier.facturable #${event.acteId}`);
    try {
      await this.facturationService.genererFactureDepuisActeInfirmier(
        event.acteId,
        event.patientId,
        event.typeActe,
        event.userId,
        event.membershipId,
        event.consultationId,
        event.hospitalizationId,
      );
      this.logger.log(`Facture creee pour acte infirmier #${event.acteId}`);
    } catch (err: any) {
      this.logger.error(
        `Erreur auto-facturation acte infirmier #${event.acteId}: ${err.message}`,
        err.stack,
      );
    }
  }

  /**
   * Auto-facturation d'un acte chirurgical
   */
  @OnEvent(ACTE_CHIRURGICAL_FACTURABLE)
  async handleActeChirurgicalFacturable(event: ActeChirurgicalFacturableEvent) {
    this.logger.log(`Evenement recu: acte-chirurgical.facturable #${event.acteId}`);
    try {
      await this.facturationService.genererFactureDepuisActeChirurgical(
        event.acteId,
        event.patientId,
        event.codeIntervention,
        event.userId,
        event.membershipId,
        event.consultationId,
        event.hospitalizationId,
        event.prixCatalogue,
        event.categorie,
        event.statut,
      );
      this.logger.log(`Facture creee pour acte chirurgical #${event.acteId}`);
    } catch (err: any) {
      this.logger.error(
        `Erreur auto-facturation acte chirurgical #${event.acteId}: ${err.message}`,
        err.stack,
      );
    }
  }
}
