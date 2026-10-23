import { extractPartialJsonStringField } from '../json-stream.util';

describe('extractPartialJsonStringField', () => {
  it('extrait une valeur complète', () => {
    const raw = '{"synthese":"Patient stable, apyrexie.","evaluation":{}}';
    expect(extractPartialJsonStringField(raw, 'synthese')).toBe(
      'Patient stable, apyrexie.',
    );
  });

  it('retourne la valeur partielle pendant la génération', () => {
    const raw = '{"synthese":"Patient stable, apyr';
    expect(extractPartialJsonStringField(raw, 'synthese')).toBe(
      'Patient stable, apyr',
    );
  });

  it('décode les échappements JSON', () => {
    const raw =
      '{"synthese":"Ligne 1\\nLigne 2 \\"citée\\" \\u00e9volue"}';
    expect(extractPartialJsonStringField(raw, 'synthese')).toBe(
      'Ligne 1\nLigne 2 "citée" évolue',
    );
  });

  it('tolère les espaces autour des deux-points', () => {
    const raw = '{ "synthese" :  "OK" }';
    expect(extractPartialJsonStringField(raw, 'synthese')).toBe('OK');
  });

  it('retourne une chaîne vide si le champ est absent', () => {
    expect(
      extractPartialJsonStringField('{"autre":"valeur"}', 'synthese'),
    ).toBe('');
  });

  it('ignore ce qui suit la fermeture de la chaîne', () => {
    const raw = '{"synthese":"Fin","recommandations":["a"]}';
    expect(extractPartialJsonStringField(raw, 'synthese')).toBe('Fin');
  });
});
