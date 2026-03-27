// scripts/verify-tracking-consistency.ts
// Script de vérification de la cohérence du tracking dans tous les services
// Dépendances: TypeScript, Node.js, fs
// Comment utiliser: npm run ts-node scripts/verify-tracking-consistency.ts

import * as fs from 'fs';
import * as path from 'path';

interface TrackingCall {
  file: string;
  line: number;
  method: string;
  eventName: string;
  context: string;
}

interface TrackingIssue {
  type: 'missing_tracking' | 'inconsistent_event' | 'missing_payload' | 'hardcoded_event';
  file: string;
  line: number;
  description: string;
  suggestion?: string;
}

class TrackingConsistencyChecker {
  private trackingCalls: TrackingCall[] = [];
  private issues: TrackingIssue[] = [];
  
  // Événements attendus selon la spécification
  private expectedEvents = [
    'subscription.paywall_view',
    'subscription.limit_reached',
    'subscription.upgrade_clicked',
    'subscription.trial_started',
    'subscription.converted',
    'schedule.access_blocked',
    'ia.quota_reached',
  ];

  // Méthodes qui devraient déclencher du tracking
  private trackingTriggers = [
    'checkLimits',
    'incrementAndCheck',
    'canActivate', // pour les guards
    'changePlan',
    'createSubscription',
  ];

  async verifyConsistency(): Promise<void> {
    console.log('🔍 Vérification de la cohérence du tracking...\n');

    await this.scanSourceFiles();
    this.analyzeTrackingCalls();
    this.checkForMissingTracking();
    this.validateEventNames();
    this.checkPayloadConsistency();
    
    this.generateReport();
  }

  private async scanSourceFiles(): Promise<void> {
    const srcDir = path.join(__dirname, '../src');
    await this.scanDirectory(srcDir);
  }

  private async scanDirectory(dir: string): Promise<void> {
    const files = fs.readdirSync(dir);
    
    for (const file of files) {
      const filePath = path.join(dir, file);
      const stat = fs.statSync(filePath);
      
      if (stat.isDirectory() && !file.includes('node_modules')) {
        await this.scanDirectory(filePath);
      } else if (file.endsWith('.ts') && !file.endsWith('.spec.ts') && !file.endsWith('.test.ts')) {
        await this.scanFile(filePath);
      }
    }
  }

  private async scanFile(filePath: string): Promise<void> {
    const content = fs.readFileSync(filePath, 'utf8');
    const lines = content.split('\n');
    
    lines.forEach((line, index) => {
      const lineNumber = index + 1;
      
      // Détecter les appels au TrackingService
      if (line.includes('trackingService.record') || 
          line.includes('this.trackingService.record') ||
          line.includes('trackEvent(')) {
        this.extractTrackingCall(filePath, lineNumber, line);
      }
      
      // Détecter les méthodes qui devraient avoir du tracking
      this.trackingTriggers.forEach(trigger => {
        if (line.includes(`${trigger}(`) && 
            (line.includes('async') || line.includes('Promise'))) {
          this.checkForTrackingInMethod(filePath, lineNumber, content, trigger);
        }
      });
    });
  }

  private extractTrackingCall(filePath: string, lineNumber: number, line: string): void {
    const relativePath = path.relative(path.join(__dirname, '../src'), filePath);
    
    // Extraire le nom de l'événement
    const eventMatch = line.match(/['"`"]([^'"`]+)['"`]/);
    const eventName = eventMatch?.[1] ?? 'UNKNOWN';
    
    // Extraire la méthode appelée
    const methodMatch = line.match(/(\w+)\s*\(/);
    const method = methodMatch?.[1] ?? 'UNKNOWN';
    
    this.trackingCalls.push({
      file: relativePath,
      line: lineNumber,
      method,
      eventName,
      context: line.trim(),
    });
  }

  /**
   * Vérifier les méthodes/classes globales susceptibles d'être sans tracking.
   * Note: la détection principale est faite dans `checkForTrackingInMethod` lors du scan.
   * Ici on peut consolider ou ajouter des règles globales si nécessaire.
   */
  private checkForMissingTracking(): void {
    // Placeholder: la logique de détection est faite pendant le scan (checkForTrackingInMethod)
    // Cette fonction existe pour éviter les erreurs TypeScript lorsqu'elle est appelée.
    return;
  }

  private checkForTrackingInMethod(
    filePath: string, 
    lineNumber: number, 
    content: string, 
    methodName: string
  ): void {
    const relativePath = path.relative(path.join(__dirname, '../src'), filePath);
    const lines = content.split('\n');
    
    // Chercher le tracking dans les 20 lignes suivantes
    let hasTracking = false;
    for (let i = lineNumber; i < Math.min(lineNumber + 20, lines.length); i++) {
      const currentLine = lines[i] ?? '';
      if (
        currentLine.includes('trackingService') ||
        currentLine.includes('trackEvent') ||
        currentLine.includes('record(')
      ) {
        hasTracking = true;
        break;
      }
    }
    
    if (!hasTracking && this.shouldHaveTracking(filePath, methodName)) {
      this.issues.push({
        type: 'missing_tracking',
        file: relativePath,
        line: lineNumber,
        description: `Méthode ${methodName} devrait inclure du tracking`,
        suggestion: `Ajouter un appel à trackingService.record() après la logique métier`,
      });
    }
  }

  private shouldHaveTracking(filePath: string, methodName: string): boolean {
    // Exclure les fichiers de test et certains services
    if (filePath.includes('.spec.') || 
        filePath.includes('.test.') ||
        filePath.includes('tracking.service.ts')) {
      return false;
    }
    
    // Les méthodes critiques devraient avoir du tracking
    const criticalMethods = ['checkLimits', 'incrementAndCheck', 'canActivate'];
    return criticalMethods.includes(methodName);
  }

  private analyzeTrackingCalls(): void {
    console.log(`📊 ${this.trackingCalls.length} appels de tracking détectés\n`);
    
    // Grouper par événement
    const eventCounts = this.trackingCalls.reduce((acc, call) => {
      acc[call.eventName] = (acc[call.eventName] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);
    
    console.log('Répartition des événements:');
    Object.entries(eventCounts)
      .sort(([,a], [,b]) => b - a)
      .forEach(([event, count]) => {
        console.log(`  ${event}: ${count} appels`);
      });
    console.log();
  }

  private validateEventNames(): void {
    const usedEvents = [...new Set(this.trackingCalls.map(call => call.eventName))];
    
    // Vérifier les événements non reconnus
    usedEvents.forEach(eventName => {
      if (!this.expectedEvents.includes(eventName) && eventName !== 'UNKNOWN') {
        this.issues.push({
          type: 'inconsistent_event',
          file: 'MULTIPLE',
          line: 0,
          description: `Événement non standard détecté: ${eventName}`,
          suggestion: `Vérifier si cet événement doit être ajouté à la liste officielle`,
        });
      }
    });
    
    // Vérifier les événements manquants
    this.expectedEvents.forEach(expectedEvent => {
      if (!usedEvents.includes(expectedEvent)) {
        this.issues.push({
          type: 'missing_tracking',
          file: 'GLOBAL',
          line: 0,
          description: `Événement attendu non trouvé: ${expectedEvent}`,
          suggestion: `Implémenter le tracking pour cet événement`,
        });
      }
    });
  }

  private checkPayloadConsistency(): void {
    // Vérifier que les payloads contiennent les champs requis
    this.trackingCalls.forEach(call => {
      if (call.eventName.startsWith('subscription.') || 
          call.eventName.startsWith('schedule.') || 
          call.eventName.startsWith('ia.')) {
        
        // Les événements devraient avoir userId et planType dans le payload
        if (!call.context.includes('userId') || !call.context.includes('planType')) {
          this.issues.push({
            type: 'missing_payload',
            file: call.file,
            line: call.line,
            description: `Payload incomplet pour ${call.eventName}`,
            suggestion: `Ajouter userId et planType au payload`,
          });
        }
      }
    });
  }

  private generateReport(): void {
    console.log('📋 RAPPORT DE COHÉRENCE DU TRACKING\n');
    console.log('=' .repeat(50));
    
    if (this.issues.length === 0) {
      console.log('✅ Aucun problème de cohérence détecté!');
      return;
    }
    
    console.log(`❌ ${this.issues.length} problème(s) détecté(s):\n`);
    
    // Grouper par type
    const issuesByType = this.issues.reduce((acc, issue) => {
      const list = acc[issue.type] || [];
      list.push(issue);
      acc[issue.type] = list;
      return acc;
    }, {} as Record<string, TrackingIssue[]>);
    
    Object.entries(issuesByType).forEach(([type, issues]) => {
      console.log(`\n🔸 ${type.toUpperCase().replace('_', ' ')} (${issues.length}):`);
      
      issues.forEach((issue, index) => {
        console.log(`  ${index + 1}. ${issue.file}:${issue.line}`);
        console.log(`     ${issue.description}`);
        if (issue.suggestion) {
          console.log(`     💡 ${issue.suggestion}`);
        }
        console.log();
      });
    });
    
    console.log('=' .repeat(50));
    console.log('\n📈 RECOMMANDATIONS:');
    console.log('1. Ajouter le tracking manquant dans les méthodes critiques');
    console.log('2. Standardiser les noms d\'événements');
    console.log('3. Vérifier que tous les payloads contiennent userId et planType');
    console.log('4. Ajouter des tests pour vérifier les appels de tracking');
    
    // Générer un fichier de rapport
    const reportPath = path.join(__dirname, '../tracking-consistency-report.json');
    fs.writeFileSync(reportPath, JSON.stringify({
      timestamp: new Date().toISOString(),
      trackingCalls: this.trackingCalls,
      issues: this.issues,
      summary: {
        totalCalls: this.trackingCalls.length,
        totalIssues: this.issues.length,
        issuesByType: Object.keys(issuesByType).reduce((acc, type) => {
          acc[type] = (issuesByType[type] || []).length;
          return acc;
        }, {} as Record<string, number>),
      },
    }, null, 2));
    
    console.log(`\n📄 Rapport détaillé sauvé: ${reportPath}`);
  }
}

// Exécution du script
async function main() {
  const checker = new TrackingConsistencyChecker();
  await checker.verifyConsistency();
}

if (require.main === module) {
  main().catch(console.error);
}

export default TrackingConsistencyChecker;