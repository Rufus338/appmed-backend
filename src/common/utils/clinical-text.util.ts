/**
 * 🧬 Normalisation clinique partagée (plaintes, symptômes, protocoles).
 *
 * Objectif : permettre une recherche rapide et insensible aux accents en
 * s'appuyant sur une colonne texte normalisée + index trigram (pg_trgm).
 *
 * ⚠️ Ne remplace JAMAIS le texte clinique libre : ces helpers servent
 * uniquement à indexer/rechercher un libellé de catalogue.
 */

/** Minuscule, sans accents, espaces compactés. Utilisé pour l'index de recherche. */
export function normaliserTexteRecherche(value?: string | null): string {
  if (!value) {
    return '';
  }

  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Clé clinique stable (identifiants techniques).
 *
 * Miroir exact de `ClinicalTerminologyService.normalizeKey` (clinical-context) :
 * minuscule sans accents, tout caractère non alphanumérique devient `_`,
 * bornée à 255 caractères. Utilisée pour regrouper des diagnostics non mappés.
 *
 * ⚠️ Ne pas confondre avec `normaliserTexteRecherche` (séparateurs → espaces,
 * pas de borne) : les deux clés ne sont pas interchangeables.
 */
export function normaliserCleClinique(value?: string | null): string {
  if (!value) {
    return '';
  }

  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 255);
}

/** Construit l'index de recherche d'une entrée catalogue à partir de ses libellés. */
export function construireIndexRecherche(
  ...valeurs: Array<string | string[] | null | undefined>
): string {
  const parts: string[] = [];
  for (const valeur of valeurs) {
    if (!valeur) {
      continue;
    }
    if (Array.isArray(valeur)) {
      parts.push(...valeur.filter(Boolean));
    } else {
      parts.push(valeur);
    }
  }
  return normaliserTexteRecherche(parts.join(' '));
}

/**
 * Découpe un texte clinique multi-plaintes en éléments individuels.
 * Aligné sur ClinicalTerminologyService.splitClinicalText pour rester compatible.
 */
export function decouperPlaintes(value?: string | null): string[] {
  if (!value) {
    return [];
  }

  return value
    .split(/\r?\n|;|•|\|/)
    .map((item) => item.trim())
    .filter((item) => item.length > 0)
    .map((item) => item.replace(/^[\-–—*]+\s*/, '').trim())
    .filter((item) => item.length > 0);
}

/**
 * Découpe un texte clinique multi-termes en éléments individuels.
 * Miroir de `ClinicalTerminologyService.splitClinicalText` : inclut la virgule
 * (contrairement à `decouperPlaintes`, conservé tel quel pour ne pas changer
 * le comportement des plaintes existantes).
 */
export function decouperTermesCliniques(value?: string | null): string[] {
  if (!value) {
    return [];
  }

  return value
    .split(/\r?\n|;|,|•|\|/)
    .map((item) => item.trim())
    .filter((item) => item.length > 0)
    .map((item) => item.replace(/^[\-–—*]+\s*/, '').trim())
    .filter((item) => item.length > 0);
}

/**
 * Ajoute une plainte à un champ texte libre multi-plaintes sans écraser la saisie.
 * Idempotent sur le libellé normalisé.
 */
export function ajouterPlainte(texteExistant: string | null | undefined, plainte: string): string {
  const propre = (plainte ?? '').trim();
  if (!propre) {
    return texteExistant ?? '';
  }

  const existantes = decouperPlaintes(texteExistant);
  const cle = normaliserTexteRecherche(propre);
  if (existantes.some((item) => normaliserTexteRecherche(item) === cle)) {
    return texteExistant ?? '';
  }

  return [...existantes, propre].join('\n');
}
