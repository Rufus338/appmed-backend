// src/security/hash.service.ts
import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcrypt';

@Injectable()
export class HashService {
  private readonly rounds: number;

  constructor(private readonly config: ConfigService) {
    const r = this.config.get<number>('BCRYPT_SALT_ROUNDS');
    const rounds = r ?? 12; // ✅ SÉCURITÉ: minimum 12 rounds pour application médicale
    if (!Number.isInteger(rounds) || rounds < 10) {
      throw new Error('Rounds must be an integer >= 10 for adequate security');
    }
    this.rounds = rounds;
  }

  async hash(password: string): Promise<string> {
    try {
      return await bcrypt.hash(password, this.rounds);
    } catch {
      throw new InternalServerErrorException('Échec du hachage');
    }
  }

  async compare(password: string, hash: string): Promise<boolean> {
    try {
      return await bcrypt.compare(password, hash);
    } catch {
      throw new InternalServerErrorException('Échec de la comparaison');
    }
  }
}
