// src/deployment/install-fingerprint.service.ts
// Empreinte d'installation stable : évite de dépendre uniquement du MAC,
// du hostname ou de l'IP (valeurs qui changent légitimement).
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, randomBytes } from 'crypto';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

@Injectable()
export class InstallFingerprintService {
  private readonly logger = new Logger(InstallFingerprintService.name);
  private cached: string | null = null;

  constructor(private readonly configService: ConfigService) {}

  computeFingerprint(): string {
    if (this.cached) {
      return this.cached;
    }

    // 1. Valeur explicite fournie par MediQora lors de l'installation.
    const explicit = this.configService.get<string>(
      'MEDIQORA_INSTALLATION_FINGERPRINT',
    );
    if (explicit && explicit.trim()) {
      this.cached = explicit.trim();
      return this.cached;
    }

    // 2. Combinaison de signaux relativement stables.
    const parts: string[] = [
      `platform:${os.platform()}`,
      `arch:${os.arch()}`,
      `host:${os.hostname()}`,
    ];

    const machineId = this.readMachineId();
    if (machineId) {
      parts.push(`machine:${machineId}`);
    }

    const salt = this.getOrCreateSalt();
    if (salt) {
      parts.push(`salt:${salt}`);
    }

    this.cached = createHash('sha256').update(parts.join('|')).digest('hex');
    return this.cached;
  }

  private readMachineId(): string | null {
    const candidates = [
      '/etc/machine-id',
      '/var/lib/dbus/machine-id',
      '/sys/class/dmi/id/product_uuid',
    ];

    for (const file of candidates) {
      try {
        const value = fs.readFileSync(file, 'utf8').trim();
        if (value) {
          return value;
        }
      } catch {
        // Fichier absent ou non lisible : signal suivant.
      }
    }

    return null;
  }

  private getOrCreateSalt(): string | null {
    const envSalt = this.configService.get<string>('MEDIQORA_INSTANCE_SALT');
    if (envSalt && envSalt.trim()) {
      return envSalt.trim();
    }

    const dir =
      this.configService.get<string>('MEDIQORA_DATA_DIR') ||
      path.join(process.cwd(), 'data');
    const file = path.join(dir, 'instance-salt');

    try {
      if (fs.existsSync(file)) {
        const value = fs.readFileSync(file, 'utf8').trim();
        if (value) {
          return value;
        }
      }

      fs.mkdirSync(dir, { recursive: true });
      const salt = randomBytes(32).toString('hex');
      fs.writeFileSync(file, salt, { mode: 0o600 });
      return salt;
    } catch (error) {
      this.logger.warn(
        `Impossible de lire/créer le sel d'instance: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      return null;
    }
  }
}
