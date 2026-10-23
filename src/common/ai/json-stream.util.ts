/**
 * Extrait progressivement la valeur d'un champ chaîne d'un JSON en cours de
 * génération (ex. `{"synthese": "Patient stable..."}`).
 *
 * Le JSON n'étant pas encore valide pendant le streaming, on scanne le texte
 * brut et on décode les échappements usuels. Retourne la valeur décodée
 * disponible (éventuellement partielle).
 */
export function extractPartialJsonStringField(
  raw: string,
  field: string,
): string {
  const key = `"${field}"`;
  const keyIndex = raw.indexOf(key);
  if (keyIndex < 0) return '';

  let index = keyIndex + key.length;
  while (index < raw.length && /\s/.test(raw.charAt(index))) index += 1;
  if (raw.charAt(index) !== ':') return '';
  index += 1;
  while (index < raw.length && /\s/.test(raw.charAt(index))) index += 1;
  if (raw.charAt(index) !== '"') return '';
  index += 1;

  let output = '';
  while (index < raw.length) {
    const char = raw.charAt(index);
    if (char === '"') break;
    if (char !== '\\') {
      output += char;
      index += 1;
      continue;
    }

    const next = raw.charAt(index + 1);
    if (!next) break;
    switch (next) {
      case 'n':
        output += '\n';
        break;
      case 'r':
        output += '\r';
        break;
      case 't':
        output += '\t';
        break;
      case 'b':
        output += '\b';
        break;
      case 'f':
        output += '\f';
        break;
      case '"':
        output += '"';
        break;
      case '\\':
        output += '\\';
        break;
      case '/':
        output += '/';
        break;
      case 'u': {
        const hex = raw.slice(index + 2, index + 6);
        if (hex.length < 4 || /[^0-9a-fA-F]/.test(hex)) {
          return output;
        }
        output += String.fromCharCode(parseInt(hex, 16));
        index += 4;
        break;
      }
      default:
        output += next;
    }
    index += 2;
  }

  return output;
}
