# 📧 Configuration Email - Invitations Staff

## Problème Résolu ✅

**Avant:** Les personnes invitées ne recevaient pas d'email d'invitation quand on créait un nouveau staff.

**Après:** Un email d'invitation professionnel est automatiquement envoyé avec:

- Lien d'acceptation sécurisé
- Détails du département et du rôle
- Instructions d'accès
- Date d'expiration

---

## Fichiers Modifiés

### 1. **Template Email d'Invitation**

**Fichier:** `src/email/templates/staff-invitation.hbs`

- ✅ HTML responsive et professionnel
- ✅ Variables dynamiques (nom, structure, rôle, etc.)
- ✅ Bouton d'acceptation cliquable
- ✅ Informations d'expiration et support

### 2. **Service Email - Nouvelle Méthode**

**Fichier:** `src/email/email.service.ts`

**Fonctions ajoutées:**

```typescript
// Méthode principale pour envoyer invitation
async sendStaffInvitationEmail(
  email: string,
  invitationData: {
    inviteeName?: string;
    structureName: string;
    departmentName?: string;
    role: string;
    matricule?: string;
    invitedByName?: string;
    existingAccount: boolean;
    acceptanceLink: string;
    appLink: string;
    expirationDate: string;
    supportEmail?: string;
  }
): Promise<void>

// Méthodes utilitaires mises à jour
private translateRole(role: string): string  // Traduction des rôles
```

**Changements:**

- ✅ Ajout du template `staff-invitation.hbs` à la liste de chargement
- ✅ Nouvelle méthode `sendStaffInvitationEmail()`
- ✅ Dictionnaire des rôles complété (staff roles vs legacy roles)

### 3. **Service Staff - Intégration Email**

**Fichier:** `src/staff/staff.service.ts`

**Changements:**

- ✅ Ajout de `translateRoleForEmail()` pour traduire les rôles
- ✅ Intégration de l'envoi d'email dans `createInvitation()`
- ✅ Génération du lien d'acceptation
- ✅ Gestion des erreurs email (non-bloquant)

```typescript
// Dans createInvitation() après création de l'invitation:
if (this.emailService) {
  try {
    await this.emailService.sendStaffInvitationEmail(dto.email, {
      inviteeName: dto.prenom ? `${dto.prenom} ${dto.nom}` : dto.nom,
      structureName: structure?.legalName || 'AppMed',
      role: this.translateRoleForEmail(dto.role),
      invitedByName: invitedByStaff,
      existingAccount: false,
      acceptanceLink: `${process.env.FRONTEND_URL}/staff/accept-invitation/${invitationId}`,
      appLink: `${process.env.FRONTEND_URL}/login`,
      expirationDate: expirationDate.toLocaleDateString('fr-FR'),
      supportEmail: structure?.email || 'contact@appmed.com',
    });
    // ...
  } catch (emailError) {
    // Log l'erreur mais ne bloque pas la création
  }
}
```

---

## Configuration SMTP Requise

Les variables d'environnement suivantes doivent être configurées dans `.env`:

```env
# Email Configuration
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your-email@gmail.com
SMTP_PASS=your-app-password
SMTP_FROM=noreply@appmed.com

# URLs Frontend (pour les liens dans les emails)
FRONTEND_URL=http://localhost:5173
```

### Pour Gmail:

1. Activer "2-Step Verification"
2. Générer un "App Password"
3. Utiliser ce mot de passe dans `SMTP_PASS`

### Pour autres providers:

- Outlook/Hotmail: smtp-mail.outlook.com:587
- SendGrid: smtp.sendgrid.net:587
- AWS SES: email-smtp.[region].amazonaws.com:587

---

## Flux d'Envoi d'Email

```
1. Admin crée invitation staff (POST /api/staff/invite)
   ↓
2. InvitationService.createInvitation() valide et crée l'invitation
   ↓
3. StaffService.createInvitation() appelle invitationService
   ↓
4. ✅ Email envoyé AUTOMATIQUEMENT:
   - Template: staff-invitation.hbs
   - Données: invitationId, structureName, role, etc.
   - Lien: /staff/accept-invitation/{invitationId}
   ↓
5. Retour au frontend avec invitationId
   ↓
6. Person invitée reçoit l'email et clique sur le lien
   ↓
7. Frontend redirige vers /staff/accept-invitation/{invitationId}
   ↓
8. Person accepte l'invitation → Account créé/activé
```

---

## Gestion des Erreurs

### Si l'email échoue:

- ✅ L'invitation est **toujours** créée (email non-bloquant)
- ✅ Erreur loggée avec détails
- ✅ Admin peut renvoyer l'email manuellement

### Vérification:

Dans les logs du backend:

```
✅ Email d'invitation envoyé à user@example.com
❌ Échec envoi email d'invitation: [erreur détails]
```

---

## Test Manuel

### 1. Créer une invitation:

```bash
curl -X POST http://localhost:3000/api/staff/invite \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "email": "newstaff@example.com",
    "nom": "Dupont",
    "prenom": "Marie",
    "role": "MEDECIN",
    "departmentId": 1,
    "telephone": "+243123456789"
  }'
```

### 2. Vérifier l'email:

- ✅ Email reçu à newstaff@example.com
- ✅ Contient un lien d'acceptation
- ✅ Affiche le département et le rôle
- ✅ Affiche la date d'expiration

### 3. Accepter l'invitation:

- Cliquer sur le lien d'acceptation
- Frontend redirige vers le formulaire d'acceptation
- Créer/activer le compte staff

---

## Variables Disponibles dans le Template

```handlebars
{{inviteeName}}
→ Nom complet du staff invité
{{structureName}}
→ Nom de la structure/hôpital
{{departmentName}}
→ Nom du département
{{role}}
→ Rôle traduit (ex: "Médecin")
{{matricule}}
→ Matricule staff (optionnel)
{{invitedByName}}
→ Nom de l'admin qui a invité
{{existingAccount}}
→ Boolean: compte existant?
{{acceptanceLink}}
→ URL du bouton d'acceptation
{{appLink}}
→ Lien vers l'app (http://localhost:5173/login)
{{expirationDate}}
→ Date d'expiration formatée
{{supportEmail}}
→ Email de support
```

---

## Prochaines Étapes

1. **Configurer SMTP** dans `.env`
2. **Tester l'envoi d'email** avec createInvitation()
3. **Implémenter l'acceptation d'invitation** au frontend:
   - Route: `/staff/accept-invitation/:invitationId`
   - Rendre le formulaire d'acceptation

---

## Dépannage

### Email n'est pas envoyé:

```
Vérifier:
1. SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS dans .env
2. Credentials SMTP corrects (connection test?)
3. Logs du backend pour les erreurs
4. Firewall/ports autorisés (587, 465, etc.)
```

### Email reçu mais lien ne marche pas:

```
Vérifier:
1. FRONTEND_URL dans .env (doit pointer vers votre frontend)
2. Route /staff/accept-invitation/:invitationId existe au frontend
3. Le lien est bien formaté dans le template
```

### Email mal formaté:

```
Vérifier:
1. Template staff-invitation.hbs existe et est valide
2. Variables passées au renderTemplate() sont correctes
3. CSS/HTML du template est compatible avec les clients email
```

---

## Documentation Supplémentaire

- [EmailService](../email/email.service.ts)
- [StaffService.createInvitation()](./staff.service.ts#L135)
- [InvitationService](./services/invitation.service.ts)
- [Email Template](../email/templates/staff-invitation.hbs)
