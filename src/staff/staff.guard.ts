// 📁 src/staff/guards/staff.guard.ts
import {
    CanActivate,
    ExecutionContext,
    Injectable,
    UnauthorizedException,
  } from '@nestjs/common';
  import { Reflector } from '@nestjs/core';
  import { JwtService } from '@nestjs/jwt';
  import { Staff, StaffRole } from './staff.entity';
  import { UserRole } from '../user/user.entity';
  import { StaffService } from './staff.service';
  
  @Injectable()
  export class StaffGuard implements CanActivate {
    constructor(
      private jwtService: JwtService,
      private reflector: Reflector,
      private staffService: StaffService,
    ) {}
  
    async canActivate(context: ExecutionContext): Promise<boolean> {
      const request = context.switchToHttp().getRequest();
      const authHeader = request.headers.authorization;
  
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        throw new UnauthorizedException('Token manquant');
      }
  
      const token = authHeader.split(' ')[1];
      try {
        const jwtPayload = await this.jwtService.verifyAsync(token);
        
        request.user = { 
          userId: jwtPayload.sub, 
          role: jwtPayload.role,
        };
  
        if (request.user.role === UserRole.ADMIN) {
          return true;
        }
  
        const requiredStaffRoles = this.reflector.get<StaffRole[]>('rolesInternes', context.getHandler());
        
        if (!requiredStaffRoles || requiredStaffRoles.length === 0) {
          const staffMember = await this.staffService.findByUserId(request.user.userId);
          if (!staffMember) {
            throw new UnauthorizedException('Utilisateur non trouvé en tant que membre du personnel.');
          }
          request.staff = staffMember;
          return true;
        }
  
        const staffMember = await this.staffService.findByUserId(request.user.userId);
        if (!staffMember) {
          throw new UnauthorizedException('Utilisateur non trouvé en tant que membre du personnel, ou rôle de staff non assigné.');
        }
        request.staff = staffMember;
  
        if (!requiredStaffRoles.includes(staffMember.role)) {
          throw new UnauthorizedException('Rôle de personnel non autorisé pour cette ressource.');
        }
  
        return true;
      } catch (e) {
        if (e instanceof UnauthorizedException) {
          throw e;
        }
        console.error("Error in StaffGuard:", e);
        throw new UnauthorizedException('Token invalide ou erreur interne du garde.');
      }
    }
  }
  