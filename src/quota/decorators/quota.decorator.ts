import { SetMetadata } from '@nestjs/common';
import { QUOTA_MODULE_METADATA_KEY, QuotaModuleType } from '../quota.types';

export const Quota = (module: QuotaModuleType) =>
  SetMetadata(QUOTA_MODULE_METADATA_KEY, module);
