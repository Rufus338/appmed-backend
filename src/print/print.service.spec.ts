import { PrintService } from './print.service';

describe('PrintService — formatage à l’impression', () => {
  const service = new PrintService(
    {} as any,
    {} as any,
    {} as any,
    {} as any,
    {} as any,
    {} as any,
    {} as any,
    {} as any,
    {} as any,
  );

  it('formate les signes vitaux en chaînes (plus de « [object Object] »)', () => {
    const f = (service as any).formaterSignesVitaux({
      tensionArterielle: { systolique: 120, diastolique: 80 },
      frequenceCardiaque: { valeur: 72 },
      frequenceRespiratoire: { valeur: 16 },
      temperature: { valeur: 37.2 },
      saturationOxygene: { valeur: 98 },
      poids: 82,
      taille: 175,
    });

    expect(f.tensionArterielle).toBe('120/80');
    expect(f.frequenceCardiaque).toBe('72');
    expect(f.frequenceRespiratoire).toBe('16');
    expect(f.temperature).toBe('37.2');
    expect(f.saturationOxygene).toBe('98');
    expect(f.poids).toBe('82');
    expect(f.taille).toBe('175');
    expect(JSON.stringify(f)).not.toContain('[object Object]');
  });

  it('titre d’examen sans doublon quand nature === code, et code par ligne', () => {
    const examen: any = {
      id: 1,
      nature: 'ASAT',
      type: 'EXAMEN_LABO',
      code: 'ASAT',
      datePrescription: new Date(),
      user: null,
      resultatsStructures: {
        parametresResultats: [
          {
            nom: 'Transaminases ASAT',
            valeur: '34',
            valeurNormale: '< 40',
            unite: 'UI/L',
            statutBiologique: 'NORMAL',
          },
        ],
      },
    };

    const built = (service as any).buildExamenPrint(examen);
    // Nature === code → pas de « ASAT (ASAT) ».
    expect(built.examens[0].titre).toBe('ASAT');
    // 1re colonne = code.
    expect(built.examens[0].lignes[0].code).toBe('ASAT');
    expect(built.examens[0].lignes[0].parametre).toBe('Transaminases ASAT');
    expect(built.examens[0].lignes[0].observation).toBe('Normal');
  });

  it('ajoute le code entre parenthèses quand il diffère de la nature', () => {
    const examen: any = {
      id: 2,
      nature: 'Bilan sanguin',
      type: 'EXAMEN_LABO',
      code: 'BIO',
      datePrescription: new Date(),
      user: null,
      resultatsStructures: { parametresResultats: [] },
    };
    const built = (service as any).buildExamenPrint(examen);
    expect(built.examens[0].titre).toBe('Bilan sanguin (BIO)');
  });

  it('convertit un objet JSON (neuro/psy/scores) en paires lisibles', () => {
    const paires = (service as any).objetVersPaires({
      reflexePupillaire: 'normal',
      forceMusculaire: { membreSuperieur: 'V' },
      oriente: true,
    });

    expect(paires[0].label).toBe('Reflexe Pupillaire');
    expect(paires[0].valeur).toBe('normal');
    expect(JSON.stringify(paires)).not.toContain('[object Object]');
    expect(paires.find((p: any) => p.label === 'Oriente')?.valeur).toBe('Oui');
  });
});
