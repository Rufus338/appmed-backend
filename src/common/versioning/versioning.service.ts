import { Injectable, Inject, Logger } from '@nestjs/common';
import { Request } from 'express';
import { VERSIONING_OPTIONS } from './versioning.constants';
import { VersioningOptions } from './versioning.module';

@Injectable()
export class VersioningService {
  private readonly logger = new Logger(VersioningService.name);

  constructor(@Inject(VERSIONING_OPTIONS) private options: VersioningOptions) {}

  /**
   * Extrait la version de la requête
   */
  extractVersion(request: Request): string {
    // 1. Vérifier dans le header
    if (this.options.headerName) {
      const headerVersion = request.headers[
        this.options.headerName.toLowerCase()
      ] as string;
      if (headerVersion) {
        return this.normalizeVersion(headerVersion);
      }
    }

    // 2. Vérifier dans les query params
    if (this.options.queryParamName) {
      const queryVersion = request.query[this.options.queryParamName] as string;
      if (queryVersion) {
        return this.normalizeVersion(queryVersion);
      }
    }

    // 3. Vérifier dans l'URL (format: /api/v1/...)
    const urlMatch = request.path.match(/^\/api\/v(\d+(?:\.\d+)?)\//);
    if (urlMatch) {
      return this.normalizeVersion(`v${urlMatch[1]}`);
    }

    // 4. Retourner la version par défaut
    return this.options.defaultVersion;
  }

  /**
   * Vérifie si une version est supportée
   */
  isVersionSupported(version: string): boolean {
    return this.options.supportedVersions.includes(version);
  }

  /**
   * Vérifie si une version est dépréciée
   */
  isVersionDeprecated(version: string): boolean {
    return this.options.deprecatedVersions?.includes(version) || false;
  }

  /**
   * Récupère la dernière version stable
   */
  getLatestVersion(): string {
    const nonDeprecatedVersions = this.options.supportedVersions.filter(
      (v) => !this.isVersionDeprecated(v),
    );
    return nonDeprecatedVersions[nonDeprecatedVersions.length - 1] || 'v1';
  }

  /**
   * Récupère des informations sur les versions
   */
  getVersionInfo(): {
    current: string;
    supported: string[];
    deprecated: string[];
    latest: string;
  } {
    return {
      current: this.options.defaultVersion,
      supported: this.options.supportedVersions,
      deprecated: this.options.deprecatedVersions || [],
      latest: this.getLatestVersion(),
    };
  }

  /**
   * Normalise le format de version
   */
  private normalizeVersion(version: string): string {
    // Supprimer le préfixe 'v' si présent
    const normalized = version.toLowerCase().replace(/^v/, '');

    // Ajouter le préfixe 'v'
    return `v${normalized}`;
  }

  /**
   * Compare deux versions
   */
  compareVersions(v1: string, v2: string): number {
    const parse = (v: string) => {
      const parts = v.replace(/^v/, '').split('.').map(Number);
      return {
        major: parts[0] || 0,
        minor: parts[1] || 0,
        patch: parts[2] || 0,
      };
    };

    const version1 = parse(v1);
    const version2 = parse(v2);

    if (version1.major !== version2.major) {
      return version1.major - version2.major;
    }
    if (version1.minor !== version2.minor) {
      return version1.minor - version2.minor;
    }
    return version1.patch - version2.patch;
  }

  /**
   * Récupère les changements entre deux versions
   */
  getChangelog(fromVersion: string, toVersion?: string): any {
    // Cette méthode pourrait être connectée à un système de changelog
    // Pour l'instant, retour d'un exemple statique
    return {
      from: fromVersion,
      to: toVersion || this.getLatestVersion(),
      changes: {
        breaking: [],
        features: [],
        fixes: [],
        deprecated: [],
      },
    };
  }

  /**
   * Génère les headers de réponse pour le versioning
   */
  getVersionHeaders(currentVersion: string): Record<string, string> {
    const headers: Record<string, string> = {
      'X-API-Version': currentVersion,
      'X-API-Latest-Version': this.getLatestVersion(),
    };

    if (this.isVersionDeprecated(currentVersion)) {
      headers['X-API-Deprecated'] = 'true';
      headers['X-API-Sunset-Date'] = this.getSunsetDate(currentVersion);
    }

    return headers;
  }

  /**
   * Calcule la date de sunset pour une version dépréciée
   */
  private getSunsetDate(version: string): string {
    // Logique pour calculer la date de fin de support
    // Par exemple, 6 mois après la dépréciation
    const date = new Date();
    date.setMonth(date.getMonth() + 6);
    return date.toISOString();
  }
}
