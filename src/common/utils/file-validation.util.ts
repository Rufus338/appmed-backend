import { BadRequestException } from '@nestjs/common';

/**
 * 🔐 Validation des magic bytes (signatures de fichier)
 *
 * Vérifie que le contenu réel du fichier correspond au type MIME déclaré.
 * Empêche les attaques de type "file upload bypass" où un attaquant
 * renomme un fichier malveillant avec une extension autorisée.
 *
 * Usage:
 *   validateFileMagicBytes(file.buffer, file.mimetype);
 */

// Magic bytes connus pour les types de fichiers autorisés
const MAGIC_BYTES: Record<string, Buffer[]> = {
  'image/jpeg': [
    Buffer.from([0xff, 0xd8, 0xff, 0xe0]), // JFIF
    Buffer.from([0xff, 0xd8, 0xff, 0xe1]), // EXIF
    Buffer.from([0xff, 0xd8, 0xff, 0xe2]),
    Buffer.from([0xff, 0xd8, 0xff, 0xe8]),
    Buffer.from([0xff, 0xd8, 0xff, 0xdb]),
    Buffer.from([0xff, 0xd8, 0xff, 0xee]),
  ],
  'image/jpg': [
    Buffer.from([0xff, 0xd8, 0xff, 0xe0]),
    Buffer.from([0xff, 0xd8, 0xff, 0xe1]),
    Buffer.from([0xff, 0xd8, 0xff, 0xe2]),
    Buffer.from([0xff, 0xd8, 0xff, 0xe8]),
    Buffer.from([0xff, 0xd8, 0xff, 0xdb]),
    Buffer.from([0xff, 0xd8, 0xff, 0xee]),
  ],
  'image/png': [
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), // PNG
  ],
  'image/webp': [
    // RIFF....WEBP
    Buffer.from([0x52, 0x49, 0x46, 0x46]),
  ],
  'image/gif': [
    Buffer.from([0x47, 0x49, 0x46, 0x38, 0x37, 0x61]), // GIF87a
    Buffer.from([0x47, 0x49, 0x46, 0x38, 0x39, 0x61]), // GIF89a
  ],
  'application/pdf': [
    Buffer.from([0x25, 0x50, 0x44, 0x46]), // %PDF
  ],
};

/**
 * Vérifie les magic bytes d'un fichier uploadé.
 * 
 * @param buffer - Buffer du fichier uploadé
 * @param declaredMimeType - MIME type déclaré par le client
 * @throws BadRequestException si les magic bytes ne correspondent pas
 */
export function validateFileMagicBytes(
  buffer: Buffer,
  declaredMimeType: string,
): void {
  if (!buffer || buffer.length < 4) {
    throw new BadRequestException('Fichier vide ou trop petit');
  }

  const expectedSignatures = MAGIC_BYTES[declaredMimeType.toLowerCase()];
  if (!expectedSignatures) {
    // Type MIME non dans notre liste, on laisse passer (la validation extension/mime suffit)
    return;
  }

  const matches = expectedSignatures.some((signature) => {
    if (buffer.length < signature.length) return false;
    const fileHeader = buffer.subarray(0, signature.length);
    return signature.equals(fileHeader);
  });

  // Cas spécial WebP: vérifier aussi "WEBP" à l'offset 8
  if (declaredMimeType === 'image/webp' && matches) {
    if (buffer.length >= 12) {
      const webpSignature = Buffer.from([0x57, 0x45, 0x42, 0x50]); // WEBP
      const webpHeader = buffer.subarray(8, 12);
      if (!webpSignature.equals(webpHeader)) {
        throw new BadRequestException(
          'Le contenu du fichier ne correspond pas au format WebP déclaré',
        );
      }
    }
  }

  if (!matches) {
    throw new BadRequestException(
      `Le contenu du fichier ne correspond pas au type ${declaredMimeType} déclaré. ` +
      `Assurez-vous que le fichier est bien un ${declaredMimeType.split('/')[1]?.toUpperCase() || 'fichier valide'}.`,
    );
  }
}

/**
 * Vérifie qu'un fichier uploadé est une image valide.
 * Combine la validation MIME type + extension + magic bytes.
 */
export function validateImageFile(file: Express.Multer.File): void {
  const allowedMimeTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
  const allowedExtensions = ['.jpg', '.jpeg', '.png', '.webp'];

  // 1. Vérifier le type MIME
  if (!allowedMimeTypes.includes(file.mimetype)) {
    throw new BadRequestException(
      'Seuls les fichiers JPEG, PNG et WebP sont autorisés',
    );
  }

  // 2. Vérifier l'extension
  const ext = file.originalname.split('.').pop()?.toLowerCase();
  if (!ext || !allowedExtensions.includes(`.${ext}`)) {
    throw new BadRequestException('Extension de fichier non autorisée');
  }

  // 3. Vérifier les magic bytes
  if (file.buffer) {
    validateFileMagicBytes(file.buffer, file.mimetype);
  }
}
