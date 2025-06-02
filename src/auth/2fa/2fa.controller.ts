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

@Controller('2fa')
@UseGuards(JwtAuthGuard)
export class TwoFactorAuthController {
  constructor(
    private readonly twoFactorAuthService: TwoFactorAuthService,
    private readonly userService: UserService,
  ) {}

  @Post('generate')
  async generate(@Req() req) {
    const user = await this.userService.findUserById(req.user.id);
    const secret = this.twoFactorAuthService.generateSecret();
    await this.userService.setTwoFactorSecret(user.id, secret);
    const otpAuthUrl = this.twoFactorAuthService.generateOtpAuthUrl(
      user.email,
      secret,
    );
    return { otpAuthUrl };
  }

  @Post('activate')
  async activate(@Req() req, @Body() dto: Verify2faDto) {
    const user = await this.userService.findUserById(req.user.id);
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
