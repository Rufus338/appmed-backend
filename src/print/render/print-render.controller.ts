import {
  Controller,
  Get,
  Param,
  Query,
  StreamableFile,
} from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { PrintRenderService } from './print-render.service';
import { PrintTokenService } from '../print-token.service';
import { PrintService } from '../print.service';

/**
 * Rendu HTML interne des documents imprimables (Option A).
 *
 * Utilisé :
 *  - par Puppeteer (PDF) depuis le conteneur (`http://127.0.0.1:PORT`) ;
 *  - par le web pour imprimer directement (nouvel onglet, `?print=1`).
 *
 * Protégé par le jeton d'impression opaque `pt` (TTL court).
 *
 * ⚠️ Le résultat est renvoyé en `StreamableFile` : le
 * `ResponseTransformInterceptor` global NE DOIT PAS envelopper le HTML dans
 * `{ status, data }` (sinon Puppeteer/navigateur recevrait du JSON).
 */
@ApiTags('print')
@Controller('print/render')
export class PrintRenderController {
  constructor(
    private readonly printRenderService: PrintRenderService,
    private readonly printTokenService: PrintTokenService,
    private readonly printService: PrintService,
  ) {}

  @Get(':type/:id')
  @ApiOperation({ summary: 'Rendu HTML interne d’un document (Puppeteer/web)' })
  @ApiQuery({ name: 'pt', required: true, type: String })
  @ApiQuery({ name: 'print', required: false, type: String })
  @ApiQuery({ name: 'startDate', required: false, type: String })
  @ApiQuery({ name: 'endDate', required: false, type: String })
  async renderWithId(
    @Param('type') type: string,
    @Param('id') id: string,
    @Query('pt') pt?: string,
    @Query('print') print?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ): Promise<StreamableFile> {
    return this.renderDocument(type, id, pt, print, startDate, endDate);
  }

  /**
   * Variante sans identifiant (ex. rapport financier).
   * ⚠️ On n'utilise PAS `:id?` : path-to-regexp v8 (Express 5) interdit les
   * paramètres optionnels avec `?` et fait échouer le bootstrap via Swagger.
   */
  @Get(':type')
  @ApiOperation({
    summary: 'Rendu HTML interne d’un document sans identifiant (Puppeteer/web)',
  })
  @ApiQuery({ name: 'pt', required: true, type: String })
  @ApiQuery({ name: 'print', required: false, type: String })
  @ApiQuery({ name: 'startDate', required: false, type: String })
  @ApiQuery({ name: 'endDate', required: false, type: String })
  async renderWithoutId(
    @Param('type') type: string,
    @Query('pt') pt?: string,
    @Query('print') print?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ): Promise<StreamableFile> {
    return this.renderDocument(type, '', pt, print, startDate, endDate);
  }

  private async renderDocument(
    type: string,
    id: string,
    pt?: string,
    print?: string,
    startDate?: string,
    endDate?: string,
  ): Promise<StreamableFile> {
    const { structureId } = await this.printTokenService.requireToken(pt);
    const userId = await this.printService.resolveUserId(structureId);
    const html = await this.printRenderService.render(type, id || '', userId, {
      startDate,
      endDate,
      print,
    });
    return new StreamableFile(Buffer.from(html, 'utf8'), {
      type: 'text/html; charset=utf-8',
    });
  }
}
