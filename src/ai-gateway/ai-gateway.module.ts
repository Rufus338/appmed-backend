// src/ai-gateway/ai-gateway.module.ts
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { InstallationRegistry } from '../license-authority/entities/installation-registry.entity';
import { OwnerAdminGuard } from '../common/guards/owner-admin.guard';
import { AiGatewayAdminController } from './ai-gateway-admin.controller';
import { AiGatewayController } from './ai-gateway.controller';
import { AiGatewayService } from './ai-gateway.service';
import { AiGatewayRequestLog } from './entities/ai-gateway-request-log.entity';

@Module({
  imports: [
    ConfigModule,
    TypeOrmModule.forFeature([InstallationRegistry, AiGatewayRequestLog]),
  ],
  controllers: [AiGatewayController, AiGatewayAdminController],
  providers: [AiGatewayService, OwnerAdminGuard],
  exports: [AiGatewayService],
})
export class AiGatewayModule {}
