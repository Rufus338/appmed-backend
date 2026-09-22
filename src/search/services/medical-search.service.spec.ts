import { BadRequestException } from '@nestjs/common';
import { MedicalSearchService, SearchScope } from './medical-search.service';
import { SearchMatchMode } from '../dto/medical-search.dto';

describe('MedicalSearchService — recherche multicritère (consultations)', () => {
  let service: MedicalSearchService;
  let dataSource: any;
  let encryption: any;

  const scope: SearchScope = { tenantId: 7, allowedDepartmentIds: null };

  beforeEach(() => {
    dataSource = { query: jest.fn().mockResolvedValue([]) };
    encryption = {
      isEncrypted: jest.fn((value: unknown) =>
        typeof value === 'string' ? value.startsWith('enc_') : false,
      ),
      decryptFromStorage: jest.fn((value: string) => value),
    };
    service = new MedicalSearchService(dataSource, encryption);
  });

  /** Séquence de réponses pour un `search()` sans critère textuel. */
  const mockHappyPath = (overrides: Record<number, unknown> = {}) => {
    const responses: unknown[] = [
      [{ count: 3 }], // countConsultations
      [
        // loadCandidates
        { id: 1, motif: 'fievre', diagnostic: 'paludisme', management: 'antipaludeen' },
        { id: 2, motif: 'toux', diagnostic: 'bronchite', management: 'antalgique' },
        { id: 3, motif: 'fievre', diagnostic: 'paludisme', management: 'antipaludeen' },
      ],
      [{ consultations: 3, patients: 2 }], // totals
      [
        { key: 'female', count: 2 },
        { key: 'male', count: 1 },
      ], // genders
      [
        { key: '0-4', count: 3 },
      ], // age bands
      [
        { label: 'Artéméther', count: 2 },
        { label: 'Paracétamol', count: 2 },
      ], // medications
      [{ count: 1 }], // encryptedPrescriptionCount
    ];
    responses.forEach((response, index) => {
      dataSource.query.mockResolvedValueOnce(overrides[index] ?? response);
    });
  };

  it('borne la recherche sur le tenant résolu côté serveur', async () => {
    mockHappyPath();
    const clientDto: any = {
      text: undefined,
      tenantId: 999,
      userId: 999,
    };

    await service.search(scope, clientDto);

    const firstSql = dataSource.query.mock.calls[0][0] as string;
    const firstParams = dataSource.query.mock.calls[0][1] as unknown[];
    expect(firstSql).toContain('c."userId" = $1');
    expect(firstParams[0]).toBe(7);
    expect(firstParams).not.toContain(999);
    expect(firstSql).not.toContain('999');
  });

  it('applique 1 = 0 quand aucun département n’est autorisé', async () => {
    mockHappyPath();

    await service.search({ tenantId: 7, allowedDepartmentIds: [] }, {});

    const firstSql = dataSource.query.mock.calls[0][0] as string;
    expect(firstSql).toContain('1 = 0');
  });

  it('intersecte les services demandés avec le périmètre autorisé', async () => {
    mockHappyPath();

    await service.search(
      { tenantId: 7, allowedDepartmentIds: [3, 4] },
      { departmentIds: [4, 99] },
    );

    const params = dataSource.query.mock.calls[0][1] as unknown[];
    const departmentParam = params.find(
      (value) => Array.isArray(value) && value.includes(4),
    );
    expect(departmentParam).toEqual([4]);
    expect(params).not.toContain(99);
  });

  it('agrège les comptages et applique le k-anonymat', async () => {
    mockHappyPath({
      2: [{ consultations: 3, patients: 2 }], // totals
      3: [
        { key: 'female', count: 2 }, // genders
        { key: 'male', count: 1 },
      ],
      4: [{ key: '0-4', count: 2 }], // age bands
    });

    const result = await service.search(scope, { minCellSize: 5 });

    expect(result.totals).toEqual({ consultations: 3, patients: 2 });
    expect(result.textBreakdown.performed).toBe(true);
    expect(result.demographics.genders[0]).toMatchObject({
      key: 'female',
      count: null,
      suppressed: true,
    });
    expect(result.demographics.ageBands[0]!.suppressed).toBe(true);
    expect(result.notes.some((n) => n.includes('chiffrées'))).toBe(true);
  });

  it('refuse le filtrage textuel au-delà du plafond de candidats', async () => {
    dataSource.query.mockResolvedValueOnce([{ count: 30000 }]);

    await expect(
      service.search(scope, { complaints: ['fièvre'] }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('applique les critères textuels APRÈS déchiffrement (mode ALL)', async () => {
    encryption.decryptFromStorage.mockImplementation((value: string) => {
      const map: Record<string, string> = {
        enc_motif_1: 'Fièvre depuis 3 jours',
        enc_hyp_1: 'Paludisme confirmé',
        enc_pec_1: 'Antipaludéen',
        enc_motif_2: 'Toux sèche',
        enc_hyp_2: 'Bronchite',
        enc_pec_2: 'Antalgique',
      };
      return map[value] ?? value;
    });

    dataSource.query
      .mockResolvedValueOnce([{ count: 2 }]) // baseCount
      .mockResolvedValueOnce([
        // loadCandidates (chiffré)
        { id: 1, motif: 'enc_motif_1', diagnostic: 'enc_hyp_1', management: 'enc_pec_1' },
        { id: 2, motif: 'enc_motif_2', diagnostic: 'enc_hyp_2', management: 'enc_pec_2' },
      ])
      .mockResolvedValueOnce([{ consultations: 1, patients: 1 }]) // totals
      .mockResolvedValueOnce([{ key: 'female', count: 1 }]) // genders
      .mockResolvedValueOnce([{ key: '0-4', count: 1 }]) // age bands
      .mockResolvedValueOnce([{ label: 'Artéméther', count: 1 }]) // medications
      .mockResolvedValueOnce([{ count: 0 }]); // encrypted count

    const result = await service.search(scope, {
      complaints: ['fièvre'],
      diagnoses: ['paludisme'],
      management: ['antipaludéen'],
      matchMode: SearchMatchMode.ALL,
    });

    expect(encryption.decryptFromStorage).toHaveBeenCalled();
    // Le 3e appel (totals) porte l'ensemble filtré : seul l'id 1 correspond.
    const totalsCall = dataSource.query.mock.calls[2];
    expect(totalsCall[0]).toContain('c.id = ANY($2::int[])');
    expect(totalsCall[1]).toEqual([7, [1]]);
    expect(result.matchedConsultations).toBe(1);
    // Le libellé affiché conserve les accents du texte enregistré.
    expect(result.topDiagnoses[0]).toMatchObject({ label: 'Paludisme confirmé' });
  });

  it('mode ANY : une seule correspondance textuelle suffit', async () => {
    encryption.decryptFromStorage.mockImplementation((value: string) =>
      value === 'enc_motif' ? 'Fièvre' : value,
    );

    dataSource.query
      .mockResolvedValueOnce([{ count: 2 }])
      .mockResolvedValueOnce([
        { id: 1, motif: 'enc_motif', diagnostic: 'rien', management: 'rien' },
        { id: 2, motif: 'rien', diagnostic: 'rien', management: 'rien' },
      ])
      .mockResolvedValueOnce([{ consultations: 1, patients: 1 }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ count: 0 }]);

    await service.search(scope, {
      complaints: ['fièvre'],
      diagnoses: ['paludisme'],
      matchMode: SearchMatchMode.ANY,
    });

    const totalsCall = dataSource.query.mock.calls[2];
    expect(totalsCall[1]).toEqual([7, [1]]);
  });

  it('expose les patients sans jamais retourner de nom', async () => {
    dataSource.query
      .mockResolvedValueOnce([{ count: 2 }]) // baseCount
      .mockResolvedValueOnce([
        { id: 1, motif: 'fievre', diagnostic: 'b', management: 'c' },
        { id: 2, motif: 'fievre', diagnostic: 'b', management: 'c' },
      ]) // docs
      .mockResolvedValueOnce([{ count: 2 }]) // countPatientsByIds
      .mockResolvedValueOnce([
        { patient_id: 12, consultation_id: 55, occurred_at: '2026-03-01T10:00:00Z' },
        { patient_id: 90, consultation_id: 61, occurred_at: '2026-02-01T10:00:00Z' },
      ]);

    const result = await service.listPatients(scope, { text: 'fievre' });

    expect(result.total).toBe(2);
    expect(result.patients[0]).toEqual({
      patientId: 12,
      label: 'Patient N°12',
      consultationId: 55,
      occurredAt: '2026-03-01T10:00:00.000Z',
    });
    const serialized = JSON.stringify(result);
    expect(serialized).not.toMatch(/firstName|lastName/);
  });

  it('remonte une erreur SQL au lieu de retourner zéro', async () => {
    dataSource.query.mockRejectedValueOnce(
      new Error('relation "consultation" does not exist'),
    );

    await expect(service.search(scope, {})).rejects.toThrow('does not exist');
  });

  it('rejette un contexte tenant invalide', async () => {
    await expect(
      service.search({ tenantId: 0, allowedDepartmentIds: null }, {}),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('expose les facettes attendues par l’interface', async () => {
    dataSource.query.mockResolvedValueOnce([
      { id: 3, name: 'Pédiatrie', consultations: 40 },
    ]);

    const facets = await service.facets(scope);

    expect(facets.contexts).toEqual([
      { value: 'CONSULTATION', label: 'Consultations', enabled: true },
    ]);
    expect(facets.ageBands).toContain('0-4');
    expect(facets.agePresets.some((preset) => preset.key === 'CHILD')).toBe(true);
    expect(facets.departments[0]).toEqual({
      id: 3,
      name: 'Pédiatrie',
      consultations: 40,
    });
  });
});
