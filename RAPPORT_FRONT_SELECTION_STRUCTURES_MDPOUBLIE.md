# 📋 RAPPORT DÉTAILLÉ - Sélection de Structure et Gestion Mot de Passe Oublié

**Date:** 26 février 2026  
**Auteur:** Analyse Frontend AppMed  
**Statut:** ✅ Complet

---

## 📑 Table des Matières

1. [Vue d'ensemble générale](#vue-densemble)
2. [Sélection de structure - Flux actuel](#sélection-de-structure)
3. [Gestion du mot de passe oublié - Flux actuel](#mot-de-passe-oublié)
4. [Points à optimiser](#points-à-optimiser)
5. [Impact Staff V2](#impact-staff-v2)

---

## <a name="vue-densemble"></a>🎯 Vue d'ensemble générale

### Architecture d'authentification actuelle

```
┌─────────────────────────────────────────────────────────────┐
│                    AUTHENTIFICATION UNIFIÉE                 │
│                                                              │
│  Workflow: Email/MdP → Identification → Structure → Access  │
└─────────────────────────────────────────────────────────────┘

ÉTAPE 1: LOGIN (Identification)
────────────────────────────────
POST /auth/unified-login
├── Input: email + password (+mfaCode?)
├── API: authApi.ts - useLoginMutation()
└── Output: tempToken + Identity + AvailableStructures

ÉTAPE 2: SELECT STRUCTURE (Sélection structure)
────────────────────────────────────────────────
POST /auth/select-structure
├── Input: tempToken + membershipId
├── API: authApi.ts - useSelectStructureMutation()
└── Output: accessToken + refreshToken + Permissions

AUTHENTIFICATION COMPLÈTE ✅
─────────────────────────────
Données stockées: accessToken + refreshToken dans localStorage
État Redux: membership, permissions, identity sauvegardés
Redirection: navigate('/') → Dashboard
```

---

## <a name="sélection-de-structure"></a>🏢 SÉLECTION DE STRUCTURE - Flux actuel

### 1️⃣ **Point d'entrée: LoginPage.tsx**

**Fichier:** `appmed-frontend/src/features/auth/LoginPage.tsx`  
**Lignes:** 1-332

#### A. Formulaire de connexion initial
```tsx
// État du composant
const [loginStep1Result, setLoginStep1Result] = useState<LoginStep1Response | null>(null);
const [mfaRequired, setMfaRequired] = useState(false);

// Validation du formulaire
const schema = z.object({
  email: z.string().email('Email invalide'),
  password: z.string().min(6, 'Le mot de passe doit contenir au moins 6 caractères'),
  mfaCode: z.string().optional(),
});
```

#### B. Appel API - Étape 1
```tsx
const onSubmit = async (data: LoginRequest) => {
  try {
    const result: any = await login(data).unwrap();
    
    const responseData = result.data as LoginStep1Response;
    
    // Étape 2: Vérifier si MFA requis
    if (responseData.mfaRequired) {
      setMfaRequired(true);
      // Affichage du formulaire MFA
      return;
    }
    
    // Étape 3: Vérifier si sélection structure requise
    if (responseData.requiresStructureSelection && responseData.identity) {
      // Sauvegarder les données dans Redux
      dispatch(setLoginStep1({
        tempToken: responseData.tempToken,
        identity: responseData.identity,
        availableStructures: responseData.availableStructures,
        requiresStructureSelection: responseData.requiresStructureSelection,
      }));
      
      // Basculer vers le composant de sélection
      setLoginStep1Result(responseData);
      return;
    }
  } catch (e: any) {
    setCustomError(e?.data?.message || 'Identifiants invalides');
  }
};
```

**Détail du flux:**
- ✅ Utilisateur entre email + mot de passe
- ✅ API `/auth/unified-login` retourne:
  - `tempToken` (JWT temporaire, ~15min)
  - `identity` (informations de l'utilisateur)
  - `availableStructures` (liste des structures où travailler)
  - `requiresStructureSelection` (booléen: Staff=true, User=false)
  - `mfaRequired` (booléen: si MFA à 2 facteurs activé)

---

### 2️⃣ **Composant de sélection: StaffIdentitySelector.tsx**

**Fichier:** `appmed-frontend/src/features/auth/components/StaffIdentitySelector.tsx`  
**Lignes:** 1-357

#### A. Affichage de l'identité professionnelle

```tsx
interface StaffIdentitySelectorProps {
  identity: IdentityInfo;              // Infos du staff
  availableStructures: StructureOption[]; // Structures disponibles
  tempToken: string;                   // Token temporaire
}

const renderIdentity = () => {
  return (
    <Card sx={{ mb: 4 }}>
      <CardContent>
        {/* PHOTO + INFORMATIONS */}
        <Avatar src={identity.photoUrl} /> {/* Si disponible */}
        
        {/* NOM COMPLET */}
        <Typography>{identity.fullName}</Typography>
        {identity.verified && <Chip label="Vérifié" color="success" />}
        
        {/* PROFESSION */}
        {identity.profession && (
          <Typography>
            <strong>Profession:</strong> {getProfessionLabel(identity.profession)}
          </Typography>
        )}
        // MEDECIN, INFIRMIER, PHARMACIEN, TECHNICIEN, ADMINISTRATIF
        
        {/* SPÉCIALITÉS */}
        {identity.specialities && identity.specialities.map(spec => (
          <Chip label={spec} />
        ))}
        // Ex: Cardiologie, Chirurgie, etc.
        
        {/* DIPLÔME */}
        {identity.diplomaYear && (
          <Typography>
            <strong>Diplôme obtenu en:</strong> {identity.diplomaYear}
          </Typography>
        )}
        
        {/* CREDENTIALS PROFESSIONNELS */}
        {identity.credentials && identity.credentials.map(cred => (
          <Paper sx={{ p: 1.5 }}>
            <Chip label={cred.type} />      {/* Ex: "MEDECIN" */}
            {cred.numeroOrdre && (
              <Typography>N° Ordre: {cred.numeroOrdre}</Typography>
            )}
          </Paper>
        ))}
      </CardContent>
    </Card>
  );
};
```

**Données affichées:**
| Champ | Source | Type | Exemple |
|-------|--------|------|---------|
| `fullName` | Identity | string | "Dr. Jean Dupont" |
| `profession` | Identity | enum | "MEDECIN" |
| `specialities[]` | Identity | string[] | ["Cardiologie", "Urgences"] |
| `verified` | Identity | boolean | true |
| `credentials[]` | Identity | array | [{type: "MEDECIN", numeroOrdre: "12345"}] |
| `photoUrl` | Identity | URI | "https://..." |

---

#### B. Liste des structures disponibles

```tsx
const renderStructuresList = () => {
  return (
    <Card>
      <Typography variant="h6">
        🏢 Sélectionnez la structure dans laquelle vous souhaitez travailler
      </Typography>
      
      <List>
        {availableStructures.map(structure => (
          <ListItem key={structure.membershipId}>
            {/* NOM DE LA STRUCTURE */}
            <Typography variant="h6">
              {structure.structureName}
            </Typography>
            {structure.structureType && (
              <Chip label={structure.structureType} /> {/* Ex: "Hôpital", "Clinique" */}
            )}
            
            {/* RÔLES DISPONIBLES */}
            <Stack direction="row">
              {structure.roles.map(role => (
                <Chip 
                  label={getRoleLabel(role)}
                  color="primary"
                  variant="outlined"
                />
                // getRoleLabel: "MEDECIN_DIRECTEUR" → "Médecin Directeur"
              ))}
            </Stack>
            
            {/* DÉPARTEMENT */}
            {structure.departmentName && (
              <Typography variant="body2">
                Département: {structure.departmentName}
              </Typography>
            )}
            
            {/* BOUTON DE SÉLECTION */}
            <Button 
              variant="contained"
              onClick={() => handleSelectStructure(structure.membershipId)}
            >
              Sélectionner
            </Button>
          </ListItem>
        ))}
      </List>
    </Card>
  );
};
```

**Données affichées pour chaque structure:**
| Champ | Source | Type | Exemple |
|-------|--------|------|---------|
| `membershipId` | Structure | UUID | "123e-4567-..." |
| `structureName` | Structure | string | "CHU Liège" |
| `structureType` | Structure | string | "Hôpital Public" |
| `roles[]` | Structure | enum[] | ["MEDECIN_DIRECTEUR", "MEDECIN_CHEF_SERVICE"] |
| `departmentName` | Structure | string | "Maladies Infectieuses" |

---

#### C. Appel API - Étape 2 (Sélection structure)

```tsx
const handleSelectStructure = async (membershipId: string) => {
  setSelectedMembershipId(membershipId);
  
  try {
    // APPEL API
    const result = await selectStructure({
      tempToken,           // JWT temporaire de l'étape 1
      membershipId,        // Structure sélectionnée
    }).unwrap();
    
    // EXTRACTION DES RÉPONSES
    const {
      accessToken,
      refreshToken,
      expiresIn,
      membership,
      permissions,
      identity: identityData
    } = result.data;
    
    // SAUVEGARDE DES TOKENS
    localStorage.setItem('token', accessToken);        // JWT final (8h)
    localStorage.setItem('refreshToken', refreshToken); // Refresh token (30j)
    
    // SAUVEGARDE DANS REDUX
    dispatch(setSelectedStructure({
      accessToken,
      refreshToken,
      expiresIn,
      membership,
      permissions,
      identity: identityData,
    }));
    
    // REDIRECTION
    setTimeout(() => {
      navigate('/'); // Dashboard
    }, 300);
    
  } catch (err: any) {
    console.error('Erreur sélection structure:', err);
    // Affichage du message d'erreur
  }
};
```

**Flux d'intégration:**
```
API: POST /auth/select-structure
Input: { tempToken, membershipId }
       ↓
Backend valide:
├── tempToken valide et non expiré
├── membershipId appartient au staff
├── membership status = ACTIVE
└── identity not deleted (RGPD)
       ↓
Output: {
  accessToken (8h JWT),
  refreshToken (30j),
  membership { id, structureId, roles, departmentId },
  permissions: ["read:patients", "write:consultations", ...],
  identity: { id, fullName, profession, specialities }
}
       ↓
Frontend stocke tokens et redirige vers /
```

---

### 3️⃣ **Flux complet de sélection de structure**

```
LOGIN PAGE
│
├─ Utilisateur entre email + password
│
├─ onSubmit() → API /auth/unified-login
│  ├─ Retour: LoginStep1Response {
│  │   tempToken,
│  │   identity,
│  │   availableStructures,
│  │   requiresStructureSelection: true/false
│  │ }
│
├─ Si requiresStructureSelection = FALSE
│  └─ Connexion directe (ancien User)
│     ├─ localStorage.setItem('token', accessToken)
│     ├─ dispatch(loginAction())
│     └─ navigate('/')
│
├─ Si requiresStructureSelection = TRUE
│  └─ dispatch(setLoginStep1()) + setLoginStep1Result()
│     ├─ Rendu: <StaffIdentitySelector />
│     └─ Affichage:
│        ├─ Carte d'identité professionnelle
│        ├─ Photo + Nom + Profession
│        ├─ Spécialités + Credentials
│        └─ Liste des structures disponibles
│
└─ Utilisateur clique "Sélectionner"
   │
   ├─ handleSelectStructure(membershipId)
   │  └─ API /auth/select-structure
   │     ├─ Input: tempToken + membershipId
   │     └─ Output: accessToken + refreshToken + permissions
   │
   ├─ localStorage.setItem('token', accessToken)
   ├─ dispatch(setSelectedStructure())
   └─ navigate('/')
      └─ AUTHENTIFICATION COMPLÈTE ✅
```

---

## <a name="mot-de-passe-oublié"></a>🔐 GESTION DU MOT DE PASSE OUBLIÉ - Flux actuel

### 1️⃣ **Page "Mot de passe oublié"**

**Fichier:** `appmed-frontend/src/features/auth/ForgotPasswordPage.tsx`  
**Lignes:** 1-150

#### A. Formulaire de demande de réinitialisation

```tsx
const schema = z.object({
  email: z.string().email('Email invalide'),
});

const ForgotPasswordPage: React.FC = () => {
  const [forgotPassword, { isLoading, error }] = useForgotPasswordMutation();
  const [success, setSuccess] = useState(false);
  
  const onSubmit = async (data: FormData) => {
    try {
      // APPEL API
      await forgotPassword(data).unwrap();
      // data = { email: "user@example.com" }
      
      // Affichage du message de succès
      setSuccess(true);
    } catch (e: any) {
      // Affichage du message d'erreur
      console.error('Erreur forgot password:', e);
    }
  };
  
  return (
    <AuthLayout title="Mot de passe oublié">
      {success ? (
        // MESSAGE DE SUCCÈS
        <Box sx={{ textAlign: 'center' }}>
          <Alert severity="success">
            <Typography>
              Email envoyé avec succès ! 📧
            </Typography>
            <Typography variant="body2">
              Si votre email existe dans notre système, 
              vous recevrez un lien de réinitialisation 
              dans quelques instants.
            </Typography>
          </Alert>
          <Button
            component={RouterLink}
            to="/login"
          >
            Retour à la connexion
          </Button>
        </Box>
      ) : (
        // FORMULAIRE
        <form onSubmit={handleSubmit(onSubmit)}>
          <Typography variant="body2">
            Entrez votre adresse email et nous vous enverrons 
            un lien pour réinitialiser votre mot de passe.
          </Typography>
          
          <TextField
            label="Email"
            {...register('email')}
            error={!!errors.email}
            helperText={errors.email?.message}
          />
          
          <Button type="submit" variant="contained" fullWidth>
            Envoyer le lien
          </Button>
        </form>
      )}
    </AuthLayout>
  );
};
```

**Détail du flux:**
- ✅ Utilisateur entre un email
- ✅ Validation: email format valide
- ✅ API: `forgotPassword()` → endpoint `/auth/forgot-password-unified`
- ✅ Message sécurisé: "Si votre email existe..." (prévention énumération)
- ✅ Email envoyé avec lien contenant token

---

### 2️⃣ **Endpoint API: forgotPassword**

**Fichier:** `authApi.ts` (lignes 70-74)

```typescript
// ✅ NOUVEAU : Forgot password unifié (détection automatique USER/STAFF)
forgotPassword: builder.mutation<any, { email: string }>({
  query: (body) => ({
    url: '/auth/forgot-password-unified',
    method: 'POST',
    body,
  }),
}),
```

**Flux backend:**
```
API: POST /auth/forgot-password-unified
├─ Input: { email: "user@example.com" }
│
├─ Backend détecte automatiquement:
│  ├─ Est-ce un User (structure)?
│  └─ Est-ce un Staff (membershipId)?
│
├─ Génère un resetToken (JWT avec expiration 1h)
├─ Envoie email:
│  ├─ Lien: /reset-password?token=<resetToken>
│  └─ Délai: 5-10 minutes
│
└─ Retour: { success: true }
   (Message générique pour sécurité)
```

---

### 3️⃣ **Page de réinitialisation: ResetPasswordPage.tsx**

**Fichier:** `appmed-frontend/src/features/auth/ResetPasswordPage.tsx`  
**Lignes:** 1-234

#### A. Extraction du token depuis l'URL

```tsx
const ResetPasswordPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  
  // Extraction du token depuis l'URL
  // URL exemple: /reset-password?token=eyJhbGc...
  const token = searchParams.get('token');
  
  if (!token) {
    return (
      <AuthLayout title="Erreur">
        <Alert severity="error">
          Le lien de réinitialisation est invalide. 
          Veuillez demander un nouveau lien.
        </Alert>
        <Button component={RouterLink} to="/forgot-password">
          Demander un nouveau lien
        </Button>
      </AuthLayout>
    );
  }
  
  // Token valide → Affichage du formulaire
  return (
    <AuthLayout title="Réinitialiser le mot de passe">
      {/* Voir section B */}
    </AuthLayout>
  );
};
```

#### B. Validation du nouveau mot de passe

```tsx
const schema = z.object({
  newPassword: z.string()
    .min(12, 'Le mot de passe doit contenir au moins 12 caractères')
    .regex(/[A-Z]/, 'Le mot de passe doit contenir au moins une majuscule')
    .regex(/[a-z]/, 'Le mot de passe doit contenir au moins une minuscule')
    .regex(/[0-9]/, 'Le mot de passe doit contenir au moins un chiffre')
    .regex(/[@$!%*?&#.,\-_+]/, 'Le mot de passe doit contenir au moins un caractère spécial'),
  confirmPassword: z.string(),
}).refine((data) => data.newPassword === data.confirmPassword, {
  message: 'Les mots de passe ne correspondent pas',
  path: ['confirmPassword'],
});

// Critères de sécurité:
// ✅ Minimum 12 caractères
// ✅ Au moins 1 MAJUSCULE
// ✅ Au moins 1 minuscule
// ✅ Au moins 1 chiffre
// ✅ Au moins 1 caractère spécial (@$!%*?&)
// ✅ Confirmation identique
```

**Composant d'affichage de la force du mot de passe:**
```tsx
<PasswordStrengthIndicator password={password} />
// Affiche: Faible → Moyen → Fort
// Code couleur: Rouge → Orange → Vert
```

#### C. Soumission du nouveau mot de passe

```tsx
const onSubmit = async (data: FormData) => {
  // data = { newPassword: "...", confirmPassword: "..." }
  
  if (!token) {
    setError('Token manquant');
    return;
  }
  
  setError(null);
  
  try {
    // STRATÉGIE: Essayer d'abord STAFF, puis USER
    try {
      // 1️⃣ Essayer endpoint STAFF
      await resetPasswordStaff({
        token,
        newPassword: data.newPassword
      }).unwrap();
      
      setSuccess(true); // ✅ Réinitialisation réussie
      return;
      
    } catch (staffError: any) {
      // 2️⃣ Si erreur 404 ou 400, essayer endpoint USER
      if (staffError?.status === 404 || staffError?.status === 400) {
        await resetPassword({
          token,
          newPassword: data.newPassword
        }).unwrap();
        
        setSuccess(true); // ✅ Réinitialisation réussie
        return;
      }
      
      // 3️⃣ Si autre erreur, relancer l'exception
      throw staffError;
    }
    
  } catch (e: any) {
    // Gestion des erreurs
    setError(
      e?.data?.message || 
      'Erreur lors de la réinitialisation. Le lien est peut-être expiré.'
    );
  }
};
```

**Détail du flux:**
```
ÉTAPE 1: Essayer endpoint STAFF
API: POST /staff/reset-password
Input: { token, newPassword }
├─ Token valide?
├─ Token expiré? (1h)
├─ IdentityId existe?
└─ identité NOT deleted (RGPD)?

ÉTAPE 2: Si NOT FOUND (404), essayer endpoint USER
API: POST /auth/reset-password
Input: { token, newPassword }
├─ Token valide?
├─ Token expiré? (1h)
└─ UserId existe?

ÉTAPE 3: Success
├─ Hash du mot de passe (bcrypt)
├─ Stockage en base
└─ Retour: { success: true }
```

#### D. Message de succès

```tsx
if (success) {
  return (
    <Box sx={{ textAlign: 'center' }}>
      <CheckCircle sx={{ fontSize: 64, color: 'success.main' }} />
      
      <Alert severity="success">
        <Typography variant="body1" sx={{ fontWeight: 600 }}>
          Mot de passe réinitialisé avec succès ! ✅
        </Typography>
        <Typography variant="body2">
          Vous pouvez maintenant vous connecter 
          avec votre nouveau mot de passe.
        </Typography>
      </Alert>
      
      <Button
        variant="contained"
        component={RouterLink}
        to="/login"
      >
        Se connecter
      </Button>
    </Box>
  );
}
```

---

### 4️⃣ **Endpoints API pour réinitialisation**

**Fichier:** `authApi.ts` (lignes 75-85)

```typescript
// Reset password USER
resetPassword: builder.mutation<any, { token: string; newPassword: string }>({
  query: (body) => ({
    url: '/auth/reset-password',
    method: 'POST',
    body,
  }),
}),

// ✅ NOUVEAU : Reset password STAFF
resetPasswordStaff: builder.mutation<any, { token: string; newPassword: string }>({
  query: (body) => ({
    url: '/staff/reset-password',
    method: 'POST',
    body,
  }),
}),
```

---

### 5️⃣ **Flux complet du mot de passe oublié**

```
LOGIN PAGE
│
└─ Lien "Mot de passe oublié ?" → /forgot-password
   │
   ├─ FORGOT PASSWORD PAGE
   │  ├─ Formulaire: email
   │  ├─ Validation: email format
   │  │
   │  ├─ onSubmit() → API /auth/forgot-password-unified
   │  │  ├─ Backend détecte USER/STAFF
   │  │  ├─ Génère resetToken (1h expiration)
   │  │  └─ Envoie email avec lien
   │  │
   │  ├─ Affichage message: "Email envoyé avec succès"
   │  └─ Bouton: "Retour à la connexion"
   │
   ├─ EMAIL REÇU
   │  ├─ Lien: https://app.com/reset-password?token=abc123...
   │  └─ Valide pendant: 1 heure
   │
   ├─ UTILISATEUR CLIQUE SUR LE LIEN
   │  ├─ Extraction du token depuis URL
   │  ├─ Validation du token
   │  │
   │  ├─ RESET PASSWORD PAGE
   │  └─ Formulaire: newPassword + confirmPassword
   │     ├─ Validation:
   │     │  ├─ Min 12 caractères
   │     │  ├─ ≥1 MAJUSCULE
   │     │  ├─ ≥1 minuscule
   │     │  ├─ ≥1 chiffre
   │     │  ├─ ≥1 caractère spécial
   │     │  └─ Correspondance passwords
   │     │
   │     ├─ PasswordStrengthIndicator
   │     │  └─ Affichage en temps réel: Faible/Moyen/Fort
   │     │
   │     ├─ onSubmit()
   │     │  ├─ Essayer: API /staff/reset-password
   │     │  │  ├─ Si 404 → Essayer /auth/reset-password
   │     │  │  └─ Récupère token du paramètre URL
   │     │  │
   │     │  ├─ Backend validation:
   │     │  │  ├─ Token non expiré?
   │     │  │  ├─ IdentityId/UserId existe?
   │     │  │  └─ Password valide?
   │     │  │
   │     │  └─ Hash et stockage en base
   │     │
   │     ├─ Message succès: "Mot de passe réinitialisé ✅"
   │     └─ Bouton: "Se connecter"
   │
   └─ UTILISATEUR RETOUR À LOGIN
      └─ Connexion avec nouveau mot de passe ✅
```

---

## <a name="points-à-optimiser"></a>⚠️ Points à optimiser

### 1. **Duplication des endpoints pour Reset Password**

**Problème:**
```typescript
// Actuellement: 2 endpoints séparés
resetPassword:      POST /auth/reset-password        (USER)
resetPasswordStaff: POST /staff/reset-password       (STAFF)

// Frontend fait try/catch pour trouver le bon
try {
  await resetPasswordStaff(...).unwrap();
} catch (staffError) {
  if (staffError?.status === 404 || staffError?.status === 400) {
    await resetPassword(...).unwrap();
  }
}
```

**Recommandation:**
- ✅ Créer endpoint unifié `/auth/reset-password-unified`
- ✅ Backend détecte automatiquement USER/STAFF depuis le token
- ✅ Same pattern que `/auth/forgot-password-unified`

---

### 2. **Sélection de structure - UX améliorable**

**Situation actuelle:**
```
1. Login → 2. Sélection structure → 3. Dashboard
(3 étapes minimum)
```

**Améliorations possibles:**
```
Option 1: Auto-sélection si UNE SEULE structure
└─ Sauter étape 2 automatiquement
   (Style: Gmail - auto-select unique workspace)

Option 2: Mémoriser la dernière structure
└─ Pré-sélectionner au prochain login
   (Avec possibilité de changer)

Option 3: Affichage rapide + action rapide
└─ Afficher structures en (inline) avec bouton action
   au lieu de liste déroulante
```

---

### 3. **Sécurité - Amélioration du contenu d'email**

**Actuellement:**
- Email générique "Mot de passe oublié"
- Pas de confirmation de l'adresse email qui a fait la demande

**Recommandations:**
```
Contenu d'email:
├─ "Quelqu'un a demandé une réinitialisation..."
├─ Afficher partiellement l'email: "j***@example.com"
├─ Affichage de la date/heure de la demande
├─ IP et User-Agent (optionnel)
├─ "Si ce n'est pas vous, ignorez cet email"
└─ Lien expire dans: 1 heure

Sécurité supplémentaire:
├─ Rate limiting: max 3 demandes/heure par email
├─ Enregistrement du lien utilisé
└─ Invalidation du token après utilisation
```

---

### 4. **Validation des credentials professionnels**

**Actuellement:**
- Affichage des credentials dans StaffIdentitySelector
- Pas de validation lors de la sélection de structure

**Recommandations (Staff V2):**
- ✅ Ajouter validation: credential.status === "VALID"
- ✅ Vérifier: `validFrom <= now <= validTo`
- ✅ Affiche indicateur visuel si expiré ou invalide

---

## <a name="impact-staff-v2"></a>🔧 IMPACT DU STAFF V2

### Changements requis - Sélection de structure

#### 1. **JWT Contextualisé** ⭐
```typescript
// AVANT (Staff V1):
// JWT: { sub: staffId, email, roles }
// Problem: Pas de structureId → escalade cross-structure possible

// APRÈS (Staff V2):
// JWT: { sub: staffId, structureId, membershipId, departmentId, roles }
// ✅ structureId maintenant inclus → sécurité augmentée
```

**Impact frontend:**
- ✅ selectStructure() retourne maintenant JWT avec structureId
- ✅ ContextJwtStrategy valide structureId à chaque requête
- ✅ Impossible d'accéder données d'autre structure (backend bloque)

---

#### 2. **Single Active Role Enforcement**
```typescript
// AVANT:
// Un staff pouvait avoir plusieurs rôles actifs simultanément
// Problem: Rôles conflictuels possibles

// APRÈS:
// DB constraint + MembershipRoleService
// Un SEUL rôle actif par membership à la fois
```

**Impact frontend:**
- ✅ StaffIdentitySelector affichera les rôles avec clarté
- ✅ Un seul rôle en gras/highlighted = rôle actif
- ✅ UI doit afficher: "Rôle actuel: MEDECIN_DIRECTEUR ⭐"

---

#### 3. **Soft Delete (RGPD)** 💾
```typescript
// AVANT:
// Suppression = DELETE definitif

// APRÈS:
// Suppression = UPDATE deletedAt = NOW()
// Données toujours en base (auditabilité RGPD)
```

**Impact frontend:**
- ✅ StaffIdentitySelector doit vérifier: `!identity.deletedAt`
- ✅ Si `deletedAt != NULL` → Message "Compte désactivé"
- ✅ Impossible de se connecter avec compte soft-deleted

---

#### 4. **RGPD 3-Step Invitation** 📧
```typescript
// NOUVEAU WORKFLOW:
// 1. Admin invite staff (PendingInvitation créée)
// 2. Email: Verify Invitation (lien token)
// 3. Staff clique + consent check
// 4. Identity créée automatiquement

// SÉLECTION STRUCTURE s'ajoute APRÈS
```

**Impact frontend:**
- ⏳ À implémenter: 3 nouveaux composants pour workflow invitation
- ⏳ AcceptInvitationPage doit valider invitation avant login
- ⏳ LoginPage doit rediriger si identity pendante

---

### Modifications requises - Mot de passe oublié

#### 1. **Unification des endpoints** (déjà commencée)
```typescript
// NOUVEAU:
POST /auth/forgot-password-unified  ← Détecte USER/STAFF
POST /auth/reset-password-unified   ← Détecte USER/STAFF (à créer)

// Ancien:
POST /auth/forgot-password          ← USER seulement
POST /auth/reset-password           ← USER seulement
POST /staff/reset-password          ← STAFF seulement
```

**Impact frontend:**
- ✅ ResetPasswordPage: Remplacer try/catch par appel unique
- ✅ Code plus simple et plus robuste

---

#### 2. **Audit Trail pour changements de mot de passe**
```typescript
// NOUVEAU: AuditService enregistre
// Event: PASSWORD_RESET
// ├─ staffId
// ├─ ip_address
// ├─ user_agent
// ├─ timestamp
// └─ status: SUCCESS/FAILURE
```

**Impact frontend:**
- ℹ️ Pas d'impact direct
- ℹ️ Backend log automatiquement

---

#### 3. **Formation/Specialité Validation** 🎓
```typescript
// Lors du reset password dans STAFF V2
// Identity.validateAndNormalize() s'exécute

// Exemple: Si staff profil est INFIRMIER
// ├─ Ne peut PAS avoir specialities MEDECIN
// └─ Formation doit être cohérente
```

**Impact frontend:**
- ℹ️ Pas d'impact sur reset password
- ℹ️ Impact sur CreateStaffForm (à implémenter)

---

## 📊 RÉSUMÉ COMPARATIF

### Sélection de Structure

| Aspect | Staff V1 | Staff V2 |
|--------|----------|----------|
| **Architecture** | 2 étapes: login → structure | 2 étapes (logique, sécurité améliorée) |
| **JWT** | Sans structureId | Avec structureId (sécurisé) |
| **Validation** | Min: email/password | Plus: taux, credentials, soft-delete |
| **Erreurs** | Manuelle cross-structure | Bloquée backend (context JWT) |
| **UI Changements** | Aucun impactant | Affichage rôle actif unique |

### Mot de Passe Oublié

| Aspect | Staff V1 | Staff V2 |
|--------|----------|----------|
| **Endpoints** | 3 séparés (user/staff) | 2 unifiés (détection) |
| **Reset PAGE** | try/catch pour endpoint | Appel unique unifié |
| **Tokens** | 1h expiration | 1h expiration (identique) |
| **Sécurité** | Basique | Rate limiting (à ajouter) |
| **Audit** | Aucun logging | AuditService enregistre |

---

## 🎯 CHECKLIST PRE-DEPLOYMENT

### Avant d'activer Staff V2

- [ ] Backend: Toutes migrations appliquées (DELETE + UNIQUE INDEX)
- [ ] Backend: Services compilent (PendingInv + MembershipRole + AuthContext)
- [ ] Backend: Tests 33/33 passing ✅
- [ ] Frontend: authApi.ts pointe sur `/auth/select-structure` ✅
- [ ] Frontend: LoginPage.tsx affiche StaffIdentitySelector ✅
- [ ] Frontend: ResetPasswordPage.tsx essaie endpoints STAFF first
- [ ] Frontend: Aucun hardcoded /user/reset-password
- [ ] Database: Indices partiels existants
- [ ] Email: Template "reset-password" contient token URL

### Après déploiement

- [ ] Tester login simple User (sans sélection)
- [ ] Tester login Staff (avec sélection)
- [ ] Tester forgot password USER
- [ ] Tester forgot password STAFF
- [ ] Tester token expiré (1h)
- [ ] Tester cross-structure rejection (403)
- [ ] Tester soft-deleted account (403)

---

## 📞 CONTACTS & SUPPORT

| Rôle | Composant | Fichier |
|------|-----------|---------|
| Frontend Auth | LoginPage | `appmed-frontend/src/features/auth/LoginPage.tsx` |
| Frontend Selector | StaffIdentitySelector | `appmed-frontend/src/features/auth/components/StaffIdentitySelector.tsx` |
| Frontend Reset | ResetPasswordPage | `appmed-frontend/src/features/auth/ResetPasswordPage.tsx` |
| API Service | authApi | `appmed-frontend/src/features/auth/authApi.ts` |
| Backend Select | AuthContextService | `appmed-backend/src/auth/services/auth-context.service.ts` |
| Backend Reset | Identity/Staff Controllers | Backend |

---

**Fin du rapport - 26 février 2026 ✅**
