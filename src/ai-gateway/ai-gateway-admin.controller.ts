// src/ai-gateway/ai-gateway-admin.controller.ts
import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OwnerAdminGuard } from '../common/guards/owner-admin.guard';
import { AiGatewayService } from './ai-gateway.service';

@ApiTags('AI Gateway (admin)')
@Controller('ai-gateway')
@UseGuards(JwtAuthGuard, OwnerAdminGuard)
@ApiBearerAuth('JWT')
export class AiGatewayAdminController {
  constructor(private readonly aiGatewayService: AiGatewayService) {}

  @Get('usage')
  @ApiOperation({
    summary: 'Consommation IA par installation (centralisée)',
  })
  getUsage(
    @Query('installationId') installationId?: string,
    @Query('days') days?: string,
  ) {
    return this.aiGatewayService.getUsageSummary({
      installationId,
      days: Number(days || 30),
    });
  }

  @Get('logs')
  @ApiOperation({ summary: 'Dernières requêtes IA (audit / coûts)' })
  getLogs(
    @Query('installationId') installationId?: string,
    @Query('limit') limit?: string,
  ) {
    return this.aiGatewayService.listRecentLogs({
      installationId,
      limit: Number(limit || 50),
    });
  }
}
