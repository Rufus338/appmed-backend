import { Controller, Post, Body, Get, UseGuards, Param, ParseIntPipe, UseInterceptors, Query } from '@nestjs/common';
import {
  ApiTags,
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
} from '@nestjs/swagger';
import { UserService } from './user.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UserResponseDto } from './dto/user-response.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { UserRole } from '../user/user.entity';
import { GetUser } from '../auth/decorators/get-user.decorator';
import { CacheInterceptor, CacheKey, CacheTTL } from '@nestjs/cache-manager';
import { GetUsersDto } from './dto/get-users.dto';
import { PaginatedResponse } from '../common/dto/pagination-query.dto';

@ApiTags('Users')
@Controller('users')
@UseGuards(JwtAuthGuard, RolesGuard)
export class UserController {
  constructor(private readonly userService: UserService) {}

  @Post()
  @ApiOperation({ summary: 'Créer un nouvel utilisateur' })
  @ApiResponse({ status: 201, type: UserResponseDto })
  async register(@Body() dto: CreateUserDto): Promise<UserResponseDto> {
    try {
      return await this.userService.create(dto);
    } catch (error) {
      console.error('Error creating user:', error);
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
      console.error('Error fetching user profile:', error);
      throw error;
    }
  }

  @Get()
  @Roles(UserRole.ADMIN)
  @UseInterceptors(CacheInterceptor)
  @CacheKey('all_users')
  @CacheTTL(600)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Lister tous les utilisateurs (ADMIN)' })
  @ApiResponse({ 
    status: 200, 
    description: 'Liste paginée des utilisateurs',
    type: () => ({ data: [UserResponseDto], meta: { total: Number, page: Number, limit: Number, totalPages: Number } })
  })
  async getAllUsers(@Query() query: GetUsersDto): Promise<PaginatedResponse<UserResponseDto>> {
    return this.userService.getAllUsers(query);
  }

  @Get(':id')
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Récupérer un utilisateur par ID' })
  @ApiResponse({ status: 200, type: UserResponseDto })
  async getById(@Param('id', ParseIntPipe) id: number): Promise<UserResponseDto> {
    try {
      return await this.userService.getById(id);
    } catch (error) {
      console.error('Error fetching user by ID:', error);
      throw error;
    }
  }
}
