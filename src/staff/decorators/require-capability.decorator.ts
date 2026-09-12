import { SetMetadata } from '@nestjs/common';
import { Capability } from '../entities/membership-capability.entity';

export const REQUIRED_CAPABILITIES = 'required_capabilities';

/**
 * 🎚️ RequireCapability — exige une (ou plusieurs) capacité(s) granulaire(s).
 *
 * Usage:
 *   @RequireCapability(Capability.PRICE_WRITE_PHARMACY)
 *   @UseGuards(CapabilityGuard)
 *   updatePrice() {}
 *
 * OR logic : l'utilisateur doit posséder AU MOINS une des capacités.
 * SUPER_ADMIN et les propriétaires de structure bypassent.
 */
export const RequireCapability = (...capabilities: Capability[]) =>
  SetMetadata(REQUIRED_CAPABILITIES, capabilities);
