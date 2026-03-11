import {
  Controller,
  Post,
  Req,
  Body,
  UseGuards,
  UnauthorizedException,
} from '@nestjs/common';
import { TwoFactorAuthService } from './2fa.service';
import { UserService } from '../../user/user.service';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { Verify2faDto } from './dto/verify-2fa.dto';
import { ApiOperation } from '@nestjs/swagger';

@Controller('2fa')
@UseGuards(JwtAuthGuard)
export class TwoFactorAuthController {
  constructor(
    private readonly twoFactorAuthService: TwoFactorAuthService,
    private readonly userService: UserService,
  ) {}

  @Post('generate')
  @ApiOperation({ summary: 'Generate 2FA secret and QR code' })
  async generate(@Req() req: any) {
    // ✅ CORRIGÉ : Utiliser le fallback pour supporter différentes formes de req.user
    const userId = req.user?.userId ?? req.user?.sub ?? req.user?.id;
    if (!userId) {
      throw new UnauthorizedException('Utilisateur introuvable dans le token');
    }
    const user = await this.userService.findUserById(userId);
    if (!user) {
      throw new UnauthorizedException('Utilisateur non trouvé');
    }
    const secret = this.twoFactorAuthService.generateSecret();
    await this.userService.setTwoFactorSecret(user.id, secret);
    const otpAuthUrl = this.twoFactorAuthService.generateOtpAuthUrl(
      user.email,
      secret,
    );
    return { otpAuthUrl };
  }

  @Post('activate')
  @ApiOperation({ summary: 'Activate 2FA with verification code' })
  async activate(@Req() req: any, @Body() dto: Verify2faDto) {
    // ✅ CORRIGÉ : Utiliser le fallback pour supporter différentes formes de req.user
    const userId = req.user?.userId ?? req.user?.sub ?? req.user?.id;
    if (!userId) {
      throw new UnauthorizedException('Utilisateur introuvable dans le token');
    }
    const user = await this.userService.findUserById(userId);
    if (!user) {
      throw new UnauthorizedException('Utilisateur non trouvé');
    }
    if (!user.twoFactorSecret)
      throw new UnauthorizedException('2FA non initialisé');
    const isValid = this.twoFactorAuthService.verifyCode(
      user.twoFactorSecret,
      dto.code,
    );
    if (!isValid) throw new UnauthorizedException('Code 2FA invalide');
    await this.userService.enableTwoFactor(user.id);
    return { message: '2FA activé' };
  }
}
