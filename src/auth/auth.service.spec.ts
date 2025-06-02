import {
  Injectable,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../user/user.entity';
import { PasswordHistory } from '../user/password-history.entity';
import { CreateUserDto } from '../user/dto/create-user.dto';
import { UserResponseDto } from '../user/dto/user-response.dto';
import { plainToInstance } from 'class-transformer';
import { HashService } from '../security/hash.service';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class UserService {
  constructor(
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(PasswordHistory)
    private readonly historyRepo: Repository<PasswordHistory>,
    private readonly hashService: HashService,
    private readonly configService: ConfigService,
  ) {}

  async findUserById(id: number): Promise<User> {
    const user = await this.userRepo.findOne({ where: { id } });
    if (!user) throw new NotFoundException('Utilisateur introuvable');
    return user;
  }

  async findByEmail(email: string): Promise<User | undefined> {
    const user = await this.userRepo.findOne({ where: { email } });
    return user ?? undefined;
  }

  async create(dto: CreateUserDto): Promise<UserResponseDto> {
    const conflict = await this.userRepo.findOne({
      where: [{ email: dto.email }, { username: dto.username }],
    });
    if (conflict) {
      throw new ConflictException('Email ou nom d’utilisateur déjà utilisé');
    }

    const hashed = await this.hashService.hash(dto.password);
    const user = this.userRepo.create({ ...dto, hashedPassword: hashed });
    const saved = await this.userRepo.save(user);
    return plainToInstance(UserResponseDto, saved, { excludeExtraneousValues: true });
  }

  async getById(id: number): Promise<UserResponseDto> {
    const user = await this.findUserById(id);
    return plainToInstance(UserResponseDto, user, { excludeExtraneousValues: true });
  }

  async getAllUsers(): Promise<UserResponseDto[]> {
    const users = await this.userRepo.find();
    return users.map((u) => plainToInstance(UserResponseDto, u, { excludeExtraneousValues: true }));
  }

  async changePassword(userId: number, newPassword: string): Promise<void> {
    // Prevent reusing recent passwords
    const histories = await this.historyRepo.find({ where: { user: { id: userId } } });
    for (const hist of histories) {
      const match = await this.hashService.compare(newPassword, hist.hashedPassword);
      if (match) {
        throw new ConflictException('Ce mot de passe a déjà été utilisé précédemment');
      }
    }

    const hashed = await this.hashService.hash(newPassword);
    // Save history
    await this.historyRepo.save({ user: { id: userId } as User, hashedPassword: hashed });
    // Update current password
    await this.userRepo.update(userId, { hashedPassword: hashed });
  }

  async markEmailVerified(userId: number): Promise<void> {
    await this.userRepo.update(userId, { emailVerified: true });
  }

  /** Public method for AuthService to update refresh tokens */
  async updateRefreshTokens(
    userId: number,
    data: { currentRefreshTokenJti?: string; revokedRefreshTokenJtis?: string[] },
  ): Promise<void> {
    await this.userRepo.update(userId, data);
  }

  async isRefreshTokenRevoked(userId: number, jti: string): Promise<boolean> {
    const user = await this.userRepo.findOne({ where: { id: userId } });
    return user?.revokedRefreshTokenJtis?.includes(jti) ?? false;
  }
}
