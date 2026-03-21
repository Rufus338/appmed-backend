import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { exec } from 'child_process';
import { promisify } from 'util';
import * as fs from 'fs/promises';
import * as path from 'path';

const execAsync = promisify(exec);

export interface CodeQualityMetrics {
  coverage: {
    lines: number;
    statements: number;
    functions: number;
    branches: number;
  };
  complexity: {
    cyclomatic: number;
    cognitive: number;
  };
  maintainability: {
    index: number;
    technicalDebt: string;
  };
  duplications: {
    lines: number;
    blocks: number;
  };
  violations: {
    blocker: number;
    critical: number;
    major: number;
    minor: number;
    info: number;
  };
  security: {
    vulnerabilities: number;
    hotspots: number;
  };
  reliability: {
    bugs: number;
    reliability_rating: string;
  };
  timestamp: Date;
}

export interface QualityGate {
  status: 'PASSED' | 'FAILED' | 'WARNING';
  conditions: {
    metric: string;
    operator: string;
    value: string;
    threshold: string;
    actual: string;
    status: 'PASSED' | 'FAILED';
  }[];
}

export interface TechnicalDebtItem {
  file: string;
  line: number;
  rule: string;
  severity: string;
  message: string;
  effort: string;
  type: 'CODE_SMELL' | 'BUG' | 'VULNERABILITY' | 'SECURITY_HOTSPOT';
}

@Injectable()
export class CodeQualityService {
  private readonly logger = new Logger(CodeQualityService.name);
  private readonly sonarQubeUrl: string;
  private readonly sonarToken: string;
  private readonly projectKey: string;

  constructor(private readonly configService: ConfigService) {
    this.sonarQubeUrl = this.configService.get(
      'SONAR_HOST_URL',
      'http://localhost:9000',
    );
    this.sonarToken = this.configService.get('SONAR_TOKEN', '');
    this.projectKey = this.configService.get(
      'SONAR_PROJECT_KEY',
      'mediqora-backend',
    );
  }

  /**
   * Run code analysis with SonarQube
   */
  async runCodeAnalysis(): Promise<{
    success: boolean;
    scannerOutput: string;
  }> {
    try {
      this.logger.log('Starting SonarQube analysis...');

      const sonarCommand = this.buildSonarCommand();
      const { stdout, stderr } = await execAsync(sonarCommand);

      if (stderr && stderr.includes('ERROR')) {
        throw new Error(`SonarQube analysis failed: ${stderr}`);
      }

      this.logger.log('SonarQube analysis completed successfully');
      return { success: true, scannerOutput: stdout };
    } catch (error) {
      this.logger.error('SonarQube analysis failed', error);
      return {
        success: false,
        scannerOutput: error instanceof Error ? error.message : String(error),
      };
    }
  }

  /**
   * Get quality metrics from SonarQube API
   */
  async getQualityMetrics(): Promise<CodeQualityMetrics> {
    try {
      const metrics = await this.fetchSonarMetrics();

      return {
        coverage: {
          lines: parseFloat(metrics?.coverage || '0'),
          statements: parseFloat(metrics?.line_coverage || '0'),
          functions: parseFloat(metrics?.coverage || '0'),
          branches: parseFloat(metrics?.branch_coverage || '0'),
        },
        complexity: {
          cyclomatic: parseInt(metrics?.complexity || '0'),
          cognitive: parseInt(metrics?.cognitive_complexity || '0'),
        },
        maintainability: {
          index: parseFloat(metrics?.sqale_rating || '0'),
          technicalDebt: metrics?.sqale_index || '0min',
        },
        duplications: {
          lines: parseInt(metrics?.duplicated_lines || '0'),
          blocks: parseInt(metrics?.duplicated_blocks || '0'),
        },
        violations: {
          blocker: parseInt(metrics?.blocker_violations || '0'),
          critical: parseInt(metrics?.critical_violations || '0'),
          major: parseInt(metrics?.major_violations || '0'),
          minor: parseInt(metrics?.minor_violations || '0'),
          info: parseInt(metrics?.info_violations || '0'),
        },
        security: {
          vulnerabilities: parseInt(metrics?.vulnerabilities || '0'),
          hotspots: parseInt(metrics?.security_hotspots || '0'),
        },
        reliability: {
          bugs: parseInt(metrics?.bugs || '0'),
          reliability_rating: metrics?.reliability_rating || 'A',
        },
        timestamp: new Date(),
      };
    } catch (error) {
      this.logger.error(
        'Failed to fetch quality metrics',
        error instanceof Error ? error.message : String(error),
      );
      throw error;
    }
  }

  /**
   * Get quality gate status
   */
  async getQualityGateStatus(): Promise<QualityGate> {
    try {
      const response = await this.makeSonarRequest(
        `/api/qualitygates/project_status?projectKey=${this.projectKey}`,
      );

      if (!response || !response.projectStatus) {
        return {
          status: 'FAILED',
          conditions: [],
        };
      }

      return {
        status: response.projectStatus.status,
        conditions: response.projectStatus.conditions || [],
      };
    } catch (error) {
      this.logger.error(
        'Failed to fetch quality gate status',
        error instanceof Error ? error.message : String(error),
      );
      throw error;
    }
  }

  /**
   * Get technical debt items
   */
  async getTechnicalDebt(): Promise<TechnicalDebtItem[]> {
    try {
      const response = await this.makeSonarRequest(
        `/api/issues/search?componentKeys=${this.projectKey}&types=CODE_SMELL&resolved=false&ps=500`,
      );

      return response.issues.map((issue: any) => ({
        file: issue.component.replace(`${this.projectKey}:`, ''),
        line: issue.line || 0,
        rule: issue.rule,
        severity: issue.severity,
        message: issue.message,
        effort: issue.effort || '0min',
        type: issue.type,
      }));
    } catch (error) {
      this.logger.error('Failed to fetch technical debt', error);
      throw error;
    }
  }

  /**
   * Run test coverage analysis
   */
  async runCoverageAnalysis(): Promise<{ success: boolean; coverage: number }> {
    try {
      this.logger.log('Running test coverage analysis...');

      // Run Jest with coverage
      const { stdout } = await execAsync('npm run test:cov -- --silent');

      // Parse coverage from Jest output
      const coverageMatch = stdout.match(/All files\s+\|\s+([\d.]+)/);
      const coverage = coverageMatch ? parseFloat(coverageMatch[1] || '0') : 0;

      this.logger.log(`Test coverage: ${coverage}%`);
      return { success: true, coverage };
    } catch (error) {
      this.logger.error('Coverage analysis failed', error);
      return { success: false, coverage: 0 };
    }
  }

  /**
   * Run lint analysis
   */
  async runLintAnalysis(): Promise<{
    success: boolean;
    errors: number;
    warnings: number;
    issues: any[];
  }> {
    try {
      this.logger.log('Running ESLint analysis...');

      const { stdout } = await execAsync('npx eslint src --format json');
      const results = JSON.parse(stdout);

      let errors = 0;
      let warnings = 0;
      const issues: any[] = [];

      results.forEach((file: any) => {
        file.messages.forEach((message: any) => {
          if (message.severity === 2) errors++;
          if (message.severity === 1) warnings++;

          issues.push({
            file: file.filePath,
            line: message.line,
            column: message.column,
            rule: message.ruleId,
            severity: message.severity === 2 ? 'error' : 'warning',
            message: message.message,
          });
        });
      });

      this.logger.log(
        `Lint analysis completed: ${errors} errors, ${warnings} warnings`,
      );
      return { success: true, errors, warnings, issues };
    } catch (error) {
      this.logger.error('Lint analysis failed', error);
      return { success: false, errors: 0, warnings: 0, issues: [] };
    }
  }

  /**
   * Generate quality report
   */
  async generateQualityReport(): Promise<{
    metrics: CodeQualityMetrics;
    qualityGate: QualityGate;
    technicalDebt: TechnicalDebtItem[];
    coverage: { success: boolean; coverage: number };
    lint: { success: boolean; errors: number; warnings: number };
    recommendations: string[];
  }> {
    try {
      this.logger.log('Generating comprehensive quality report...');

      const [metricsResult, qualityGateResult, technicalDebt, coverage, lint] =
        await Promise.all([
          this.getQualityMetrics().catch(() => null),
          this.getQualityGateStatus().catch(() => null),
          this.getTechnicalDebt().catch(() => []),
          this.runCoverageAnalysis(),
          this.runLintAnalysis(),
        ]);

      // Provide default values if metrics or qualityGate are null
      const metrics = metricsResult || {
        coverage: { lines: 0, statements: 0, functions: 0, branches: 0 },
        complexity: { cyclomatic: 0, cognitive: 0 },
        maintainability: { index: 0, technicalDebt: '0min' },
        duplications: { lines: 0, blocks: 0 },
        violations: { blocker: 0, critical: 0, major: 0, minor: 0, info: 0 },
        security: { vulnerabilities: 0, hotspots: 0 },
        reliability: { bugs: 0, reliability_rating: 'E' },
        timestamp: new Date(),
      };

      const qualityGate = qualityGateResult || {
        status: 'FAILED' as const,
        conditions: [],
      };

      const recommendations = this.generateRecommendations({
        metrics,
        qualityGate,
        technicalDebt,
        coverage,
        lint,
      });

      return {
        metrics,
        qualityGate,
        technicalDebt,
        coverage,
        lint,
        recommendations,
      };
    } catch (error) {
      this.logger.error('Failed to generate quality report', error);
      throw error;
    }
  }

  /**
   * Check if quality standards are met
   */
  async checkQualityStandards(): Promise<{
    passed: boolean;
    issues: string[];
    score: number;
  }> {
    const report = await this.generateQualityReport();
    const issues: string[] = [];
    let score = 100;

    // Check coverage threshold (minimum 80%)
    if (report.coverage.coverage < 80) {
      issues.push(
        `Low test coverage: ${report.coverage.coverage}% (minimum: 80%)`,
      );
      score -= 20;
    }

    // Check lint errors
    if (report.lint.errors > 0) {
      issues.push(`ESLint errors found: ${report.lint.errors}`);
      score -= 15;
    }

    // Check critical violations
    if (report.metrics?.violations.critical > 0) {
      issues.push(`Critical violations: ${report.metrics.violations.critical}`);
      score -= 25;
    }

    // Check blockers
    if (report.metrics?.violations.blocker > 0) {
      issues.push(`Blocker violations: ${report.metrics.violations.blocker}`);
      score -= 30;
    }

    // Check security vulnerabilities
    if (report.metrics?.security.vulnerabilities > 0) {
      issues.push(
        `Security vulnerabilities: ${report.metrics.security.vulnerabilities}`,
      );
      score -= 20;
    }

    // Check quality gate
    if (report.qualityGate?.status === 'FAILED') {
      issues.push('Quality gate failed');
      score -= 10;
    }

    return {
      passed: issues.length === 0,
      issues,
      score: Math.max(0, score),
    };
  }

  /**
   * Schedule quality analysis
   */
  async scheduleAnalysis(cronExpression: string): Promise<void> {
    // This would integrate with a job scheduler like Bull or node-cron
    this.logger.log(`Quality analysis scheduled with cron: ${cronExpression}`);

    // Placeholder for actual scheduling implementation
    // You would use Bull queues or node-cron here
  }

  /**
   * Private helper methods
   */
  private buildSonarCommand(): string {
    const baseCommand = 'npx sonar-scanner';
    const params = [
      `-Dsonar.projectKey=${this.projectKey}`,
      `-Dsonar.sources=src`,
      `-Dsonar.host.url=${this.sonarQubeUrl}`,
      `-Dsonar.login=${this.sonarToken}`,
      `-Dsonar.typescript.lcov.reportPaths=coverage/lcov.info`,
      `-Dsonar.coverage.exclusions=**/*.spec.ts,**/*.test.ts`,
      `-Dsonar.exclusions=node_modules/**,dist/**,coverage/**`,
    ];

    return `${baseCommand} ${params.join(' ')}`;
  }

  private async fetchSonarMetrics(): Promise<any> {
    const metricsKeys = [
      'coverage',
      'line_coverage',
      'branch_coverage',
      'complexity',
      'cognitive_complexity',
      'sqale_rating',
      'sqale_index',
      'duplicated_lines',
      'duplicated_blocks',
      'blocker_violations',
      'critical_violations',
      'major_violations',
      'minor_violations',
      'info_violations',
      'vulnerabilities',
      'security_hotspots',
      'bugs',
      'reliability_rating',
    ].join(',');

    const response = await this.makeSonarRequest(
      `/api/measures/component?component=${this.projectKey}&metricKeys=${metricsKeys}`,
    );

    const metrics: any = {};
    response.component.measures.forEach((measure: any) => {
      metrics[measure.metric] = measure.value;
    });

    return metrics;
  }

  private async makeSonarRequest(endpoint: string): Promise<any> {
    const url = `${this.sonarQubeUrl}${endpoint}`;

    // Here you would use an HTTP client like axios
    // For now, we'll simulate the request
    this.logger.debug(`Making SonarQube request: ${url}`);

    // Placeholder - replace with actual HTTP request
    return Promise.resolve({
      component: { measures: [] },
      projectStatus: { status: 'PASSED', conditions: [] },
      issues: [],
    });
  }

  private generateRecommendations(report: any): string[] {
    const recommendations: string[] = [];

    if (report.coverage?.coverage < 80) {
      recommendations.push('Increase test coverage to at least 80%');
    }

    if (report.lint?.errors > 0) {
      recommendations.push('Fix all ESLint errors before deployment');
    }

    if (report.metrics?.violations.critical > 0) {
      recommendations.push('Address critical code violations immediately');
    }

    if (report.metrics?.security.vulnerabilities > 0) {
      recommendations.push('Fix security vulnerabilities as priority');
    }

    if (report.technicalDebt?.length > 10) {
      recommendations.push('Plan technical debt reduction sprint');
    }

    if (report.metrics?.complexity.cognitive > 15) {
      recommendations.push(
        'Refactor complex functions to improve maintainability',
      );
    }

    return recommendations;
  }
}
