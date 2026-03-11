// ✅ ÉLEVÉE #6: Utilitaire pour masquer les informations sensibles dans les logs
import * as crypto from 'crypto';

export class LogSanitizer {
  /**
   * Hasher un email pour les logs (8 premiers caractères du hash SHA256)
   */
  static hashEmail(email: string): string {
    if (!email) return 'unknown';
    return crypto.createHash('sha256').update(email.toLowerCase().trim()).digest('hex').substring(0, 8);
  }

  /**
   * Hasher une IP pour les logs (8 premiers caractères du hash SHA256)
   */
  static hashIp(ip: string | undefined): string {
    if (!ip) return 'unknown';
    return crypto.createHash('sha256').update(ip).digest('hex').substring(0, 8);
  }

  /**
   * Masquer un ID utilisateur (garder seulement les 2 derniers chiffres)
   */
  static maskUserId(userId: number | undefined): string {
    if (!userId) return 'unknown';
    const idStr = userId.toString();
    if (idStr.length <= 2) return '**';
    return '**' + idStr.slice(-2);
  }

  /**
   * Masquer un token (garder seulement les 8 premiers caractères)
   */
  static maskToken(token: string | undefined): string {
    if (!token || token.length < 8) return '****';
    return token.substring(0, 8) + '...';
  }

  /**
   * Sanitizer complet pour les logs de connexion
   */
  static sanitizeLoginLog(email: string, ip: string | undefined): { emailHash: string; ipHash: string } {
    return {
      emailHash: this.hashEmail(email),
      ipHash: this.hashIp(ip),
    };
  }
}

