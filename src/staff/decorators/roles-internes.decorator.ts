// 📁 src/staff/decorators/roles-internes.decorator.ts
import { SetMetadata } from '@nestjs/common';
import { StaffRole } from '../entities/membership-role.entity';

export const RolesInternes = (...roles: StaffRole[]) => {
  roles.forEach((role) => {
    if (!Object.values(StaffRole).includes(role)) {
      throw new Error(`Invalid role: ${role}`);
    }
  });
  return SetMetadata('rolesInternes', roles);
};
