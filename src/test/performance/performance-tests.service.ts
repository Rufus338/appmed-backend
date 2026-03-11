import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { RedisCacheService } from '../../cache/redis-cache.service';

export interface PerformanceTestResult {
  testName: string;
  duration: number;
  success: boolean;
  error?: string;
  metrics: {
    avgResponseTime: number;
    maxResponseTime: number;
    minResponseTime: number;
    throughput: number; // requests per second
    errorRate: number;
    memoryUsage: number;
    cpuUsage: number;
  };
}

export interface PerformanceReport {
  timestamp: Date;
  totalTests: number;
  successfulTests: number;
  failedTests: number;
  averageResponseTime: number;
  totalThroughput: number;
  overallErrorRate: number;
  results: PerformanceTestResult[];
  recommendations: string[];
}

@Injectable()
export class PerformanceTestsService {
  private readonly logger = new Logger(PerformanceTestsService.name);

  constructor(
    private readonly configService: ConfigService,
    private readonly cacheService: RedisCacheService,
  ) {}

  /**
   * Exécute tous les tests de performance
   */
  async runAllPerformanceTests(): Promise<PerformanceReport> {
    this.logger.log('⚡ Démarrage des tests de performance...');

    const results: PerformanceTestResult[] = [];

    // Tests de base de données
    results.push(await this.testDatabasePerformance());
    
    // Tests de cache
    results.push(await this.testCachePerformance());
    
    // Tests d'API
    results.push(await this.testApiPerformance());
    
    // Tests de mémoire
    results.push(await this.testMemoryPerformance());
    
    // Tests de CPU
    results.push(await this.testCpuPerformance());

    return this.generatePerformanceReport(results);
  }

  /**
   * Test de performance de la base de données
   */
  private async testDatabasePerformance(): Promise<PerformanceTestResult> {
    const testName = 'Database Performance Test';
    const startTime = Date.now();
    const iterations = 100;
    const responseTimes: number[] = [];
    let errors = 0;

    try {
      // Simuler des requêtes de base de données
      for (let i = 0; i < iterations; i++) {
        const queryStart = Date.now();
        
        // Simuler une requête de base de données
        await this.simulateDatabaseQuery();
        
        const queryDuration = Date.now() - queryStart;
        responseTimes.push(queryDuration);
      }

      const duration = Date.now() - startTime;
      const avgResponseTime = responseTimes.reduce((a, b) => a + b, 0) / responseTimes.length;
      const maxResponseTime = Math.max(...responseTimes);
      const minResponseTime = Math.min(...responseTimes);
      const throughput = (iterations / duration) * 1000; // req/s
      const errorRate = (errors / iterations) * 100;

      return {
        testName,
        duration,
        success: errorRate < 5, // Succès si moins de 5% d'erreurs
        metrics: {
          avgResponseTime,
          maxResponseTime,
          minResponseTime,
          throughput,
          errorRate,
          memoryUsage: process.memoryUsage().heapUsed / 1024 / 1024, // MB
          cpuUsage: 0, // À implémenter avec un monitoring CPU
        },
      };
    } catch (error) {
      return {
        testName,
        duration: Date.now() - startTime,
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
        metrics: {
          avgResponseTime: 0,
          maxResponseTime: 0,
          minResponseTime: 0,
          throughput: 0,
          errorRate: 100,
          memoryUsage: process.memoryUsage().heapUsed / 1024 / 1024,
          cpuUsage: 0,
        },
      };
    }
  }

  /**
   * Test de performance du cache
   */
  private async testCachePerformance(): Promise<PerformanceTestResult> {
    const testName = 'Cache Performance Test';
    const startTime = Date.now();
    const iterations = 1000;
    const responseTimes: number[] = [];
    let errors = 0;

    try {
      // Test de performance du cache Redis
      for (let i = 0; i < iterations; i++) {
        const queryStart = Date.now();
        
        const key = `perf-test:${i}`;
        const value = { data: `test-${i}`, timestamp: Date.now() };
        
        // Test SET
        await this.cacheService.set(key, value, { ttl: 60 });
        
        // Test GET
        await this.cacheService.get(key);
        
        const queryDuration = Date.now() - queryStart;
        responseTimes.push(queryDuration);
      }

      const duration = Date.now() - startTime;
      const avgResponseTime = responseTimes.reduce((a, b) => a + b, 0) / responseTimes.length;
      const maxResponseTime = Math.max(...responseTimes);
      const minResponseTime = Math.min(...responseTimes);
      const throughput = (iterations / duration) * 1000;
      const errorRate = (errors / iterations) * 100;

      return {
        testName,
        duration,
        success: avgResponseTime < 10, // Succès si moins de 10ms en moyenne
        metrics: {
          avgResponseTime,
          maxResponseTime,
          minResponseTime,
          throughput,
          errorRate,
          memoryUsage: process.memoryUsage().heapUsed / 1024 / 1024,
          cpuUsage: 0,
        },
      };
    } catch (error) {
      return {
        testName,
        duration: Date.now() - startTime,
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
        metrics: {
          avgResponseTime: 0,
          maxResponseTime: 0,
          minResponseTime: 0,
          throughput: 0,
          errorRate: 100,
          memoryUsage: process.memoryUsage().heapUsed / 1024 / 1024,
          cpuUsage: 0,
        },
      };
    }
  }

  /**
   * Test de performance de l'API
   */
  private async testApiPerformance(): Promise<PerformanceTestResult> {
    const testName = 'API Performance Test';
    const startTime = Date.now();
    const iterations = 50;
    const responseTimes: number[] = [];
    let errors = 0;

    try {
      // Simuler des appels d'API
      for (let i = 0; i < iterations; i++) {
        const queryStart = Date.now();
        
        // Simuler un appel d'API
        await this.simulateApiCall();
        
        const queryDuration = Date.now() - queryStart;
        responseTimes.push(queryDuration);
      }

      const duration = Date.now() - startTime;
      const avgResponseTime = responseTimes.reduce((a, b) => a + b, 0) / responseTimes.length;
      const maxResponseTime = Math.max(...responseTimes);
      const minResponseTime = Math.min(...responseTimes);
      const throughput = (iterations / duration) * 1000;
      const errorRate = (errors / iterations) * 100;

      return {
        testName,
        duration,
        success: avgResponseTime < 200, // Succès si moins de 200ms en moyenne
        metrics: {
          avgResponseTime,
          maxResponseTime,
          minResponseTime,
          throughput,
          errorRate,
          memoryUsage: process.memoryUsage().heapUsed / 1024 / 1024,
          cpuUsage: 0,
        },
      };
    } catch (error) {
      return {
        testName,
        duration: Date.now() - startTime,
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
        metrics: {
          avgResponseTime: 0,
          maxResponseTime: 0,
          minResponseTime: 0,
          throughput: 0,
          errorRate: 100,
          memoryUsage: process.memoryUsage().heapUsed / 1024 / 1024,
          cpuUsage: 0,
        },
      };
    }
  }

  /**
   * Test de performance mémoire
   */
  private async testMemoryPerformance(): Promise<PerformanceTestResult> {
    const testName = 'Memory Performance Test';
    const startTime = Date.now();
    const initialMemory = process.memoryUsage().heapUsed;
    const iterations = 1000;
    const responseTimes: number[] = [];

    try {
      // Test d'utilisation mémoire
      const dataStructures: any[] = [];
      
      for (let i = 0; i < iterations; i++) {
        const queryStart = Date.now();
        
        // Créer des structures de données pour tester la mémoire
        const data = {
          id: i,
          name: `Test Object ${i}`,
          data: new Array(100).fill(`data-${i}`),
          timestamp: Date.now(),
        };
        
        dataStructures.push(data);
        
        const queryDuration = Date.now() - queryStart;
        responseTimes.push(queryDuration);
      }

      const finalMemory = process.memoryUsage().heapUsed;
      const memoryIncrease = (finalMemory - initialMemory) / 1024 / 1024; // MB
      
      // Nettoyer la mémoire
      dataStructures.length = 0;

      const duration = Date.now() - startTime;
      const avgResponseTime = responseTimes.reduce((a, b) => a + b, 0) / responseTimes.length;
      const maxResponseTime = Math.max(...responseTimes);
      const minResponseTime = Math.min(...responseTimes);
      const throughput = (iterations / duration) * 1000;
      const errorRate = 0;

      return {
        testName,
        duration,
        success: memoryIncrease < 100, // Succès si moins de 100MB d'augmentation
        metrics: {
          avgResponseTime,
          maxResponseTime,
          minResponseTime,
          throughput,
          errorRate,
          memoryUsage: finalMemory / 1024 / 1024,
          cpuUsage: 0,
        },
      };
    } catch (error) {
      return {
        testName,
        duration: Date.now() - startTime,
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
        metrics: {
          avgResponseTime: 0,
          maxResponseTime: 0,
          minResponseTime: 0,
          throughput: 0,
          errorRate: 100,
          memoryUsage: process.memoryUsage().heapUsed / 1024 / 1024,
          cpuUsage: 0,
        },
      };
    }
  }

  /**
   * Test de performance CPU
   */
  private async testCpuPerformance(): Promise<PerformanceTestResult> {
    const testName = 'CPU Performance Test';
    const startTime = Date.now();
    const iterations = 10000;
    const responseTimes: number[] = [];

    try {
      // Test de charge CPU
      for (let i = 0; i < iterations; i++) {
        const queryStart = Date.now();
        
        // Opérations CPU intensives
        let result = 0;
        for (let j = 0; j < 1000; j++) {
          result += Math.sqrt(j) * Math.sin(j) * Math.cos(j);
        }
        
        const queryDuration = Date.now() - queryStart;
        responseTimes.push(queryDuration);
      }

      const duration = Date.now() - startTime;
      const avgResponseTime = responseTimes.reduce((a, b) => a + b, 0) / responseTimes.length;
      const maxResponseTime = Math.max(...responseTimes);
      const minResponseTime = Math.min(...responseTimes);
      const throughput = (iterations / duration) * 1000;
      const errorRate = 0;

      return {
        testName,
        duration,
        success: avgResponseTime < 1, // Succès si moins de 1ms en moyenne
        metrics: {
          avgResponseTime,
          maxResponseTime,
          minResponseTime,
          throughput,
          errorRate,
          memoryUsage: process.memoryUsage().heapUsed / 1024 / 1024,
          cpuUsage: 0,
        },
      };
    } catch (error) {
      return {
        testName,
        duration: Date.now() - startTime,
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
        metrics: {
          avgResponseTime: 0,
          maxResponseTime: 0,
          minResponseTime: 0,
          throughput: 0,
          errorRate: 100,
          memoryUsage: process.memoryUsage().heapUsed / 1024 / 1024,
          cpuUsage: 0,
        },
      };
    }
  }

  /**
   * Simule une requête de base de données
   */
  private async simulateDatabaseQuery(): Promise<void> {
    // Simuler une requête de base de données avec un délai
    await new Promise(resolve => setTimeout(resolve, Math.random() * 10 + 5)); // 5-15ms
  }

  /**
   * Simule un appel d'API
   */
  private async simulateApiCall(): Promise<void> {
    // Simuler un appel d'API avec un délai
    await new Promise(resolve => setTimeout(resolve, Math.random() * 50 + 20)); // 20-70ms
  }

  /**
   * Génère le rapport de performance
   */
  private generatePerformanceReport(results: PerformanceTestResult[]): PerformanceReport {
    const totalTests = results.length;
    const successfulTests = results.filter(r => r.success).length;
    const failedTests = totalTests - successfulTests;
    
    const totalResponseTime = results.reduce((sum, r) => sum + r.metrics.avgResponseTime, 0);
    const averageResponseTime = totalResponseTime / totalTests;
    
    const totalThroughput = results.reduce((sum, r) => sum + r.metrics.throughput, 0);
    const totalErrorRate = results.reduce((sum, r) => sum + r.metrics.errorRate, 0) / totalTests;

    const recommendations: string[] = [];
    
    // Analyser les résultats et générer des recommandations
    const slowTests = results.filter(r => r.metrics.avgResponseTime > 100);
    if (slowTests.length > 0) {
      recommendations.push(`Optimiser les performances de ${slowTests.length} test(s) lent(s)`);
    }

    const highErrorTests = results.filter(r => r.metrics.errorRate > 5);
    if (highErrorTests.length > 0) {
      recommendations.push(`Réduire le taux d'erreur de ${highErrorTests.length} test(s)`);
    }

    const highMemoryTests = results.filter(r => r.metrics.memoryUsage > 100);
    if (highMemoryTests.length > 0) {
      recommendations.push(`Optimiser l'utilisation mémoire de ${highMemoryTests.length} test(s)`);
    }

    if (recommendations.length === 0) {
      recommendations.push('Les performances sont satisfaisantes');
    }

    const report: PerformanceReport = {
      timestamp: new Date(),
      totalTests,
      successfulTests,
      failedTests,
      averageResponseTime,
      totalThroughput,
      overallErrorRate: totalErrorRate,
      results,
      recommendations,
    };

    this.logger.log(`⚡ Tests de performance terminés. ${successfulTests}/${totalTests} tests réussis`);
    this.logger.log(`📊 Temps de réponse moyen: ${averageResponseTime.toFixed(2)}ms`);
    this.logger.log(`🚀 Débit total: ${totalThroughput.toFixed(2)} req/s`);
    this.logger.log(`❌ Taux d'erreur global: ${totalErrorRate.toFixed(2)}%`);

    return report;
  }

  /**
   * Test de performance de charge
   */
  async runLoadTest(concurrentUsers: number, duration: number): Promise<PerformanceTestResult> {
    const testName = `Load Test (${concurrentUsers} users, ${duration}s)`;
    const startTime = Date.now();
    const responseTimes: number[] = [];
    let totalRequests = 0;
    let errors = 0;

    try {
      // Simuler des utilisateurs concurrents
      const promises: Promise<void>[] = [];
      
      for (let i = 0; i < concurrentUsers; i++) {
        promises.push(this.simulateConcurrentUser(duration, responseTimes, () => totalRequests++, () => errors++));
      }

      await Promise.all(promises);

      const testDuration = Date.now() - startTime;
      const avgResponseTime = responseTimes.length > 0 
        ? responseTimes.reduce((a, b) => a + b, 0) / responseTimes.length 
        : 0;
      const maxResponseTime = responseTimes.length > 0 ? Math.max(...responseTimes) : 0;
      const minResponseTime = responseTimes.length > 0 ? Math.min(...responseTimes) : 0;
      const throughput = (totalRequests / testDuration) * 1000;
      const errorRate = totalRequests > 0 ? (errors / totalRequests) * 100 : 0;

      return {
        testName,
        duration: testDuration,
        success: errorRate < 5 && avgResponseTime < 500, // Succès si moins de 5% d'erreurs et moins de 500ms
        metrics: {
          avgResponseTime,
          maxResponseTime,
          minResponseTime,
          throughput,
          errorRate,
          memoryUsage: process.memoryUsage().heapUsed / 1024 / 1024,
          cpuUsage: 0,
        },
      };
    } catch (error) {
      return {
        testName,
        duration: Date.now() - startTime,
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
        metrics: {
          avgResponseTime: 0,
          maxResponseTime: 0,
          minResponseTime: 0,
          throughput: 0,
          errorRate: 100,
          memoryUsage: process.memoryUsage().heapUsed / 1024 / 1024,
          cpuUsage: 0,
        },
      };
    }
  }

  /**
   * Simule un utilisateur concurrent
   */
  private async simulateConcurrentUser(
    duration: number, 
    responseTimes: number[], 
    incrementRequests: () => void,
    incrementErrors: () => void
  ): Promise<void> {
    const endTime = Date.now() + (duration * 1000);
    
    while (Date.now() < endTime) {
      try {
        const start = Date.now();
        await this.simulateApiCall();
        const responseTime = Date.now() - start;
        
        responseTimes.push(responseTime);
        incrementRequests();
        
        // Attendre un peu entre les requêtes
        await new Promise(resolve => setTimeout(resolve, Math.random() * 100));
      } catch (error) {
        incrementErrors();
      }
    }
  }
} 