import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import * as Handlebars from 'handlebars';
import { PrintService } from '../print.service';

/**
 * Rendu HTML côté backend des documents imprimables (Option A).
 *
 * Objectif : que Puppeteer n'ait plus besoin du frontend web pour générer un
 * PDF. Le backend compose lui-même le HTML (Handlebars) à partir des données
 * de `PrintService`, puis `PrintPdfService` le convertit en PDF depuis une URL
 * interne (`http://127.0.0.1:PORT/api/print/render/...`).
 */
@Injectable()
export class PrintRenderService {
  private readonly logger = new Logger(PrintRenderService.name);
  private readonly hbs: typeof Handlebars;
  private readonly templateCache = new Map<
    string,
    HandlebarsTemplateDelegate
  >();

  constructor(private readonly printService: PrintService) {
    this.hbs = Handlebars.create();
    this.registerPartials();
    this.hbs.registerHelper('eq', (a: unknown, b: unknown) => a === b);
  }

  /**
   * Résout le dossier des templates à tous les emplacements possibles.
   * ⚠️ `nest build` avec `rootDir: "./"` compile dans `dist/src/...` mais copie
   * les assets dans `dist/<chemin relatif à sourceRoot>` → les .hbs peuvent
   * se retrouver à deux endroits différents selon la config de build.
   * On reprend la même stratégie que le service email (« chasseur infaillible »).
   */
  private templatesDir(): string {
    const candidates = [
      path.join(process.cwd(), 'dist', 'print', 'render', 'templates'),
      path.join(process.cwd(), 'dist', 'src', 'print', 'render', 'templates'),
      path.join(__dirname, 'templates'),
      path.join(process.cwd(), 'src', 'print', 'render', 'templates'),
    ];
    for (const candidate of candidates) {
      try {
        if (fs.existsSync(candidate)) return candidate;
      } catch {
        // ignore
      }
    }
    this.logger.error(
      `❌ Dossier templates d'impression introuvable. Chemins testés : ${candidates.join(', ')}`,
    );
    return candidates[2]!;
  }

  private registerPartials(): void {
    for (const name of ['styles', 'header', 'footer']) {
      const file = path.join(this.templatesDir(), `${name}.hbs`);
      if (fs.existsSync(file)) {
        this.hbs.registerPartial(name, fs.readFileSync(file, 'utf8'));
      } else {
        this.logger.error(`Partiel d'impression introuvable : ${file}`);
      }
    }
  }

  private compile(name: string): HandlebarsTemplateDelegate {
    const cached = this.templateCache.get(name);
    if (cached) return cached;
    const dir = this.templatesDir();
    const file = path.join(dir, `${name}.hbs`);
    if (!fs.existsSync(file)) {
      throw new NotFoundException(
        `Template d'impression introuvable pour le type "${name}" (dossier: ${dir})`,
      );
    }
    const compiled = this.hbs.compile(fs.readFileSync(file, 'utf8'));
    this.templateCache.set(name, compiled);
    return compiled;
  }

  /**
   * Télécharge le logo et l'inline en base64 (data URI) pour que le rendu PDF
   * n'ait AUCUN appel réseau externe (source des 503 quand le logo distant est
   * lent ou injoignable). Retourne null en cas d'échec → le template utilise
   * le repli « initiales ».
   */
  private async inlineLogoUrl(url?: string | null): Promise<string | null> {
    if (!url) return null;
    if (url.startsWith('data:')) return url;
    const doFetch = (globalThis as any).fetch;
    if (typeof doFetch !== 'function') return null;
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      const res = await doFetch(url, { signal: controller.signal });
      clearTimeout(timer);
      if (!res?.ok) return null;
      const contentType = res.headers?.get?.('content-type') || 'image/png';
      const buffer = Buffer.from(await res.arrayBuffer());
      // Garde-fou taille (évite d'embarquer un fichier énorme).
      if (!buffer.length || buffer.length > 2_000_000) return null;
      return `data:${contentType};base64,${buffer.toString('base64')}`;
    } catch {
      return null;
    }
  }

  private initiales(nom?: string): string {
    if (!nom) return 'M';
    return nom
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 3)
      .map((w) => w.charAt(0).toUpperCase())
      .join('');
  }

  private templateFor(type: string): string {
    if (type === 'examens' || type === 'labo') return 'labo';
    return type;
  }

  private async buildContext(
    type: string,
    id: string,
    userId: number,
    query: Record<string, any>,
  ): Promise<{ data: any; docTitle: string; docMeta: string[] }> {
    switch (type) {
      case 'facture': {
        const data = await this.printService.getFactureData(
          parseInt(id, 10),
          userId,
        );
        return {
          data,
          docTitle: 'Facture',
          docMeta: [
            data.factureNumero ? `N° ${data.factureNumero}` : '',
            data.factureDate ? `Date : ${data.factureDate}` : '',
          ].filter(Boolean),
        };
      }
      case 'labo':
      case 'examens': {
        // `id` peut être : un examen, une consultation, ou une liste
        // d'examens séparés par des virgules (bon multi-examens).
        const data = id.includes(',')
          ? await this.printService.getExamensParIds(
              id.split(',').map((v) => parseInt(v, 10)),
              userId,
            )
          : await this.printService.getExamensData(parseInt(id, 10), userId);
        return {
          data,
          docTitle: "Résultats d'examen",
          docMeta: [
            data.documentNumero ? `N° ${data.documentNumero}` : '',
            data.documentDate ? `Édité le ${data.documentDate}` : '',
          ].filter(Boolean),
        };
      }
      case 'factures-patient': {
        const data = await this.printService.getFacturesPatientData(
          parseInt(id, 10),
          userId,
        );
        const patientNom = data.patient
          ? `${data.patient.firstName || ''} ${data.patient.lastName || ''}`.trim()
          : '';
        return {
          data,
          docTitle: 'Factures du patient',
          docMeta: [
            patientNom,
            data.documentDate ? `Édité le ${data.documentDate}` : '',
          ].filter(Boolean),
        };
      }
      case 'consultation': {
        const data = await this.printService.getConsultationData(
          parseInt(id, 10),
          userId,
        );
        return {
          data,
          docTitle: 'Compte rendu de consultation',
          docMeta: [
            data.consultationId ? `N° ${data.consultationId}` : '',
            data.consultationDate ? `Date : ${data.consultationDate}` : '',
          ].filter(Boolean),
        };
      }
      case 'ordonnance': {
        const data = await this.printService.getOrdonnanceData(
          parseInt(id, 10),
          userId,
        );
        return {
          data,
          docTitle: 'Ordonnance',
          docMeta: [
            data.ordonnanceId ? `N° ${data.ordonnanceId}` : '',
            data.ordonnanceDate ? `Date : ${data.ordonnanceDate}` : '',
          ].filter(Boolean),
        };
      }
      case 'rapport-financier': {
        const data = await this.printService.getRapportFinancierData(userId, {
          startDate: query.startDate,
          endDate: query.endDate,
        });
        return {
          data,
          docTitle: 'Rapport financier',
          docMeta: [
            data.periodeLibelle ? `Période : ${data.periodeLibelle}` : '',
            data.rapportDate ? `Édité le ${data.rapportDate}` : '',
          ].filter(Boolean),
        };
      }
      case 'paiement-groupe': {
        const data = await this.printService.getPaiementGroupeData(id, userId);
        return {
          data,
          docTitle: 'Reçu de paiement groupé',
          docMeta: [
            data.recuNumero ? `N° ${data.recuNumero}` : '',
            data.datePaiement ? `Date : ${data.datePaiement}` : '',
          ].filter(Boolean),
        };
      }
      default:
        throw new NotFoundException(
          `Type d'impression non supporté : ${type}`,
        );
    }
  }

  /** Rend le document demandé en HTML complet. */
  async render(
    type: string,
    id: string,
    userId: number,
    query: Record<string, any> = {},
  ): Promise<string> {
    const { data, docTitle, docMeta } = await this.buildContext(
      type,
      id,
      userId,
      query,
    );

    const structure: any = {
      ...(data.structure || {}),
      initiales: this.initiales(data.structure?.nom),
    };
    // ✅ Logo inliné en base64 : aucun appel réseau pendant le rendu PDF.
    structure.logoUrl = await this.inlineLogoUrl(data.structure?.logoUrl);

    const context = {
      ...data,
      structure,
      docTitle,
      docMeta,
      documentNumero: data.documentNumero,
      // `?print=1` → la page déclenche window.print() à l'ouverture (web).
      autoPrint: query.print === '1' || query.print === 'true',
      appVersion: data.appVersion || process.env.APP_VERSION || '2.4.1',
    };

    return this.compile(this.templateFor(type))(context);
  }
}
