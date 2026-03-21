import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../../auth/guards/jwt-auth.guard';
import { ApiKeysService } from '../services/api-keys.service';
import { DeveloperEnvironment } from '../entities/api-key.entity';
import { DeveloperOwnerGuard } from '../guards/developer-owner.guard';

@ApiTags('Developer API Keys')
@Controller('developer/api-keys')
@UseGuards(JwtAuthGuard, DeveloperOwnerGuard)
@ApiBearerAuth('JWT')
export class ApiKeysController {
  constructor(private readonly apiKeysService: ApiKeysService) {}

  @Get()
  async listKeys() {
    return this.apiKeysService.listKeys();
  }

  @Post()
  async createKey(
    @Req() req: any,
    @Body()
    body: {
      name: string;
      scopes: string[];
      environment: DeveloperEnvironment;
      allowedIps?: string[];
      expiresAt?: string;
    },
  ) {
    return this.apiKeysService.createKey({
      ...body,
      expiresAt: body.expiresAt ? new Date(body.expiresAt) : undefined,
      createdBy: req?.user?.membership?.id,
    });
  }

  @Delete(':id')
  async revokeKey(@Req() req: any, @Param('id') id: string) {
    return this.apiKeysService.revokeKey(id, req?.user?.membership?.id);
  }

  @Post(':id/rotate')
  async rotateKey(@Req() req: any, @Param('id') id: string) {
    return this.apiKeysService.rotateKey(id, req?.user?.membership?.id);
  }
}
