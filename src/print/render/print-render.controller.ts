import { Controller, Get, Header, Param, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { PrintRenderService } from './print-render.service';
import { PrintTokenService } from '../print-token.service';
import { PrintService } from '../print.service';

/**
 * Rendu HTML interne des documents imprimables (Option A).
 *
 * Cet endpoint n'est PAS destiné au navigateur de l'utilisateur : il est
 * appelé par Puppeteer depuis le conteneur (`http://127.0.0.1:PORT`).
 * Il est protégé par un jeton d'impression opaque `pt` (TTL court), le même
 * que celui utilisé par les pages d'impression.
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
  @Header('Content-Type', 'text/html; charset=utf-8')
  @ApiOperation({ summary: 'Rendu HTML interne d’un document (Puppeteer)' })
  @ApiQuery({ name: 'pt', required: true, type: String })
  @ApiQuery({ name: 'startDate', required: false, type: String })
  @ApiQuery({ name: 'endDate', required: false, type: String })
  async renderWithId(
    @Param('type') type: string,
    @Param('id') id: string,
    @Query('pt') pt?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ): Promise<string> {
    return this.renderDocument(type, id, pt, startDate, endDate);
  }

  /**
   * Variante sans identifiant (ex. rapport financier).
   * ⚠️ On n'utilise PAS `:id?` : path-to-regexp v8 (Express 5) interdit les
   * paramètres optionnels avec `?` et fait échouer le bootstrap via Swagger.
   */
  @Get(':type')
  @Header('Content-Type', 'text/html; charset=utf-8')
  @ApiOperation({
    summary: 'Rendu HTML interne d’un document sans identifiant (Puppeteer)',
  })
  @ApiQuery({ name: 'pt', required: true, type: String })
  @ApiQuery({ name: 'startDate', required: false, type: String })
  @ApiQuery({ name: 'endDate', required: false, type: String })
  async renderWithoutId(
    @Param('type') type: string,
    @Query('pt') pt?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ): Promise<string> {
    return this.renderDocument(type, '', pt, startDate, endDate);
  }

  private async renderDocument(
    type: string,
    id: string,
    pt?: string,
    startDate?: string,
    endDate?: string,
  ): Promise<string> {
    const { structureId } = await this.printTokenService.requireToken(pt);
    const userId = await this.printService.resolveUserId(structureId);
    return this.printRenderService.render(type, id || '', userId, {
      startDate,
      endDate,
    });
  }
}
