/**
 * 🔄 DÉMONSTRATION : Authentification Unifiée
 *
 * Ce fichier démontre comment utiliser le nouveau système d'authentification
 * qui détecte automatiquement si un utilisateur est un Staff ou un User.
 */

import { Injectable, Logger } from '@nestjs/common';
import { EnhancedAuthService } from '../auth.service.enhanced';
import { LoginDto } from '../dto/login.dto';

@Injectable()
export class UnifiedAuthDemo {
  private readonly logger = new Logger(UnifiedAuthDemo.name);

  constructor(private readonly enhancedAuthService: EnhancedAuthService) {}

  /**
   * 🎯 DÉMONSTRATION 1 : Connexion Staff Automatique
   */
  async demoStaffLogin() {
    this.logger.log('🎯 DEMO 1 : Connexion Staff Automatique');

    const staffCredentials: LoginDto = {
      email: 'marie.dubois@hopital-central.com',
      password: 'medecin123',
    };

    try {
      // ✅ UNE SEULE REQUÊTE - Détection automatique
      const result =
        await this.enhancedAuthService.unifiedLogin(staffCredentials);

      this.logger.log('✅ Connexion réussie !');
      this.logger.log(`   Type détecté : ${result.user_type}`);
      this.logger.log(`   Staff ID : ${result.staff?.id}`);
      this.logger.log(`   Nom : ${result.staff?.nom}`);
      this.logger.log(`   Rôle : ${result.staff?.role}`);
      this.logger.log(`   Structure : ${result.staff?.structure.name}`);
      this.logger.log(`   Token : ${result.access_token.substring(0, 50)}...`);

      // 🎯 RÉSULTAT : Token staff directement utilisable
      return {
        success: true,
        message: 'Staff connecté automatiquement - pas de double connexion !',
        tokenType: result.user_type,
        accessToken: result.access_token,
        permissions: this.getStaffPermissions(result.staff?.role || ''),
      };
    } catch (error) {
      this.logger.error(
        `❌ Erreur de connexion : ${error instanceof Error ? error.message : 'Unknown error'}`,
      );
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  /**
   * 🎯 DÉMONSTRATION 2 : Connexion User Automatique
   */
  async demoUserLogin() {
    this.logger.log('🎯 DEMO 2 : Connexion User Automatique');

    const userCredentials: LoginDto = {
      email: 'admin@hopital-central.com',
      password: 'admin123',
    };

    try {
      // ✅ MÊME ENDPOINT - Détection automatique
      const result =
        await this.enhancedAuthService.unifiedLogin(userCredentials);

      this.logger.log('✅ Connexion réussie !');
      this.logger.log(`   Type détecté : ${result.user_type}`);
      this.logger.log(`   User ID : ${result.user?.id}`);
      this.logger.log(`   Email : ${result.user?.email}`);
      this.logger.log(`   Rôle : ${result.user?.role}`);
      this.logger.log(`   Token : ${result.access_token.substring(0, 50)}...`);

      return {
        success: true,
        message: 'User connecté automatiquement !',
        tokenType: result.user_type,
        accessToken: result.access_token,
        canUpgradeToStaff: await this.checkStaffUpgrade(result.access_token),
      };
    } catch (error) {
      this.logger.error(
        `❌ Erreur de connexion : ${error instanceof Error ? error.message : 'Unknown error'}`,
      );
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  /**
   * 🎯 DÉMONSTRATION 3 : Comparaison Ancien vs Nouveau Système
   */
  async demoComparison() {
    this.logger.log('🎯 DEMO 3 : Comparaison Ancien vs Nouveau');

    const staffEmail = 'marie.dubois@hopital-central.com';
    const password = 'medecin123';

    // ❌ ANCIEN SYSTÈME (2 étapes)
    this.logger.log('❌ ANCIEN SYSTÈME :');
    this.logger.log('   1. POST /auth/login → Token User');
    this.logger.log('   2. POST /staff/v2/login → Token Staff');
    this.logger.log('   = 2 requêtes + logique conditionnelle');

    // ✅ NOUVEAU SYSTÈME (1 étape)
    this.logger.log('✅ NOUVEAU SYSTÈME :');
    this.logger.log(
      '   1. POST /auth/unified/login → Token approprié automatiquement',
    );
    this.logger.log('   = 1 requête + détection automatique');

    try {
      const result = await this.enhancedAuthService.unifiedLogin({
        email: staffEmail,
        password: password,
      });

      return {
        oldSystem: {
          steps: 2,
          complexity: 'High',
          userExperience: 'Confusing',
          maintenance: 'Complex',
        },
        newSystem: {
          steps: 1,
          complexity: 'Low',
          userExperience: 'Simple',
          maintenance: 'Easy',
          result: `Détecté automatiquement comme ${result.user_type}`,
        },
      };
    } catch (error) {
      return {
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  /**
   * 🎯 DÉMONSTRATION 4 : Upgrade Token User → Staff
   */
  async demoTokenUpgrade() {
    this.logger.log('🎯 DEMO 4 : Upgrade Token User → Staff');

    // Simuler un token user existant
    const mockUserToken = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.user.token';

    try {
      const upgrade =
        await this.enhancedAuthService.upgradeToStaffToken(mockUserToken);

      if (upgrade) {
        this.logger.log('✅ Upgrade réussi !');
        this.logger.log(`   Token User → Token Staff`);
        this.logger.log(`   Nouveau type : ${upgrade.user_type}`);
        this.logger.log(`   Staff : ${upgrade.staff?.nom}`);

        return {
          success: true,
          message: 'Token upgradé avec succès !',
          oldType: 'user',
          newType: upgrade.user_type,
          staffInfo: upgrade.staff,
        };
      } else {
        this.logger.log('ℹ️ Pas de compte staff associé');
        return {
          success: false,
          message: 'Aucun compte staff trouvé pour cet utilisateur',
        };
      }
    } catch (error) {
      this.logger.error(
        `❌ Erreur upgrade : ${error instanceof Error ? error.message : 'Unknown error'}`,
      );
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  /**
   * 🎯 DÉMONSTRATION 5 : Gestion des Erreurs
   */
  async demoErrorHandling() {
    this.logger.log('🎯 DEMO 5 : Gestion des Erreurs');

    const testCases = [
      {
        name: 'Email inexistant',
        credentials: { email: 'inexistant@example.com', password: 'test' },
        expectedError: 'Identifiants invalides',
      },
      {
        name: 'Mot de passe incorrect',
        credentials: {
          email: 'marie.dubois@hopital-central.com',
          password: 'wrong',
        },
        expectedError: 'Mot de passe incorrect',
      },
    ];

    const results: Array<{
      test: string;
      result: string;
      message?: string;
    }> = [];

    for (const testCase of testCases) {
      this.logger.log(`   Test : ${testCase.name}`);

      try {
        await this.enhancedAuthService.unifiedLogin(testCase.credentials);
        results.push({ test: testCase.name, result: 'UNEXPECTED_SUCCESS' });
      } catch (error) {
        const errorMessage =
          error instanceof Error ? error.message : 'Unknown error';
        const isExpectedError = errorMessage.includes(testCase.expectedError);
        results.push({
          test: testCase.name,
          result: isExpectedError
            ? '✅ ERREUR_ATTENDUE'
            : '❌ ERREUR_INATTENDUE',
          message: errorMessage,
        });
        this.logger.log(`     → ${errorMessage}`);
      }
    }

    return {
      message: "Tests de gestion d'erreurs terminés",
      results,
    };
  }

  /**
   * 🎯 DÉMONSTRATION 6 : Workflow Complet
   */
  async demoCompleteWorkflow() {
    this.logger.log('🎯 DEMO 6 : Workflow Complet (Staff)');

    const workflow: Array<{
      step: string;
      result?: any;
      tokenType?: string;
      usage?: any;
    }> = [];

    // Étape 1 : Connexion
    this.logger.log('   Étape 1 : Connexion unifiée');
    const loginResult = await this.demoStaffLogin();
    workflow.push({ step: 'login', result: loginResult });

    if (!loginResult.success) {
      return { workflow, status: 'FAILED_AT_LOGIN' };
    }

    // Étape 2 : Vérification du type de token
    this.logger.log('   Étape 2 : Vérification du type de token');
    const tokenType = await this.enhancedAuthService.getTokenType(
      loginResult.accessToken || '',
    );
    workflow.push({ step: 'token_verification', tokenType });

    // Étape 3 : Simulation d'utilisation
    this.logger.log('   Étape 3 : Utilisation du token');
    const usage = this.simulateTokenUsage(
      loginResult.accessToken || '',
      tokenType,
    );
    workflow.push({ step: 'token_usage', usage });

    this.logger.log('✅ Workflow complet terminé !');

    return {
      workflow,
      status: 'SUCCESS',
      summary: {
        totalSteps: workflow.length,
        tokenType,
        permissions: loginResult.permissions,
        message:
          'Connexion unifiée réussie - Aucune double authentification requise !',
      },
    };
  }

  /**
   * Utilitaire : Obtenir les permissions selon le rôle staff
   */
  private getStaffPermissions(role: string): string[] {
    const permissions: { [key: string]: string[] } = {
      ADMIN_LOCAL: ['Gestion complète', 'Rapports', 'Configuration'],
      MEDECIN: ['Consultations', 'Ordonnances', 'Dossiers médicaux'],
      SECRETAIRE: ['Rendez-vous', 'Dossiers patients (lecture)', 'Accueil'],
      INFIRMIER: ['Soins', 'Examens', 'Dossiers (lecture)'],
      LABO: ['Analyses', 'Résultats', 'Examens biologiques'],
    };

    return (permissions as any)[role] || ['Permissions de base'];
  }

  /**
   * Utilitaire : Vérifier si un token user peut être upgradé
   */
  private async checkStaffUpgrade(token: string): Promise<boolean> {
    try {
      const upgrade = await this.enhancedAuthService.upgradeToStaffToken(token);
      return !!upgrade;
    } catch {
      return false;
    }
  }

  /**
   * Utilitaire : Simuler l'utilisation d'un token
   */
  private simulateTokenUsage(token: string, tokenType: string) {
    const endpoints: { [key: string]: string[] } = {
      staff: [
        'GET /consultations',
        'POST /patients',
        'GET /staff/v2/me',
        'POST /ordonnances',
      ],
      user: [
        'GET /dashboard',
        'POST /staff/v2/register',
        'GET /admin/stats',
        'PUT /settings',
      ],
    };

    return {
      tokenType,
      availableEndpoints: (endpoints as any)[tokenType] || [],
      authHeader: `Bearer ${token.substring(0, 20)}...`,
      message: `Token ${tokenType} prêt à être utilisé !`,
    };
  }
}

/**
 * 🚀 EXEMPLE D'UTILISATION COMPLÈTE
 */
export class UnifiedAuthUsageExample {
  /**
   * Exemple côté Frontend (React/Vue/Angular)
   */
  static async frontendExample() {
    const credentials = {
      email: 'marie.dubois@hopital-central.com',
      password: 'medecin123',
    };

    try {
      // ✅ UNE SEULE REQUÊTE pour tous types d'utilisateurs
      const response = await fetch('/auth/unified/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(credentials),
      });

      const auth = await response.json();

      // ✅ Adaptation automatique selon le type
      if ((auth as any).user_type === 'staff') {
        // Interface staff avec permissions par rôle
        return {
          token: (auth as any).access_token,
          userType: 'staff',
          profile: (auth as any).staff,
          permissions: this.getPermissionsForRole((auth as any).staff.role),
          dashboardRoute: '/staff-dashboard',
        };
      } else {
        // Interface user standard
        return {
          token: (auth as any).access_token,
          userType: 'user',
          profile: (auth as any).user,
          permissions: ['admin'],
          dashboardRoute: '/admin-dashboard',
        };
      }
    } catch (error) {
      console.error('Erreur de connexion:', error);
      throw error;
    }
  }

  /**
   * Exemple côté Backend (NestJS Controller)
   */
  static backendControllerExample() {
    return `
    @Controller('auth/unified')
    export class UnifiedAuthController {
      
      @Post('login')
      async login(@Body() dto: LoginDto) {
        // ✅ Détection automatique User/Staff
        return this.enhancedAuthService.unifiedLogin(dto);
      }
      
      @Get('me')
      @UseGuards(JwtAuthGuard) // Compatible avec tous types de tokens
      async getProfile(@Request() req) {
        const tokenType = await this.enhancedAuthService.getTokenType(
          req.headers.authorization?.split(' ')[1]
        );
        
        // ✅ Réponse adaptée selon le type
        if (tokenType === 'staff') {
          return { type: 'staff', ...req.user };
        } else {
          return { type: 'user', ...req.user };
        }
      }
    }
    `;
  }

  private static getPermissionsForRole(role: string): string[] {
    const permissions: { [key: string]: string[] } = {
      ADMIN_LOCAL: ['Gestion complète', 'Rapports', 'Configuration'],
      MEDECIN: ['Consultations', 'Ordonnances', 'Dossiers médicaux'],
      SECRETAIRE: ['Rendez-vous', 'Dossiers patients (lecture)', 'Accueil'],
      INFIRMIER: ['Soins', 'Examens', 'Dossiers (lecture)'],
      LABO: ['Analyses', 'Résultats', 'Examens biologiques'],
    };

    return (permissions as any)[role] || ['Permissions de base'];
  }

  private static getAvailableEndpoints(tokenType: string): string[] {
    const endpoints: { [key: string]: string[] } = {
      staff: ['/staff/profile', '/staff/patients', '/staff/consultations'],
      user: ['/user/profile', '/user/appointments', '/user/medical-records'],
    };
    return (endpoints as any)[tokenType] || [];
  }

  static async demonstrateTokenUsage(token: string): Promise<any> {
    try {
      const auth = await (this as any).enhancedAuthService.getTokenType(token);
      
      if ((auth as any).user_type === 'staff') {
        return {
          type: 'staff',
          token: (auth as any).access_token,
          profile: (auth as any).staff,
          permissions: this.getPermissionsForRole((auth as any).staff.role),
          availableEndpoints: this.getAvailableEndpoints('staff'),
        };
      } else {
        return {
          type: 'user',
          token: (auth as any).access_token,
          profile: (auth as any).user,
          availableEndpoints: this.getAvailableEndpoints('user'),
        };
      }
    } catch (error) {
      return { error: 'Token invalide ou expiré' };
    }
  }
}
