import { IAService } from '../ia.service';

describe('IAService.analyseConsultationComplete', () => {
  it('retourne une analyse structurée sans accéder aux champs supprimés', async () => {
    const fakeConsultation = {
      id: 1,
      patient: { firstName: 'John', lastName: 'Doe', gender: 'M', dateOfBirth: new Date('1990-01-01') },
      medecin: { nom: 'Dr', prenom: 'House', role: 'MEDECIN', getDisplayName: () => 'Dr House' },
      department: { name: 'Médecine Interne', code: 'MED_INT', type: 'MEDECINE' },
      motifEtPlaintes: 'Céphalées, fièvre',
      histoireMaladie: 'Depuis 3 jours',
      antecedents: 'HTA',
      antecedentsStructures: { medicaux: ['HTA'] },
      complementAnamnese: 'NA',
      etatGeneral: 'Altéré',
      signesVitaux: 'TA 150/90, FC 100',
      signesVitauxStructures: { tensionArterielle: { systolique: 150, diastolique: 90 } },
      teteEtCou: 'Souple',
      thorax: 'RAA',
      abdomen: 'Souple',
      membreSuperieur: 'Rien à signaler',
      membreInferieur: 'Rien à signaler',
      autresParticularites: 'NA',
      scoresCliniques: { glasgow: { scoreTotal: 15, interpretation: 'Normal' } },
      examenNeurologiqueComplet: {},
      examenPsychiatrique: {},
      analyseClinique: {},
      diagnosticsConfirmes: [],
      niveauUrgence: 'FAIBLE',
      tempsConsultation: 10,
      createdAt: new Date(),
    } as any;

    const consultationRepo: any = {
      findOne: jest.fn().mockResolvedValue(fakeConsultation),
      update: jest.fn().mockResolvedValue(undefined),
    };
    const examensRepo: any = { find: jest.fn().mockResolvedValue([]) };
    const dossierRepo: any = {};
    const patientRepo: any = {};
    const configService: any = { get: (k: string) => (k === 'OPENAI_API_KEY' ? 'test' : undefined) };
    const iaQuotaService: any = { incrementAndCheck: jest.fn().mockResolvedValue(undefined) };

    const service = new IAService(
      consultationRepo,
      examensRepo,
      dossierRepo,
      patientRepo,
      configService,
      iaQuotaService,
    );
    // Mock de l'appel IA privé
    (service as any).appellerAPIIA = jest.fn().mockResolvedValue(
      'Résumé: Patient fébrile. Diagnostics: infection. Examens: NFS. Ordonnance: Paracétamol.'
    );

    const res = await service.analyseConsultationComplete(1, 123, false);
    expect(res).toBeTruthy();
    expect(res.analyseStructuree).toBeTruthy();
    expect(res.analyseStructuree.resumeCas).toBeDefined();
    expect(typeof res.analyseStructuree.resumeCas).toBe('string');
  });
});






























