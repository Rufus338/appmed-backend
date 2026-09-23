// src/common/utils/export-helper.ts
import * as fastCsv from 'fast-csv';
import { Logger } from '@nestjs/common';
import { Writable } from 'stream';
import PDFDocument from 'pdfkit';

export class ExportHelper {
  /**
   * Génère un CSV à partir d'une liste d'objets et d'un schéma de champs.
   * @param items Liste d'objets à exporter
   * @param headers Tableau d'objets { key, label } définissant les colonnes
   * @returns Buffer du CSV
   */
  static toCsv<T>(
    items: T[],
    headers: { key: keyof T; label: string }[],
  ): Buffer {
    try {
      // Vérifier que les paramètres sont valides
      if (
        !items ||
        !Array.isArray(items) ||
        !headers ||
        !Array.isArray(headers)
      ) {
        throw new Error('Paramètres invalides pour toCsv');
      }

      // Créer l'en-tête CSV
      const headerLine = headers.map((h) => h.label).join(',');

      // Créer les lignes de données
      const dataLines = items.map((item) => {
        return headers
          .map((header) => {
            const value = item[header.key];

            // Gérer les valeurs nulles/undefined
            if (value === null || value === undefined) {
              return '';
            }

            // Convertir en string si nécessaire
            const stringValue = String(value);

            // Échapper les valeurs qui contiennent des virgules, guillemets ou retours à la ligne
            if (
              stringValue.includes(',') ||
              stringValue.includes('"') ||
              stringValue.includes('\n')
            ) {
              return `"${stringValue.replace(/"/g, '""')}"`;
            }

            return stringValue;
          })
          .join(',');
      });

      // Combiner l'en-tête et les données
      const csvContent = [headerLine, ...dataLines].join('\n');

      return Buffer.from(csvContent, 'utf-8');
    } catch (error) {
      Logger.error('Erreur dans ExportHelper.toCsv:', error);

      // Retourner un CSV minimal en cas d'erreur
      try {
        const headerLine =
          headers && headers.length > 0
            ? headers.map((h) => h.label || 'Colonne').join(',')
            : 'Données';
        return Buffer.from(headerLine + '\n', 'utf-8');
      } catch (fallbackError) {
        Logger.error('Erreur de fallback dans toCsv:', fallbackError);
        return Buffer.from(
          'Erreur,Export\nErreur,Données non disponibles\n',
          'utf-8',
        );
      }
    }
  }
  /**
   * Génère un PDF simple avec titre et sections de texte.
   * @param title Titre du document
   * @param sections Liste de { header, lines }
   * @returns Buffer du PDF
   */
  static async toPdf(
    title: string,
    sections: { header: string; lines: string[] }[],
  ): Promise<Buffer> {
    const doc = new PDFDocument({ margin: 40 });
    const buffers: Buffer[] = [];
    doc.on('data', (chunk) => {
      try {
        buffers.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      } catch {
        // ignore non-buffer chunk
      }
    });

    doc.fontSize(18).text(title, { align: 'center' }).moveDown();

    sections.forEach((section) => {
      doc.fontSize(14).text(section.header, { underline: true }).moveDown(0.5);
      section.lines.forEach((line) => doc.fontSize(12).text(line));
      doc.moveDown();
    });

    doc.end();
    return new Promise<Buffer>((resolve) =>
      doc.on('end', () => resolve(Buffer.concat(buffers))),
    );
  }
}
