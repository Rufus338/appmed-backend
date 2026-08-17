import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { PrintTokenService } from './print-token.service';

/**
 * PrintPdfService
 * ---------------------------------------------------------------
 * Génère un PDF téléchargeable / archivable / envoyable par email en
 * réutilisant EXACTEMENT le même rendu que ce que l'utilisateur voit à
 * l'écran : Puppeteer (Chrome headless) navigue sur la route React
 * /print/:type/:id du frontend, attend que la page ait fini de charger
 * ses données, puis imprime la page en PDF.
 *
 * Avantage : un seul jeu de composants (src/documents/*) à maintenir.
 * Aucune divergence possible entre "ce qui s'imprime depuis le
 * navigateur" et "ce qui part en PDF".
 *
 * ⚠️ Puppeteer est chargé paresseusement : si le package n'est pas
 * installé (ou que Chromium n'a pas pu être téléchargé), la route PDF
 * renvoie une erreur explicite sans faire planter le serveur.
 *
 * 🔑 JETON D'IMPRESSION : le jeton opaque `pt` est créé ICI, APRÈS que
 * le navigateur est prêt et juste avant la navigation. Cela évite que le
 * jeton expire pendant le premier lancement de Chromium (qui peut
 * dépasser le TTL lors d'un cold start), ce qui provoquait un PDF
 * contenant une erreur 401.
 */

@Injectable()
export class PrintPdfService {
  private readonly logger = new Logger(PrintPdfService.name);

  private browserPromise: Promise<any> | null = null;
  private browserError: string | null = null;

  constructor(private readonly printTokenService: PrintTokenService) {}

  private getFrontendBaseUrl(): string {
    return (
      process.env.FRONTEND_INTERNAL_URL ||
      process.env.FRONTEND_URL ||
      'http://localhost:5173'
    );
  }

  /** Charge Puppeteer à la demande (une seule fois par process). */
  private async getBrowser() {
    if (this.browserPromise) return this.browserPromise;
    if (this.browserError) throw new ServiceUnavailableException(this.browserError);

    this.browserPromise = (async () => {
      let puppeteer: any;
      try {
        // eslint-disable-next-line @typescript-eslint/no-var-requires
        puppeteer = require('puppeteer');
      } catch {
        this.browserError =
          'Puppeteer n\'est pas installé. Exécutez `npm install puppeteer` pour activer la génération PDF.';
        throw new ServiceUnavailableException(this.browserError);
      }

      try {
        const browser = await puppeteer.launch({
          headless: true,
          // Sur l'image Docker (Alpine), on utilise le Chromium système installé
          // via `apk add chromium`. En dev local, la variable n'est pas définie
          // et Puppeteer utilise son binaire téléchargé par défaut.
          executablePath: process.env.PUPPETEER_EXECUTABLE_PATH || undefined,
          args: [
            '--no-sandbox',
            '--disable-setuid-sandbox',
            '--disable-dev-shm-usage',
            '--disable-gpu',
          ],
        });
        this.logger.log('✅ Puppeteer démarré pour la génération PDF');
        return browser;
      } catch (err) {
        this.browserError = `Impossible de lancer Chromium (Puppeteer) : ${
          err instanceof Error ? err.message : String(err)
        }`;
        this.logger.error(this.browserError);
        throw new ServiceUnavailableException(this.browserError);
      }
    })();

    return this.browserPromise;
  }

  /**
   * Génère le PDF d'un document via la page React /print/:type/:id.
   *
   * @param type  Type de document (facture, consultation, labo, ordonnance, rapport-financier)
   * @param id    Identifiant du document (peut être vide pour rapport-financier)
   * @param structureId UUID publicId de la structure (utilisé pour créer un
   *   jeton opaque `pt` FRAIS, APRÈS que le navigateur soit prêt).
   * @param query Query string supplémentaire (ex: rapport financier startDate/endDate)
   */
  async generatePdf(
    type: string,
    id: string,
    structureId: string,
    query?: Record<string, string>,
  ): Promise<Buffer> {
    const browser = await this.getBrowser();
    const page = await browser.newPage();

    try {
      // 🔑 Créer le jeton d'impression APRÈS que le navigateur est prêt :
      // il ne peut donc pas expirer pendant un cold start de Chromium.
      const printToken = this.printTokenService.createToken(structureId, 0);
      const params = new URLSearchParams(query || {});
      // Le jeton opaque est la SEULE chose dans l'URL — jamais le JWT.
      params.set('pt', printToken);
      const qs = params.toString();
      const url = `${this.getFrontendBaseUrl()}/print/${type}/${id}${
        qs ? `?${qs}` : ''
      }`;

      // networkidle2 : moins strict que networkidle0, plus robuste si le
      // frontend maintient des connexions (websocket, polling léger).
      await page.goto(url, { waitUntil: 'networkidle2', timeout: 25000 });

      // ⏳ ATTENDRE que le document soit VRAIMENT rendu. `networkidle2`
      // se déclenche trop tôt (pendant l'état « Chargement… » du React),
      // ce qui produisait un PDF vide ne contenant que « Chargement ».
      // PrintPage pose `window.__MEDIQORA_PRINT_READY__ = true` une fois
      // les données reçues et le composant rendu. On attend ce signal
      // (ou l'erreur), avec un timeout de secours.
      try {
        await page.waitForFunction(
          () =>
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            (globalThis as any).__MEDIQORA_PRINT_READY__ === true ||
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            (globalThis as any).__MEDIQORA_PRINT_ERROR__ === true,
          { timeout: 20000 },
        );
      } catch (e) {
        // Si le signal n'arrive pas (page lente, JS cassé), on imprime
        // quand même plutôt que de bloquer — le waitForFunction a déjà
        // attendu le timeout.
        this.logger.warn(
          `Signal d'impression non reçu pour ${type}/${id}, impression forcée`,
        );
      }

      const pdfBuffer = await page.pdf({
        format: 'A4',
        printBackground: true,
        margin: { top: '0mm', bottom: '0mm', left: '0mm', right: '0mm' },
      });

      return pdfBuffer as Buffer;
    } catch (err) {
      this.logger.error(
        `Erreur génération PDF (${type}/${id}) : ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
      throw new ServiceUnavailableException('Échec de la génération du PDF');
    } finally {
      await page.close().catch(() => undefined);
    }
  }
}
