# 🏥 AppMed - Guide d'Implémentation Complète
## Enrichissement Login + Gestion Structure

---

## 📋 **Table des Matières**

1. [Vue d'ensemble](#vue-densemble)
2. [Prérequis](#prérequis)
3. [Installation Backend](#installation-backend)
4. [Installation Frontend](#installation-frontend)
5. [Configuration](#configuration)
6. [Migrations Database](#migrations-database)
7. [Seed Data (Fixtures)](#seed-data-fixtures)
8. [Exécution des Tests](#exécution-des-tests)
9. [Démarrage Local](#démarrage-local)
10. [Exemples d'Utilisation](#exemples-dutilisation)
11. [Troubleshooting](#troubleshooting)

---

## 🎯 **Vue d'Ensemble**

Cette implémentation ajoute :

1. **Enrichissement Login** : Les réponses login (user et staff) incluent maintenant toutes les informations de structure
2. **Gestion Structure** : Page frontend permettant aux ADMIN_LOCAL de modifier les informations de leur structure
3. **Sécurité** : Guards et validations pour garantir que seuls les ADMIN_LOCAL peuvent modifier leur propre structure
4. **Tests** : Suite complète de tests unitaires et E2E
5. **CI/CD** : Pipeline GitHub Actions pour automatiser les tests et déploiements

---

## 🔧 **Prérequis**

### **Versions Requises**

- Node.js: `>= 18.x`
- npm: `>= 9.x`
- PostgreSQL: `>= 15.x`
- Git: `>= 2.x`

### **Outils Recommandés**

- VS Code avec extensions:
  - ESLint
  - Prettier
  - TypeScript and JavaScript Language Features
  - Jest Runner

---

## 🚀 **Installation Backend**

### **1. Cloner le Répertoire**

```bash
git clone https://github.com/your-org/appmed-backend.git
cd appmed-backend
```

### **2. Installer les Dépendances**

```bash
npm install
```

### **3. Copier le Fichier d'Environnement**

```bash
cp .env.example .env
```

### **4. Configurer `.env`**

```env
# Database
DATABASE_HOST=localhost
DATABASE_PORT=5432
DATABASE_USER=postgres
DATABASE_PASSWORD=***REMOVED***
DATABASE_NAME=appmed_dev

# JWT
JWT_SECRET=your_super_secret_jwt_key_change_me_in_production
JWT_EXPIRES_IN=8h
JWT_REFRESH_EXPIRES_IN=7d

# Server
PORT=3000
NODE_ENV=development

# CORS
CORS_ORIGIN=http://localhost:3001

# Logging
LOG_LEVEL=debug
```

### **5. Créer la Base de Données**

```bash
# Via psql
psql -U postgres
CREATE DATABASE appmed_dev;
\q

# Ou via npm script (si disponible)
npm run db:create
```

---

## 🎨 **Installation Frontend**

### **1. Naviguer vers le Dossier Frontend**

```bash
cd appmed-frontend
```

### **2. Installer les Dépendances**

```bash
npm install
```

### **3. Copier le Fichier d'Environnement**

```bash
cp .env.example .env
```

### **4. Configurer `.env`**

```env
REACT_APP_API_URL=http://localhost:3000/api
REACT_APP_ENV=development
```

---

## ⚙️ **Configuration**

### **Backend - TypeORM**

Le fichier `ormconfig.ts` doit contenir :

```typescript
import { DataSource } from 'typeorm';

export default new DataSource({
  type: 'postgres',
  host: process.env.DATABASE_HOST || 'localhost',
  port: parseInt(process.env.DATABASE_PORT, 10) || 5432,
  username: process.env.DATABASE_USER || 'postgres',
  password: process.env.DATABASE_PASSWORD || 'postgres',
  database: process.env.DATABASE_NAME || 'appmed_dev',
  entities: ['src/**/*.entity.ts'],
  migrations: ['src/migrations/*.ts'],
  synchronize: false, // NE JAMAIS mettre true en production
  logging: process.env.NODE_ENV === 'development',
});
```

---

## 🗄️ **Migrations Database**

### **Aucune Migration Nécessaire**

Les colonnes de structure sont **déjà présentes** dans l'entité `User` :
- `legalName`
- `registrationNumber`
- `structureType`
- `legalForm`
- `address`
- `phone`
- `licenseNumber`, `taxId`, `fax`, `website`, etc.

### **Si Migration Manquante (Optionnel)**

Si les colonnes n'existent pas en base, créer une migration :

```bash
cd appmed-backend
npm run typeorm migration:create src/migrations/AddStructureColumns
```

Contenu de la migration :

```typescript
import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddStructureColumns1699000000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // Les colonnes existent déjà normalement
    // Cette migration est fournie au cas où
    await queryRunner.query(`
      ALTER TABLE "user" 
      ADD COLUMN IF NOT EXISTS "legalName" VARCHAR(200),
      ADD COLUMN IF NOT EXISTS "registrationNumber" VARCHAR(100),
      ADD COLUMN IF NOT EXISTS "structureType" VARCHAR(50),
      ADD COLUMN IF NOT EXISTS "legalForm" VARCHAR(50),
      ADD COLUMN IF NOT EXISTS "address" VARCHAR(500),
      ADD COLUMN IF NOT EXISTS "phone" VARCHAR(20);
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "user"
      DROP COLUMN IF EXISTS "legalName",
      DROP COLUMN IF EXISTS "registrationNumber",
      DROP COLUMN IF EXISTS "structureType",
      DROP COLUMN IF EXISTS "legalForm",
      DROP COLUMN IF EXISTS "address",
      DROP COLUMN IF EXISTS "phone";
    `);
  }
}
```

### **Exécuter les Migrations**

```bash
npm run typeorm migration:run
```

### **Rollback Migration**

```bash
npm run typeorm migration:revert
```

---

## 🌱 **Seed Data (Fixtures)**

### **Créer des Données de Test**

Créer le fichier `src/seeds/test-data.seed.ts` :

```typescript
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../user/user.entity';
import { Staff } from '../staff/staff.entity';
import { HashService } from '../security/hash.service';

@Injectable()
export class TestDataSeed {
  constructor(
    @InjectRepository(User)
    private userRepository: Repository<User>,
    @InjectRepository(Staff)
    private staffRepository: Repository<Staff>,
    private hashService: HashService,
  ) {}

  async seed() {
    // 1. Créer une structure (User)
    const user = this.userRepository.create({
      username: 'hopital_central',
      email: 'rufus.mutombo@example.com',
      hashedPassword: await this.hashService.hash('Password123!'),
      country: 'RDC',
      city: 'Kinshasa',
      legalName: 'Hôpital Central de Kinshasa',
      registrationNumber: 'REG-HCK-2024-001',
      structureType: 'HOSPITAL',
      legalForm: 'SARL',
      address: '123 Avenue de la Paix, Commune de Gombe, Kinshasa',
      phone: '+243900000010',
      licenseNumber: 'LIC-HCK-2024-001',
      website: 'https://hopital-central.com',
      capacity: 150,
    });

    const savedUser = await this.userRepository.save(user);

    // 2. Créer un ADMIN_LOCAL
    const adminLocal = this.staffRepository.create({
      nom: 'Admin',
      prenom: 'Local',
      email: 'admin.local@hopital-central.com',
      password: await this.hashService.hash('Admin123!'),
      role: 'ADMIN_LOCAL',
      user: savedUser,
    });

    await this.staffRepository.save(adminLocal);

    // 3. Créer un MEDECIN (pour tester le refus d'accès)
    const medecin = this.staffRepository.create({
      nom: 'Docteur',
      prenom: 'Medecin',
      email: 'dr.medecin@hopital-central.com',
      password: await this.hashService.hash('Medecin123!'),
      role: 'MEDECIN',
      user: savedUser,
    });

    await this.staffRepository.save(medecin);

    console.log('✅ Seed data created successfully!');
  }
}
```

### **Exécuter le Seed**

```bash
npm run seed:test
```

---

## 🧪 **Exécution des Tests**

### **1. Tests Unitaires Backend**

```bash
cd appmed-backend

# Tous les tests
npm test

# Avec coverage
npm run test:cov

# Mode watch
npm run test:watch

# Test spécifique
npm test -- user.service.spec.ts
```

### **2. Tests Unitaires Frontend**

```bash
cd appmed-frontend

# Tous les tests
npm test

# Avec coverage
npm test -- --coverage --watchAll=false

# Test spécifique
npm test -- StructureSettings.test.tsx
```

### **3. Tests E2E (Cypress)**

```bash
cd appmed-frontend

# Mode interactif (ouvre l'UI Cypress)
npm run cy:open

# Mode headless (CI)
npm run cy:run

# Test spécifique
npm run cy:run -- --spec cypress/e2e/structure-settings.cy.ts
```

### **4. Tests E2E avec Backend Lancé**

Terminal 1 - Backend:
```bash
cd appmed-backend
npm run start:dev
```

Terminal 2 - Frontend:
```bash
cd appmed-frontend
npm start
```

Terminal 3 - Cypress:
```bash
cd appmed-frontend
npm run cy:open
```

---

## 🚀 **Démarrage Local**

### **Option 1: Démarrage Manuel**

#### **Terminal 1 - Backend**
```bash
cd appmed-backend
npm run start:dev
```

Backend accessible sur: `http://localhost:3000`
Swagger API: `http://localhost:3000/api/docs`

#### **Terminal 2 - Frontend**
```bash
cd appmed-frontend
npm start
```

Frontend accessible sur: `http://localhost:3001`

### **Option 2: Démarrage avec Docker Compose**

```bash
docker-compose up -d
```

Services démarrés:
- Backend: `http://localhost:3000`
- Frontend: `http://localhost:3001`
- PostgreSQL: `localhost:5432`
- Redis: `localhost:6379`

---

## 📖 **Exemples d'Utilisation**

### **1. Login User et Récupération Structure**

```bash
curl -X POST http://localhost:3000/api/auth/unified-login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "rufus.mutombo@example.com",
    "password": "Password123!"
  }' | jq '.data.user.structure'
```

**Réponse attendue:**
```json
{
  "legalName": "Hôpital Central de Kinshasa",
  "registrationNumber": "REG-HCK-2024-001",
  "structureType": "HOSPITAL",
  "legalForm": "SARL",
  "address": "123 Avenue de la Paix, Kinshasa",
  "phone": "+243900000010",
  "country": "RDC",
  "city": "Kinshasa",
  "website": "https://hopital-central.com",
  "capacity": 150
}
```

### **2. Modification Structure (ADMIN_LOCAL)**

```bash
# 1. Se connecter en tant qu'ADMIN_LOCAL
TOKEN=$(curl -X POST http://localhost:3000/api/auth/unified-login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "admin.local@hopital-central.com",
    "password": "Admin123!"
  }' | jq -r '.data.access_token')

# 2. Modifier la structure
curl -X PATCH http://localhost:3000/api/users/1/structure \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "phone": "+243900000777",
    "capacity": 200,
    "website": "https://nouveau-hopital-central.com"
  }' | jq
```

**Réponse attendue: 200 OK**

### **3. Tentative de Modification par MEDECIN (Refus)**

```bash
# 1. Se connecter en tant que MEDECIN
TOKEN=$(curl -X POST http://localhost:3000/api/auth/unified-login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "dr.medecin@hopital-central.com",
    "password": "Medecin123!"
  }' | jq -r '.data.access_token')

# 2. Tenter de modifier (devrait échouer)
curl -X PATCH http://localhost:3000/api/users/1/structure \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "phone": "+243900000999"
  }'
```

**Réponse attendue: 403 Forbidden**
```json
{
  "statusCode": 403,
  "message": "Seul un administrateur local peut modifier les informations de structure",
  "error": "Forbidden"
}
```

---

## 🐛 **Troubleshooting**

### **Problème 1: Erreur de Connexion Base de Données**

**Symptôme:**
```
Error: connect ECONNREFUSED 127.0.0.1:5432
```

**Solution:**
1. Vérifier que PostgreSQL est démarré:
   ```bash
   sudo systemctl status postgresql
   # ou
   pg_isready
   ```

2. Vérifier les credentials dans `.env`

3. Créer la base si manquante:
   ```bash
   psql -U postgres -c "CREATE DATABASE appmed_dev;"
   ```

### **Problème 2: Erreur 401 lors de l'Appel API**

**Symptôme:**
```
401 Unauthorized
```

**Solution:**
1. Vérifier que le token n'est pas expiré
2. Vérifier les headers `Authorization: Bearer <token>`
3. Se reconnecter si nécessaire

### **Problème 3: Tests E2E Échouent**

**Symptôme:**
```
CypressError: Timed out retrying
```

**Solution:**
1. S'assurer que backend ET frontend sont lancés
2. Vérifier que la base de données de test contient des fixtures
3. Augmenter les timeouts Cypress si serveur lent

### **Problème 4: Module Not Found**

**Symptôme:**
```
Cannot find module '@nestjs/typeorm'
```

**Solution:**
```bash
rm -rf node_modules package-lock.json
npm install
```

### **Problème 5: Port Déjà Utilisé**

**Symptôme:**
```
Error: listen EADDRINUSE: address already in use :::3000
```

**Solution:**
```bash
# Trouver le processus
lsof -i :3000

# Tuer le processus
kill -9 <PID>

# Ou changer le port dans .env
PORT=3001
```

---

## 📊 **Métriques de Qualité**

### **Code Coverage**

- **Backend**: > 85%
- **Frontend**: > 90%

### **Performance**

- **Login API**: < 200ms
- **PATCH Structure**: < 300ms
- **Frontend Load**: < 2s

### **Sécurité**

- Pas de dépendances vulnérables (npm audit)
- Guards appliqués sur endpoints sensibles
- Validation des inputs (DTO + class-validator)

---

## 📚 **Documentation Additionnelle**

- [Architecture Backend](docs/backend-architecture.md)
- [Architecture Frontend](docs/frontend-architecture.md)
- [API Contract](docs/api-contract.md)
- [Guide de Sécurité](docs/security-guide.md)
- [Contribution Guidelines](CONTRIBUTING.md)

---

## 🤝 **Support**

En cas de problème:
1. Consulter ce README
2. Vérifier les logs (`npm run logs`)
3. Ouvrir une issue sur GitHub
4. Contacter l'équipe sur Slack

---

## ✅ **Résumé des Commandes Essentielles**

```bash
# Installation
npm install                     # Backend
cd ../appmed-frontend && npm install  # Frontend

# Base de données
npm run typeorm migration:run   # Migrations
npm run seed:test               # Seed data

# Démarrage
npm run start:dev               # Backend (dev)
npm start                       # Frontend (dev)

# Tests
npm test                        # Tests unitaires
npm run test:cov                # Avec coverage
npm run cy:run                  # Tests E2E

# Linting
npm run lint                    # Vérifier
npm run lint:fix                # Corriger

# Build
npm run build                   # Production build
```

---

**🎉 Vous êtes prêt à démarrer !**

Pour toute question, consultez la documentation ou contactez l'équipe de développement.



