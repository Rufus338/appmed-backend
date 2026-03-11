import {
  Injectable,
  NotFoundException,
  UnauthorizedException,
  ConflictException,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Staff } from './staff.entity';
import { CreateStaffDto } from './dto/create-staff.dto';
import { UpdateStaffDto } from './dto/update-staff.dto';
import { StaffResponseDto } from './dto/staff-response.dto';
import { LoginStaffDto } from './dto/login-staff.dto';
import { JwtService } from '@nestjs/jwt';
import { plainToInstance } from 'class-transformer';
import { HashService } from '../security/hash.service';
import { StaffJwtPayload } from './staff-auth.unified.strategy';

@Injectable()
export class ImprovedStaffService {
  private readonly logger = new Logger(ImprovedStaffService.name);

  constructor(
    @InjectRepository(Staff)
    private readonly staffRepo: Repository<Staff>,
    private readonly jwtService: JwtService,
    private readonly hashService: HashService,
  ) {}

  /**
   * DEPRECATED - Use InvitationService.createInvitation() instead for Phase 6
   *
   * This method is kept for backward compatibility only.
   * The new workflow uses 3-step invitation process:
   * 1. Admin creates invitation (email + roles only)
   * 2. Staff accepts and creates password
   * 3. Staff completes personal data (prenom, nom, etc.)
   */
  async create(dto: CreateStaffDto, creatorStaffId: number) {
    this.logger.warn(
      'ImprovedStaffService.create() is deprecated. Use InvitationService.createInvitation() for Phase 6 workflow',
    );
    throw new Error(
      'Deprecated method. Use InvitationService.createInvitation() instead',
    );
  }

  /**
   * Connexion du staff avec token JWT cohérent
   */
  async login(dto: LoginStaffDto) {
    const staff = await this.staffRepo.findOne({
      where: { email: dto.email },
      relations: ['user'],
    });

    if (!staff) {
      this.logger.warn(
        `Tentative de connexion avec email inexistant: ${dto.email}`,
      );
      throw new NotFoundException('Compte introuvable');
    }

    if (!staff.user) {
      this.logger.error(`Staff ${staff.id} n'est pas associé à une structure`);
      throw new UnauthorizedException('Compte non associé à une structure');
    }

    const isPasswordValid = await this.hashService.compare(
      dto.password,
      staff.password,
    );
    if (!isPasswordValid) {
      this.logger.warn(`Mot de passe incorrect pour staff: ${staff.email}`);
      throw new UnauthorizedException('Mot de passe incorrect');
    }

    // Payload JWT cohérent avec la nouvelle structure
    const payload: StaffJwtPayload = {
      sub: staff.id, // Staff ID (cohérent avec auth principal)
      staffRole: staff.role, // Rôle du staff
      structureId: staff.user.id, // ID de la structure
      type: 'staff', // Type de token
    };

    const accessToken = this.jwtService.sign(payload);

    this.logger.log(
      `Connexion réussie pour staff: ${staff.email} (ID: ${staff.id})`,
    );

    return {
      access_token: accessToken,
      token_type: 'Bearer',
      expires_in: 3600, // 1 heure
      staff: plainToInstance(StaffResponseDto, staff, {
        excludeExtraneousValues: true,
      }),
      structure: {
        id: staff.user.id,
        name: staff.user.name,
        email: staff.user.email,
      },
    };
  }

  /**
   * Trouver un staff par ID avec relations
   */
  async findById(id: number): Promise<Staff | null> {
    return this.staffRepo.findOne({
      where: { id },
      relations: ['user'],
    });
  }

  /**
   * Trouver tous les membres du staff d'une structure
   */
  async findAllByStructure(structureId: number) {
    const staffList = await this.staffRepo.find({
      where: { user: { id: structureId } },
      relations: ['user'],
    });

    return {
      message: 'Liste des membres du staff',
      data: plainToInstance(StaffResponseDto, staffList, {
        excludeExtraneousValues: true,
      }),
    };
  }

  /**
   * Mettre à jour un membre du staff
   */
  async update(id: number, dto: UpdateStaffDto, requesterStaffId: number) {
    // Vérifier que le requester peut modifier ce staff
    const requester = await this.findById(requesterStaffId);
    if (!requester) {
      throw new UnauthorizedException('Staff requester non trouvé');
    }

    const staff = await this.staffRepo.findOne({
      where: {
        id,
        user: { id: requester.user.id },
      },
      relations: ['user'],
    });

    if (!staff) {
      throw new NotFoundException(
        'Membre du staff introuvable dans votre structure',
      );
    }

    // Vérifier les permissions (seuls ADMIN_LOCAL peuvent modifier)
    if (requester.role !== 'ADMIN_LOCAL' && requester.id !== staff.id) {
      throw new UnauthorizedException(
        'Permissions insuffisantes pour modifier ce staff',
      );
    }

    if (dto.password) {
      dto.password = await this.hashService.hash(dto.password);
    }

    Object.assign(staff, dto);
    const updated = await this.staffRepo.save(staff);

    this.logger.log(
      `Staff member updated: ${updated.id} by ${requesterStaffId}`,
    );

    return {
      message: 'Membre du staff mis à jour avec succès',
      data: plainToInstance(StaffResponseDto, updated, {
        excludeExtraneousValues: true,
      }),
    };
  }

  /**
   * Supprimer un membre du staff
   */
  async remove(id: number, requesterStaffId: number) {
    const requester = await this.findById(requesterStaffId);
    if (!requester) {
      throw new UnauthorizedException('Staff requester non trouvé');
    }

    const staff = await this.staffRepo.findOne({
      where: {
        id,
        user: { id: requester.user.id },
      },
    });

    if (!staff) {
      throw new NotFoundException(
        'Membre du staff introuvable dans votre structure',
      );
    }

    // Vérifier les permissions
    if (requester.role !== 'ADMIN_LOCAL') {
      throw new UnauthorizedException(
        'Seuls les ADMIN_LOCAL peuvent supprimer des membres du staff',
      );
    }

    await this.staffRepo.remove(staff);
    this.logger.log(`Staff member removed: ${id} by ${requesterStaffId}`);

    return { message: 'Membre du staff supprimé avec succès' };
  }

  /**
   * Méthode pour compatibilité avec l'ancien système
   * @deprecated Utiliser findById à la place
   */
  async findByUserId(userId: number): Promise<Staff | null> {
    this.logger.warn('findByUserId is deprecated, use findById instead');
    return this.staffRepo.findOne({
      where: { user: { id: userId } },
      relations: ['user'],
    });
  }
}
