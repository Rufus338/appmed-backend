import { Module, Global } from '@nestjs/common';
import { PermissionsService } from './permissions.service';
import { PermissionsGuard, SimplePermissionsGuard } from './guards/permissions.guard';
import { StaffContextAdapter } from './adapters/staff-context.adapter';

@Global()
@Module({
  providers: [
    PermissionsService,
    PermissionsGuard,
    SimplePermissionsGuard,
    StaffContextAdapter,
  ],
  exports: [
    PermissionsService,
    PermissionsGuard,
    SimplePermissionsGuard,
    StaffContextAdapter,
  ],
})
export class PermissionsModule {} 