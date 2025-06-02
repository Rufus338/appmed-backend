import {
  Injectable,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from './user.entity';
import { PasswordHistory } from './password-history.entity';
import { CreateUserDto } from './dto/create-user.dto';
import { UserResponseDto } from './dto/user-response.dto';
import { plainToInstance } from 'class-transformer';
import { HashService } from '../security/hash.service';
import { ConfigService } from '@nestjs/config';
import { AppLogger } from '../common/logger/logger.service';
import { GetUsersDto } from './dto/get-users.dto';
import { PaginatedResponse } from '../common/dto/pagination-query.dto';

@Injectable()
export class UserService {
  constructor(
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(PasswordHistory)
    private readonly historyRepo: Repository<PasswordHistory>,
    private readonly hashService: HashService,
    private readonly configService: ConfigService,
    private readonly logger: AppLogger,
  ) {}

  async findUserById(id: number): Promise<User> {
    const user = await this.userRepo.findOne({ where: { id } });
    if (!user) {
      this.logger.warn(`Utilisateur introuvable (id: ${id})`);
      throw new NotFoundException('Utilisateur introuvable');
    }
    return user;
  }

  async findByEmail(email: string): Promise<User | undefined> {
    const user = await this.userRepo.findOne({ where: { email } });
    if (!user) {
      this.logger.warn(`Aucun utilisateur trouvé avec l'email: ${email}`);
    }
    return user ?? undefined;
  }

  async create(dto: CreateUserDto): Promise<UserResponseDto> {
    const conflict = await this.userRepo.findOne({
      where: [{ email: dto.email }, { username: dto.username }],
    });
    if (conflict) {
      this.logger.warn(
        `Conflit lors de la création: email ou username déjà utilisé (${dto.email}, ${dto.username})`,
      );
      throw new ConflictException('Email ou nom d\'utilisateur déjà utilisé');
    }

    const hashed = await this.hashService.hash(dto.password);
    const user = this.userRepo.create({ ...dto, hashedPassword: hashed });
    const saved = await this.userRepo.save(user);
    this.logger.log(
      `Nouvel utilisateur créé: ${saved.email} (id: ${saved.id})`,
    );
    return plainToInstance(UserResponseDto, saved, {
      excludeExtraneousValues: true,
    });
  }

  async getById(id: number): Promise<UserResponseDto> {
    const user = await this.findUserById(id);
    return plainToInstance(UserResponseDto, user, {
      excludeExtraneousValues: true,
    });
  }

  async getAllUsers(query: GetUsersDto): Promise<PaginatedResponse<UserResponseDto>> {
    const { page = 1, limit = 10, sort, search } = query;
    const skip = (page - 1) * limit;

    const queryBuilder = this.userRepo.createQueryBuilder('user');

    if (search) {
      queryBuilder.where(
        '(user.username ILIKE :search OR user.email ILIKE :search OR user.role ILIKE :search)',
        { search: `%${search}%` },
      );
    }

    queryBuilder
      .orderBy('user.createdAt', sort || 'DESC')
      .skip(skip)
      .take(limit);

    const [users, total] = await queryBuilder.getManyAndCount();
    const totalPages = Math.ceil(total / limit);

    this.logger.log(`Récupération de ${users.length} utilisateurs sur ${total} (page ${page}, limit ${limit})`);
    
    return {
      data: users.map((u) =>
        plainToInstance(UserResponseDto, u, { excludeExtraneousValues: true }),
      ),
      meta: {
        total,
        page,
        limit,
        totalPages,
      },
    };
  }

  async changePassword(userId: number, newPassword: string): Promise<void> {
    const histories = await this.historyRepo.find({
      where: { user: { id: userId } },
    });
    for (const hist of histories) {
      const match = await this.hashService.compare(
        newPassword,
        hist.hashedPassword,
      );
      if (match) {
        this.logger.warn(
          `Tentative de réutilisation d'un ancien mot de passe pour l'utilisateur ${userId}`,
        );
        throw new ConflictException(
          'Ce mot de passe a déjà été utilisé précédemment',
        );
      }
    }

    const hashed = await this.hashService.hash(newPassword);
    await this.historyRepo.save({
      user: { id: userId } as User,
      hashedPassword: hashed,
    });
    await this.userRepo.update(userId, { hashedPassword: hashed });
    this.logger.log(`Mot de passe changé pour l'utilisateur ${userId}`);
  }

  async markEmailVerified(userId: number): Promise<void> {
    await this.userRepo.update(userId, { emailVerified: true });
    this.logger.log(`Email vérifié pour l'utilisateur ${userId}`);
  }

  async updateRefreshTokens(
    userId: number,
    data: {
      currentRefreshTokenJti?: string;
      revokedRefreshTokenJtis?: string[];
    },
  ): Promise<void> {
    await this.userRepo.update(userId, data);
    this.logger.debug(
      `Mise à jour des refresh tokens pour l'utilisateur ${userId}`,
    );
  }

  async isRefreshTokenRevoked(userId: number, jti: string): Promise<boolean> {
    const user = await this.userRepo.findOne({ where: { id: userId } });
    const revoked = user?.revokedRefreshTokenJtis?.includes(jti) ?? false;
    if (revoked) {
      this.logger.warn(
        `Refresh token révoqué utilisé pour l'utilisateur ${userId}`,
      );
    }
    return revoked;
  }

  async setTwoFactorSecret(userId: number, secret: string) {
    await this.userRepo.update(userId, { twoFactorSecret: secret });
    this.logger.log(`Secret 2FA enregistré pour l'utilisateur ${userId}`);
  }

  async enableTwoFactor(userId: number) {
    await this.userRepo.update(userId, { isTwoFactorEnabled: true });
    this.logger.log(`2FA activé pour l'utilisateur ${userId}`);
  }
}
