import {
  Controller,
  Post,
  Body,
  Get,
  Patch,
  Delete,
  Param,
  ParseIntPipe,
  UseInterceptors,
  Query,
  UploadedFile,
  BadRequestException,
  Logger,
  Req,
  UseGuards,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import {
  ApiTags,
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiConsumes,
  ApiBody,
} from '@nestjs/swagger';
import * as path from 'path';
import { UserService } from './user.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UserResponseDto } from './dto/user-response.dto';
import { UpdateStructureDto } from './dto/update-structure.dto';
import { GetUser } from '../auth/decorators/get-user.decorator';
import { CacheInterceptor, CacheKey, CacheTTL } from '@nestjs/cache-manager';
import { GetUsersDto } from './dto/get-users.dto';
import { PaginatedResponse } from '../common/dto/pagination-query.dto';
import { AdminLocalStructureGuard } from './guards/admin-local-structure.guard';
import { RequiredRoles } from '../security/guards/role-based.guard';
import { GetMembership } from '../staff/decorators/get-membership.decorator';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { UseStaffGuards } from '../staff/decorators/use-staff-guards.decorator';
import { USER_MANAGEMENT_ROLES } from '../staff/permissions/role-groups';
import { validateFileMagicBytes } from '../common/utils/file-validation.util';

@ApiTags('Users')
@Controller('users')
@UseStaffGuards()
export class UserController {
  private readonly logger = new Logger(UserController.name);

  constructor(private readonly userService: UserService) {}

  @Post()
  @RequiredRoles(...USER_MANAGEMENT_ROLES)
  @ApiOperation({ summary: 'Créer un nouvel utilisateur' })
  @ApiResponse({ status: 201, type: UserResponseDto })
  async register(@Body() dto: CreateUserDto): Promise<UserResponseDto> {
    try {
      return await this.userService.create(dto);
    } catch (error) {
      this.logger.error(
        'Error creating user:',
        error instanceof Error ? error.stack : error,
      );
      throw error;
    }
  }

  @Get('me')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Récupérer son profil' })
  @ApiResponse({ status: 200, type: UserResponseDto })
  async profile(@GetUser() user: { userId: number }): Promise<UserResponseDto> {
    try {
      return await this.userService.getById(user.userId);
    } catch (error) {
      this.logger.error(
        'Error fetching user profile:',
        error instanceof Error ? error.stack : error,
      );
      throw error;
    }
  }

  @Get()
  @RequiredRoles(...USER_MANAGEMENT_ROLES)
  @UseInterceptors(CacheInterceptor)
  @CacheKey('all_users')
  @CacheTTL(600)
  @ApiBearerAuth()
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Lister les utilisateurs' })
  @ApiResponse({
    status: 200,
    description: 'Liste paginée des utilisateurs',
    type: () => ({
      data: [UserResponseDto],
      meta: { total: Number, page: Number, limit: Number, totalPages: Number },
    }),
  })
  async findAll(
    @Query() query: GetUsersDto,
    @GetMembership() membership: StaffMembership,
    @GetUser() user: any,
  ): Promise<PaginatedResponse<UserResponseDto>> {
    // ✅ PROPRIÉTAIRE PLATEFORME (GLOBAL ADMIN) : Accès à toutes les structures
    // ✅ PROPRIÉTAIRE STRUCTURE (USER) : Accès uniquement à sa propre structure
    const structureFilter =
      user?.role === 'admin' ? undefined : membership.structureId;

    return this.userService.getAllUsers(query, structureFilter);
  }

  @Get(':id')
  @RequiredRoles(...USER_MANAGEMENT_ROLES)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Récupérer un utilisateur par ID' })
  @ApiResponse({ status: 200, type: UserResponseDto })
  async getById(
    @Param('id', ParseIntPipe) id: number,
  ): Promise<UserResponseDto> {
    try {
      return await this.userService.getById(id);
    } catch (error) {
      this.logger.error(
        'Error fetching user by ID:',
        error instanceof Error ? error.stack : error,
      );
      throw error;
    }
  }

  /**
   * 🏥 ENDPOINT SÉCURISÉ: Mise à jour des informations de structure
   *
   * Permissions:
   * ✅ Accessible uniquement par ADMIN_HOPITAL
   * ✅ L'admin ne peut modifier que SA propre structure
   * ❌ Tous les autres rôles sont refusés
   *
   * Guards appliqués:
   * 1. SecureAuthGuard + MembershipGuard: vérifie membership actif
   * 2. AdminLocalStructureGuard: vérifie rôle ADMIN_HOPITAL + propriété structure
   */
  @Patch(':id/structure')
  @RequiredRoles(...USER_MANAGEMENT_ROLES)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Mettre à jour les informations de structure (Admin uniquement)',
    description:
      'Permet à un administrateur d’hôpital de mettre à jour les informations de sa propre structure hospitalière. ' +
      'Seul le rôle ADMIN_HOPITAL peut effectuer cette action, et uniquement sur la structure à laquelle il appartient.',
  })
  @ApiResponse({
    status: 200,
    description: 'Informations de structure mises à jour avec succès',
    type: UserResponseDto,
  })
  @ApiResponse({
    status: 401,
    description: 'Non authentifié',
  })
  @ApiResponse({
    status: 403,
    description:
      'Accès refusé - Seul un ADMIN_HOPITAL peut modifier sa propre structure',
  })
  @ApiResponse({
    status: 404,
    description: 'Structure introuvable',
  })
  async updateStructure(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateStructureDto,
    @GetMembership() membership: StaffMembership,
    @Req() request: any,
  ): Promise<UserResponseDto> {
    return await this.userService.updateStructureInfo(
      id,
      dto,
      membership.id,
      request,
    );
  }

  // ========================================
  // GESTION PHOTO DE PROFIL
  // ========================================

  @Post(':id/profile-photo')
  @RequiredRoles(...USER_MANAGEMENT_ROLES)
  @UseGuards(AdminLocalStructureGuard)
  @UseInterceptors(
    FileInterceptor('photo', {
      storage: diskStorage({
        destination: './uploads/profile-photos',
        filename: (req, file, cb) => {
          const uniqueSuffix =
            Date.now() + '-' + Math.round(Math.random() * 1e9);
          const ext = path.extname(file.originalname);
          cb(null, `profile-${uniqueSuffix}${ext}`);
        },
      }),
      limits: {
        fileSize: 5 * 1024 * 1024, // 5 MB
      },
      fileFilter: (req, file, cb) => {
        // ✅ HAUTE #9: Validation stricte des fichiers uploadés
        const allowedMimeTypes = [
          'image/jpeg',
          'image/jpg',
          'image/png',
          'image/webp',
        ];
        const allowedExtensions = ['.jpg', '.jpeg', '.png', '.webp'];

        // Vérifier le type MIME
        if (!allowedMimeTypes.includes(file.mimetype)) {
          return cb(
            new BadRequestException(
              'Seuls les fichiers JPEG, PNG et WebP sont autorisés',
            ),
            false,
          );
        }

        // Vérifier l'extension
        const ext = path.extname(file.originalname).toLowerCase();
        if (!allowedExtensions.includes(ext)) {
          return cb(
            new BadRequestException('Extension de fichier non autorisée'),
            false,
          );
        }

        // Vérifier la taille (déjà dans limits, mais double vérification)
        if (file.size > 5 * 1024 * 1024) {
          return cb(
            new BadRequestException('Fichier trop volumineux (max 5 MB)'),
            false,
          );
        }

        cb(null, true);
      },
    }),
  )
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Uploader une photo de profil pour la structure',
    description: 'Seul un ADMIN_HOPITAL peut uploader la photo de sa structure',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        photo: {
          type: 'string',
          format: 'binary',
          description: 'Fichier image (JPEG, PNG, WebP - max 5 MB)',
        },
      },
    },
  })
  @ApiResponse({
    status: 200,
    description: 'Photo uploadée avec succès',
    type: UserResponseDto,
  })
  @ApiResponse({
    status: 400,
    description: 'Fichier invalide (taille ou type)',
  })
  @ApiResponse({
    status: 403,
    description:
      'Accès refusé - Seul un ADMIN_HOPITAL peut modifier sa structure',
  })
  async uploadProfilePhoto(
    @Param('id', ParseIntPipe) id: number,
    @UploadedFile() file: Express.Multer.File,
  ): Promise<UserResponseDto> {
    if (!file) {
      throw new BadRequestException('Aucun fichier fourni');
    }

    // ✅ SÉCURITÉ: Validation des magic bytes du fichier
    if (file.buffer) {
      validateFileMagicBytes(file.buffer, file.mimetype);
    }

    // Construire l'URL de la photo
    const photoUrl = `/uploads/profile-photos/${file.filename}`;

    // Mettre à jour la base de données
    return await this.userService.updateProfilePhoto(id, photoUrl);
  }

  @Delete(':id/profile-photo')
  @RequiredRoles(...USER_MANAGEMENT_ROLES)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Supprimer la photo de profil de la structure',
    description: 'Seul un admin peut supprimer la photo de sa structure',
  })
  @ApiResponse({
    status: 200,
    description: 'Photo supprimée avec succès',
    type: UserResponseDto,
  })
  @ApiResponse({
    status: 403,
    description:
      'Accès refusé - Seul un ADMIN_HOPITAL peut modifier sa structure',
  })
  async deleteProfilePhoto(
    @Param('id', ParseIntPipe) id: number,
  ): Promise<UserResponseDto> {
    return await this.userService.deleteProfilePhoto(id);
  }
}
