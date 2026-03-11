import {
  Injectable,
  UnauthorizedException,
  BadRequestException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';

// Entities
import { User } from '../user/user.entity';
import { Staff } from '../staff/staff.entity';

// DTOs
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { AuthResponseDto } from './dto/auth-response.dto';

// Services
import { HashService } from '../security/hash.service';

// Types
export interface JwtPayload {
  sub: number;
  userId: number;
  email: string;
  role: string;
  staffId?: number;
  staffRole?: string;
  structureId?: string; // UUID publicId de l'hôpital (pour comptes user/structure)
  type: 'user' | 'staff';
  iat?: number;
  exp?: number;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

/**
 * Service d'authentification unifié
 *
 * Combine les fonctionnalités d'authentification pour users et staff
 * Gère les tokens JWT, refresh tokens, et la validation des credentials
 */
@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @InjectRepository(Staff)
    private readonly staffRepository: Repository<Staff>,
    private readonly jwtService: JwtService,
    private readonly hashService: HashService,
    private readonly configService: ConfigService,
  ) {}

  /**
   * Authentification unifiée (user ou staff)
   */
  async login(loginDto: LoginDto): Promise<AuthResponseDto> {
    const { email, password } = loginDto;

    try {
      // Tentative de connexion staff d'abord (plus sécurisé)
      const staff = await this.staffRepository.findOne({
        where: { email, isActive: true, isDeleted: false },
        relations: ['user'],
      });

      if (staff && (await this.hashService.compare(password, staff.password))) {
        return this.generateStaffTokens(staff);
      }

      // Tentative de connexion user standard
      const user = await this.userRepository.findOne({
        where: { email, isActive: true, isDeleted: false },
      });

      if (
        user &&
        (await this.hashService.compare(password, user.hashedPassword))
      ) {
        return this.generateUserTokens(user);
      }

      throw new UnauthorizedException('Invalid credentials');
    } catch (error) {
      this.logger.error(
        `Login failed for email: ${email}`,
        error instanceof Error ? error.message : 'Unknown error',
      );
      throw new UnauthorizedException('Invalid credentials');
    }
  }

  /**
   * Inscription utilisateur standard
   */
  async register(registerDto: RegisterDto): Promise<AuthResponseDto> {
    const { email, password, username, country, city } = registerDto;

    // Vérifier si l'utilisateur existe déjà
    const existingUser = await this.userRepository.findOne({
      where: [{ email }, { username }],
    });

    if (existingUser) {
      throw new BadRequestException('User already exists');
    }

    // Créer le nouvel utilisateur
    const hashedPassword = await this.hashService.hash(password);
    const user = this.userRepository.create({
      email,
      username,
      hashedPassword,
      country,
      city,
      emailVerified: false,
      revokedRefreshTokenJtis: [],
    });

    const savedUser = await this.userRepository.save(user);

    this.logger.log(`User registered: ${savedUser.email}`);
    return this.generateUserTokens(savedUser);
  }

  /**
   * Validation du token JWT
   */
  async validateToken(payload: JwtPayload): Promise<User | Staff | null> {
    try {
      if (payload.type === 'staff' && payload.staffId) {
        const staff = await this.staffRepository.findOne({
          where: { id: payload.staffId, isActive: true, isDeleted: false },
          relations: ['user'],
        });
        return staff;
      }

      if (payload.type === 'user' && payload.userId) {
        const user = await this.userRepository.findOne({
          where: { id: payload.userId, isActive: true, isDeleted: false },
        });
        return user;
      }

      return null;
    } catch (error) {
      this.logger.error(
        'Token validation failed',
        error instanceof Error ? error.message : 'Unknown error',
      );
      return null;
    }
  }

  /**
   * Rafraîchissement des tokens
   */
  async refreshTokens(refreshToken: string): Promise<AuthResponseDto> {
    try {
      const payload = this.jwtService.verify(refreshToken) as JwtPayload;

      if (payload.type === 'staff') {
        const staff = await this.staffRepository.findOne({
          where: { id: payload.staffId, isActive: true },
          relations: ['user'],
        });
        if (!staff) throw new UnauthorizedException();
        return this.generateStaffTokens(staff);
      } else {
        const user = await this.userRepository.findOne({
          where: { id: payload.userId, isActive: true },
        });
        if (!user) throw new UnauthorizedException();
        return this.generateUserTokens(user);
      }
    } catch (error) {
      throw new UnauthorizedException('Invalid refresh token');
    }
  }

  /**
   * Déconnexion
   */
  async logout(userId: number, token: string): Promise<void> {
    try {
      const user = await this.userRepository.findOne({ where: { id: userId } });
      if (user) {
        // Ajouter le token à la liste des tokens révoqués
        const payload = this.jwtService.decode(token) as any;
        if (payload?.jti) {
          const revokedTokens = user.revokedRefreshTokenJtis || [];
          revokedTokens.push(payload.jti);
          user.revokedRefreshTokenJtis = revokedTokens;
          await this.userRepository.save(user);
        }
      }
      this.logger.log(`User logged out: ${userId}`);
    } catch (error) {
      this.logger.error(
        'Logout failed',
        error instanceof Error ? error.message : 'Unknown error',
      );
    }
  }

  /**
   * Génération des tokens pour staff
   */
  private async generateStaffTokens(staff: Staff): Promise<AuthResponseDto> {
    const payload: JwtPayload = {
      sub: staff.user.id,
      userId: staff.user.id,
      email: staff.email,
      role: staff.user.role,
      staffId: staff.id,
      staffRole: staff.role,
      type: 'staff',
    };

    const accessToken = this.jwtService.sign(payload);
    const refreshToken = this.jwtService.sign(payload, { expiresIn: '7d' });

    // Sauvegarder le refresh token
    staff.user.hashedRefreshToken = await this.hashService.hash(refreshToken);
    await this.userRepository.save(staff.user);

    return {
      accessToken,
      refreshToken,
      expiresIn: this.getTokenExpiration(),
      user: {
        id: staff.user.id,
        email: staff.email,
        role: staff.user.role,
        staffId: staff.id,
        staffRole: staff.role,
        type: 'staff',
      },
    };
  }

  /**
   * Génération des tokens pour user standard
   */
  private async generateUserTokens(user: User): Promise<AuthResponseDto> {
    const payload: JwtPayload = {
      sub: user.id,
      userId: user.id,
      email: user.email,
      role: user.role,
      structureId: user.publicId, // ✅ UUID public pour accès en tant que propriétaire
      type: 'user',
    };

    const accessToken = this.jwtService.sign(payload);
    const refreshToken = this.jwtService.sign(payload, { expiresIn: '7d' });

    // Sauvegarder le refresh token
    user.hashedRefreshToken = await this.hashService.hash(refreshToken);
    await this.userRepository.save(user);

    return {
      accessToken,
      refreshToken,
      expiresIn: this.getTokenExpiration(),
      user: {
        id: user.id,
        email: user.email,
        role: user.role,
        type: 'user',
      },
    };
  }

  /**
   * Obtenir l'expiration du token en secondes
   */
  private getTokenExpiration(): number {
    const expiresIn = this.configService.get<string>('JWT_EXPIRES_IN', '8h');

    // Convertir en secondes
    if (expiresIn.includes('h')) {
      return parseInt(expiresIn) * 3600;
    }
    if (expiresIn.includes('m')) {
      return parseInt(expiresIn) * 60;
    }
    if (expiresIn.includes('d')) {
      return parseInt(expiresIn) * 86400;
    }

    return parseInt(expiresIn) || 28800; // 8h par défaut
  }

  /**
   * Trouver un staff par email
   */
  async findStaffByEmail(email: string): Promise<Staff | null> {
    return this.staffRepository.findOne({
      where: { email, isActive: true, isDeleted: false },
      relations: ['user'],
    });
  }

  /**
   * Trouver un user par email
   */
  async findUserByEmail(email: string): Promise<User | null> {
    return this.userRepository.findOne({
      where: { email, isActive: true, isDeleted: false },
    });
  }
}
