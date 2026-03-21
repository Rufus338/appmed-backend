import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../../auth/guards/jwt-auth.guard';
import { ApplicationsService } from '../services/applications.service';
import { DeveloperEnvironment } from '../entities/api-key.entity';
import { DeveloperOwnerGuard } from '../guards/developer-owner.guard';

@ApiTags('Developer OAuth Applications')
@Controller('developer/applications')
@UseGuards(JwtAuthGuard, DeveloperOwnerGuard)
@ApiBearerAuth('JWT')
export class ApplicationsController {
  constructor(private readonly applicationsService: ApplicationsService) {}

  @Get()
  listApplications() {
    return this.applicationsService.listApplications();
  }

  @Post()
  createApplication(
    @Req() req: any,
    @Body()
    body: {
      name: string;
      description?: string;
      redirectUris: string[];
      scopes: string[];
      grantTypes: Array<'authorization_code' | 'client_credentials'>;
      environment: DeveloperEnvironment;
    },
  ) {
    return this.applicationsService.createApplication({
      ...body,
      createdBy: req?.user?.membership?.id,
    });
  }

  @Patch(':id/deactivate')
  deactivate(@Param('id') id: string) {
    return this.applicationsService.deactivateApplication(id);
  }

  @Post(':id/rotate-secret')
  rotateSecret(@Param('id') id: string) {
    return this.applicationsService.rotateClientSecret(id);
  }
}
