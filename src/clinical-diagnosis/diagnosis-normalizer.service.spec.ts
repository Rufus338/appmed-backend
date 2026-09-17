import { DiagnosisNormalizerService } from './diagnosis-normalizer.service';
import { DiagnosisMappingStatus } from './enums/clinical-diagnosis.enums';
import { DiagnosisDictionary } from '../diagnosis/diagnosis-dictionary.entity';

function createQueryBuilderMock() {
  const qb: any = {
    addSelect: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    addOrderBy: jest.fn().mockReturnThis(),
    take: jest.fn().mockReturnThis(),
    limit: jest.fn().mockReturnThis(),
    getMany: jest.fn().mockResolvedValue([]),
    getRawMany: jest.fn().mockResolvedValue([]),
  };
  return qb;
}

describe('DiagnosisNormalizerService', () => {
  let service: DiagnosisNormalizerService;
  let repo: any;
  let qb: any;

  const entry = (over: Partial<DiagnosisDictionary> = {}) =>
    ({
      id: 10,
      label: 'Paludisme',
      labelNormalise: 'paludisme',
      cim10Code: 'B54',
      userId: null,
      isActive: true,
      usageCount: 0,
      ...over,
    }) as DiagnosisDictionary;

  beforeEach(() => {
    qb = createQueryBuilderMock();
    repo = {
      createQueryBuilder: jest.fn(() => qb),
    };
    service = new DiagnosisNormalizerService(repo);
  });

  it('correspondance exacte unique → AUTO_EXACT (confiance 100)', async () => {
    qb.getMany.mockResolvedValueOnce([entry()]);

    const result = await service.resolve(1, 'Paludisme');

    expect(result.mappingStatus).toBe(DiagnosisMappingStatus.AUTO_EXACT);
    expect(result.confidence).toBe(100);
    expect(result.dictionaryId).toBe(10);
    expect(result.cim10Code).toBe('B54');
    // Le terme est normalisé (accents/casse) avant requête.
    expect(qb.andWhere).toHaveBeenCalledWith(
      'd.labelNormalise = :searchKey',
      { searchKey: 'paludisme' },
    );
  });

  it('normalise les accents et la casse', async () => {
    qb.getMany.mockResolvedValueOnce([]);
    qb.getRawMany.mockResolvedValueOnce([]);

    const result = await service.resolve(1, 'PALÛDISME');

    expect(qb.andWhere).toHaveBeenCalledWith(
      'd.labelNormalise = :searchKey',
      { searchKey: 'paludisme' },
    );
    expect(result.mappingStatus).toBe(DiagnosisMappingStatus.UNMAPPED);
  });

  it('plusieurs correspondances exactes → AUTO_FUZZY (revue humaine)', async () => {
    qb.getMany.mockResolvedValueOnce([
      entry({ id: 1, usageCount: 2 }),
      entry({ id: 2, usageCount: 9 }),
    ]);

    const result = await service.resolve(1, 'Paludisme');

    expect(result.mappingStatus).toBe(DiagnosisMappingStatus.AUTO_FUZZY);
    expect(result.dictionaryId).toBe(2);
    expect(result.suggestions).toHaveLength(2);
  });

  it('similarité trigram ≥ 0,55 → AUTO_FUZZY avec score', async () => {
    qb.getMany.mockResolvedValueOnce([]);
    qb.getRawMany.mockResolvedValueOnce([
      { ...entry({ id: 5, label: 'Paludisme grave' }), score: '0.82' },
    ]);

    const result = await service.resolve(1, 'Paludisme grav');

    expect(result.mappingStatus).toBe(DiagnosisMappingStatus.AUTO_FUZZY);
    expect(result.confidence).toBe(82);
    expect(result.dictionaryId).toBe(5);
  });

  it('aucun candidat → UNMAPPED avec clé de regroupement', async () => {
    qb.getMany.mockResolvedValueOnce([]);
    qb.getRawMany.mockResolvedValueOnce([]);

    const result = await service.resolve(1, 'Fièvre de cause indéterminée');

    expect(result.mappingStatus).toBe(DiagnosisMappingStatus.UNMAPPED);
    expect(result.dictionaryId).toBeNull();
    expect(result.normalizedKey).toBe('fievre_de_cause_indeterminee');
  });

  it('texte vide ou non informatif → UNMAPPED sans requête', async () => {
    const result = await service.resolve(1, 'N/A');

    expect(result.mappingStatus).toBe(DiagnosisMappingStatus.UNMAPPED);
    expect(result.normalizedKey).toBe('unknown');
    expect(repo.createQueryBuilder).not.toHaveBeenCalled();
  });

  it('texte narratif long → UNMAPPED sans invention de code', async () => {
    const narrative = 'a'.repeat(300);

    const result = await service.resolve(1, narrative);

    expect(result.mappingStatus).toBe(DiagnosisMappingStatus.UNMAPPED);
    expect(result.dictionaryId).toBeNull();
    expect(repo.createQueryBuilder).not.toHaveBeenCalled();
  });

  it('repli LIKE si pg_trgm est indisponible (similarity en erreur)', async () => {
    qb.getMany
      .mockResolvedValueOnce([]) // exact → aucun
      .mockResolvedValueOnce([entry({ id: 8, label: 'Paludisme' })]); // fallback
    qb.getRawMany.mockRejectedValueOnce(new Error('function similarity does not exist'));

    const result = await service.resolve(1, 'Paludisme');

    expect(result.mappingStatus).toBe(DiagnosisMappingStatus.AUTO_FUZZY);
    expect(result.confidence).toBe(60);
    expect(result.dictionaryId).toBe(8);
  });
});
