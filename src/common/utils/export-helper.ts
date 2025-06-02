// src/common/utils/export-helper.ts
import * as fastCsv from 'fast-csv';
import { Writable } from 'stream';
import PDFDocument from 'pdfkit';

export class ExportHelper {
  /**
   * Génère un CSV à partir d'une liste d'objets et d'un schéma de champs.
   * @param items Liste d'objets à exporter
   * @param headers Tableau d'objets { key, label } définissant les colonnes
   * @returns Buffer du CSV
   */
  static async toCsv<T>(
    items: T[],
    headers: { key: keyof T; label: string }[],
  ): Promise<Buffer> {
    const buffers: Buffer[] = [];
    const ws = new Writable({
      write(chunk, _enc, next) {
        buffers.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
        next();
      },
    });

    const csvStream = fastCsv.format({ headers: headers.map((h) => h.label) });
    csvStream.pipe(ws);
    items.forEach((item) => {
      const row: any = {};
      headers.forEach((h) => {
        const value = item[h.key];
        const cell =
          Array.isArray(value) ? value.join(' / ') : value ?? '';
        row[h.label] = cell;
      });
      csvStream.write(row);
    });
    csvStream.end();
    return new Promise<Buffer>((resolve) =>
      ws.on('finish', () => resolve(Buffer.concat(buffers))),
    );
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
    doc.on('data', buffers.push.bind(buffers));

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
