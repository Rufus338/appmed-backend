import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../../auth/guards/jwt-auth.guard';
import { UsageService } from '../services/usage.service';
import { DeveloperOwnerGuard } from '../guards/developer-owner.guard';

@ApiTags('Developer Usage')
@Controller('developer/usage')
@UseGuards(JwtAuthGuard, DeveloperOwnerGuard)
@ApiBearerAuth('JWT')
export class UsageController {
  constructor(private readonly usageService: UsageService) {}

  @Get('dashboard')
  getDashboard(@Query('days') days?: string) {
    return this.usageService.getUsageDashboard(Number(days || 30));
  }
}
