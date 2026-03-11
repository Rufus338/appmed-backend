# 💡 COMPRENDRE USER / STAFF / AUTH - VERSION SIMPLE

**Explication simple de l'architecture AppMed**

---

## 🏥 ANALOGIE SIMPLE

Imaginez un **hôpital réel** :

### **USER = L'HÔPITAL LUI-MÊME**

```
🏥 Hôpital Central de Kinshasa
   ├─ Adresse: Avenue de la Libération
   ├─ Téléphone: +243900000000
   ├─ Email: hopital.central@kinshasa.cd
   ├─ Numéro d'enregistrement: REG-2024-HCK-001
   └─ Propriétaire: M. Directeur
```

**Dans AppMed :**
- 1 compte **USER** = 1 structure de santé complète
- C'est le **"tenant"** (locataire) dans le système multi-tenant

---

### **STAFF = LES EMPLOYÉS DE L'HÔPITAL**

```
🏥 Hôpital Central de Kinshasa
   └─ Employés:
      ├─ 👨‍⚕️ Dr. Rufus Mutombo (Médecin)
      ├─ 👩‍⚕️ Infirmière Marie (Infirmière)
      ├─ 💊 Pharmacien Paul (Pharmacien)
      └─ 📋 Secrétaire Jean (Secrétaire)
```

**Dans AppMed :**
- Chaque employé a son propre compte **STAFF**
- Ils appartiennent TOUS à la même structure (USER)
- Chacun a des permissions différentes selon son rôle

---

## 🔑 DEUX TYPES DE CONNEXION

### **CONNEXION TYPE 1 : Le Directeur (USER)**

**Qui ?** Le propriétaire ou directeur de l'hôpital

**Comment ?**
```
Email: hopital.central@kinshasa.cd  ← Email de l'HÔPITAL
Password: MotDePasseHopital123@     ← Password de l'HÔPITAL
```

**Accès :**
- ✅ Voir TOUTES les données de l'hôpital
- ✅ Gérer les employés (ajouter, supprimer)
- ✅ Configurer l'hôpital
- ✅ Voir les statistiques globales
- ✅ Gérer la facturation

---

### **CONNEXION TYPE 2 : Un Employé (STAFF)**

**Qui ?** Un médecin, infirmier, pharmacien, etc.

**Comment ?**
```
Email: dr.rufus@gmail.com       ← Email PERSONNEL du médecin
Password: MotDePasseRufus123@   ← Password PERSONNEL du médecin
```

**Accès :**
- ✅ Voir les données de SON hôpital uniquement
- ✅ Créer des consultations (si MEDECIN)
- ✅ Dispenser des médicaments (si PHARMACIEN)
- ✅ Enregistrer des soins (si INFIRMIER)
- ❌ Ne peut PAS voir les données d'un autre hôpital
- ❌ Ne peut PAS gérer les employés (sauf ADMIN_LOCAL)

---

## 🔐 EXEMPLE CONCRET

### **Situation**

```
🏥 Hôpital Central (userId = 1)
   └─ Dr. Rufus (staffId = 15)

🏥 Clinique Sainte-Anne (userId = 2)
   └─ Dr. Paul (staffId = 20)
```

### **Scénario 1 : Dr. Rufus crée une consultation**

```
1. Dr. Rufus se connecte
   Email: dr.rufus@gmail.com
   ↓
2. Token STAFF généré:
   {
     sub: 15,           // ID de Dr. Rufus
     userId: 1,         // ID de l'Hôpital Central
     role: "MEDECIN"
   }
   ↓
3. Dr. Rufus crée une consultation
   POST /consultations
   ↓
4. Consultation créée avec:
   {
     id: 100,
     medecinId: 15,     // Dr. Rufus
     userId: 1,         // ← Hôpital Central
     patientId: 50
   }
   ↓
5. Consultation appartient à l'Hôpital Central
```

### **Scénario 2 : Dr. Paul essaie de voir cette consultation**

```
1. Dr. Paul se connecte
   Email: dr.paul@gmail.com
   ↓
2. Token STAFF généré:
   {
     sub: 20,           // ID de Dr. Paul
     userId: 2,         // ID de Clinique Sainte-Anne
     role: "MEDECIN"
   }
   ↓
3. Dr. Paul demande la consultation #100
   GET /consultations/100
   ↓
4. Système vérifie:
   - Consultation.userId = 1 (Hôpital Central)
   - Dr. Paul.userId = 2 (Clinique Sainte-Anne)
   - 1 ≠ 2 → ❌ REFUSÉ
   ↓
5. Erreur: "Accès refusé - Isolation tenant"
```

**Résultat :** ✅ Dr. Paul ne peut PAS voir les consultations de l'Hôpital Central !

---

## 📊 TABLEAU RÉCAPITULATIF

| Aspect | USER | STAFF |
|--------|------|-------|
| **C'est quoi ?** | La structure (hôpital) | Un employé |
| **Email** | Email de l'hôpital | Email personnel |
| **Créé comment ?** | Inscription (`/auth/signup`) | Par le USER |
| **Se connecte où ?** | `/auth/login` | `/auth/unified-login` |
| **Token contient** | `sub = userId` | `sub = staffId, userId = structureId` |
| **Peut créer staff ?** | ✅ Oui | ❌ Non |
| **Peut créer consultations ?** | ❌ Non | ✅ Oui (si MEDECIN) |
| **Voit quelles données ?** | Toute sa structure | Toute sa structure |
| **Peut voir autre structure ?** | ❌ Non | ❌ Non |

---

## 🎯 RÈGLES SIMPLES

### **Règle 1 : Isolation par userId**

```
Toute donnée dans AppMed a un userId
Ce userId = ID de la structure propriétaire
Toutes les requêtes DOIVENT filtrer par userId
```

### **Règle 2 : Staff appartient à User**

```
Staff.userId = User.id
Un staff ne peut appartenir qu'à UNE structure
Si structure supprimée → staff supprimé (CASCADE)
```

### **Règle 3 : Deux mots de passe différents**

```
USER a son propre password (pour la structure)
STAFF a son propre password (personnel)
Ce sont deux comptes DIFFÉRENTS
```

### **Règle 4 : Permissions par rôle**

```
MEDECIN → Peut créer consultations, prescriptions
INFIRMIER → Peut créer soins, observations
PHARMACIEN → Peut dispenser médicaments
SECRETAIRE → Peut enregistrer patients
ADMIN_LOCAL → Peut tout faire dans sa structure
```

---

## 🔄 FLUX SIMPLIFIÉ

### **Inscription d'une Nouvelle Structure**

```
1. Propriétaire remplit formulaire
   ↓
2. USER créé (l'hôpital)
   ↓
3. Email de vérification envoyé
   ↓
4. Email vérifié
   ↓
5. Propriétaire se connecte
   ↓
6. Propriétaire crée des STAFF (employés)
   ↓
7. Chaque STAFF peut se connecter avec son email
   ↓
8. Chaque STAFF travaille dans SA structure uniquement
```

---

## 🤔 QUESTIONS FRÉQUENTES

### **Q1 : Pourquoi deux types de comptes ?**

**R :** Pour séparer la **gestion** (USER) du **travail quotidien** (STAFF).

- Le **directeur** gère l'hôpital (USER)
- Les **médecins** créent des consultations (STAFF)

---

### **Q2 : Un staff peut-il appartenir à plusieurs structures ?**

**R :** Non ! Un staff appartient à **UNE SEULE** structure.

Si un médecin travaille dans 2 hôpitaux, il faut créer 2 comptes STAFF différents.

---

### **Q3 : Comment un staff est-il créé ?**

**R :** Par le **USER** (propriétaire de la structure).

```
1. Propriétaire se connecte (token USER)
2. POST /staff
3. Staff créé avec userId = ID de la structure
4. Staff peut maintenant se connecter
```

---

### **Q4 : Qu'est-ce que le userId dans le token STAFF ?**

**R :** C'est l'**ID de la structure** à laquelle le staff appartient.

```
Token STAFF:
{
  sub: 15,        // ID du staff (Dr. Rufus)
  userId: 1,      // ID de la structure (Hôpital Central)
  role: "MEDECIN"
}
```

Toutes les requêtes du Dr. Rufus seront filtrées par `userId = 1`.

---

### **Q5 : Pourquoi le module Auth gère les deux ?**

**R :** Pour avoir un **point d'entrée unique** pour l'authentification.

- `AuthService` → Gère les USER
- `EnhancedAuthService` → Gère USER + STAFF (unifié)
- Un seul module, deux stratégies

---

## 🎨 SCHÉMA FINAL SIMPLIFIÉ

```
┌──────────────────────────────────────────────────┐
│                    APPMED                        │
├──────────────────────────────────────────────────┤
│                                                  │
│  ┌────────────────────────────────────────┐     │
│  │  USER #1 (Hôpital Central)             │     │
│  │  userId = 1                            │     │
│  ├────────────────────────────────────────┤     │
│  │  Email: hopital.central@kinshasa.cd    │     │
│  │  Password: MotDePasseHopital123@       │     │
│  │                                        │     │
│  │  Staff:                                │     │
│  │  ├─ Dr. Rufus (staffId=15, userId=1)  │     │
│  │  └─ Inf. Marie (staffId=16, userId=1) │     │
│  │                                        │     │
│  │  Données:                              │     │
│  │  ├─ Patients (userId=1)               │     │
│  │  ├─ Consultations (userId=1)          │     │
│  │  └─ Médicaments (userId=1)            │     │
│  └────────────────────────────────────────┘     │
│                                                  │
│  ┌────────────────────────────────────────┐     │
│  │  USER #2 (Clinique Sainte-Anne)        │     │
│  │  userId = 2                            │     │
│  ├────────────────────────────────────────┤     │
│  │  Email: contact@clinique-sa.cd         │     │
│  │  Password: MotDePasseClinic123@        │     │
│  │                                        │     │
│  │  Staff:                                │     │
│  │  └─ Dr. Paul (staffId=20, userId=2)   │     │
│  │                                        │     │
│  │  Données:                              │     │
│  │  ├─ Patients (userId=2)               │     │
│  │  ├─ Consultations (userId=2)          │     │
│  │  └─ Médicaments (userId=2)            │     │
│  └────────────────────────────────────────┘     │
│                                                  │
│  ❌ Aucun accès croisé entre userId=1 et userId=2│
│  ✅ Isolation stricte garantie                  │
└──────────────────────────────────────────────────┘
```

---

## ✅ EN RÉSUMÉ

### **USER (Structure)**
- 🏥 Représente l'hôpital/clinique
- 📧 Email de la structure
- 🔑 Password de la structure
- 👑 Propriétaire/Directeur
- 🎛️ Gère tout

### **STAFF (Employé)**
- 👨‍⚕️ Représente un employé
- 📧 Email personnel
- 🔑 Password personnel
- 🏥 Appartient à UNE structure
- 💼 Travaille selon son rôle

### **AUTH (Orchestrateur)**
- 🔐 Gère les deux types
- 🎫 Génère les tokens appropriés
- 🛡️ Assure l'isolation
- ✅ Sécurise tout

---

**C'est aussi simple que ça ! 🎉**

**Pour plus de détails :** `ARCHITECTURE_USER_STAFF_AUTH.md`

