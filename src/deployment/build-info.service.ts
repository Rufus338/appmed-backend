// src/deployment/build-info.service.ts
// ✅ Identité du build : version applicative + empreinte du code compilé.
// Sert à détecter, côté cloud, une installation dont le binaire a été modifié.
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash } from 'crypto';
import * as fs from 'fs';
import * as path from 'path';

export interface BuildInfo {
  version: string;
  fingerprint: string;
}

const HASHED_EXTENSIONS = new Set(['.js', '.json', '.cjs', '.mjs']);

@Injectable()
export class BuildInfoService {
  private readonly logger = new Logger(BuildInfoService.name);
  private cached: BuildInfo | null = null;

  constructor(private readonly configService: ConfigService) {}

  getBuildInfo(): BuildInfo {
    if (this.cached) {
      return this.cached;
    }

    this.cached = {
      version: this.resolveVersion(),
      fingerprint: this.resolveFingerprint(),
    };

    return this.cached;
  }

  private resolveVersion(): string {
    const fromEnv = this.configService.get<string>('MEDIQORA_APP_VERSION');
    if (fromEnv && fromEnv.trim()) {
      return fromEnv.trim().slice(0, 40);
    }

    try {
      const packagePath = path.join(process.cwd(), 'package.json');
      const parsed = JSON.parse(fs.readFileSync(packagePath, 'utf8')) as {
        version?: unknown;
      };
      if (typeof parsed.version === 'string' && parsed.version.trim()) {
        return parsed.version.trim().slice(0, 40);
      }
    } catch {
      // package.json absent : on continue avec la valeur par défaut.
    }

    return 'unknown';
  }

  private resolveFingerprint(): string {
    const fromEnv = this.configService.get<string>(
      'MEDIQORA_BUILD_FINGERPRINT',
    );
    if (fromEnv && fromEnv.trim()) {
      return fromEnv.trim().slice(0, 128);
    }

    try {
      const distDir = path.join(process.cwd(), 'dist');
      if (!fs.existsSync(distDir)) {
        return 'unavailable';
      }

      const files = this.collectFiles(distDir).sort();
      const hash = createHash('sha256');
      for (const file of files) {
        hash.update(path.relative(distDir, file));
        hash.update(fs.readFileSync(file));
      }

      return hash.digest('hex');
    } catch (error) {
      this.logger.warn(
        `Calcul de l'empreinte de build impossible: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      return 'unavailable';
    }
  }

  private collectFiles(dir: string): string[] {
    const result: string[] = [];
    let entries: fs.Dirent[];

    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return result;
    }

    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        result.push(...this.collectFiles(fullPath));
        continue;
      }
      if (HASHED_EXTENSIONS.has(path.extname(entry.name).toLowerCase())) {
        result.push(fullPath);
      }
    }

    return result;
  }
}
