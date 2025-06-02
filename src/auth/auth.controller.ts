import { Controller, Post, Body, UseGuards, Req } from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
} from '@nestjs/swagger';
import { AuthService } from './auth.service';
import { CreateUserDto } from '../user/dto/create-user.dto';
import { LoginDto } from './dto/login.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { RefreshTokenGuard } from './guards/refresh-token.guard';
import { ThrottlerGuard, SkipThrottle, Throttle } from '@nestjs/throttler';
import { Login2faDto } from './2fa/dto/login-2fa.dto';

@ApiTags('Auth')
@Controller('auth')
@UseGuards(ThrottlerGuard)
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @SkipThrottle()
  @Post('signup')
  @ApiOperation({ summary: 'Inscription' })
  @ApiResponse({ status: 201 })
  async signup(@Body() dto: CreateUserDto) {
    try {
      return this.auth.signup(dto);
    } catch (error) {
      console.error('Error during signup:', error);
      throw error;
    }
  }

  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post('login')
  @ApiOperation({ summary: 'Connexion' })
  @ApiResponse({ status: 200, description: 'Renvoie access & refresh tokens' })
  async login(@Body() dto: LoginDto) {
    try {
      return this.auth.login(dto);
    } catch (error) {
      console.error('Error during login:', error);
      throw error;
    }
  }

  @Post('2fa/verify')
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  async verify2fa(@Body() login2faDto: Login2faDto) {
    return this.auth.loginWith2fa(login2faDto.userId, login2faDto.code);
  }

  @SkipThrottle()
  @UseGuards(JwtAuthGuard, RefreshTokenGuard)
  @Post('refresh')
  @ApiBearerAuth('JWT-refresh')
  @ApiOperation({ summary: 'Renouvellement du token' })
  async refresh(@Req() req: any) {
    try {
      const userId = req.user.sub;
      const jti = req.user.jti;
      return this.auth.refresh({ sub: userId, jti });
    } catch (error) {
      console.error('Error during token refresh:', error);
      throw error;
    }
  }

  @Post('logout')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Révocation du refresh token' })
  logout(@Req() req: any) {
    try {
      const { sub: userId, jti } = req.user;
      return this.auth.revoke(userId, jti);
    } catch (error) {
      console.error('Error during logout:', error);
      throw error;
    }
  }

  @Post('forgot-password')
  @ApiOperation({ summary: 'Mot de passe oublié' })
  forgotPassword() {
    /* logique existante */
  }
}
