/**
 * 🧪 src/pharmacie/services/ordonnance-pharmacie.service.spec.ts
 * Tests: OrdonnancePharmacieService — validation et refus
 */

import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { OrdonnancePharmacieService } from './ordonnance-pharmacie.service';
import { Ordonnance } from '../../ordonnance/ordonnance.entity';
import { LigneOrdonnance, StatutLigneOrdonnance } from '../ligne-ordonnance.entity';

describe('OrdonnancePharmacieService', () => {
  let service: OrdonnancePharmacieService;
  let ligneRepo: jest.Mocked<Repository<LigneOrdonnance>>;
  let ordonnanceRepo: jest.Mocked<Repository<Ordonnance>>;

  beforeEach(async () => {
    ligneRepo = { findOne: jest.fn(), find: jest.fn(), save: jest.fn() } as any;
    ordonnanceRepo = { find: jest.fn(), findOne: jest.fn() } as any;

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OrdonnancePharmacieService,
        { provide: getRepositoryToken(Ordonnance), useValue: ordonnanceRepo },
        { provide: getRepositoryToken(LigneOrdonnance), useValue: ligneRepo },
      ],
    }).compile();

    service = module.get<OrdonnancePharmacieService>(OrdonnancePharmacieService);
  });

  describe('validerLigne', () => {
    it('devrait valider une ligne et changer son statut', async () => {
      const ligne = {
        id: 1,
        statut: StatutLigneOrdonnance.EN_ATTENTE,
        ordonnance: { userId: 1 },
        medicament: { nom: 'Paracétamol' },
      } as LigneOrdonnance;

      ligneRepo.findOne.mockResolvedValue(ligne);
      ligneRepo.save.mockImplementation((l: any) => Promise.resolve(l as any));

      const result = await service.validerLigne(1, 1, 'OK');
      expect(result.statut).toBe(StatutLigneOrdonnance.VALIDEE);
    });

    it('devrait rejeter si ordonnance appartient à un autre tenant', async () => {
      const ligne = {
        id: 1,
        ordonnance: { userId: 99 },
      } as LigneOrdonnance;

      ligneRepo.findOne.mockResolvedValue(ligne);

      await expect(service.validerLigne(1, 1)).rejects.toThrow('non trouvée');
    });
  });

  describe('refuserLigne', () => {
    it('devrait refuser avec commentaire obligatoire', async () => {
      const ligne = {
        id: 1,
        statut: StatutLigneOrdonnance.EN_ATTENTE,
        ordonnance: { userId: 1 },
      } as LigneOrdonnance;

      ligneRepo.findOne.mockResolvedValue(ligne);
      ligneRepo.save.mockImplementation((l: any) => Promise.resolve(l as any));

      const result = await service.refuserLigne(1, 1, 'Contre-indication');
      expect(result.statut).toBe(StatutLigneOrdonnance.REFUSEE);
      expect(result.commentaireValidation).toBe('Contre-indication');
    });

    it('devrait rejeter sans commentaire', async () => {
      const ligne = {
        id: 1,
        ordonnance: { userId: 1 },
      } as LigneOrdonnance;

      ligneRepo.findOne.mockResolvedValue(ligne);

      await expect(service.refuserLigne(1, 1, '')).rejects.toThrow('commentaire');
    });
  });

  describe('getOrdonnancesEnAttente', () => {
    it('devrait retourner les ordonnances du tenant', async () => {
      const mockOrdonnances = [
        { id: 1, userId: 1, estExterne: false, createdAt: new Date() },
        { id: 2, userId: 1, estExterne: true, sourceExterne: 'Hôpital Central', createdAt: new Date() },
      ];
      ordonnanceRepo.find.mockResolvedValue(mockOrdonnances as any);

      const result = await service.getOrdonnancesEnAttente(1);
      expect(result).toHaveLength(2);
      expect(result[0]!.estExterne).toBe(false);
      expect(result[1]!.estExterne).toBe(true);
      expect(result[1]!.sourceExterne).toBe('Hôpital Central');
    });
  });

  describe('getOrdonnanceDetail', () => {
    it('devrait retourner le détail avec les lignes', async () => {
      const mockOrdonnance = { id: 1, userId: 1 };
      const mockLignes = [
        { id: 101, ordonnanceId: 1, nomMedicament: 'Paracétamol', statut: StatutLigneOrdonnance.EN_ATTENTE },
        { id: 102, ordonnanceId: 1, nomMedicament: 'Amoxicilline', statut: StatutLigneOrdonnance.VALIDEE },
      ];

      ordonnanceRepo.findOne.mockResolvedValue(mockOrdonnance as any);
      ligneRepo.find.mockResolvedValue(mockLignes as any);

      const result = await service.getOrdonnanceDetail(1, 1);
      expect((result as any).lignes).toHaveLength(2);
      expect((result as any).lignes[0].nomMedicament).toBe('Paracétamol');
    });

    it('devrait lever NotFoundException si ordonnance inexistante', async () => {
      ordonnanceRepo.findOne.mockResolvedValue(null);

      await expect(service.getOrdonnanceDetail(999, 1)).rejects.toThrow('non trouvée');
    });
  });

  describe('🔗 Transition statuts', () => {
    it('devrait pouvoir valider puis refuser une autre ligne de la même ordonnance', async () => {
      const ligne1 = {
        id: 1,
        statut: StatutLigneOrdonnance.EN_ATTENTE,
        ordonnance: { userId: 1 },
        medicament: { nom: 'Paracétamol' },
      } as LigneOrdonnance;

      const ligne2 = {
        id: 2,
        statut: StatutLigneOrdonnance.EN_ATTENTE,
        ordonnance: { userId: 1 },
      } as LigneOrdonnance;

      ligneRepo.findOne.mockResolvedValueOnce(ligne1);
      ligneRepo.save.mockResolvedValueOnce({ ...ligne1, statut: StatutLigneOrdonnance.VALIDEE } as any);

      const validee = await service.validerLigne(1, 1);
      expect(validee.statut).toBe(StatutLigneOrdonnance.VALIDEE);

      ligneRepo.findOne.mockResolvedValueOnce(ligne2);
      ligneRepo.save.mockResolvedValueOnce({ ...ligne2, statut: StatutLigneOrdonnance.REFUSEE, commentaireValidation: 'Doublon' } as any);

      const refusee = await service.refuserLigne(2, 1, 'Doublon');
      expect(refusee.statut).toBe(StatutLigneOrdonnance.REFUSEE);
    });
  });
});
