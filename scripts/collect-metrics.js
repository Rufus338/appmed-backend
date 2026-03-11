#!/usr/bin/env node

/**
 * Advanced Metrics Collection Script for AppMed Backend
 * Monitors performance, security, and business metrics in real-time
 */

const os = require('os');
const fs = require('fs').promises;
const path = require('path');
const { performance } = require('perf_hooks');

class MetricsCollector {
  constructor() {
    this.metrics = {
      system: {},
      application: {},
      database: {},
      security: {},
      business: {},
      performance: {},
    };
    
    this.startTime = Date.now();
    this.intervals = [];
    this.logFile = path.join(process.cwd(), 'logs', 'metrics.json');
    
    this.initializeLogging();
  }

  async initializeLogging() {
    try {
      await fs.mkdir(path.dirname(this.logFile), { recursive: true });
    } catch (error) {
      console.error('Failed to create logs directory:', error);
    }
  }

  /**
   * Start collecting metrics at specified intervals
   */
  start(intervalMs = 30000) {
    console.log(`🚀 Starting metrics collection every ${intervalMs / 1000}s`);
    
    // Collect initial metrics
    this.collectAllMetrics();
    
    // Set up periodic collection
    const interval = setInterval(() => {
      this.collectAllMetrics();
    }, intervalMs);
    
    this.intervals.push(interval);
    
    // Handle graceful shutdown
    process.on('SIGINT', () => this.stop());
    process.on('SIGTERM', () => this.stop());
  }

  /**
   * Stop metrics collection
   */
  stop() {
    console.log('🛑 Stopping metrics collection...');
    this.intervals.forEach(interval => clearInterval(interval));
    this.intervals = [];
    process.exit(0);
  }

  /**
   * Collect all types of metrics
   */
  async collectAllMetrics() {
    const timestamp = new Date().toISOString();
    
    try {
      await Promise.all([
        this.collectSystemMetrics(),
        this.collectApplicationMetrics(),
        this.collectDatabaseMetrics(),
        this.collectSecurityMetrics(),
        this.collectBusinessMetrics(),
        this.collectPerformanceMetrics(),
      ]);

      const metricsSnapshot = {
        timestamp,
        uptime: Date.now() - this.startTime,
        ...this.metrics,
      };

      await this.logMetrics(metricsSnapshot);
      this.displayMetrics(metricsSnapshot);
      
    } catch (error) {
      console.error('❌ Error collecting metrics:', error);
    }
  }

  /**
   * Collect system-level metrics
   */
  async collectSystemMetrics() {
    const cpuUsage = process.cpuUsage();
    const memUsage = process.memoryUsage();
    
    this.metrics.system = {
      cpu: {
        user: cpuUsage.user / 1000000, // Convert to seconds
        system: cpuUsage.system / 1000000,
        usage: await this.getCPUUsage(),
      },
      memory: {
        rss: memUsage.rss / 1024 / 1024, // MB
        heapTotal: memUsage.heapTotal / 1024 / 1024,
        heapUsed: memUsage.heapUsed / 1024 / 1024,
        external: memUsage.external / 1024 / 1024,
        arrayBuffers: memUsage.arrayBuffers / 1024 / 1024,
        systemTotal: os.totalmem() / 1024 / 1024,
        systemFree: os.freemem() / 1024 / 1024,
      },
      load: os.loadavg(),
      uptime: os.uptime(),
      platform: os.platform(),
      arch: os.arch(),
      nodeVersion: process.version,
    };
  }

  /**
   * Collect application-specific metrics
   */
  async collectApplicationMetrics() {
    try {
      // Get metrics from the running application
      const response = await this.fetchApplicationMetrics();
      
      this.metrics.application = {
        requests: response?.requests || 0,
        responses: response?.responses || 0,
        errors: response?.errors || 0,
        activeConnections: response?.activeConnections || 0,
        responseTime: response?.avgResponseTime || 0,
        throughput: response?.requestsPerSecond || 0,
        errorRate: response?.errorRate || 0,
        cacheHits: response?.cacheHits || 0,
        cacheMisses: response?.cacheMisses || 0,
        queueSize: response?.queueSize || 0,
      };
    } catch (error) {
      console.warn('⚠️  Could not fetch application metrics:', error.message);
      this.metrics.application = { status: 'unavailable' };
    }
  }

  /**
   * Collect database metrics
   */
  async collectDatabaseMetrics() {
    try {
      const dbMetrics = await this.fetchDatabaseMetrics();
      
      this.metrics.database = {
        connections: dbMetrics?.activeConnections || 0,
        queries: dbMetrics?.totalQueries || 0,
        slowQueries: dbMetrics?.slowQueries || 0,
        avgQueryTime: dbMetrics?.avgQueryTime || 0,
        lockWaits: dbMetrics?.lockWaits || 0,
        deadlocks: dbMetrics?.deadlocks || 0,
        cacheHitRatio: dbMetrics?.cacheHitRatio || 0,
        diskUsage: dbMetrics?.diskUsage || 0,
      };
    } catch (error) {
      console.warn('⚠️  Could not fetch database metrics:', error.message);
      this.metrics.database = { status: 'unavailable' };
    }
  }

  /**
   * Collect security metrics
   */
  async collectSecurityMetrics() {
    try {
      const securityMetrics = await this.fetchSecurityMetrics();
      
      this.metrics.security = {
        failedLogins: securityMetrics?.failedLogins || 0,
        rateLimitViolations: securityMetrics?.rateLimitViolations || 0,
        blockedIPs: securityMetrics?.blockedIPs || 0,
        suspiciousActivity: securityMetrics?.suspiciousActivity || 0,
        authTokensIssued: securityMetrics?.authTokensIssued || 0,
        authTokensRevoked: securityMetrics?.authTokensRevoked || 0,
        twoFactorAttempts: securityMetrics?.twoFactorAttempts || 0,
        passwordResets: securityMetrics?.passwordResets || 0,
      };
    } catch (error) {
      console.warn('⚠️  Could not fetch security metrics:', error.message);
      this.metrics.security = { status: 'unavailable' };
    }
  }

  /**
   * Collect business metrics
   */
  async collectBusinessMetrics() {
    try {
      const businessMetrics = await this.fetchBusinessMetrics();
      
      this.metrics.business = {
        activeUsers: businessMetrics?.activeUsers || 0,
        newPatients: businessMetrics?.newPatients || 0,
        consultations: businessMetrics?.consultations || 0,
        examinations: businessMetrics?.examinations || 0,
        prescriptions: businessMetrics?.prescriptions || 0,
        transfers: businessMetrics?.transfers || 0,
        revenue: businessMetrics?.revenue || 0,
        userSatisfaction: businessMetrics?.userSatisfaction || 0,
      };
    } catch (error) {
      console.warn('⚠️  Could not fetch business metrics:', error.message);
      this.metrics.business = { status: 'unavailable' };
    }
  }

  /**
   * Collect performance metrics
   */
  async collectPerformanceMetrics() {
    const eventLoopDelay = await this.measureEventLoopDelay();
    
    this.metrics.performance = {
      eventLoopDelay,
      gcStats: this.getGCStats(),
      handleCount: process._getActiveHandles().length,
      requestCount: process._getActiveRequests().length,
      hrtime: process.hrtime(),
      uptime: process.uptime(),
    };
  }

  /**
   * Fetch metrics from application health endpoint
   */
  async fetchApplicationMetrics() {
    try {
      const response = await fetch('http://localhost:3000/health/metrics');
      if (response.ok) {
        return await response.json();
      }
    } catch (error) {
      // Application might not be running or endpoint not available
      return null;
    }
  }

  /**
   * Fetch database metrics
   */
  async fetchDatabaseMetrics() {
    try {
      const response = await fetch('http://localhost:3000/health/database');
      if (response.ok) {
        return await response.json();
      }
    } catch (error) {
      return null;
    }
  }

  /**
   * Fetch security metrics
   */
  async fetchSecurityMetrics() {
    try {
      const response = await fetch('http://localhost:3000/health/security');
      if (response.ok) {
        return await response.json();
      }
    } catch (error) {
      return null;
    }
  }

  /**
   * Fetch business metrics
   */
  async fetchBusinessMetrics() {
    try {
      const response = await fetch('http://localhost:3000/health/business');
      if (response.ok) {
        return await response.json();
      }
    } catch (error) {
      return null;
    }
  }

  /**
   * Get CPU usage percentage
   */
  async getCPUUsage() {
    return new Promise((resolve) => {
      const startUsage = process.cpuUsage();
      const startTime = performance.now();
      
      setTimeout(() => {
        const endUsage = process.cpuUsage(startUsage);
        const endTime = performance.now();
        const timeDiff = endTime - startTime;
        
        const cpuPercent = ((endUsage.user + endUsage.system) / 1000) / timeDiff * 100;
        resolve(Math.round(cpuPercent * 100) / 100);
      }, 100);
    });
  }

  /**
   * Measure event loop delay
   */
  async measureEventLoopDelay() {
    return new Promise((resolve) => {
      const start = performance.now();
      setImmediate(() => {
        const delay = performance.now() - start;
        resolve(Math.round(delay * 100) / 100);
      });
    });
  }

  /**
   * Get garbage collection stats
   */
  getGCStats() {
    if (global.gc) {
      const before = process.memoryUsage();
      global.gc();
      const after = process.memoryUsage();
      
      return {
        freedMemory: (before.heapUsed - after.heapUsed) / 1024 / 1024,
        beforeGC: before.heapUsed / 1024 / 1024,
        afterGC: after.heapUsed / 1024 / 1024,
      };
    }
    return { status: 'gc not exposed' };
  }

  /**
   * Log metrics to file
   */
  async logMetrics(metrics) {
    try {
      const logEntry = JSON.stringify(metrics) + '\n';
      await fs.appendFile(this.logFile, logEntry);
    } catch (error) {
      console.error('Failed to log metrics:', error);
    }
  }

  /**
   * Display metrics in console
   */
  displayMetrics(metrics) {
    console.clear();
    console.log('📊 AppMed Backend Metrics Dashboard');
    console.log('=====================================');
    console.log(`🕐 Timestamp: ${metrics.timestamp}`);
    console.log(`⏱️  Uptime: ${Math.round(metrics.uptime / 1000)}s`);
    console.log('');

    // System Metrics
    console.log('💻 System Metrics:');
    console.log(`   CPU Usage: ${metrics.system.cpu.usage}%`);
    console.log(`   Memory: ${Math.round(metrics.system.memory.heapUsed)}MB / ${Math.round(metrics.system.memory.heapTotal)}MB`);
    console.log(`   System Memory: ${Math.round(metrics.system.memory.systemFree)}MB free / ${Math.round(metrics.system.memory.systemTotal)}MB total`);
    console.log(`   Load Average: [${metrics.system.load.map(l => l.toFixed(2)).join(', ')}]`);
    console.log('');

    // Application Metrics
    if (metrics.application.status !== 'unavailable') {
      console.log('🚀 Application Metrics:');
      console.log(`   Requests: ${metrics.application.requests}`);
      console.log(`   Response Time: ${metrics.application.responseTime}ms`);
      console.log(`   Error Rate: ${metrics.application.errorRate}%`);
      console.log(`   Throughput: ${metrics.application.throughput} req/s`);
      console.log(`   Cache Hit Rate: ${((metrics.application.cacheHits / (metrics.application.cacheHits + metrics.application.cacheMisses)) * 100 || 0).toFixed(1)}%`);
      console.log('');
    }

    // Database Metrics
    if (metrics.database.status !== 'unavailable') {
      console.log('🗄️  Database Metrics:');
      console.log(`   Active Connections: ${metrics.database.connections}`);
      console.log(`   Avg Query Time: ${metrics.database.avgQueryTime}ms`);
      console.log(`   Slow Queries: ${metrics.database.slowQueries}`);
      console.log(`   Cache Hit Ratio: ${(metrics.database.cacheHitRatio * 100).toFixed(1)}%`);
      console.log('');
    }

    // Security Metrics
    if (metrics.security.status !== 'unavailable') {
      console.log('🔒 Security Metrics:');
      console.log(`   Failed Logins: ${metrics.security.failedLogins}`);
      console.log(`   Rate Limit Violations: ${metrics.security.rateLimitViolations}`);
      console.log(`   Blocked IPs: ${metrics.security.blockedIPs}`);
      console.log(`   Suspicious Activity: ${metrics.security.suspiciousActivity}`);
      console.log('');
    }

    // Performance Metrics
    console.log('⚡ Performance Metrics:');
    console.log(`   Event Loop Delay: ${metrics.performance.eventLoopDelay}ms`);
    console.log(`   Active Handles: ${metrics.performance.handleCount}`);
    console.log(`   Active Requests: ${metrics.performance.requestCount}`);
    console.log('');

    // Health Status
    const healthStatus = this.calculateHealthStatus(metrics);
    console.log(`🏥 Overall Health: ${healthStatus.status} (${healthStatus.score}/100)`);
    
    if (healthStatus.warnings.length > 0) {
      console.log('⚠️  Warnings:');
      healthStatus.warnings.forEach(warning => console.log(`   - ${warning}`));
    }
    
    console.log('');
    console.log('Press Ctrl+C to stop monitoring...');
  }

  /**
   * Calculate overall health status
   */
  calculateHealthStatus(metrics) {
    let score = 100;
    const warnings = [];

    // CPU usage check
    if (metrics.system.cpu.usage > 80) {
      score -= 20;
      warnings.push('High CPU usage detected');
    } else if (metrics.system.cpu.usage > 60) {
      score -= 10;
      warnings.push('Moderate CPU usage');
    }

    // Memory usage check
    const memoryUsage = (metrics.system.memory.heapUsed / metrics.system.memory.heapTotal) * 100;
    if (memoryUsage > 85) {
      score -= 20;
      warnings.push('High memory usage detected');
    } else if (memoryUsage > 70) {
      score -= 10;
      warnings.push('Moderate memory usage');
    }

    // Event loop delay check
    if (metrics.performance.eventLoopDelay > 100) {
      score -= 15;
      warnings.push('High event loop delay');
    } else if (metrics.performance.eventLoopDelay > 50) {
      score -= 5;
      warnings.push('Moderate event loop delay');
    }

    // Application metrics check
    if (metrics.application.status !== 'unavailable') {
      if (metrics.application.errorRate > 5) {
        score -= 25;
        warnings.push('High error rate detected');
      } else if (metrics.application.errorRate > 2) {
        score -= 10;
        warnings.push('Moderate error rate');
      }

      if (metrics.application.responseTime > 1000) {
        score -= 15;
        warnings.push('Slow response times');
      } else if (metrics.application.responseTime > 500) {
        score -= 5;
        warnings.push('Moderate response times');
      }
    }

    // Security metrics check
    if (metrics.security.status !== 'unavailable') {
      if (metrics.security.suspiciousActivity > 10) {
        score -= 20;
        warnings.push('High suspicious activity');
      }
      
      if (metrics.security.rateLimitViolations > 50) {
        score -= 10;
        warnings.push('Many rate limit violations');
      }
    }

    const status = score >= 90 ? '🟢 Excellent' : 
                   score >= 75 ? '🟡 Good' : 
                   score >= 60 ? '🟠 Fair' : '🔴 Poor';

    return { status, score: Math.max(0, score), warnings };
  }
}

// Start metrics collection if run directly
if (require.main === module) {
  const collector = new MetricsCollector();
  const interval = process.argv[2] ? parseInt(process.argv[2]) * 1000 : 30000;
  collector.start(interval);
}

module.exports = MetricsCollector; 