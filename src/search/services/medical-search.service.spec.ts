import { BadRequestException } from '@nestjs/common';
import { MedicalSearchService, SearchScope } from './medical-search.service';
import { SearchContext, SearchMatchMode } from '../dto/medical-search.dto';

/**
 * Le moteur est 100 % SQL : les tests vérifient le SQL produit (périmètre,
 * normalisation, contextes) et le contrat de réponse, sans déchiffrement.
 */
describe('MedicalSearchService — recherche multicritère SQL', () => {
  let service: MedicalSearchService;
  let dataSource: any;

  const scope: SearchScope = { tenantId: 7, allowedDepartmentIds: null };

  beforeEach(() => {
    dataSource = {
      query: jest.fn(async (sql: string) => {
        if (sql.includes('COUNT(*)::int AS consultations')) {
          return [{ consultations: 3, patients: 2 }];
        }
        if (sql.includes('p.gender AS key')) {
          return [
            { key: 'female', count: 2 },
            { key: 'male', count: 1 },
          ];
        }
        if (sql.includes('AS key, COUNT(*)::int AS count')) {
          return [{ key: '0-4', count: 2 }];
        }
        if (sql.includes('v_prescription_line')) {
          return [{ label: 'Artéméther', count: 2 }];
        }
        if (sql.includes('regexp_split_to_table')) {
          return [{ label: 'Paludisme', count: 6 }];
        }
        if (sql.includes('DISTINCT ON')) {
          return [
            { patient_id: 12, encounter_id: 55, occurred_at: '2026-03-01T10:00:00Z' },
          ];
        }
        return [];
      }),
    };
    service = new MedicalSearchService(dataSource);
  });

  const allSql = () =>
    dataSource.query.mock.calls.map((call: unknown[]) => String(call[0])).join('\n');
  const allParams = () =>
    dataSource.query.mock.calls.flatMap((call: unknown[]) => call[1] ?? []);

  it('borne la recherche sur le tenant résolu côté serveur', async () => {
    const clientDto: any = { tenantId: 999, userId: 999 };

    await service.search(scope, clientDto);

    expect(allSql()).toContain('b."userId" = $1');
    expect(allParams()[0]).toBe(7);
    expect(allParams()).not.toContain(999);
    expect(allSql()).not.toContain('999');
  });

  it('applique 1 = 0 quand aucun département n’est autorisé', async () => {
    await service.search({ tenantId: 7, allowedDepartmentIds: [] }, {});

    expect(allSql()).toContain('1 = 0');
  });

  it('intersecte les services demandés avec le périmètre autorisé', async () => {
    await service.search(
      { tenantId: 7, allowedDepartmentIds: [3, 4] },
      { departmentIds: [4, 99] },
    );

    const departmentParam = allParams().find(
      (value: any) => Array.isArray(value) && value.includes(4),
    );
    expect(departmentParam).toEqual([4]);
    expect(allParams()).not.toContain(99);
  });

  it('rend la recherche insensible aux accents et à la casse', async () => {
    await service.search(scope, { text: 'Fièvre' });

    expect(allSql()).toContain('search_normalize(');
    expect(allSql()).toContain('LIKE ANY(');
    // Le motif est normalisé côté application : « Fièvre » → « %fievre% ».
    const patterns = allParams().find(
      (value: any) => Array.isArray(value) && value.some((v) => String(v).includes('fievre')),
    );
    expect(patterns).toBeDefined();
    expect(patterns.some((value: string) => value === '%fievre%')).toBe(true);
  });

  it('interroge le bon contexte : hospitalisation', async () => {
    await service.search(scope, { context: SearchContext.HOSPITALIZATION });

    const sql = allSql();
    expect(sql).toContain('"hospitalization" b');
    expect(sql).toContain('b."admissionDate"');
    expect(sql).not.toContain('"consultation" b');
  });

  it('interroge le bon contexte : suivi d’hospitalisation', async () => {
    await service.search(scope, {
      context: SearchContext.HOSPITALIZATION_FOLLOWUP,
      text: 'fievre',
    });

    const sql = allSql();
    expect(sql).toContain('"hospitalization_followup" b');
    // Les trois sections SOAP réellement exploitées sont présentes.
    expect(sql).toContain(`'subjectif'`);
    expect(sql).toContain(`'appreciation'`);
    expect(sql).toContain(`'programme'`);
  });

  it('élargit l’hospitalisation à ses suivis (SOAP, examens, ordonnances)', async () => {
    await service.search(scope, {
      context: SearchContext.HOSPITALIZATION,
      medications: ['artemether'],
      examNatures: ['goutte epaisse'],
    });

    const sql = allSql();
    expect(sql).toContain('"hospitalization_followup" f');
    // Examens du séjour ET de ses suivis.
    expect(sql).toContain('e."hospitalizationFollowUpId"');
    // Ordonnances du séjour ET de ses suivis.
    expect(sql).toContain('o."hospitalizationFollowUpId"');
  });

  it('interroge le bon contexte : examens', async () => {
    await service.search(scope, { context: SearchContext.EXAM });

    const sql = allSql();
    expect(sql).toContain('"examens" b');
    expect(sql).toContain('b."diagnosticsConfirmes"');
  });

  it('interroge le bon contexte : ordonnances', async () => {
    await service.search(scope, {
      context: SearchContext.PRESCRIPTION,
      medications: ['amoxicilline'],
    });

    const sql = allSql();
    expect(sql).toContain('"ordonnance" b');
    expect(sql).toContain('b."medicaments"');
    // Le top médicaments s'appuie sur les lignes d'ordonnance.
    expect(sql).toContain(`"line_kind" = 'PRESCRIPTION'`);
  });

  it('croise les médicaments via les ordonnances liées (contexte consultation)', async () => {
    await service.search(scope, { medications: ['amoxicilline'] });

    const sql = allSql();
    expect(sql).toContain('"ordonnance" o');
    expect(sql).toContain('o."consultationId" = b.id');
    expect(sql).toContain('"ligne_ordonnance" lo');
  });

  it('croise les examens demandés (contexte consultation)', async () => {
    await service.search(scope, { examNatures: ['goutte epaisse'] });

    const sql = allSql();
    expect(sql).toContain('FROM "examens" e');
    expect(sql).toContain('e."consultationId" = b.id');
  });

  it('combine les critères en ET par défaut, en OU si matchMode=ANY', async () => {
    await service.search(scope, {
      complaints: ['fievre'],
      diagnoses: ['paludisme'],
      matchMode: SearchMatchMode.ALL,
    });
    const andSql = allSql();

    dataSource.query.mockClear();

    await service.search(scope, {
      complaints: ['fievre'],
      diagnoses: ['paludisme'],
      matchMode: SearchMatchMode.ANY,
    });
    const orSql = allSql();

    expect(andSql).toContain(') AND (');
    expect(orSql).toContain(') OR (');
  });

  it('expose les tops textuels calculés en SQL (découpage par regex)', async () => {
    const summary = await service.search(scope, { topLimit: 5 });

    expect(allSql()).toContain('regexp_split_to_table');
    expect(summary.topDiagnoses[0]).toMatchObject({ label: 'Paludisme', count: 6 });
  });

  it('applique le k-anonymat sur les répartitions', async () => {
    const summary = await service.search(scope, { minCellSize: 5 });

    expect(summary.demographics.genders[0]).toMatchObject({
      key: 'female',
      count: null,
      suppressed: true,
    });
    expect(summary.totals).toEqual({ consultations: 3, patients: 2 });
  });

  it('expose les patients sans jamais retourner de nom', async () => {
    const result = await service.listPatients(scope, {});

    expect(result.total).toBe(2);
    expect(result.patients[0]).toMatchObject({
      patientId: 12,
      label: 'Patient N°12',
      consultationId: 55,
    });
    const serialized = JSON.stringify(result);
    expect(serialized).not.toMatch(/firstName|lastName/);
    expect(allSql()).toContain('DISTINCT ON');
  });

  it('remonte une erreur SQL au lieu de retourner zéro', async () => {
    dataSource.query.mockRejectedValueOnce(new Error('relation does not exist'));

    await expect(service.search(scope, {})).rejects.toThrow('does not exist');
  });

  it('rejette un contexte tenant invalide', async () => {
    await expect(
      service.search({ tenantId: 0, allowedDepartmentIds: null }, {}),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('expose les cinq contextes dans les facettes', async () => {
    dataSource.query.mockResolvedValueOnce([
      { id: 3, name: 'Pédiatrie', consultations: 40 },
    ]);

    const facets = await service.facets(scope);

    expect(facets.contexts.map((entry) => entry.value)).toEqual([
      'CONSULTATION',
      'HOSPITALIZATION',
      'HOSPITALIZATION_FOLLOWUP',
      'EXAM',
      'PRESCRIPTION',
    ]);
    expect(facets.contexts.every((entry) => entry.enabled)).toBe(true);
    expect(facets.departments[0]).toEqual({
      id: 3,
      name: 'Pédiatrie',
      consultations: 40,
    });
  });

  it('documente les limites de chaque contexte', async () => {
    const followup = await service.search(scope, {
      context: SearchContext.HOSPITALIZATION_FOLLOWUP,
    });
    const exam = await service.search(scope, { context: SearchContext.EXAM });

    expect(followup.notes.some((note) => note.includes('SOAP'))).toBe(true);
    expect(exam.notes.some((note) => note.includes('ordonnance'))).toBe(true);
  });
});
