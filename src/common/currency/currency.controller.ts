import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  ParseFloatPipe,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiBearerAuth,
  ApiResponse,
} from '@nestjs/swagger';
import { CurrencyService } from './currency.service';
import { RequiredRoles } from '../../security/guards/role-based.guard';
import { UseStaffGuards } from '../../staff/decorators/use-staff-guards.decorator';
import { AllowPublic } from '../../security/decorators/allow-public.decorator';
import { GetMembership } from '../../staff/decorators/get-membership.decorator';
import { StaffMembership } from '../../staff/entities/staff-membership.entity';
import {
  BILLING_UPDATE_ROLES,
  SUPER_ADMIN_ONLY,
} from '../../staff/permissions/role-groups';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../../user/user.entity';

@ApiTags('Currency')
@Controller('currency')
@ApiBearerAuth()
@UseStaffGuards()
export class CurrencyController {
  constructor(
    private readonly currencyService: CurrencyService,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
  ) {}

  @Get('rates')
  @AllowPublic()
  @ApiOperation({ summary: 'Obtenir les taux de change' })
  @ApiResponse({ status: 200, description: 'Taux de change disponibles' })
  async getAllRates(@GetMembership() membership?: StaffMembership) {
    try {
      // ✅ Si utilisateur authentifié, retourner les taux de sa structure
      if (membership) {
        const userId = await this.getUserIdFromStructureId(
          membership.structureId,
        );
        const rates = await this.currencyService.getAllRates(userId);
        return {
          message: 'Taux de change récupérés avec succès',
          data: rates,
        };
      }
    } catch (error) {
      // Ignorer les erreurs si authentification échoue
    }

    // ✅ Retourner les taux par défaut si pas authentifié
    return {
      message: 'Taux de change par défaut',
      data: await this.currencyService.getDefaultRates(),
    };
  }

  @Get('convert/:from/:to/:amount')
  @ApiOperation({
    summary:
      'Convertir un montant entre deux devises (avec taux de la structure)',
  })
  @ApiResponse({ status: 200, description: 'Montant converti' })
  async convert(
    @Param('from') from: string,
    @Param('to') to: string,
    @Param('amount', ParseFloatPipe) amount: number,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.getUserIdFromStructureId(membership.structureId);
    // ✅ Utiliser les taux de la structure
    const converted = await this.currencyService.convert(
      amount,
      from,
      to,
      userId,
    );
    const formatted = this.currencyService.formatAmount(converted, to);

    return {
      message: 'Conversion effectuée avec succès',
      data: {
        from: {
          amount,
          currency: from,
          formatted: this.currencyService.formatAmount(amount, from),
        },
        to: {
          amount: converted,
          currency: to,
          formatted,
        },
        rate: await this.currencyService.getRate(from, to, userId),
      },
    };
  }

  @Post('rates/update')
  @RequiredRoles(...BILLING_UPDATE_ROLES)
  @ApiOperation({
    summary: 'Mettre à jour un taux de change pour la structure',
  })
  @ApiResponse({ status: 200, description: 'Taux mis à jour' })
  async updateRate(
    @Body() body: { from: string; to: string; rate: number },
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.getUserIdFromStructureId(membership.structureId);
    // ✅ Mettre à jour le taux pour cette structure uniquement
    const updated = await this.currencyService.updateRate(
      body.from,
      body.to,
      body.rate,
      userId, // userId (tenant)
      undefined, // pas de staffId legacy pour l'instant
    );
    return {
      message: 'Taux de change mis à jour avec succès',
      data: updated,
    };
  }

  @Post('rates/initialize')
  @RequiredRoles(...SUPER_ADMIN_ONLY)
  @ApiOperation({
    summary: 'Initialiser les taux par défaut pour la structure',
  })
  @ApiResponse({ status: 200, description: 'Taux initialisés' })
  async initializeRates(@GetMembership() membership: StaffMembership) {
    const userId = await this.getUserIdFromStructureId(membership.structureId);
    await this.currencyService.initializeDefaultRates(userId);
    const rates = await this.currencyService.getAllRates(userId);
    return {
      message: 'Taux de change initialisés avec succès',
      data: rates,
    };
  }

  /**
   * Convertir structureId (UUID) en userId (number) pour compatibilité avec les services legacy de monnaie
   */
  private async getUserIdFromStructureId(structureId: string): Promise<number> {
    const user = await this.userRepository.findOne({
      where: { publicId: structureId },
    });
    if (!user) {
      throw new Error(`User not found for structureId: ${structureId}`);
    }
    return user.id;
  }
}
