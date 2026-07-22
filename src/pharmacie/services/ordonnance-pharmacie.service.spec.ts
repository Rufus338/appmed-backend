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
});
