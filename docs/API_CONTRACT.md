# 📡 API Contract - Enrichissement Login + Gestion Structure

Documentation complète des endpoints avec exemples JSON pour success et error cases.

---

## 1️⃣ **POST /api/auth/unified-login** - Connexion Unifiée

### **Description**
Authentifie un utilisateur (user ou staff) et retourne un JWT avec toutes les informations de structure.

### **Endpoint**
```
POST http://localhost:3000/api/auth/unified-login
```

### **Request Body**
```json
{
  "email": "admin.local@hopital-central.com",
  "password": "Admin123!"
}
```

---

### **✅ SUCCESS - Login USER (200 OK)**

```json
{
  "status": 200,
  "data": {
    "access_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOjIsImVtYWlsIjoicnVmdXMubXV0b21ib0BleGFtcGxlLmNvbSIsInJvbGUiOiJ1c2VyIiwidHlwZSI6InVzZXIiLCJpYXQiOjE2OTkwMDAwMDAsImV4cCI6MTY5OTAzNjAwMH0.abc123",
    "refresh_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOjIsImVtYWlsIjoicnVmdXMubXV0b21ib0BleGFtcGxlLmNvbSIsInJvbGUiOiJ1c2VyIiwidHlwZSI6InVzZXIiLCJpYXQiOjE2OTkwMDAwMDAsImV4cCI6MTY5OTYwNDgwMH0.xyz789",
    "token_type": "Bearer",
    "expires_in": 3600,
    "user_type": "user",
    "user": {
      "id": 2,
      "email": "rufus.mutombo@example.com",
      "role": "user",
      "structure": {
        "legalName": "Hôpital Central de Kinshasa",
        "registrationNumber": "REG-HCK-2024-001",
        "structureType": "HOSPITAL",
        "legalForm": "SARL",
        "address": "123 Avenue de la Paix, Commune de Gombe, Kinshasa",
        "phone": "+243900000010",
        "country": "RDC",
        "city": "Kinshasa",
        "name": "Hôpital Central",
        "fax": "+243900000011",
        "website": "https://www.hopital-central-kinshasa.com",
        "licenseNumber": "LIC-HCK-2024-001",
        "taxId": "TAX-HCK-123456789",
        "specialties": "Cardiologie, Neurologie, Chirurgie générale",
        "services": "Consultations, Hospitalisation, Urgences 24h/24",
        "capacity": 150,
        "equipment": "Scanner, IRM, Échographe, Laboratoire complet",
        "directorName": "Dr. Rufus Mutombo",
        "directorPhone": "+243900000011",
        "directorEmail": "rufus.mutombo@hopital-central.com",
        "billingContactName": "Jean Kalala",
        "billingContactEmail": "facturation@hopital-central.com",
        "billingContactPhone": "+243900000012"
      }
    }
  },
  "timestamp": "2025-11-05T10:28:39.465Z"
}
```

---

### **✅ SUCCESS - Login STAFF (200 OK)**

```json
{
  "status": 200,
  "data": {
    "access_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOjQsInVzZXJJZCI6MSwicm9sZSI6IkFETUlOX0xPQ0FMIiwidHlwZSI6InN0YWZmIiwiZW1haWwiOiJhZG1pbi5sb2NhbEBob3BpdGFsLWNlbnRyYWwuY29tIiwiaWF0IjoxNjk5MDAwMDAwLCJleHAiOjE2OTkwMzYwMDB9.def456",
    "refresh_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOjQsInVzZXJJZCI6MSwicm9sZSI6IkFETUlOX0xPQ0FMIiwidHlwZSI6InN0YWZmIiwiZW1haWwiOiJhZG1pbi5sb2NhbEBob3BpdGFsLWNlbnRyYWwuY29tIiwiaWF0IjoxNjk5MDAwMDAwLCJleHAiOjE2OTk2MDQ4MDB9.uvw012",
    "token_type": "Bearer",
    "expires_in": 3600,
    "user_type": "staff",
    "staff": {
      "id": 4,
      "nom": "Admin",
      "prenom": "Local",
      "firstName": null,
      "lastName": null,
      "email": "admin.local@hopital-central.com",
      "role": "ADMIN_LOCAL",
      "structure": {
        "id": 1,
        "email": "rufus.mutombo@example.com",
        "legalName": "Hôpital Central de Kinshasa",
        "registrationNumber": "REG-HCK-2024-001",
        "structureType": "HOSPITAL",
        "legalForm": "SARL",
        "address": "123 Avenue de la Paix, Commune de Gombe, Kinshasa",
        "phone": "+243900000010",
        "country": "RDC",
        "city": "Kinshasa",
        "name": "Hôpital Central",
        "fax": "+243900000011",
        "website": "https://www.hopital-central-kinshasa.com",
        "licenseNumber": "LIC-HCK-2024-001",
        "taxId": "TAX-HCK-123456789",
        "specialties": "Cardiologie, Neurologie, Chirurgie générale",
        "services": "Consultations, Hospitalisation, Urgences 24h/24",
        "capacity": 150,
        "equipment": "Scanner, IRM, Échographe, Laboratoire complet",
        "directorName": "Dr. Rufus Mutombo",
        "directorPhone": "+243900000011",
        "directorEmail": "rufus.mutombo@hopital-central.com",
        "billingContactName": "Jean Kalala",
        "billingContactEmail": "facturation@hopital-central.com",
        "billingContactPhone": "+243900000012"
      }
    }
  },
  "timestamp": "2025-11-05T10:28:39.465Z"
}
```

---

### **❌ ERROR - Identifiants Invalides (401 Unauthorized)**

```json
{
  "statusCode": 401,
  "message": "Identifiants invalides",
  "error": "Unauthorized",
  "timestamp": "2025-11-05T10:30:00.000Z"
}
```

---

### **❌ ERROR - Compte Inactif (401 Unauthorized)**

```json
{
  "statusCode": 401,
  "message": "Compte utilisateur inactif ou supprimé",
  "error": "Unauthorized",
  "timestamp": "2025-11-05T10:30:00.000Z"
}
```

---

## 2️⃣ **PATCH /api/users/:id/structure** - Mise à Jour Structure

### **Description**
Permet à un ADMIN_LOCAL de mettre à jour les informations de sa structure hospitalière.

### **Endpoint**
```
PATCH http://localhost:3000/api/users/1/structure
```

### **Headers**
```
Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
Content-Type: application/json
```

### **Request Body**
```json
{
  "phone": "+243900000777",
  "fax": "+243900000778",
  "website": "https://nouveau-hopital-central.com",
  "capacity": 200,
  "services": "Consultations, Hospitalisation, Urgences 24h/24, Pédiatrie, Maternité",
  "directorPhone": "+243900000022"
}
```

---

### **✅ SUCCESS (200 OK)**

```json
{
  "id": 1,
  "username": "hopital_central",
  "email": "rufus.mutombo@example.com",
  "role": "user",
  "country": "RDC",
  "city": "Kinshasa",
  "isActive": true,
  "emailVerified": true,
  "createdAt": "2024-01-15T10:00:00.000Z",
  "updatedAt": "2025-11-05T10:35:00.000Z",
  "structure": {
    "legalName": "Hôpital Central de Kinshasa",
    "registrationNumber": "REG-HCK-2024-001",
    "structureType": "HOSPITAL",
    "legalForm": "SARL",
    "address": "123 Avenue de la Paix, Commune de Gombe, Kinshasa",
    "phone": "+243900000777",
    "fax": "+243900000778",
    "website": "https://nouveau-hopital-central.com",
    "capacity": 200,
    "services": "Consultations, Hospitalisation, Urgences 24h/24, Pédiatrie, Maternité",
    "directorPhone": "+243900000022",
    "licenseNumber": "LIC-HCK-2024-001",
    "taxId": "TAX-HCK-123456789",
    "specialties": "Cardiologie, Neurologie, Chirurgie générale",
    "equipment": "Scanner, IRM, Échographe, Laboratoire complet",
    "directorName": "Dr. Rufus Mutombo",
    "directorEmail": "rufus.mutombo@hopital-central.com",
    "billingContactName": "Jean Kalala",
    "billingContactEmail": "facturation@hopital-central.com",
    "billingContactPhone": "+243900000012"
  }
}
```

---

### **❌ ERROR - Non Authentifié (401 Unauthorized)**

```json
{
  "statusCode": 401,
  "message": "Vous devez être connecté",
  "error": "Unauthorized",
  "timestamp": "2025-11-05T10:35:00.000Z"
}
```

---

### **❌ ERROR - Accès Refusé - Non ADMIN_LOCAL (403 Forbidden)**

```json
{
  "statusCode": 403,
  "message": "Seul un administrateur local peut modifier les informations de structure",
  "error": "Forbidden",
  "timestamp": "2025-11-05T10:35:00.000Z"
}
```

---

### **❌ ERROR - Modification Autre Structure (403 Forbidden)**

```json
{
  "statusCode": 403,
  "message": "Vous ne pouvez modifier que les informations de votre propre structure",
  "error": "Forbidden",
  "timestamp": "2025-11-05T10:35:00.000Z"
}
```

---

### **❌ ERROR - Structure Introuvable (404 Not Found)**

```json
{
  "statusCode": 404,
  "message": "Structure avec ID 999 introuvable",
  "error": "Not Found",
  "timestamp": "2025-11-05T10:35:00.000Z"
}
```

---

### **❌ ERROR - Validation Échouée (422 Unprocessable Entity)**

```json
{
  "statusCode": 422,
  "message": "Validation échouée",
  "error": "Unprocessable Entity",
  "errors": {
    "phone": [
      "Le numéro de téléphone est invalide"
    ],
    "capacity": [
      "La capacité doit être un nombre positif"
    ],
    "website": [
      "L'URL du site web est invalide"
    ]
  },
  "timestamp": "2025-11-05T10:35:00.000Z"
}
```

---

### **❌ ERROR - Erreur Serveur (500 Internal Server Error)**

```json
{
  "statusCode": 500,
  "message": "Erreur interne du serveur",
  "error": "Internal Server Error",
  "timestamp": "2025-11-05T10:35:00.000Z"
}
```

---

## 📊 **Codes de Statut HTTP**

| Code | Signification | Description |
|------|---------------|-------------|
| **200** | OK | Requête réussie |
| **201** | Created | Ressource créée avec succès |
| **400** | Bad Request | Paramètres de requête invalides |
| **401** | Unauthorized | Non authentifié ou token invalide |
| **403** | Forbidden | Authentifié mais sans permission |
| **404** | Not Found | Ressource introuvable |
| **422** | Unprocessable Entity | Validation échouée |
| **429** | Too Many Requests | Trop de requêtes (rate limit) |
| **500** | Internal Server Error | Erreur serveur |

---

## 🔐 **Authentification**

### **Bearer Token**

Toutes les requêtes protégées nécessitent un header `Authorization`:

```
Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
```

### **Token JWT Payload**

```json
{
  "sub": 4,
  "userId": 1,
  "role": "ADMIN_LOCAL",
  "type": "staff",
  "email": "admin.local@hopital-central.com",
  "iat": 1699000000,
  "exp": 1699036000,
  "jti": "29f84e66-8388-4cdc-8ebf-c6d6d33d1265"
}
```

---

## 📝 **Notes Importantes**

1. **Pas de Champs Sensibles** : Les passwords, tokens et secrets ne sont jamais retournés
2. **Multi-Tenant Strict** : Un staff ne peut agir que sur sa propre structure
3. **Validation Côté Serveur** : Tous les inputs sont validés avec class-validator
4. **Rate Limiting** : 5 tentatives de login par minute maximum
5. **Token Expiration** : Access token expire après 1h, refresh token après 7j

---

## 🧪 **Exemples cURL**

### **Login User**
```bash
curl -X POST http://localhost:3000/api/auth/unified-login \
  -H "Content-Type: application/json" \
  -d '{"email":"rufus.mutombo@example.com","password":"Password123!"}' \
  | jq
```

### **Login Staff (ADMIN_LOCAL)**
```bash
curl -X POST http://localhost:3000/api/auth/unified-login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin.local@hopital-central.com","password":"Admin123!"}' \
  | jq
```

### **Mise à Jour Structure**
```bash
TOKEN="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."

curl -X PATCH http://localhost:3000/api/users/1/structure \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"phone":"+243900000999","capacity":250}' \
  | jq
```

---

**Documentation générée le : 5 novembre 2025**  
**Version API : 2.0**



