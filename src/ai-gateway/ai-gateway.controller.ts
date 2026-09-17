// src/ai-gateway/ai-gateway.controller.ts
import {
  BadRequestException,
  Body,
  Controller,
  Headers,
  Post,
} from '@nestjs/common';
import { ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AiCompletionRequest, AiGatewayService } from './ai-gateway.service';

@ApiTags('AI Gateway')
@Controller('ai-gateway/v1')
export class AiGatewayController {
  constructor(private readonly aiGatewayService: AiGatewayService) {}

  @Post('completions')
  @ApiOperation({
    summary: 'Point d’entrée IA pour les installations on-premise',
    description:
      'Authentifie l’installation (credential), vérifie le contrat IA et le budget, puis relaie au fournisseur.',
  })
  @ApiHeader({ name: 'x-mediqora-installation-id', required: true })
  @ApiHeader({ name: 'x-mediqora-installation-credential', required: true })
  async completions(
    @Headers('x-mediqora-installation-id') installationId?: string,
    @Headers('x-mediqora-installation-credential') credential?: string,
    @Body() body?: AiCompletionRequest & { userId?: number; module?: string },
  ) {
    if (!body || !Array.isArray(body.messages)) {
      throw new BadRequestException('messages requis.');
    }

    return this.aiGatewayService.complete(installationId ?? null, credential ?? null, body, {
      userId: body.userId ?? null,
      module: body.module ?? null,
    });
  }
}
