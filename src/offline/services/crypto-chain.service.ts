// 📁 src/offline/services/crypto-chain.service.ts
// Chaînage cryptographique des opérations offline (blockchain-like)

import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';

/**
 * Représente une opération offline avec son hash
 */
export interface ChainedOperation {
  /** UUID unique de l'opération */
  id: string;
  
  /** UUID pour sync idempotente */
  syncId: string;
  
  /** Hash de l'opération précédente */
  previousHash: string;
  
  /** Hash de cette opération */
  hash: string;
  
  /** Type d'opération (CREATE, UPDATE, DELETE) */
  operationType: 'CREATE' | 'UPDATE' | 'DELETE';
  
  /** Entité concernée (Patient, Consultation, etc.) */
  entityType: string;
  
  /** ID de l'entité */
  entityId: string | number;
  
  /** Données de l'opération */
  data: Record<string, any>;
  
  /** Timestamp de l'opération */
  timestamp: number;
  
  /** ID du staff qui a effectué l'opération */
  staffId: number;
  
  /** ID de la structure (tenant) */
  tenantId: number;
  
  /** Trust level au moment de l'opération */
  trustLevel: string;
  
  /** Mode urgence ? */
  isEmergency: boolean;
  
  /** Statut de synchronisation */
  syncStatus: 'pending' | 'synced' | 'failed' | 'conflict';
  
  /** Nombre de tentatives de sync */
  syncAttempts: number;
  
  /** Index dans la chaîne */
  chainIndex: number;
}

/**
 * Bloc de la chaîne (contient plusieurs opérations)
 */
export interface OperationBlock {
  /** Index du bloc */
  blockIndex: number;
  
  /** Hash du bloc précédent */
  previousBlockHash: string;
  
  /** Hash du bloc */
  blockHash: string;
  
  /** Opérations dans le bloc */
  operations: ChainedOperation[];
  
  /** Timestamp de création du bloc */
  timestamp: number;
  
  /** Nombre d'opérations */
  operationCount: number;
}

@Injectable()
export class CryptoChainService {
  private readonly logger = new Logger(CryptoChainService.name);
  private readonly secret: string;
  
  // Genesis hash pour la première opération
  private readonly GENESIS_HASH = '0000000000000000000000000000000000000000000000000000000000000000';

  constructor(private configService: ConfigService) {
    this.secret = this.configService.get<string>('JWT_SECRET') || 'default-secret';
  }

  /**
   * Crée une nouvelle opération chaînée
   */
  createChainedOperation(
    previousHash: string | null,
    operationType: 'CREATE' | 'UPDATE' | 'DELETE',
    entityType: string,
    entityId: string | number,
    data: Record<string, any>,
    staffId: number,
    tenantId: number,
    trustLevel: string,
    isEmergency: boolean = false,
    chainIndex: number = 0,
  ): ChainedOperation {
    const id = crypto.randomUUID();
    const syncId = crypto.randomUUID();
    const timestamp = Date.now();
    const prevHash = previousHash || this.GENESIS_HASH;

    // Construire l'opération sans le hash
    const operation: Omit<ChainedOperation, 'hash'> = {
      id,
      syncId,
      previousHash: prevHash,
      operationType,
      entityType,
      entityId,
      data,
      timestamp,
      staffId,
      tenantId,
      trustLevel,
      isEmergency,
      syncStatus: 'pending',
      syncAttempts: 0,
      chainIndex,
    };

    // Calculer le hash
    const hash = this.calculateOperationHash(operation, prevHash);

    return {
      ...operation,
      hash,
    };
  }

  /**
   * Calcule le hash d'une opération
   */
  calculateOperationHash(
    operation: Omit<ChainedOperation, 'hash'>,
    previousHash: string,
  ): string {
    const dataToHash = {
      previousHash,
      id: operation.id,
      syncId: operation.syncId,
      operationType: operation.operationType,
      entityType: operation.entityType,
      entityId: operation.entityId,
      data: operation.data,
      timestamp: operation.timestamp,
      staffId: operation.staffId,
      tenantId: operation.tenantId,
      trustLevel: operation.trustLevel,
      isEmergency: operation.isEmergency,
    };

    return crypto
      .createHmac('sha256', this.secret)
      .update(JSON.stringify(dataToHash))
      .digest('hex');
  }

  /**
   * Vérifie l'intégrité d'une opération
   */
  verifyOperationIntegrity(operation: ChainedOperation): boolean {
    const expectedHash = this.calculateOperationHash(
      {
        id: operation.id,
        syncId: operation.syncId,
        previousHash: operation.previousHash,
        operationType: operation.operationType,
        entityType: operation.entityType,
        entityId: operation.entityId,
        data: operation.data,
        timestamp: operation.timestamp,
        staffId: operation.staffId,
        tenantId: operation.tenantId,
        trustLevel: operation.trustLevel,
        isEmergency: operation.isEmergency,
        syncStatus: operation.syncStatus,
        syncAttempts: operation.syncAttempts,
        chainIndex: operation.chainIndex,
      },
      operation.previousHash,
    );

    return operation.hash === expectedHash;
  }

  /**
   * Vérifie l'intégrité de toute la chaîne
   */
  verifyChainIntegrity(operations: ChainedOperation[]): {
    valid: boolean;
    brokenAt?: number;
    error?: string;
  } {
    if (operations.length === 0) {
      return { valid: true };
    }

    // Trier par chainIndex
    const sorted = [...operations].sort((a, b) => a.chainIndex - b.chainIndex);

    for (let i = 0; i < sorted.length; i++) {
      const operation = sorted[i];

      // S'assurer que l'opération existe
      if (!operation) {
        continue;
      }

      // Vérifier l'intégrité de l'opération elle-même
      if (!this.verifyOperationIntegrity(operation)) {
        this.logger.error(
          `⚠️ Chain integrity broken at index ${i}: operation ${operation.id} has invalid hash`
        );
        return {
          valid: false,
          brokenAt: i,
          error: `Operation ${operation.id} has invalid hash`,
        };
      }

      // Vérifier le chaînage avec l'opération précédente
      if (i > 0) {
        const previousOperation = sorted[i - 1];
        if (previousOperation && operation.previousHash !== previousOperation.hash) {
          this.logger.error(
            `⚠️ Chain integrity broken at index ${i}: previousHash mismatch`
          );
          return {
            valid: false,
            brokenAt: i,
            error: `Operation ${operation.id} has wrong previousHash`,
          };
        }
      } else {
        // Première opération doit avoir le genesis hash
        if (operation.previousHash !== this.GENESIS_HASH) {
          this.logger.error(
            `⚠️ Chain integrity broken at index 0: first operation should have genesis hash`
          );
          return {
            valid: false,
            brokenAt: 0,
            error: 'First operation should have genesis hash',
          };
        }
      }
    }

    return { valid: true };
  }

  /**
   * Crée un bloc d'opérations
   */
  createBlock(
    operations: ChainedOperation[],
    previousBlockHash: string | null,
    blockIndex: number,
  ): OperationBlock {
    const timestamp = Date.now();
    const prevHash = previousBlockHash || this.GENESIS_HASH;

    const blockData = {
      blockIndex,
      previousBlockHash: prevHash,
      operations: operations.map((op) => op.hash),
      timestamp,
      operationCount: operations.length,
    };

    const blockHash = crypto
      .createHmac('sha256', this.secret)
      .update(JSON.stringify(blockData))
      .digest('hex');

    return {
      blockIndex,
      previousBlockHash: prevHash,
      blockHash,
      operations,
      timestamp,
      operationCount: operations.length,
    };
  }

  /**
   * Vérifie l'intégrité d'un bloc
   */
  verifyBlockIntegrity(block: OperationBlock): boolean {
    const expectedHash = crypto
      .createHmac('sha256', this.secret)
      .update(
        JSON.stringify({
          blockIndex: block.blockIndex,
          previousBlockHash: block.previousBlockHash,
          operations: block.operations.map((op) => op.hash),
          timestamp: block.timestamp,
          operationCount: block.operationCount,
        }),
      )
      .digest('hex');

    return block.blockHash === expectedHash;
  }

  /**
   * Obtient le dernier hash de la chaîne
   */
  getLastHash(operations: ChainedOperation[]): string {
    if (operations.length === 0) {
      return this.GENESIS_HASH;
    }

    const sorted = [...operations].sort((a, b) => b.chainIndex - a.chainIndex);
    const lastOp = sorted[0];
    return lastOp?.hash ?? this.GENESIS_HASH;
  }

  /**
   * Obtient le prochain index de la chaîne
   */
  getNextChainIndex(operations: ChainedOperation[]): number {
    if (operations.length === 0) {
      return 0;
    }

    const sorted = [...operations].sort((a, b) => b.chainIndex - a.chainIndex);
    const lastOp = sorted[0];
    return (lastOp?.chainIndex ?? -1) + 1;
  }
}

