import { Injectable } from '@nestjs/common';
import { BasePolicy, PolicyContext } from './base.policy';
import { StaffRole } from '../../staff/staff.entity';
import { UserRole } from '../../user/user.entity';

@Injectable()
export class PatientPolicy extends BasePolicy {
  async can(context: PolicyContext): Promise<boolean> {
    const { actor, resource, action } = context;

    switch (action) {
      case 'create':
        return this.canCreate(context);

      case 'read':
        return this.canRead(context);

      case 'update':
        return this.canUpdate(context);

      case 'delete':
        return this.canDelete(context);

      case 'transfer':
        return this.canTransfer(context);

      case 'export':
        return this.canExport(context);

      default:
        return false;
    }
  }

  private canCreate(context: PolicyContext): boolean {
    const { actor } = context;

    // Les Users admin peuvent créer
    if (this.isUser(actor) && actor.role === UserRole.ADMIN) {
      return true;
    }

    // Les Staff avec certains rôles peuvent créer
    if (this.isStaff(actor)) {
      return this.hasRole(actor, [
        StaffRole.MEDECIN,
        StaffRole.SECRETAIRE,
        StaffRole.ADMIN_LOCAL,
      ]);
    }

    return false;
  }

  private canRead(context: PolicyContext): boolean {
    const { actor, resource } = context;

    // Vérifier la propriété
    if (!this.isOwner(actor, resource)) {
      return false;
    }

    // Vérifier l'archivage
    if (
      resource.isArchived &&
      !this.hasRole(actor, [StaffRole.ADMIN_LOCAL, UserRole.ADMIN])
    ) {
      return false;
    }

    return true;
  }

  private canUpdate(context: PolicyContext): boolean {
    const { actor, resource } = context;

    // Vérifier la propriété
    if (!this.isOwner(actor, resource)) {
      return false;
    }

    // Les secrétaires ont des limitations
    if (this.isStaff(actor) && actor.role === StaffRole.SECRETAIRE) {
      const allowedFields = ['address', 'phone', 'allergies'];
      const updateFields = Object.keys(context.params?.updateData || {});

      return updateFields.every((field) => allowedFields.includes(field));
    }

    // Les médecins et admins peuvent tout modifier
    return this.hasRole(actor, [
      StaffRole.MEDECIN,
      StaffRole.ADMIN_LOCAL,
      UserRole.ADMIN,
    ]);
  }

  private canDelete(context: PolicyContext): boolean {
    const { actor, resource } = context;

    // Vérifier la propriété
    if (!this.isOwner(actor, resource)) {
      return false;
    }

    // Seuls certains rôles peuvent archiver
    return this.hasRole(actor, [
      StaffRole.MEDECIN,
      StaffRole.ADMIN_LOCAL,
      UserRole.ADMIN,
    ]);
  }

  private canTransfer(context: PolicyContext): boolean {
    const { actor, resource } = context;

    // Vérifier la propriété
    if (!this.isOwner(actor, resource)) {
      return false;
    }

    // Seuls médecins et admins peuvent transférer
    return this.hasRole(actor, [
      StaffRole.MEDECIN,
      StaffRole.ADMIN_LOCAL,
      UserRole.ADMIN,
    ]);
  }

  private canExport(context: PolicyContext): boolean {
    const { actor } = context;

    // Tous les staff sauf laborantins peuvent exporter
    if (this.isStaff(actor)) {
      return actor.role !== StaffRole.LABO;
    }

    // Les admins peuvent exporter
    return this.hasRole(actor, [UserRole.ADMIN]);
  }
}
