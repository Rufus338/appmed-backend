import {
  Body,
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  UseGuards,
  ParseIntPipe,
} from '@nestjs/common';
import { StaffService } from './staff.service';
import { CreateStaffDto } from './dto/create-staff.dto';
import { LoginStaffDto } from './dto/login-staff.dto';
import { UpdateStaffDto } from './dto/update-staff.dto';
import { GetUser } from '../auth/decorators/get-user.decorator';
import { User } from '../user/user.entity';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { StaffGuard } from './staff.guard';
import { RolesInternes } from './decorators/roles-internes.decorator';
import { StaffRole } from './staff.entity';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiTags,
  ApiParam,
} from '@nestjs/swagger';

@ApiTags('Staff')
@Controller('staff')
export class StaffController {
  constructor(private readonly staffService: StaffService) {}

  // 🔐 Enregistrement d'un sous-compte (exécuté par la structure connectée)
  @Post('register')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT')
  @ApiOperation({ summary: 'Créer un sous-compte (staff) dans une structure' })
  create(@Body() dto: CreateStaffDto, @GetUser() user: User) {
    return this.staffService.create(dto, user);
  }

  // 🔑 Connexion du staff (médecin, secrétaire, etc.)
  @Post('login')
  @ApiOperation({ summary: "Connexion d'un sous-compte (staff)" })
  login(@Body() dto: LoginStaffDto) {
    return this.staffService.login(dto);
  }

  // 📋 Liste des membres de la structure connectée
  @Get()
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT')
  @ApiOperation({
    summary: 'Lister les membres du staff de la structure connectée',
  })
  findAll(@GetUser() user: User) {
    return this.staffService.findAllByUser(user.id);
  }

  // ✏️ Modifier les infos ou rôle d'un membre du staff
  @Patch(':id')
  @UseGuards(StaffGuard)
  @RolesInternes(StaffRole.ADMIN_LOCAL)
  @ApiBearerAuth('JWT')
  @ApiParam({ name: 'id', type: Number })
  @ApiOperation({
    summary: 'Modifier le rôle ou les infos d\'un membre du staff',
  })
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateStaffDto,
    @GetUser() user: User,
  ) {
    return this.staffService.update(id, dto, user.id);
  }

  // ❌ Supprimer un membre du staff (soft delete)
  @Delete(':id')
  @UseGuards(StaffGuard)
  @RolesInternes(StaffRole.ADMIN_LOCAL)
  @ApiBearerAuth('JWT')
  @ApiParam({ name: 'id', type: Number })
  @ApiOperation({ summary: 'Supprimer un membre du staff (désactivation)' })
  remove(@Param('id', ParseIntPipe) id: number, @GetUser() user: User) {
    return this.staffService.remove(id, user.id);
  }
}
