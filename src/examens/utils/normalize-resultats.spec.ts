import { normalizeExamResultats } from './normalize-resultats';

describe('normalizeExamResultats', () => {
  it("ajoute le flag resultatsDisponibles et l'alias parametres depuis parametresResultats", () => {
    const examen = {
      id: 1,
      resultatsStructures: {
        parametresResultats: [
          {
            nom: 'Hb',
            valeur: '12',
            unite: 'g/dL',
            valeurNormale: '13-17',
            statutBiologique: 'FAIBLE',
          },
        ],
      },
    };

    const result: any = normalizeExamResultats(examen);

    expect(result.resultatsDisponibles).toBe(true);
    expect(result.resultatsStructures.parametres[0]).toMatchObject({
      nom: 'Hb',
      valeur: '12',
      statut: 'DIMINUE',
    });
  });

  it('ne signale aucun résultat quand il n’y en a pas', () => {
    const result: any = normalizeExamResultats({ id: 2 });

    expect(result.resultatsDisponibles).toBe(false);
    expect(result.resultatsStructures).toBeUndefined();
  });

  it('détecte les résultats textuels et les fichiers joints', () => {
    expect(
      normalizeExamResultats({ id: 3, resultats: 'ok' } as any)
        .resultatsDisponibles,
    ).toBe(true);
    expect(
      normalizeExamResultats({ id: 4, fichiersResultats: [{ nom: 'x' }] } as any)
        .resultatsDisponibles,
    ).toBe(true);
  });
});
