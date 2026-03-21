import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../../auth/guards/jwt-auth.guard';
import { ApiLogsService } from '../services/api-logs.service';
import { DeveloperOwnerGuard } from '../guards/developer-owner.guard';

@ApiTags('Developer API Logs')
@Controller('developer/api-logs')
@UseGuards(JwtAuthGuard, DeveloperOwnerGuard)
@ApiBearerAuth('JWT')
export class ApiLogsController {
  constructor(private readonly apiLogsService: ApiLogsService) {}

  @Get()
  listLogs(
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('endpoint') endpoint?: string,
    @Query('statusCode') statusCode?: string,
    @Query('method') method?: string,
    @Query('limit') limit?: string,
  ) {
    return this.apiLogsService.listLogs({
      from,
      to,
      endpoint,
      statusCode: statusCode ? Number(statusCode) : undefined,
      method,
      limit: limit ? Number(limit) : undefined,
    });
  }
}
