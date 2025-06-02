// src/security/hash.service.ts
import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcrypt';

@Injectable()
export class HashService {
  private readonly rounds: number;

  constructor(private readonly config: ConfigService) {
    const r = this.config.get<number>('BCRYPT_SALT_ROUNDS');
    const rounds = r ?? 10;
    if (!Number.isInteger(rounds) || rounds < 1) {
      throw new Error('Rounds must be a positive integer');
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
