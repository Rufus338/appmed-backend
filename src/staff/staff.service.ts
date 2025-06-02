// 📁 src/staff/staff.service.ts
import {
  Injectable,
  NotFoundException,
  UnauthorizedException,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Staff } from './staff.entity';
import { CreateStaffDto } from './dto/create-staff.dto';
import { UpdateStaffDto } from './dto/update-staff.dto';
import { StaffResponseDto } from './dto/staff-response.dto';
import { User } from '../user/user.entity';
import { JwtService } from '@nestjs/jwt';
import { LoginStaffDto } from './dto/login-staff.dto';
import { plainToInstance } from 'class-transformer';
import { HashService } from '../security/hash.service';

@Injectable()
export class StaffService {
  private readonly logger = new Logger(StaffService.name);

  constructor(
    @InjectRepository(Staff)
    private readonly staffRepo: Repository<Staff>,
    private readonly jwtService: JwtService,
    private readonly hashService: HashService,
  ) {}

  async create(dto: CreateStaffDto, user: User) {
    const hash = await this.hashService.hash(dto.password);
    const staff = this.staffRepo.create({ ...dto, password: hash, user });
    const saved = await this.staffRepo.save(staff);
    this.logger.log(`Staff member created: ${saved.id}`);
    return {
      message: 'Membre du staff créé avec succès',
      data: plainToInstance(StaffResponseDto, saved, {
        excludeExtraneousValues: true,
      }),
    };
  }

  async login(dto: LoginStaffDto) {
    const staff = await this.staffRepo.findOne({
      where: { email: dto.email },
      relations: ['user'],
    });
    if (!staff) throw new NotFoundException('Compte introuvable');

    const valid = await this.hashService.compare(dto.password, staff.password);
    if (!valid) throw new UnauthorizedException('Mot de passe incorrect');

    const payload = {
      sub: staff.id,
      role: staff.role,
      userId: staff.user.id,
    };

    return {
      access_token: this.jwtService.sign(payload),
      staff: plainToInstance(StaffResponseDto, staff, {
        excludeExtraneousValues: true,
      }),
    };
  }

  async findAllByUser(userId: number) {
    const list = await this.staffRepo.find({ where: { user: { id: userId } } });
    return {
      message: 'Liste des membres du staff',
      data: plainToInstance(StaffResponseDto, list, {
        excludeExtraneousValues: true,
      }),
    };
  }

  async update(id: number, dto: UpdateStaffDto, userId: number) {
    const staff = await this.staffRepo.findOne({
      where: { id, user: { id: userId } },
    });
    if (!staff) throw new NotFoundException('Membre du staff introuvable');

    if (dto.password) {
      dto.password = await this.hashService.hash(dto.password);
    }

    Object.assign(staff, dto);
    const updated = await this.staffRepo.save(staff);
    this.logger.log(`Staff member updated: ${updated.id}`);

    return {
      message: 'Membre du staff mis à jour avec succès',
      data: plainToInstance(StaffResponseDto, updated, {
        excludeExtraneousValues: true,
      }),
    };
  }

  async remove(id: number, userId: number) {
    const staff = await this.staffRepo.findOne({
      where: { id, user: { id: userId } },
    });
    if (!staff) throw new NotFoundException('Membre du staff introuvable');

    await this.staffRepo.remove(staff);
    this.logger.log(`Staff member removed: ${id}`);
    return { message: 'Membre du staff supprimé avec succès' };
  }

  // Méthode pour trouver un membre du staff par son ID utilisateur
  async findByUserId(userId: number): Promise<Staff | null> {
    return this.staffRepo.findOne({
      where: { user: { id: userId } },
      // Ajoutez des relations si nécessaire, par exemple pour charger l'utilisateur lui-même
      // relations: ['user'], 
    });
  }
}
