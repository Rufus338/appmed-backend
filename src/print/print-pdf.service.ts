import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import * as fs from 'fs';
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
  private warnedMissingFrontendUrl = false;

  constructor(private readonly printTokenService: PrintTokenService) {}

  private getFrontendBaseUrl(): string {
    const explicit =
      process.env.FRONTEND_INTERNAL_URL || process.env.FRONTEND_URL;
    if (explicit) return explicit;

    // ⚠️ Cause classique de 503 en production : l'URL du frontend n'est pas
    // configurée, Puppeteer navigue alors vers localhost (injoignable dans le
    // conteneur) et la génération PDF échoue.
    if (process.env.NODE_ENV === 'production' && !this.warnedMissingFrontendUrl) {
      this.warnedMissingFrontendUrl = true;
      this.logger.error(
        '❌ FRONTEND_URL / FRONTEND_INTERNAL_URL non défini : la génération PDF ' +
          'tentera http://localhost:5173 (échec probable en production).',
      );
    }
    return 'http://localhost:5173';
  }

  /**
   * Mode de rendu PDF :
   *  - 'server' (défaut) : le backend compose le HTML lui-même (Option A),
   *    Puppeteer navigue vers l'URL interne du backend. Aucune dépendance
   *    au frontend web (fonctionne en Tauri / Android).
   *  - 'frontend' : ancien comportement (page React /print).
   */
  private getRenderMode(): 'server' | 'frontend' {
    const configured = (process.env.PRINT_RENDER_MODE || 'server').toLowerCase();
    if (configured !== 'frontend') return 'server';

    // Mode frontend demandé : il exige une URL frontend RÉELLEMENT exploitable.
    // Sinon (variable oubliée / URL non définie → localhost), on bascule
    // automatiquement en mode server pour éviter un 503 ERR_CONNECTION_REFUSED.
    const frontendUrl =
      process.env.FRONTEND_INTERNAL_URL || process.env.FRONTEND_URL || '';
    const unreachable =
      !frontendUrl || /localhost|127\.0\.0\.1/i.test(frontendUrl);
    if (unreachable && process.env.NODE_ENV === 'production') {
      this.logger.warn(
        'PRINT_RENDER_MODE=frontend mais aucune FRONTEND_URL exploitable en production ' +
          `(valeur: "${frontendUrl || 'non définie'}") → bascule automatique en mode server.`,
      );
      return 'server';
    }
    return 'frontend';
  }

  /** URL interne du backend (loopback) pour le rendu serveur. */
  private getSelfBaseUrl(): string {
    return (
      process.env.PRINT_SELF_URL ||
      `http://127.0.0.1:${process.env.PORT || '3000'}`
    );
  }

  /**
   * Résout le binaire Chromium à utiliser. Le chemin peut varier selon la
   * distribution (`/usr/bin/chromium` sur Alpine récent,
   * `/usr/bin/chromium-browser` sur les anciennes). On prend le premier
   * candidat réellement présent, sinon la valeur configurée.
   */
  private resolveExecutablePath(): string | undefined {
    const configured = process.env.PUPPETEER_EXECUTABLE_PATH;
    const candidates = [
      '/usr/bin/chromium-browser',
      '/usr/bin/chromium',
      '/usr/bin/google-chrome-stable',
      '/usr/bin/google-chrome',
      '/opt/google/chrome/chrome',
      configured,
    ].filter((p): p is string => Boolean(p));

    for (const candidate of candidates) {
      try {
        if (fs.existsSync(candidate)) return candidate;
      } catch {
        // ignore
      }
    }
    return configured;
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
          executablePath: this.resolveExecutablePath(),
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
    const mode = this.getRenderMode();

    try {
      // 🔑 Créer le jeton d'impression APRÈS que le navigateur est prêt :
      // il ne peut donc pas expirer pendant un cold start de Chromium.
      const printToken = this.printTokenService.createToken(structureId, 0);
      const params = new URLSearchParams(query || {});
      // Le jeton opaque est la SEULE chose dans l'URL — jamais le JWT.
      params.set('pt', printToken);
      const qs = params.toString();

      // ✅ Option A (défaut) : le backend rend lui-même le HTML, Puppeteer
      // n'a plus besoin du frontend web. Mode `frontend` conservé pour la
      // transition (page React /print).
      const idPart = id ? `/${id}` : '';
      const url =
        mode === 'server'
          ? `${this.getSelfBaseUrl()}/api/print/render/${type}${idPart}${
              qs ? `?${qs}` : ''
            }`
          : `${this.getFrontendBaseUrl()}/print/${type}${idPart}${
              qs ? `?${qs}` : ''
            }`;

      if (mode === 'server') {
        // ⚠️ `networkidle0` ne se déclenche jamais si une ressource distante
        //    (ex. logo) est lente ou injoignable → timeout → 503.
        //    On utilise donc `domcontentloaded` puis un court délai, et on
        //    n'échoue PAS si la navigation traîne : le HTML est déjà rendu.
        try {
          await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 20000 });
        } catch (navErr) {
          this.logger.warn(
            `Navigation PDF lente/échouée (${type}/${id}), impression forcée : ${
              navErr instanceof Error ? navErr.message : String(navErr)
            }`,
          );
        }
        // Laisser le CSS/polices se stabiliser avant l'impression.
        await new Promise((resolve) => setTimeout(resolve, 500));
      } else {
        // networkidle2 : moins strict, plus robuste si le frontend maintient
        // des connexions (websocket, polling léger).
        await page.goto(url, { waitUntil: 'networkidle2', timeout: 25000 });

        // ⏳ ATTENDRE que le document React soit VRAIMENT rendu.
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
          this.logger.warn(
            `Signal d'impression non reçu pour ${type}/${id}, impression forcée`,
          );
        }
      }

      const pdfBuffer = await page.pdf({
        format: 'A4',
        printBackground: true,
        margin: { top: '0mm', bottom: '0mm', left: '0mm', right: '0mm' },
      });

      return pdfBuffer as Buffer;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      // ✅ Message complet remonté au client (et loggé) pour diagnostiquer.
      this.logger.error(
        `Erreur génération PDF (${type}/${id}) : ${message}`,
        err as Error,
      );
      throw new ServiceUnavailableException(
        `Échec de la génération du PDF : ${message}`,
      );
    } finally {
      await page.close().catch(() => undefined);
    }
  }

  /**
   * Diagnostic de l'impression PDF : expose la configuration effectivement
   * utilisée (URL frontend, binaire Chromium, présence de Puppeteer) et,
   * si `attemptLaunch` est vrai, tente réellement d'ouvrir Chromium.
   * Accessible via GET /api/print/diagnostic.
   */
  async diagnose(attemptLaunch = false) {
    const configured = process.env.PUPPETEER_EXECUTABLE_PATH || null;
    const resolved = this.resolveExecutablePath() || null;

    let puppeteerInstalled = false;
    try {
      require.resolve('puppeteer');
      puppeteerInstalled = true;
    } catch {
      puppeteerInstalled = false;
    }

    const result: Record<string, any> = {
      nodeEnv: process.env.NODE_ENV || null,
      frontendUrl: process.env.FRONTEND_URL || null,
      frontendInternalUrl: process.env.FRONTEND_INTERNAL_URL || null,
      renderMode: this.getRenderMode(),
      selfBaseUrl: this.getSelfBaseUrl(),
      frontendBaseUrl: this.getFrontendBaseUrl(),
      puppeteerExecutablePathEnv: configured,
      resolvedExecutablePath: resolved,
      resolvedExecutableExists: resolved ? fs.existsSync(resolved) : false,
      puppeteerInstalled,
      browserAlreadyStarted: Boolean(this.browserPromise),
      browserStartupError: this.browserError,
    };

    if (attemptLaunch) {
      try {
        const browser = await this.getBrowser();
        result.launchOk = true;
        result.browserVersion = await browser.version();
      } catch (err) {
        result.launchOk = false;
        result.launchError = err instanceof Error ? err.message : String(err);
      }
    }

    return result;
  }
}
