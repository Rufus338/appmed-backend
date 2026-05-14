import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';
import { ValueTransformer } from 'typeorm';

type EncryptionPrimitive = string | number | boolean | null | undefined;

export interface EncryptionContext {
  tenantId?: string | number;
  entityName?: string;
  fieldName?: string;
  purpose?: string;
  subjectId?: string | number;
  additionalAuthenticatedData?: Record<string, EncryptionPrimitive>;
}

interface CanonicalAadRecord {
  [key: string]: string;
}

interface KeyWrappingResult {
  wrappedKey: string;
  iv: string;
  tag: string;
}

interface UnwrappedKeyPayload {
  keyMaterial: Buffer;
  keyVersion: string;
}

interface KeyEncryptionProvider {
  readonly providerName: string;
  getActiveKeyVersion(): string;
  hasKeyVersion(version: string): boolean;
  wrapDataKey(dataKey: Buffer): KeyWrappingResult;
  unwrapDataKey(input: {
    wrappedKey: string;
    iv: string;
    tag: string;
    keyVersion: string;
  }): UnwrappedKeyPayload;
}

interface EncryptionEnvelopeV2 {
  scheme: 'mediqora:enc';
  version: 2;
  algorithm: 'aes-256-gcm';
  keyProvider: string;
  keyVersion: string;
  wrappedKey: string;
  wrappedKeyIv: string;
  wrappedKeyTag: string;
  iv: string;
  tag: string;
  ciphertext: string;
  aad: CanonicalAadRecord;
  createdAt: string;
}

const ENVELOPE_PREFIX = 'mediqora:enc:v2:';
const LEGACY_PATTERN = /^[0-9a-f]+:[0-9a-f]+:[0-9a-f]+$/i;
const DEV_ENCRYPTION_KEY =
  'dev-only-encryption-key-change-me-before-production-2026';
const DEV_ENCRYPTION_SALT =
  'dev-only-encryption-salt-change-me-before-production-2026';

const stableSerialize = (value: unknown): string => {
  if (value === null) {
    return 'null';
  }

  if (value === undefined) {
    return 'undefined';
  }

  if (Array.isArray(value)) {
    return `[${value.map((entry) => stableSerialize(entry)).join(',')}]`;
  }

  if (typeof value === 'object') {
    return `{${Object.entries(value as Record<string, unknown>)
      .filter(([, entry]) => entry !== undefined)
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([key, entry]) => `${JSON.stringify(key)}:${stableSerialize(entry)}`)
      .join(',')}}`;
  }

  return JSON.stringify(value);
};

const parsePreviousKeysJson = (
  raw: string | undefined,
  logger: Logger,
): Record<string, string> => {
  if (!raw) {
    return {};
  }

  try {
    const parsed = JSON.parse(raw) as unknown;

    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      logger.warn(
        'ENCRYPTION_PREVIOUS_KEYS_JSON ignoré : format invalide (objet JSON attendu).',
      );
      return {};
    }

    return Object.fromEntries(
      Object.entries(parsed as Record<string, unknown>).filter(
        ([, value]) => typeof value === 'string' && value.length > 0,
      ),
    ) as Record<string, string>;
  } catch (error) {
    logger.warn(
      `ENCRYPTION_PREVIOUS_KEYS_JSON ignoré : JSON invalide (${error instanceof Error ? error.message : 'erreur inconnue'}).`,
    );
    return {};
  }
};

class EnvironmentEnvelopeKeyProvider implements KeyEncryptionProvider {
  readonly providerName = 'local-env';

  private readonly algorithm = 'aes-256-gcm';
  private readonly ivLength = 12;
  private readonly keyLength = 32;
  private readonly keyRing = new Map<string, Buffer>();

  constructor(
    private readonly activeKeyVersion: string,
    activeKeyMaterial: string,
    previousKeyMaterials: Record<string, string>,
    salt: string,
  ) {
    this.keyRing.set(
      activeKeyVersion,
      this.deriveMasterKey(activeKeyMaterial, salt),
    );

    Object.entries(previousKeyMaterials).forEach(([version, keyMaterial]) => {
      if (!version || !keyMaterial || version === activeKeyVersion) {
        return;
      }

      this.keyRing.set(version, this.deriveMasterKey(keyMaterial, salt));
    });
  }

  getActiveKeyVersion(): string {
    return this.activeKeyVersion;
  }

  hasKeyVersion(version: string): boolean {
    return this.keyRing.has(version);
  }

  wrapDataKey(dataKey: Buffer): KeyWrappingResult {
    const keyEncryptionKey = this.getKeyOrThrow(this.activeKeyVersion);
    const iv = crypto.randomBytes(this.ivLength);
    const cipher = crypto.createCipheriv(this.algorithm, keyEncryptionKey, iv);
    cipher.setAAD(Buffer.from(this.activeKeyVersion, 'utf8'));

    const wrapped = Buffer.concat([cipher.update(dataKey), cipher.final()]);
    const tag = cipher.getAuthTag();

    return {
      wrappedKey: wrapped.toString('base64'),
      iv: iv.toString('base64'),
      tag: tag.toString('base64'),
    };
  }

  unwrapDataKey(input: {
    wrappedKey: string;
    iv: string;
    tag: string;
    keyVersion: string;
  }): UnwrappedKeyPayload {
    const keyEncryptionKey = this.getKeyOrThrow(input.keyVersion);
    const decipher = crypto.createDecipheriv(
      this.algorithm,
      keyEncryptionKey,
      Buffer.from(input.iv, 'base64'),
    );

    decipher.setAAD(Buffer.from(input.keyVersion, 'utf8'));
    decipher.setAuthTag(Buffer.from(input.tag, 'base64'));

    const unwrapped = Buffer.concat([
      decipher.update(Buffer.from(input.wrappedKey, 'base64')),
      decipher.final(),
    ]);

    if (unwrapped.length !== this.keyLength) {
      throw new Error('Invalid unwrapped data key length');
    }

    return {
      keyMaterial: unwrapped,
      keyVersion: input.keyVersion,
    };
  }

  getLegacyKeyRing(): Map<string, Buffer> {
    return new Map(this.keyRing);
  }

  private deriveMasterKey(secret: string, salt: string): Buffer {
    return crypto.scryptSync(secret, salt, this.keyLength);
  }

  private getKeyOrThrow(version: string): Buffer {
    const key = this.keyRing.get(version);
    if (!key) {
      throw new Error(`Unknown encryption key version: ${version}`);
    }
    return key;
  }
}

@Injectable()
export class EncryptionService {
  private readonly logger = new Logger(EncryptionService.name);
  private readonly algorithm = 'aes-256-gcm';
  private readonly dataKeyLength = 32;
  private readonly ivLength = 12;
  private readonly legacyKeyRing: Map<string, Buffer>;
  private readonly provider: EnvironmentEnvelopeKeyProvider;
  private readonly activeKeyVersion: string;

  constructor(private readonly configService: ConfigService) {
    const nodeEnv = this.configService.get<string>('NODE_ENV') ?? 'development';
    const activeKeyVersion =
      this.configService.get<string>('ENCRYPTION_KEY_VERSION') ?? 'local-v1';

    const encryptionKey =
      this.configService.get<string>('ENCRYPTION_KEY') ??
      (nodeEnv === 'production'
        ? (() => {
            throw new Error('ENCRYPTION_KEY must be configured in production');
          })()
        : DEV_ENCRYPTION_KEY);

    const encryptionSalt =
      this.configService.get<string>('ENCRYPTION_SALT') ??
      (nodeEnv === 'production'
        ? (() => {
            throw new Error('ENCRYPTION_SALT must be configured in production');
          })()
        : DEV_ENCRYPTION_SALT);

    if (nodeEnv !== 'production') {
      if (!this.configService.get<string>('ENCRYPTION_KEY')) {
        this.logger.warn(
          "⚠️ ENCRYPTION_KEY non défini - utilisation d'une clé de développement temporaire.",
        );
      }
      if (!this.configService.get<string>('ENCRYPTION_SALT')) {
        this.logger.warn(
          "⚠️ ENCRYPTION_SALT non défini - utilisation d'un sel de développement temporaire.",
        );
      }
    }

    const previousKeys = parsePreviousKeysJson(
      this.configService.get<string>('ENCRYPTION_PREVIOUS_KEYS_JSON'),
      this.logger,
    );

    this.provider = new EnvironmentEnvelopeKeyProvider(
      activeKeyVersion,
      encryptionKey,
      previousKeys,
      encryptionSalt,
    );
    this.activeKeyVersion = this.provider.getActiveKeyVersion();
    this.legacyKeyRing = this.provider.getLegacyKeyRing();

    EncryptionTransformer.setEncryptionService(this);
  }

  encrypt(
    plaintext: string | null | undefined,
    context: EncryptionContext = {},
  ): string | null | undefined {
    if (plaintext === null || plaintext === undefined) {
      return plaintext;
    }

    if (plaintext.trim() === '') {
      return plaintext;
    }

    if (this.isEncrypted(plaintext)) {
      return plaintext;
    }

    try {
      const dataKey = crypto.randomBytes(this.dataKeyLength);
      const iv = crypto.randomBytes(this.ivLength);
      const aad = this.buildAad(context);
      const aadBuffer = Buffer.from(stableSerialize(aad), 'utf8');

      const cipher = crypto.createCipheriv(this.algorithm, dataKey, iv);
      cipher.setAAD(aadBuffer);

      const ciphertext = Buffer.concat([
        cipher.update(plaintext, 'utf8'),
        cipher.final(),
      ]);
      const tag = cipher.getAuthTag();
      const wrappedKey = this.provider.wrapDataKey(dataKey);

      const envelope: EncryptionEnvelopeV2 = {
        scheme: 'mediqora:enc',
        version: 2,
        algorithm: 'aes-256-gcm',
        keyProvider: this.provider.providerName,
        keyVersion: this.activeKeyVersion,
        wrappedKey: wrappedKey.wrappedKey,
        wrappedKeyIv: wrappedKey.iv,
        wrappedKeyTag: wrappedKey.tag,
        iv: iv.toString('base64'),
        tag: tag.toString('base64'),
        ciphertext: ciphertext.toString('base64'),
        aad,
        createdAt: new Date().toISOString(),
      };

      return `${ENVELOPE_PREFIX}${Buffer.from(
        JSON.stringify(envelope),
        'utf8',
      ).toString('base64')}`;
    } catch (error) {
      this.logger.error(
        'Encryption failed',
        error instanceof Error ? error.stack : undefined,
      );
      throw new Error('Encryption failed');
    }
  }

  decrypt(
    encryptedData: string | null | undefined,
    context: EncryptionContext = {},
  ): string | null | undefined {
    if (encryptedData === null || encryptedData === undefined) {
      return encryptedData;
    }

    if (encryptedData.trim() === '') {
      return encryptedData;
    }

    try {
      if (this.isVersion2Envelope(encryptedData)) {
        return this.decryptVersion2(encryptedData, context);
      }

      if (this.isLegacyEncryptedPayload(encryptedData)) {
        return this.decryptLegacy(encryptedData);
      }

      throw new Error('Unsupported encrypted payload format');
    } catch (error) {
      this.logger.error(
        'Decryption failed',
        error instanceof Error ? error.stack : undefined,
      );
      throw new Error('Decryption failed');
    }
  }

  decryptIfNeeded<T>(
    value: T,
    context: EncryptionContext = {},
  ): T | string | null | undefined {
    if (value === null || value === undefined) {
      return value;
    }

    if (typeof value !== 'string') {
      return value;
    }

    if (!this.isEncrypted(value)) {
      return value;
    }

    return this.decrypt(value, context);
  }

  encryptJson<T>(
    value: T,
    context: EncryptionContext = {},
  ): string | T | null | undefined {
    if (value === null || value === undefined) {
      return value;
    }

    return this.encrypt(JSON.stringify(value), context);
  }

  decryptJson<T>(value: unknown, context: EncryptionContext = {}): T | unknown {
    if (value === null || value === undefined) {
      return value;
    }

    if (typeof value !== 'string') {
      return value;
    }

    if (!this.isEncrypted(value)) {
      return value;
    }

    const decrypted = this.decrypt(value, context);

    if (typeof decrypted !== 'string') {
      return decrypted;
    }

    try {
      return JSON.parse(decrypted) as T;
    } catch {
      return decrypted;
    }
  }

  encryptForStorage(value: unknown, context: EncryptionContext = {}): unknown {
    if (value === null || value === undefined) {
      return value;
    }

    if (typeof value === 'string') {
      return this.encrypt(value, context);
    }

    if (typeof value === 'object') {
      return this.encryptJson(value, context);
    }

    return this.encrypt(String(value), context);
  }

  decryptFromStorage(value: unknown, context: EncryptionContext = {}): unknown {
    if (value === null || value === undefined) {
      return value;
    }

    if (typeof value !== 'string') {
      return value;
    }

    if (!this.isEncrypted(value)) {
      return value;
    }

    const decrypted = this.decrypt(value, context);

    if (typeof decrypted !== 'string') {
      return decrypted;
    }

    try {
      return JSON.parse(decrypted);
    } catch {
      return decrypted;
    }
  }

  isEncrypted(value: unknown): value is string {
    return (
      typeof value === 'string' &&
      (this.isVersion2Envelope(value) || this.isLegacyEncryptedPayload(value))
    );
  }

  isVersion2Envelope(value: string): boolean {
    return value.startsWith(ENVELOPE_PREFIX);
  }

  isLegacyEncryptedPayload(value: string): boolean {
    return LEGACY_PATTERN.test(value);
  }

  needsRotation(value: unknown): boolean {
    if (!this.isEncrypted(value)) {
      return false;
    }

    if (this.isLegacyEncryptedPayload(value)) {
      return true;
    }

    const envelope = this.parseEnvelope(value);
    return envelope.keyVersion !== this.activeKeyVersion;
  }

  rotateCiphertext(value: string, context: EncryptionContext = {}): string {
    if (!this.isEncrypted(value)) {
      return (this.encrypt(value, context) as string) ?? value;
    }

    if (!this.needsRotation(value)) {
      return value;
    }

    const decrypted = this.decrypt(value, context);
    if (typeof decrypted !== 'string') {
      throw new Error('Rotation failed: decrypted payload is not a string');
    }

    return (this.encrypt(decrypted, context) as string) ?? value;
  }

  getActiveKeyVersion(): string {
    return this.activeKeyVersion;
  }

  getProviderName(): string {
    return this.provider.providerName;
  }

  generateHash(data: string): string {
    return crypto.createHash('sha256').update(data).digest('hex');
  }

  private decryptVersion2(
    encryptedData: string,
    context: EncryptionContext,
  ): string {
    const envelope = this.parseEnvelope(encryptedData);
    this.validateProvidedContext(envelope.aad, context);

    const aadBuffer = Buffer.from(stableSerialize(envelope.aad), 'utf8');
    const dataKey = this.provider.unwrapDataKey({
      wrappedKey: envelope.wrappedKey,
      iv: envelope.wrappedKeyIv,
      tag: envelope.wrappedKeyTag,
      keyVersion: envelope.keyVersion,
    }).keyMaterial;

    const decipher = crypto.createDecipheriv(
      this.algorithm,
      dataKey,
      Buffer.from(envelope.iv, 'base64'),
    );
    decipher.setAAD(aadBuffer);
    decipher.setAuthTag(Buffer.from(envelope.tag, 'base64'));

    return Buffer.concat([
      decipher.update(Buffer.from(envelope.ciphertext, 'base64')),
      decipher.final(),
    ]).toString('utf8');
  }

  private decryptLegacy(encryptedData: string): string {
    const [ivPart, encryptedPart, tagPart] = encryptedData.split(':');

    if (!ivPart || !encryptedPart || !tagPart) {
      throw new Error('Invalid legacy encrypted data format');
    }

    for (const key of this.legacyKeyRing.values()) {
      try {
        const decipher = crypto.createDecipheriv(
          this.algorithm,
          key,
          Buffer.from(ivPart, 'hex'),
        );
        decipher.setAuthTag(Buffer.from(tagPart, 'hex'));

        const decrypted = decipher.update(encryptedPart, 'hex', 'utf8');
        return decrypted + decipher.final('utf8');
      } catch {
        // try next key version
      }
    }

    throw new Error('Unable to decrypt legacy payload with available keys');
  }

  private parseEnvelope(encryptedData: string): EncryptionEnvelopeV2 {
    if (!encryptedData.startsWith(ENVELOPE_PREFIX)) {
      throw new Error('Invalid versioned encryption envelope prefix');
    }

    const encodedEnvelope = encryptedData.slice(ENVELOPE_PREFIX.length);
    const decodedEnvelope = Buffer.from(encodedEnvelope, 'base64').toString(
      'utf8',
    );
    const envelope = JSON.parse(
      decodedEnvelope,
    ) as Partial<EncryptionEnvelopeV2>;

    if (
      envelope.scheme !== 'mediqora:enc' ||
      envelope.version !== 2 ||
      envelope.algorithm !== this.algorithm ||
      !envelope.keyVersion ||
      !envelope.wrappedKey ||
      !envelope.wrappedKeyIv ||
      !envelope.wrappedKeyTag ||
      !envelope.iv ||
      !envelope.tag ||
      !envelope.ciphertext ||
      !envelope.aad
    ) {
      throw new Error('Invalid versioned encryption envelope content');
    }

    if (!this.provider.hasKeyVersion(envelope.keyVersion)) {
      throw new Error(
        `Unknown envelope key version: ${String(envelope.keyVersion)}`,
      );
    }

    return envelope as EncryptionEnvelopeV2;
  }

  private buildAad(context: EncryptionContext): CanonicalAadRecord {
    const aad: CanonicalAadRecord = {
      tenantId: String(context.tenantId ?? 'global'),
      entityName: context.entityName ?? 'unknown-entity',
      fieldName: context.fieldName ?? 'unknown-field',
      purpose: context.purpose ?? 'generic',
    };

    if (context.subjectId !== undefined && context.subjectId !== null) {
      aad.subjectId = String(context.subjectId);
    }

    Object.entries(context.additionalAuthenticatedData ?? {})
      .filter(([, value]) => value !== undefined && value !== null)
      .sort(([left], [right]) => left.localeCompare(right))
      .forEach(([key, value]) => {
        aad[`meta.${key}`] = String(value);
      });

    return aad;
  }

  private validateProvidedContext(
    envelopeAad: CanonicalAadRecord,
    context: EncryptionContext,
  ): void {
    const providedContext = this.buildProvidedAad(context);

    Object.entries(providedContext)
      .filter(([key]) => key in envelopeAad)
      .forEach(([key, value]) => {
        if (envelopeAad[key] !== value) {
          throw new Error(`Encryption context mismatch for ${key}`);
        }
      });
  }

  private buildProvidedAad(context: EncryptionContext): CanonicalAadRecord {
    const provided: CanonicalAadRecord = {};

    if (context.tenantId !== undefined && context.tenantId !== null) {
      provided.tenantId = String(context.tenantId);
    }

    if (context.entityName) {
      provided.entityName = context.entityName;
    }

    if (context.fieldName) {
      provided.fieldName = context.fieldName;
    }

    if (context.purpose) {
      provided.purpose = context.purpose;
    }

    if (context.subjectId !== undefined && context.subjectId !== null) {
      provided.subjectId = String(context.subjectId);
    }

    Object.entries(context.additionalAuthenticatedData ?? {})
      .filter(([, value]) => value !== undefined && value !== null)
      .sort(([left], [right]) => left.localeCompare(right))
      .forEach(([key, value]) => {
        provided[`meta.${key}`] = String(value);
      });

    return provided;
  }
}

export class EncryptionTransformer implements ValueTransformer {
  private static encryptionService?: EncryptionService;

  static setEncryptionService(service: EncryptionService) {
    this.encryptionService = service;
  }

  to(value: unknown): unknown {
    if (!value || !EncryptionTransformer.encryptionService) {
      return value;
    }

    return EncryptionTransformer.encryptionService.encryptForStorage(value);
  }

  from(value: unknown): unknown {
    if (!value || !EncryptionTransformer.encryptionService) {
      return value;
    }

    return EncryptionTransformer.encryptionService.decryptFromStorage(value);
  }
}

export function Encrypted() {
  return function (target: unknown, propertyKey: string) {
    const transformer = new EncryptionTransformer();

    Reflect.defineMetadata(
      'design:column',
      {
        transformer,
      },
      target as object,
      propertyKey,
    );
  };
}
