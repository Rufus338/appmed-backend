import { Injectable } from '@nestjs/common';
import { User } from '../../user/user.entity';
import { Staff } from '../../staff/staff.entity';

export type Actor = User | Staff;

export interface PolicyContext {
  actor: Actor;
  resource?: any;
  action: string;
  params?: Record<string, any>;
}

@Injectable()
export abstract class BasePolicy {
  /**
   * Vérifie si l'acteur peut effectuer l'action
   */
  abstract can(context: PolicyContext): boolean | Promise<boolean>;

  /**
   * Vérifie si l'acteur est un User
   */
  protected isUser(actor: Actor): actor is User {
    return 'username' in actor && 'country' in actor;
  }

  /**
   * Vérifie si l'acteur est un Staff
   */
  protected isStaff(actor: Actor): actor is Staff {
    return 'nom' in actor && 'role' in actor;
  }

  /**
   * Vérifie si l'acteur est propriétaire de la ressource
   */
  protected isOwner(actor: Actor, resource: any): boolean {
    if (this.isUser(actor)) {
      return resource.userId === actor.id || resource.user?.id === actor.id;
    }

    if (this.isStaff(actor)) {
      return (
        resource.userId === actor.user.id || resource.user?.id === actor.user.id
      );
    }

    return false;
  }

  /**
   * Vérifie si l'acteur a l'un des rôles spécifiés
   */
  protected hasRole(actor: Actor, roles: string[]): boolean {
    if (this.isUser(actor)) {
      return roles.includes(actor.role);
    }

    if (this.isStaff(actor)) {
      return roles.includes(actor.role);
    }

    return false;
  }

  /**
   * Combine plusieurs vérifications avec AND
   */
  protected and(...checks: boolean[]): boolean {
    return checks.every((check) => check === true);
  }

  /**
   * Combine plusieurs vérifications avec OR
   */
  protected or(...checks: boolean[]): boolean {
    return checks.some((check) => check === true);
  }
}
