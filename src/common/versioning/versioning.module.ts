import { Module, Global, DynamicModule } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { VersioningInterceptor } from './versioning.interceptor';
import { VersioningService } from './versioning.service';
import { ApiVersionGuard } from './api-version.guard';
import { VERSIONING_OPTIONS } from './versioning.constants';

export interface VersioningOptions {
  defaultVersion: string;
  supportedVersions: string[];
  deprecatedVersions?: string[];
  headerName?: string;
  queryParamName?: string;
}

@Global()
@Module({})
export class VersioningModule {
  static forRoot(options: VersioningOptions): DynamicModule {
    return {
      module: VersioningModule,
      providers: [
        {
          provide: VERSIONING_OPTIONS,
          useValue: options,
        },
        VersioningService,
        ApiVersionGuard,
        {
          provide: APP_INTERCEPTOR,
          useClass: VersioningInterceptor,
        },
      ],
      exports: [VersioningService],
    };
  }
}
