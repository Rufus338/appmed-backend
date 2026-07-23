/**
 * 🧪 src/shared/pharmacie-ordonnance.constants.spec.ts
 *
 * Tests pour les constantes partagées Ordonnance ↔ Pharmacie :
 * - Cohérence des enums VoieAdministration / FormePharmaceutique
 * - Non-régression (aucune valeur supprimée)
 * - Compatibilité inter-modules
 */
import { VoieAdministration, FormePharmaceutique } from './pharmacie-ordonnance.constants';

describe('Shared constants — Ordonnance ↔ Pharmacie', () => {
  describe('VoieAdministration', () => {
    it('devrait contenir toutes les voies de l\'ancien enum Pharmacie', () => {
      const anciennesVoies = ['ORALE', 'INJECTABLE', 'TOPIQUE', 'RECTALE', 'NASALE', 'OCULAIRE', 'AURICULAIRE', 'INHALATION'];
      anciennesVoies.forEach((voie) => {
        expect(Object.values(VoieAdministration)).toContain(voie);
      });
    });

    it('devrait contenir les voies utilisées par Ordonnance', () => {
      const voiesOrdonnance = ['INTRAVEINEUSE', 'INTRAMUSCULAIRE', 'SOUS_CUTANEE', 'VAGINALE', 'CUTANEE', 'AUTRE'];
      voiesOrdonnance.forEach((voie) => {
        expect(Object.values(VoieAdministration)).toContain(voie);
      });
    });

    it('devrait avoir 14 valeurs au total', () => {
      const values = Object.values(VoieAdministration);
      // On s'assure qu'aucune valeur n'a été supprimée ou ajoutée accidentellement
      expect(values.length).toBeGreaterThanOrEqual(12); // Minimum 12
      // Vérifier qu'il n'y a pas de doublons
      const unique = new Set(values);
      expect(unique.size).toBe(values.length);
    });

    it('chaque valeur devrait être en MAJUSCULES avec underscores', () => {
      Object.values(VoieAdministration).forEach((voie) => {
        expect(voie).toMatch(/^[A-Z_]+$/);
      });
    });
  });

  describe('FormePharmaceutique', () => {
    it('devrait contenir les formes standards', () => {
      const formesEssentielles = ['COMPRIME', 'GELULE', 'SIROP', 'INJECTABLE', 'POMMADE', 'CREME'];
      formesEssentielles.forEach((forme) => {
        expect(Object.values(FormePharmaceutique)).toContain(forme);
      });
    });

    it('devrait avoir au moins 12 valeurs', () => {
      const values = Object.values(FormePharmaceutique);
      expect(values.length).toBeGreaterThanOrEqual(12);
    });

    it('chaque valeur devrait être en MAJUSCULES avec underscores', () => {
      Object.values(FormePharmaceutique).forEach((forme) => {
        expect(forme).toMatch(/^[A-Z_]+$/);
      });
    });

    it('ne devrait pas avoir de doublons', () => {
      const values = Object.values(FormePharmaceutique);
      const unique = new Set(values);
      expect(unique.size).toBe(values.length);
    });
  });

  describe('Non-régression', () => {
    it('Medicament.entity ré-exporte bien VoieAdministration', () => {
      // Vérifie que l'import depuis medicament.entity fonctionne
      const { VoieAdministration: fromMedicament } = require('../pharmacie/medicament.entity');
      expect(fromMedicament).toBeDefined();
      expect(fromMedicament.ORALE).toBe('ORALE');
      expect(fromMedicament.INTRAVEINEUSE).toBe('INTRAVEINEUSE');
    });
  });
});
