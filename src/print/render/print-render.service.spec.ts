import { PrintRenderService } from './print-render.service';

describe('PrintRenderService (rendu HTML backend)', () => {
  const structure = {
    nom: 'Hôpital Test',
    adresse: 'Av. de la Santé, Kinshasa',
    telephone: '+243 800 000 000',
    email: 'contact@hopital.test',
    rccm: 'RCCM-123',
    idnat: 'IDNAT-456',
    logoUrl: 'https://cdn.example/logo.png',
    theme: { navy: '#1A3A5C', blue: '#2563A8', gold: '#C9A84C' },
  };

  const examensData = {
    structure,
    documentType: 'labo',
    documentNumero: 'EX-99',
    documentDate: '13/09/2026',
    patient: {
      firstName: 'Jean',
      lastName: 'Kabila',
      gender: 'male',
      age: 42,
      id: 7,
      phone: '+243 810 000 000',
    },
    prescripteurNom: 'Dr Prescripteur',
    saisiPar: 'Technicien Saisie',
    validePar: 'Biologiste Validateur',
    source: {
      type: 'consultation',
      libelle: 'Consultation',
      reference: 'CONS-42',
    },
    biologiste: 'Biologiste Validateur',
    preleveLe: '13/09/2026',
    recuLe: '13/09/2026',
    valideLe: '13/09/2026',
    examens: [
      {
        id: 99,
        nature: 'Bilan sanguin',
        code: 'BIO',
        lignes: [
          {
            prelevement: 'Sérum',
            parametre: 'Créatinine',
            valeur: '7',
            valeurReference: '2- 5',
            unite: 'mg/L',
            observation: 'Haut',
          },
          {
            prelevement: 'Urine',
            parametre: 'Acide urique',
            valeur: '380',
            valeurReference: '400- 800',
            unite: 'mg/24h',
            observation: 'Bas',
          },
        ],
        compteRendu: 'Compte rendu de test',
        conclusion: '',
        resultats: '',
        interpretation: 'Interprétation médicale de test.',
      },
    ],
    appVersion: '2.4.1',
  };

  const printServiceMock: any = {
    getExamensData: jest.fn().mockResolvedValue(examensData),
    resolveUserId: jest.fn().mockResolvedValue(1),
    getFactureData: jest.fn(),
    getConsultationData: jest.fn(),
    getOrdonnanceData: jest.fn(),
    getRapportFinancierData: jest.fn(),
    getPaiementGroupeData: jest.fn(),
  };

  let service: PrintRenderService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new PrintRenderService(printServiceMock);
  });

  it('rend le résultat d’examen au format hospitalier (colonnes + métadonnées)', async () => {
    const html = await service.render('labo', '99', 1, {});

    // En-tête établissement + logo
    expect(html).toContain('Hôpital Test');
    expect(html).toContain('https://cdn.example/logo.png');
    expect(html).toContain('Av. de la Santé, Kinshasa');

    // Métadonnées demandées : date, prescripteur, saisie, source
    expect(html).toContain('Dr Prescripteur');
    expect(html).toContain('Technicien Saisie');
    expect(html).toContain('CONS-42');
    expect(html).toContain('13/09/2026');

    // Format du tableau de référence
    expect(html).toContain('Prélèvement');
    expect(html).toContain('Val. Trouvée');
    expect(html).toContain('Val. de référence');
    expect(html).toContain('Observation');
    expect(html).toContain('Sérum');
    expect(html).toContain('Créatinine');
    expect(html).toContain('Haut');

    // Interprétation + signature + pied de page
    expect(html).toMatch(/Interprétation/);
    expect(html).toContain('Interprétation médicale de test.');
    expect(html).toContain('Biologiste Validateur');
    expect(html).toContain('Document confidentiel');
    expect(html).toContain('MediQora v2.4.1');
  });

  it('échoue proprement si le type n’est pas supporté', async () => {
    await expect(service.render('inconnu', '1', 1, {})).rejects.toThrow(
      /non supporté/i,
    );
  });
});
