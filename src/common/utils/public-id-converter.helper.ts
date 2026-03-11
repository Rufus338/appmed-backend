/**
 * Helper pour convertir publicId (UUID) en id (number) pour les relations backend
 * 
 * Ce helper permet une transition progressive vers les UUIDs publics
 * tout en gardant la compatibilité avec les IDs numériques existants.
 */

import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../../user/user.entity';
import { Staff } from '../../staff/staff.entity';

@Injectable()
export class PublicIdConverter {
  constructor(
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(Staff)
    private readonly staffRepo: Repository<Staff>,
  ) {}

  /**
   * Convertir un publicId (UUID) en id (number) pour un User
   * Si l'input est déjà un nombre, le retourner tel quel
   */
  async convertUserPublicIdToId(
    input: string | number | undefined,
    tenantId?: number,
  ): Promise<number | null> {
    if (!input) return null;
    
    // Si c'est déjà un nombre, le retourner
    if (typeof input === 'number') {
      return input;
    }

    // Si c'est une string qui ressemble à un nombre, essayer de la convertir
    if (typeof input === 'string' && /^\d+$/.test(input)) {
      return parseInt(input, 10);
    }

    // Sinon, c'est probablement un UUID (publicId)
    const where: any = { publicId: input };
    if (tenantId) {
      where.id = tenantId; // Isolation tenant
    }

    const user = await this.userRepo.findOne({
      where,
      select: ['id'],
    });

    return user?.id || null;
  }

  /**
   * Convertir un publicId (UUID) en id (number) pour un Staff
   * Si l'input est déjà un nombre, le retourner tel quel
   */
  async convertStaffPublicIdToId(
    input: string | number | undefined,
    tenantId?: number,
  ): Promise<number | null> {
    if (!input) return null;
    
    // Si c'est déjà un nombre, le retourner
    if (typeof input === 'number') {
      return input;
    }

    // Si c'est une string qui ressemble à un nombre, essayer de la convertir
    if (typeof input === 'string' && /^\d+$/.test(input)) {
      return parseInt(input, 10);
    }

    // Sinon, c'est probablement un UUID (publicId)
    const where: any = { publicId: input };
    if (tenantId) {
      where.user = { id: tenantId }; // Isolation tenant
    }

    const staff = await this.staffRepo.findOne({
      where,
      select: ['id'],
    });

    return staff?.id || null;
  }

  /**
   * Convertir plusieurs publicIds en ids pour des Staffs
   */
  async convertStaffPublicIdsToIds(
    inputs: (string | number | undefined)[],
    tenantId?: number,
  ): Promise<number[]> {
    const ids: number[] = [];
    
    for (const input of inputs) {
      const id = await this.convertStaffPublicIdToId(input, tenantId);
      if (id !== null) {
        ids.push(id);
      }
    }
    
    return ids;
  }
}

