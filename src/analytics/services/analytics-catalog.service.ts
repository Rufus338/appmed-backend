import { Injectable } from '@nestjs/common';
import { DiagnosisDictionaryService } from '../../diagnosis/diagnosis-dictionary.service';
import { AnalyticsScope, AnalyticsQueryService } from './analytics-query.service';

/**
 * 📚 Dimensions exposables au frontend (autocomplétion de filtres).
 * Aucune donnée nominative : uniquement des libellés de référence et des
 * agrégats de dimensions.
 */
@Injectable()
export class AnalyticsCatalogService {
  constructor(
    private readonly queryService: AnalyticsQueryService,
    private readonly diagnosisDictionaryService: DiagnosisDictionaryService,
  ) {}

  listDepartments(scope: AnalyticsScope) {
    return this.queryService.listDepartments(scope);
  }

  async searchDiagnoses(
    scope: AnalyticsScope,
    query?: string,
    limit = 20,
  ) {
    const result = await this.diagnosisDictionaryService.search(
      scope.tenantId,
      query,
      undefined,
      limit,
      true,
    );
    return result.items.map((item) => ({
      id: item.id,
      code: item.code,
      cim10Code: item.cim10Code,
      label: item.label,
      categorie: item.categorie,
    }));
  }
}
