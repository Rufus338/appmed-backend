# 📧 ANALYSE - SERVICE EMAIL POUR STAFF

**Comment intégrer l'email pour les STAFF sans casser la logique USER/STAFF**

---

## 🎯 SITUATION ACTUELLE

### **Ce qui existe pour USER**

✅ **Système email complet :**
- Vérification email (signup)
- Réinitialisation mot de passe (forgot/reset)
- Email de bienvenue
- Templates professionnels Handlebars

### **Ce qui manque pour STAFF**

❌ **Aucun système email :**
- Pas de vérification email
- Pas de réinitialisation mot de passe
- Pas d'email de bienvenue
- Staff créé directement par le USER (pas d'inscription)

---

## 🤔 QUESTIONS CLÉS

### **Q1 : Les STAFF doivent-ils vérifier leur email ?**

**Contexte :**
- Staff créé par le USER (propriétaire)
- Email personnel du staff (ex: `dr.rufus@gmail.com`)
- Staff peut se connecter immédiatement après création

**Options :**

#### **Option A : OUI, vérification obligatoire**
✅ **Avantages :**
- Sécurité renforcée
- Confirmation que l'email est valide
- Évite les typos dans l'email

❌ **Inconvénients :**
- Complexité supplémentaire
- Staff ne peut pas se connecter immédiatement
- Dépend du staff pour vérifier

#### **Option B : NON, pas de vérification**
✅ **Avantages :**
- Simplicité
- Staff peut travailler immédiatement
- Le USER (créateur) est responsable

❌ **Inconvénients :**
- Email peut être invalide
- Pas de confirmation

**💡 RECOMMANDATION : Option B (pas de vérification obligatoire)**

**Pourquoi ?**
- Le USER (propriétaire) crée le staff → il est responsable
- Staff doit pouvoir travailler immédiatement
- Vérification optionnelle possible plus tard

---

### **Q2 : Les STAFF doivent-ils pouvoir réinitialiser leur mot de passe ?**

**Contexte :**
- Staff oublie son mot de passe
- Ne peut plus se connecter

**Options :**

#### **Option A : Via email (comme USER)**
✅ **Avantages :**
- Autonomie du staff
- Pas besoin du USER
- Expérience utilisateur moderne

❌ **Inconvénients :**
- Complexité du système
- Dépend de l'email valide

#### **Option B : Via le USER (admin)**
✅ **Avantages :**
- Simplicité
- Contrôle par le USER
- Pas de dépendance email

❌ **Inconvénients :**
- Staff dépend du USER
- Moins autonome

**💡 RECOMMANDATION : Option A + Option B (les deux)**

**Pourquoi ?**
- **Forgot password** pour autonomie du staff
- **Reset par admin** comme fallback
- Flexibilité maximale

---

### **Q3 : Les STAFF doivent-ils recevoir des emails de notification ?**

**Contexte :**
- Compte créé
- Mot de passe changé
- Accès révoqué

**💡 RECOMMANDATION : OUI**

**Emails à envoyer :**
1. ✅ **Compte créé** : "Bienvenue dans l'équipe de [Structure]"
2. ✅ **Mot de passe changé** : "Votre mot de passe a été modifié"
3. ✅ **Compte désactivé** : "Votre accès a été suspendu"
4. ✅ **Réinitialisation** : "Réinitialisez votre mot de passe"

---

## 🏗️ ARCHITECTURE PROPOSÉE

### **Option 1 : Service Email Unifié (RECOMMANDÉ)**

```typescript
@Injectable()
export class EmailService {
  // Méthodes existantes (USER)
  async sendVerificationEmail(email: string): Promise<void>
  async sendPasswordResetEmail(email: string, token: string): Promise<void>
  
  // ✅ NOUVELLES méthodes (STAFF)
  async sendStaffWelcomeEmail(staff: Staff, tempPassword: string): Promise<void>
  async sendStaffPasswordResetEmail(email: string, token: string): Promise<void>
  async sendStaffPasswordChangedEmail(staff: Staff): Promise<void>
  async sendStaffAccountSuspendedEmail(staff: Staff): Promise<void>
}
```

**Avantages :**
- ✅ Un seul service pour tout
- ✅ Réutilisation du code existant
- ✅ Templates cohérents
- ✅ Configuration SMTP unique

---

### **Option 2 : Service Séparé (Non Recommandé)**

```typescript
@Injectable()
export class StaffEmailService {
  async sendWelcomeEmail(staff: Staff): Promise<void>
  async sendPasswordResetEmail(staff: Staff, token: string): Promise<void>
  // ...
}
```

**Inconvénients :**
- ❌ Duplication de code
- ❌ Deux configurations SMTP
- ❌ Maintenance complexe

---

## 📋 PROPOSITION DÉTAILLÉE

### **SOLUTION RECOMMANDÉE : Extension du EmailService**

#### **1. Ajouter des colonnes à Staff**

```typescript
// Dans staff.entity.ts
@Entity('staff')
export class Staff {
  // ... champs existants ...
  
  // ✅ NOUVEAUX CHAMPS pour email
  @Column({ name: 'email_verified', type: 'boolean', default: false })
  emailVerified?: boolean; // Optionnel, pas obligatoire
  
  @Column({ name: 'reset_password_token', type: 'varchar', length: 64, nullable: true })
  resetPasswordToken?: string;
  
  @Column({ name: 'reset_password_expires', type: 'timestamp', nullable: true })
  resetPasswordExpires?: Date;
}
```

**Note :** Ces champs sont **optionnels** et n'affectent pas le fonctionnement actuel.

---

#### **2. Étendre EmailService**

```typescript
// Dans email.service.ts
@Injectable()
export class EmailService {
  constructor(
    @InjectRepository(EmailToken)
    private readonly tokenRepo: Repository<EmailToken>,
    private readonly userService: UserService,
    @Optional() @Inject(forwardRef(() => StaffService))
    private readonly staffService?: StaffService, // ✅ NOUVEAU
    private readonly config: ConfigService,
    @Optional() @Inject(forwardRef(() => NotificationService))
    private readonly notificationService?: NotificationService,
  ) {
    // ... configuration SMTP ...
  }

  // ========================================
  // MÉTHODES USER (Existantes - Inchangées)
  // ========================================
  
  async sendVerificationEmail(email: string): Promise<void> {
    // ... code existant ...
  }
  
  async sendPasswordResetEmail(email: string, token: string): Promise<void> {
    // ... code existant ...
  }

  // ========================================
  // NOUVELLES MÉTHODES STAFF
  // ========================================
  
  /**
   * Envoie un email de bienvenue au staff après création
   */
  async sendStaffWelcomeEmail(staff: Staff, tempPassword?: string): Promise<void> {
    if (!staff.email) return;
    
    const htmlContent = this.renderTemplate('staff-welcome', {
      staffName: staff.prenom ? `${staff.prenom} ${staff.nom}` : staff.nom,
      email: staff.email,
      role: this.translateRole(staff.role),
      structureName: staff.user?.legalName || 'votre structure',
      tempPassword: tempPassword, // Si mot de passe temporaire généré
      loginUrl: `${this.config.get('APP_URL')}/staff/login`,
    });

    try {
      await this.transporter.sendMail({
        to: staff.email,
        subject: `Bienvenue dans l'équipe de ${staff.user?.legalName || 'AppMed'}`,
        html: htmlContent,
      });

      this.logger.log(`Email de bienvenue staff envoyé à ${staff.email}`);

      // Notification pour le staff
      if (this.notificationService && staff.user) {
        try {
          await this.notificationService.createNotification({
            staffId: staff.id,
            userId: staff.user.id,
            type: NotificationType.ACCOUNT_CREATED,
            priority: NotificationPriority.HIGH,
            title: 'Compte créé',
            message: `Bienvenue dans l'équipe de ${staff.user.legalName}`,
            data: { email: staff.email, role: staff.role },
          });
        } catch (notifError) {
          this.logger.warn('Erreur création notification staff welcome:', notifError);
        }
      }
    } catch (err) {
      this.logger.error("Échec de l'envoi de l'email de bienvenue staff:", err);
      // Ne pas bloquer la création du staff si l'email échoue
    }
  }

  /**
   * Envoie un email de réinitialisation de mot de passe pour staff
   */
  async sendStaffPasswordResetEmail(email: string, token: string): Promise<void> {
    if (!this.staffService) {
      this.logger.warn('StaffService non disponible');
      return;
    }

    const staff = await this.staffService.findByEmail(email);
    if (!staff) {
      // Pour sécurité, ne pas révéler si l'email existe
      return;
    }

    const resetUrl = `${this.config.get('APP_URL')}/staff/reset-password?token=${token}`;
    
    const htmlContent = this.renderTemplate('staff-password-reset', {
      staffName: staff.prenom ? `${staff.prenom} ${staff.nom}` : staff.nom,
      email: staff.email,
      resetUrl,
      expiryHours: 1,
      structureName: staff.user?.legalName || 'votre structure',
    });

    try {
      await this.transporter.sendMail({
        to: email,
        subject: 'Réinitialisation de votre mot de passe - AppMed Staff',
        html: htmlContent,
      });

      this.logger.log(`Email de réinitialisation staff envoyé à ${email}`);

      // Notification
      if (this.notificationService && staff.user) {
        try {
          await this.notificationService.createNotification({
            staffId: staff.id,
            userId: staff.user.id,
            type: NotificationType.PASSWORD_RESET,
            priority: NotificationPriority.HIGH,
            title: 'Réinitialisation de mot de passe demandée',
            message: 'Un email de réinitialisation a été envoyé à votre adresse.',
            data: { email: staff.email },
          });
        } catch (notifError) {
          this.logger.warn('Erreur notification staff reset:', notifError);
        }
      }
    } catch (err) {
      this.logger.error("Échec de l'envoi de l'email de réinitialisation staff:", err);
      throw new InternalServerErrorException("Échec de l'envoi de l'e-mail");
    }
  }

  /**
   * Envoie un email de confirmation de changement de mot de passe
   */
  async sendStaffPasswordChangedEmail(staff: Staff): Promise<void> {
    if (!staff.email) return;

    const htmlContent = this.renderTemplate('staff-password-changed', {
      staffName: staff.prenom ? `${staff.prenom} ${staff.nom}` : staff.nom,
      email: staff.email,
      structureName: staff.user?.legalName || 'votre structure',
      changeDate: new Date().toLocaleString('fr-FR'),
    });

    try {
      await this.transporter.sendMail({
        to: staff.email,
        subject: 'Votre mot de passe a été modifié - AppMed',
        html: htmlContent,
      });

      this.logger.log(`Email password changed staff envoyé à ${staff.email}`);
    } catch (err) {
      this.logger.error("Échec de l'envoi de l'email password changed staff:", err);
    }
  }

  /**
   * Envoie un email de suspension de compte
   */
  async sendStaffAccountSuspendedEmail(staff: Staff, reason?: string): Promise<void> {
    if (!staff.email) return;

    const htmlContent = this.renderTemplate('staff-account-suspended', {
      staffName: staff.prenom ? `${staff.prenom} ${staff.nom}` : staff.nom,
      email: staff.email,
      structureName: staff.user?.legalName || 'votre structure',
      reason: reason || 'Décision administrative',
      contactEmail: staff.user?.email || 'contact@appmed.com',
    });

    try {
      await this.transporter.sendMail({
        to: staff.email,
        subject: 'Votre compte a été suspendu - AppMed',
        html: htmlContent,
      });

      this.logger.log(`Email suspension staff envoyé à ${staff.email}`);
    } catch (err) {
      this.logger.error("Échec de l'envoi de l'email suspension staff:", err);
    }
  }

  /**
   * Traduction des rôles pour les emails
   */
  private translateRole(role: string): string {
    const translations = {
      'MEDECIN': 'Médecin',
      'INFIRMIER': 'Infirmier(ère)',
      'PHARMACIEN': 'Pharmacien(ne)',
      'SECRETAIRE': 'Secrétaire',
      'LABO': 'Technicien de laboratoire',
      'ADMIN_LOCAL': 'Administrateur',
    };
    return translations[role] || role;
  }
}
```

---

#### **3. Étendre StaffService**

```typescript
// Dans staff.service.ts
@Injectable()
export class StaffService {
  constructor(
    @InjectRepository(Staff)
    private readonly staffRepo: Repository<Staff>,
    private readonly hashService: HashService,
    @Optional() @Inject(forwardRef(() => EmailService))
    private readonly emailService?: EmailService, // ✅ NOUVEAU
    @Optional() @Inject(forwardRef(() => NotificationService))
    private readonly notificationService?: NotificationService,
    @Optional() @Inject(forwardRef(() => AuditService))
    private readonly auditService?: AuditService,
  ) {}

  /**
   * Créer un staff (MODIFIÉ pour envoyer email)
   */
  async create(dto: CreateStaffDto, userId: number): Promise<Staff> {
    // ... validation existante ...
    
    // Hash du password
    const hashedPassword = await this.hashService.hash(dto.password);
    
    // Créer le staff
    const staff = await this.staffRepo.save({
      ...dto,
      password: hashedPassword,
      user: { id: userId } as User,
      emailVerified: false, // ✅ NOUVEAU (optionnel)
    });

    // ✅ NOUVEAU : Envoyer email de bienvenue
    if (this.emailService) {
      try {
        await this.emailService.sendStaffWelcomeEmail(staff);
      } catch (error) {
        this.logger.warn('Erreur envoi email bienvenue staff:', error);
        // Ne pas bloquer la création
      }
    }

    return staff;
  }

  /**
   * ✅ NOUVEAU : Générer token de réinitialisation pour staff
   */
  async generatePasswordResetToken(email: string): Promise<string | null> {
    const staff = await this.staffRepo.findOne({
      where: { email: email.toLowerCase().trim(), isActive: true, isDeleted: false },
      relations: ['user'],
    });

    if (!staff) {
      return null; // Ne pas révéler si l'email existe
    }

    const resetToken = randomBytes(32).toString('hex');
    const expiresAt = new Date();
    expiresAt.setHours(expiresAt.getHours() + 1); // 1 heure

    staff.resetPasswordToken = resetToken;
    staff.resetPasswordExpires = expiresAt;
    await this.staffRepo.save(staff);

    return resetToken;
  }

  /**
   * ✅ NOUVEAU : Réinitialiser le mot de passe du staff
   */
  async resetPassword(token: string, newPassword: string): Promise<boolean> {
    const staff = await this.staffRepo.findOne({
      where: {
        resetPasswordToken: token,
        isActive: true,
        isDeleted: false,
      },
      relations: ['user'],
    });

    if (!staff) {
      throw new BadRequestException('Token de réinitialisation invalide');
    }

    if (!staff.resetPasswordExpires || staff.resetPasswordExpires < new Date()) {
      throw new BadRequestException('Token de réinitialisation expiré');
    }

    // Hash et mise à jour
    const hashedPassword = await this.hashService.hash(newPassword);
    staff.password = hashedPassword;
    staff.resetPasswordToken = undefined;
    staff.resetPasswordExpires = undefined;
    await this.staffRepo.save(staff);

    // Email de confirmation
    if (this.emailService) {
      try {
        await this.emailService.sendStaffPasswordChangedEmail(staff);
      } catch (error) {
        this.logger.warn('Erreur envoi email password changed staff:', error);
      }
    }

    // Notification
    if (this.notificationService) {
      try {
        await this.notificationService.createNotification({
          staffId: staff.id,
          userId: staff.user.id,
          type: NotificationType.PASSWORD_RESET,
          priority: NotificationPriority.HIGH,
          title: 'Mot de passe réinitialisé',
          message: 'Votre mot de passe a été réinitialisé avec succès.',
        });
      } catch (error) {
        this.logger.warn('Erreur notification staff reset:', error);
      }
    }

    return true;
  }

  /**
   * ✅ NOUVEAU : Changement de mot de passe pour staff
   */
  async changePassword(staffId: number, oldPassword: string, newPassword: string): Promise<void> {
    const staff = await this.staffRepo.findOne({
      where: { id: staffId, isActive: true, isDeleted: false },
      relations: ['user'],
    });

    if (!staff) {
      throw new NotFoundException('Staff introuvable');
    }

    // Vérifier ancien password
    const isValid = await this.hashService.compare(oldPassword, staff.password);
    if (!isValid) {
      throw new UnauthorizedException('Ancien mot de passe incorrect');
    }

    // Hash et mise à jour
    const hashedPassword = await this.hashService.hash(newPassword);
    staff.password = hashedPassword;
    await this.staffRepo.save(staff);

    // Email de confirmation
    if (this.emailService) {
      try {
        await this.emailService.sendStaffPasswordChangedEmail(staff);
      } catch (error) {
        this.logger.warn('Erreur envoi email password changed staff:', error);
      }
    }

    // Notification
    if (this.notificationService) {
      try {
        await this.notificationService.createNotification({
          staffId: staff.id,
          userId: staff.user.id,
          type: NotificationType.PASSWORD_CHANGED,
          priority: NotificationPriority.HIGH,
          title: 'Mot de passe modifié',
          message: 'Votre mot de passe a été modifié avec succès.',
        });
      } catch (error) {
        this.logger.warn('Erreur notification staff change password:', error);
      }
    }
  }
}
```

---

#### **4. Nouveaux Endpoints dans StaffController**

```typescript
// Dans staff.controller.ts
@ApiTags('Staff')
@Controller('staff')
export class StaffController {
  // ... endpoints existants ...

  // ========================================
  // NOUVEAUX ENDPOINTS STAFF AUTH
  // ========================================

  /**
   * ✅ NOUVEAU : Forgot password pour staff
   */
  @Throttle({ default: { limit: 3, ttl: 3600000 } }) // 3/h
  @Post('forgot-password')
  @ApiOperation({ 
    summary: 'Demander réinitialisation mot de passe (Staff)',
    description: 'Envoie un email de réinitialisation au staff'
  })
  @ApiBody({ schema: { properties: { email: { type: 'string' } } } })
  @ApiResponse({ status: 200, description: 'Email envoyé si le staff existe' })
  async forgotPassword(@Body('email') email: string) {
    const token = await this.staffService.generatePasswordResetToken(email);
    
    if (token && this.emailService) {
      await this.emailService.sendStaffPasswordResetEmail(email, token);
    }
    
    return { 
      message: 'Si votre email existe, vous recevrez un lien de réinitialisation' 
    };
  }

  /**
   * ✅ NOUVEAU : Reset password pour staff
   */
  @Throttle({ default: { limit: 3, ttl: 3600000 } }) // 3/h
  @Post('reset-password')
  @ApiOperation({ 
    summary: 'Réinitialiser mot de passe (Staff)',
    description: 'Réinitialise le mot de passe avec le token reçu par email'
  })
  @ApiBody({ 
    schema: { 
      properties: { 
        token: { type: 'string' },
        newPassword: { type: 'string' }
      } 
    } 
  })
  @ApiResponse({ status: 200, description: 'Mot de passe réinitialisé' })
  async resetPassword(
    @Body('token') token: string,
    @Body('newPassword') newPassword: string,
  ) {
    await this.staffService.resetPassword(token, newPassword);
    return { message: 'Mot de passe réinitialisé avec succès' };
  }

  /**
   * ✅ NOUVEAU : Change password pour staff
   */
  @UseGuards(JwtAuthGuard, StaffGuard)
  @ApiBearerAuth('JWT')
  @Throttle({ default: { limit: 5, ttl: 3600000 } }) // 5/h
  @Post('change-password')
  @ApiOperation({ 
    summary: 'Changer mot de passe (Staff connecté)',
    description: 'Change le mot de passe du staff connecté'
  })
  @ApiBody({ 
    schema: { 
      properties: { 
        oldPassword: { type: 'string' },
        newPassword: { type: 'string' }
      } 
    } 
  })
  @ApiResponse({ status: 200, description: 'Mot de passe changé' })
  async changePassword(
    @GetStaff() staff: any,
    @Body('oldPassword') oldPassword: string,
    @Body('newPassword') newPassword: string,
  ) {
    await this.staffService.changePassword(staff.id, oldPassword, newPassword);
    return { message: 'Mot de passe changé avec succès' };
  }

  /**
   * ✅ NOUVEAU : Réinitialiser le password d'un staff (par admin)
   */
  @UseGuards(JwtAuthGuard, StaffGuard, RolesInternesGuard)
  @RolesInternes(StaffRole.ADMIN_LOCAL)
  @ApiBearerAuth('JWT')
  @Post(':id/reset-password-by-admin')
  @ApiOperation({ 
    summary: 'Réinitialiser password staff (Admin)',
    description: 'Admin peut réinitialiser le password d\'un staff'
  })
  @ApiResponse({ status: 200, description: 'Password réinitialisé' })
  async resetPasswordByAdmin(
    @Param('id', ParseIntPipe) staffId: number,
    @GetStaff() admin: any,
    @Body('newPassword') newPassword: string,
  ) {
    // Vérifier que le staff appartient à la même structure
    const staff = await this.staffService.findOne(staffId, admin.user.id);
    
    if (!staff) {
      throw new NotFoundException('Staff non trouvé');
    }

    // Hash et mise à jour
    const hashedPassword = await this.hashService.hash(newPassword);
    await this.staffRepo.update(staffId, { password: hashedPassword });

    // Email au staff
    if (this.emailService) {
      await this.emailService.sendStaffPasswordChangedEmail(staff);
    }

    return { 
      message: 'Mot de passe réinitialisé avec succès',
      tempPassword: newPassword // À envoyer au staff par un canal sécurisé
    };
  }
}
```

---

#### **5. Nouveaux Templates Email**

##### **Template: staff-welcome.hbs**

```html
<!DOCTYPE html>
<html lang="fr">
<body>
  <h1>🏥 Bienvenue dans l'équipe de {{structureName}} !</h1>
  
  <p>Bonjour <strong>{{staffName}}</strong>,</p>
  
  <p>Votre compte staff a été créé avec succès.</p>
  
  <div>
    <strong>Vos informations de connexion :</strong>
    <ul>
      <li>Email : {{email}}</li>
      <li>Rôle : {{role}}</li>
      {{#if tempPassword}}
      <li>Mot de passe temporaire : {{tempPassword}}</li>
      <p><em>⚠️ Veuillez changer ce mot de passe dès votre première connexion.</em></p>
      {{/if}}
    </ul>
  </div>
  
  <a href="{{loginUrl}}">Se connecter maintenant</a>
  
  <p>Équipe AppMed</p>
</body>
</html>
```

##### **Template: staff-password-reset.hbs**

```html
<!DOCTYPE html>
<html lang="fr">
<body>
  <h1>🔒 Réinitialisation de votre mot de passe</h1>
  
  <p>Bonjour <strong>{{staffName}}</strong>,</p>
  
  <p>Vous avez demandé la réinitialisation de votre mot de passe pour votre compte staff chez <strong>{{structureName}}</strong>.</p>
  
  <a href="{{resetUrl}}">Réinitialiser mon mot de passe</a>
  
  <p><strong>Ce lien expire dans {{expiryHours}} heure(s).</strong></p>
  
  <div style="background-color: #fef2f2; padding: 15px;">
    <p><strong>⚠️ Sécurité :</strong> Si vous n'avez pas demandé cette réinitialisation, contactez immédiatement votre administrateur.</p>
  </div>
  
  <p>Équipe AppMed</p>
</body>
</html>
```

##### **Template: staff-password-changed.hbs**

```html
<!DOCTYPE html>
<html lang="fr">
<body>
  <h1>✅ Mot de passe modifié</h1>
  
  <p>Bonjour <strong>{{staffName}}</strong>,</p>
  
  <p>Votre mot de passe a été modifié avec succès le <strong>{{changeDate}}</strong>.</p>
  
  <div style="background-color: #fef2f2; padding: 15px;">
    <p><strong>⚠️ Sécurité :</strong> Si vous n'êtes pas à l'origine de ce changement, contactez immédiatement votre administrateur chez <strong>{{structureName}}</strong>.</p>
  </div>
  
  <p>Équipe AppMed</p>
</body>
</html>
```

##### **Template: staff-account-suspended.hbs**

```html
<!DOCTYPE html>
<html lang="fr">
<body>
  <h1>🚫 Compte suspendu</h1>
  
  <p>Bonjour <strong>{{staffName}}</strong>,</p>
  
  <p>Votre compte staff chez <strong>{{structureName}}</strong> a été suspendu.</p>
  
  <p><strong>Raison :</strong> {{reason}}</p>
  
  <p>Pour plus d'informations, veuillez contacter votre administrateur : <a href="mailto:{{contactEmail}}">{{contactEmail}}</a></p>
  
  <p>Équipe AppMed</p>
</body>
</html>
```

---

## 📊 COMPARAISON - EMAIL USER vs STAFF

| Fonctionnalité | USER | STAFF |
|----------------|------|-------|
| **Vérification email** | ✅ Obligatoire | ⚠️ Optionnelle (recommandé: non) |
| **Email bienvenue** | ✅ Après vérification | ✅ Après création par USER |
| **Forgot password** | ✅ Oui | ✅ Oui (nouveau) |
| **Reset password** | ✅ Oui | ✅ Oui (nouveau) |
| **Change password** | ✅ Oui | ✅ Oui (nouveau) |
| **Email suspension** | ❌ Non | ✅ Oui (nouveau) |
| **Reset par admin** | ❌ Non | ✅ Oui (nouveau) |

---

## 🔐 SÉCURITÉ - CONSIDÉRATIONS

### **1. Isolation Tenant**

```typescript
// ✅ BON : Toujours vérifier que le staff appartient au bon tenant
const staff = await this.staffRepo.findOne({
  where: { 
    id: staffId, 
    user: { id: userId } // ← Isolation tenant
  }
});
```

### **2. Rate Limiting**

```typescript
// Mêmes limites que pour USER
@Throttle({ default: { limit: 3, ttl: 3600000 } }) // 3/h
@Post('staff/forgot-password')
```

### **3. Tokens Séparés**

```typescript
// Table email_tokens pour USER
// Colonnes staff.resetPasswordToken pour STAFF
// Pas de collision possible
```

---

## 🎯 PLAN D'IMPLÉMENTATION

### **Phase 1 : Minimal (Recommandé pour commencer)**

1. ✅ Email bienvenue après création staff
2. ✅ Forgot password pour staff
3. ✅ Reset password pour staff
4. ✅ Email confirmation changement password

**Avantages :**
- Simple à implémenter
- Pas de breaking changes
- Fonctionnalités essentielles

---

### **Phase 2 : Complet (Optionnel)**

5. ⚠️ Vérification email optionnelle pour staff
6. ✅ Email suspension de compte
7. ✅ Email réactivation de compte
8. ✅ Email changement de rôle

**Avantages :**
- Système complet
- Meilleure expérience utilisateur

---

### **Phase 3 : Avancé (Futur)**

9. ✅ Email invitation (avant création compte)
10. ✅ Email rappel changement password
11. ✅ Email activité suspecte
12. ✅ Email rapport hebdomadaire

---

## 🚨 POINTS D'ATTENTION

### **1. Ne PAS casser l'existant**

```typescript
// ❌ MAUVAIS : Modifier les méthodes existantes
async sendVerificationEmail(emailOrStaff: string | Staff) {
  // Complexe et casse l'existant
}

// ✅ BON : Créer de nouvelles méthodes
async sendVerificationEmail(email: string) {
  // Pour USER - inchangé
}

async sendStaffWelcomeEmail(staff: Staff) {
  // Pour STAFF - nouveau
}
```

---

### **2. Gestion des Erreurs**

```typescript
// ✅ Les emails ne doivent JAMAIS bloquer le flow
try {
  await this.emailService.sendStaffWelcomeEmail(staff);
} catch (error) {
  this.logger.warn('Email failed but staff created:', error);
  // Continue sans bloquer
}
```

---

### **3. Dépendances Circulaires**

```typescript
// ✅ Utiliser forwardRef et @Optional
@Optional() @Inject(forwardRef(() => StaffService))
private readonly staffService?: StaffService
```

---

## 📋 MIGRATION BASE DE DONNÉES

### **Migration pour ajouter les colonnes staff**

```typescript
export class AddStaffEmailFields1734900000001 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // Ajouter colonnes email pour staff
    await queryRunner.query(`
      ALTER TABLE "staff" 
      ADD COLUMN IF NOT EXISTS "email_verified" boolean DEFAULT false
    `);

    await queryRunner.query(`
      ALTER TABLE "staff" 
      ADD COLUMN IF NOT EXISTS "reset_password_token" varchar(64) NULL
    `);

    await queryRunner.query(`
      ALTER TABLE "staff" 
      ADD COLUMN IF NOT EXISTS "reset_password_expires" timestamp NULL
    `);

    // Index pour performance
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_staff_reset_password_token" 
      ON "staff" ("reset_password_token")
      WHERE "reset_password_token" IS NOT NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_staff_reset_password_token"`);
    await queryRunner.query(`ALTER TABLE "staff" DROP COLUMN IF EXISTS "reset_password_expires"`);
    await queryRunner.query(`ALTER TABLE "staff" DROP COLUMN IF EXISTS "reset_password_token"`);
    await queryRunner.query(`ALTER TABLE "staff" DROP COLUMN IF EXISTS "email_verified"`);
  }
}
```

---

## ✅ RECOMMANDATIONS FINALES

### **Ce qu'il FAUT faire**

1. ✅ **Email bienvenue** après création staff
2. ✅ **Forgot/Reset password** pour autonomie staff
3. ✅ **Change password** pour staff connecté
4. ✅ **Email confirmation** après changement password
5. ✅ **Templates séparés** pour staff (différents de user)
6. ✅ **Rate limiting** identique à user
7. ✅ **Notifications** pour toutes les actions
8. ✅ **Audit logs** complets

### **Ce qu'il NE FAUT PAS faire**

1. ❌ **Ne PAS** rendre la vérification email obligatoire pour staff
2. ❌ **Ne PAS** modifier les méthodes existantes pour user
3. ❌ **Ne PAS** partager les tokens entre user et staff
4. ❌ **Ne PAS** permettre au staff de s'inscrire directement
5. ❌ **Ne PAS** casser l'isolation tenant

---

## 🎯 RÉSUMÉ

### **Architecture Proposée**

```
EmailService (Unifié)
├─ Méthodes USER (existantes)
│  ├─ sendVerificationEmail()
│  ├─ sendPasswordResetEmail()
│  └─ confirmEmail()
│
└─ Méthodes STAFF (nouvelles)
   ├─ sendStaffWelcomeEmail()
   ├─ sendStaffPasswordResetEmail()
   ├─ sendStaffPasswordChangedEmail()
   └─ sendStaffAccountSuspendedEmail()
```

### **Endpoints Proposés**

```
Staff Auth:
├─ POST /staff/forgot-password (nouveau)
├─ POST /staff/reset-password (nouveau)
├─ POST /staff/change-password (nouveau)
└─ POST /staff/:id/reset-password-by-admin (nouveau)
```

### **Avantages de cette Approche**

- ✅ **Pas de breaking changes** : Code user inchangé
- ✅ **Réutilisation** : Même infrastructure SMTP
- ✅ **Cohérence** : Templates similaires mais adaptés
- ✅ **Sécurité** : Isolation tenant préservée
- ✅ **Flexibilité** : Staff autonome pour password
- ✅ **Contrôle** : Admin peut réinitialiser si besoin

---

## 🚀 PROCHAINE ÉTAPE

**Voulez-vous que j'implémente cette solution ?**

Si oui, je vais :
1. ✅ Créer la migration pour les colonnes staff
2. ✅ Étendre EmailService avec les méthodes staff
3. ✅ Ajouter les méthodes dans StaffService
4. ✅ Créer les nouveaux endpoints dans StaffController
5. ✅ Créer les 4 templates email pour staff
6. ✅ Ajouter les tests Jest
7. ✅ Mettre à jour la collection Postman

**Cette solution respecte 100% la logique USER/STAFF existante ! 🎉**

