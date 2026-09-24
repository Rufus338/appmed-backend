/**
 * Normalisation des résultats d'examen pour les vues « source »
 * (consultation, hospitalisation, suivi d'hospitalisation).
 *
 * - Expose un alias `resultatsStructures.parametres` à partir du nouveau
 *   format `parametresResultats`, afin que les vues qui lisent l'ancien
 *   format affichent les résultats sans modification lourde.
 * - Calcule `resultatsDisponibles` pour signaler la présence de résultats.
 *
 * Fonction pure : ne persiste rien, retourne une copie superficielle.
 */
export function normalizeExamResultats<T extends Record<string, any>>(
  examen: T,
): T & { resultatsDisponibles: boolean } {
  if (!examen || typeof examen !== 'object') {
    return { ...(examen as any), resultatsDisponibles: false };
  }

  const rs: any = examen.resultatsStructures;
  let resultatsStructures = rs;

  if (
    rs &&
    !rs.parametres &&
    Array.isArray(rs.parametresResultats) &&
    rs.parametresResultats.length > 0
  ) {
    resultatsStructures = {
      ...rs,
      parametres: rs.parametresResultats.map((p: any) => ({
        nom: p.nom,
        valeur: p.valeur,
        unite: p.unite,
        valeurNormale: p.valeurNormale,
        statut:
          p.statutBiologique === 'ELEVE'
            ? 'ELEVE'
            : p.statutBiologique === 'FAIBLE'
              ? 'DIMINUE'
              : 'NORMAL',
      })),
    };
  }

  const fichiers = examen.fichiersResultats;
  const resultatsDisponibles = Boolean(
    examen.resultats ||
      rs ||
      (Array.isArray(fichiers) && fichiers.length > 0) ||
      examen.dateReceptionResultats,
  );

  return { ...examen, resultatsStructures, resultatsDisponibles };
}
