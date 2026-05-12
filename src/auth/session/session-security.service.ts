import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { createHash } from 'crypto';

/**
 * Phase 5 — MFA & Session Security Enterprise
 *
 * Service: SessionSecurityService
 *
 * Device fingerprinting, session revocation, concurrent session limits,
 * impossible travel detection, suspicious geo detection,
 * refresh token family tracking, stolen token detection.
 *
 * Compliance:
 * - HIPAA 164.312(a)(2)(iii) — Automatic logoff
 * - NIST SP 800-63B § 7 — Session management
 * - OWASP ASVS v4 V3 — Session management requirements
 */

export interface DeviceFingerprint {
  userAgent: string;
  acceptLanguage?: string;
  ipAddress: string;
  hash: string;
}

export interface SessionInfo {
  sessionId: string;
  userId: number;
  identityId: string;
  deviceFingerprint: string;
  ipAddress: string;
  createdAt: Date;
  lastSeenAt: Date;
  expiresAt: Date;
  revoked: boolean;
  revokedReason?: string;
}

export interface TokenFamily {
  familyId: string;
  userId: number;
  currentTokenHash: string;
  used: boolean; // True = family is burned (rotation detected or stolen)
  createdAt: Date;
  lastRotatedAt: Date;
}

// Simulated geo-IP mapping (production: use MaxMind GeoLite2 or ip-api.com)
interface GeoLocation {
  country: string;
  lat: number;
  lon: number;
}

const APPROXIMATE_SPEED_KM_H = 900; // Max reasonable travel speed (plane)

@Injectable()
export class SessionSecurityService {
  private readonly logger = new Logger(SessionSecurityService.name);

  // In-memory stores (production: Redis)
  private readonly sessions = new Map<string, SessionInfo>();
  private readonly userSessions = new Map<number, Set<string>>(); // userId → sessionIds
  private readonly tokenFamilies = new Map<string, TokenFamily>(); // familyId → family
  private readonly lastKnownLocation = new Map<
    number,
    { ip: string; location: GeoLocation; at: Date }
  >();

  // Configuration
  private readonly MAX_CONCURRENT_SESSIONS = 5;
  private readonly SESSION_TTL_MS = 8 * 60 * 60 * 1000; // 8 hours

  // ========================================
  // DEVICE FINGERPRINTING
  // ========================================

  computeDeviceFingerprint(req: {
    headers: Record<string, string | string[] | undefined>;
    ip: string;
  }): DeviceFingerprint {
    const userAgent = String(req.headers['user-agent'] ?? '');
    const acceptLanguage = String(req.headers['accept-language'] ?? '');
    const ip = req.ip;

    const hash = createHash('sha256')
      .update(`${userAgent}|${acceptLanguage}|${ip}`)
      .digest('hex')
      .substring(0, 32);

    return { userAgent, acceptLanguage, ipAddress: ip, hash };
  }

  // ========================================
  // SESSION MANAGEMENT
  // ========================================

  /**
   * Register a new session after login
   */
  registerSession(
    sessionId: string,
    userId: number,
    identityId: string,
    fingerprint: DeviceFingerprint,
  ): void {
    const now = new Date();
    const expiresAt = new Date(now.getTime() + this.SESSION_TTL_MS);

    const session: SessionInfo = {
      sessionId,
      userId,
      identityId,
      deviceFingerprint: fingerprint.hash,
      ipAddress: fingerprint.ipAddress,
      createdAt: now,
      lastSeenAt: now,
      expiresAt,
      revoked: false,
    };

    this.sessions.set(sessionId, session);

    // Track user sessions
    if (!this.userSessions.has(userId)) {
      this.userSessions.set(userId, new Set());
    }
    this.userSessions.get(userId)!.add(sessionId);

    // Enforce concurrent session limit
    this.enforceConcurrentSessionLimit(userId);

    this.logger.debug(`Session registered: ${sessionId} for user ${userId}`);
  }

  /**
   * Enforce concurrent session limit (evict oldest)
   */
  private enforceConcurrentSessionLimit(userId: number): void {
    const userSessionIds = this.userSessions.get(userId);
    if (!userSessionIds) return;

    const activeSessions = Array.from(userSessionIds)
      .map((id) => this.sessions.get(id))
      .filter(
        (s): s is SessionInfo => !!s && !s.revoked && s.expiresAt > new Date(),
      )
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());

    if (activeSessions.length > this.MAX_CONCURRENT_SESSIONS) {
      // Evict oldest sessions
      const toEvict = activeSessions.slice(
        0,
        activeSessions.length - this.MAX_CONCURRENT_SESSIONS,
      );
      for (const session of toEvict) {
        this.revokeSession(session.sessionId, 'concurrent_session_limit');
        this.logger.warn(
          `⚠️ Session evicted (concurrent limit): ${session.sessionId} for user ${userId}`,
        );
      }
    }
  }

  /**
   * Update session activity (call on each authenticated request)
   */
  touchSession(sessionId: string): boolean {
    const session = this.sessions.get(sessionId);
    if (!session || session.revoked || session.expiresAt <= new Date()) {
      return false;
    }
    session.lastSeenAt = new Date();
    return true;
  }

  /**
   * Revoke a specific session
   */
  revokeSession(sessionId: string, reason: string): void {
    const session = this.sessions.get(sessionId);
    if (session) {
      session.revoked = true;
      session.revokedReason = reason;
      this.logger.log(`Session revoked: ${sessionId} — reason: ${reason}`);
    }
  }

  /**
   * Revoke ALL sessions for a user (on password change, compromise, etc.)
   */
  revokeAllUserSessions(userId: number, reason: string): void {
    const userSessionIds = this.userSessions.get(userId) ?? new Set();
    for (const sessionId of userSessionIds) {
      this.revokeSession(sessionId, reason);
    }
    this.logger.warn(
      `🚨 ALL sessions revoked for user ${userId} — reason: ${reason}`,
    );
  }

  /**
   * Check if session is valid
   */
  isSessionValid(sessionId: string): boolean {
    const session = this.sessions.get(sessionId);
    return !!(session && !session.revoked && session.expiresAt > new Date());
  }

  /**
   * Get active sessions count for user
   */
  getActiveSessions(userId: number): SessionInfo[] {
    const userSessionIds = this.userSessions.get(userId) ?? new Set();
    return Array.from(userSessionIds)
      .map((id) => this.sessions.get(id))
      .filter(
        (s): s is SessionInfo => !!s && !s.revoked && s.expiresAt > new Date(),
      );
  }

  // ========================================
  // IMPOSSIBLE TRAVEL DETECTION
  // ========================================

  /**
   * Detect impossible travel (login from physically impossible location in short time)
   */
  detectImpossibleTravel(
    userId: number,
    currentIp: string,
    currentLocation?: GeoLocation,
  ): { suspicious: boolean; reason?: string } {
    const lastSeen = this.lastKnownLocation.get(userId);

    if (!lastSeen || !currentLocation) {
      // Update known location
      if (currentLocation) {
        this.lastKnownLocation.set(userId, {
          ip: currentIp,
          location: currentLocation,
          at: new Date(),
        });
      }
      return { suspicious: false };
    }

    const elapsedHours =
      (Date.now() - lastSeen.at.getTime()) / (1000 * 60 * 60);
    const distanceKm = this.haversineDistance(
      lastSeen.location,
      currentLocation,
    );
    const requiredSpeedKmH = distanceKm / Math.max(elapsedHours, 0.001);

    // Update known location
    this.lastKnownLocation.set(userId, {
      ip: currentIp,
      location: currentLocation,
      at: new Date(),
    });

    if (requiredSpeedKmH > APPROXIMATE_SPEED_KM_H && distanceKm > 500) {
      this.logger.warn(
        `🚨 IMPOSSIBLE TRAVEL detected for user ${userId}: ` +
          `${distanceKm.toFixed(0)}km in ${elapsedHours.toFixed(2)}h ` +
          `(required: ${requiredSpeedKmH.toFixed(0)}km/h)`,
      );
      return {
        suspicious: true,
        reason: `Impossible travel: ${distanceKm.toFixed(0)}km in ${elapsedHours.toFixed(2)}h`,
      };
    }

    return { suspicious: false };
  }

  private haversineDistance(a: GeoLocation, b: GeoLocation): number {
    const R = 6371; // Earth radius km
    const dLat = this.toRad(b.lat - a.lat);
    const dLon = this.toRad(b.lon - a.lon);
    const lat1 = this.toRad(a.lat);
    const lat2 = this.toRad(b.lat);

    const h =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  }

  private toRad(deg: number): number {
    return (deg * Math.PI) / 180;
  }

  // ========================================
  // REFRESH TOKEN FAMILY TRACKING (Stolen Token Detection)
  // ========================================

  /**
   * Register a new refresh token family (on login)
   */
  registerTokenFamily(
    familyId: string,
    userId: number,
    tokenHash: string,
  ): void {
    this.tokenFamilies.set(familyId, {
      familyId,
      userId,
      currentTokenHash: tokenHash,
      used: false,
      createdAt: new Date(),
      lastRotatedAt: new Date(),
    });
  }

  /**
   * Rotate refresh token within family.
   * If old token is already used → STOLEN TOKEN DETECTED.
   */
  rotateTokenFamily(
    familyId: string,
    oldTokenHash: string,
    newTokenHash: string,
  ): { success: boolean; stolenDetected: boolean } {
    const family = this.tokenFamilies.get(familyId);

    if (!family) {
      return { success: false, stolenDetected: false };
    }

    // If family is already burned → stolen token attempt
    if (family.used) {
      this.logger.error(
        `🚨 STOLEN REFRESH TOKEN DETECTED: family=${familyId}, user=${family.userId}`,
      );
      // Revoke all sessions for this user
      this.revokeAllUserSessions(
        family.userId,
        'stolen_refresh_token_detected',
      );
      return { success: false, stolenDetected: true };
    }

    // If token hash doesn't match current → reuse attack
    if (family.currentTokenHash !== oldTokenHash) {
      family.used = true; // Burn the family
      this.tokenFamilies.set(familyId, family);
      this.logger.error(
        `🚨 REFRESH TOKEN REUSE detected: family=${familyId}, user=${family.userId}`,
      );
      this.revokeAllUserSessions(family.userId, 'refresh_token_reuse_detected');
      return { success: false, stolenDetected: true };
    }

    // Valid rotation
    family.currentTokenHash = newTokenHash;
    family.lastRotatedAt = new Date();
    this.tokenFamilies.set(familyId, family);

    return { success: true, stolenDetected: false };
  }

  /**
   * Invalidate a token family on logout
   */
  invalidateTokenFamily(familyId: string): void {
    const family = this.tokenFamilies.get(familyId);
    if (family) {
      family.used = true;
      this.tokenFamilies.set(familyId, family);
    }
  }
}
