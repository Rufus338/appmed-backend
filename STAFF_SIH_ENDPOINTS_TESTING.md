# 🧪 Testing Staff SIH Refactored Endpoints

## Overview

This document covers testing the newly refactored Staff endpoints that separate Identity (user-modifiable) from Membership (admin-modifiable) operations.

---

## 1️⃣ PATCH /api/staff/me/identity - Update Own Profile (SELF ONLY)

### Purpose
Allows a user to update their own Identity information:
- `fullName` - User's full name
- `phone` - User's phone number
- `photoUrl` - User's profile photo URL
- `profession` - User's profession (e.g., MEDECIN)

### Endpoint Details
- **Method**: `PATCH`
- **URL**: `/api/staff/me/identity`
- **Authentication**: Required (Bearer token)
- **Authorization**: SELF ONLY - users can only modify their own Identity
- **Role Requirement**: None (any authenticated user can update their own Identity)

### Request Body
```json
{
  "fullName": "Dr. Jean Dupont",
  "phone": "+33 6 12 34 56 78",
  "photoUrl": "https://example.com/photos/jean-dupont.jpg",
  "profession": "MEDECIN"
}
```

### Response (200 OK)
```json
{
  "id": "550e8400-e29b-41d4-a716-446655440000",
  "fullName": "Dr. Jean Dupont",
  "email": "jean.dupont@hopital.fr",
  "phone": "+33 6 12 34 56 78",
  "photoUrl": "https://example.com/photos/jean-dupont.jpg",
  "profession": "MEDECIN",
  "specialities": ["Cardiology"],
  "createdAt": "2024-01-01T10:00:00Z",
  "updatedAt": "2024-01-15T14:30:00Z"
}
```

### Curl Example
```bash
curl -X PATCH http://localhost:3000/api/staff/me/identity \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "fullName": "Dr. Jean Dupont",
    "phone": "+33 6 12 34 56 78",
    "photoUrl": "https://example.com/photos/jean-dupont.jpg",
    "profession": "MEDECIN"
  }'
```

### Audit Trail
Each update creates an audit log entry:
```json
{
  "action": "UPDATE",
  "resourceType": "STAFF",
  "resourceId": "550e8400-e29b-41d4-a716-446655440000",
  "identityId": "550e8400-e29b-41d4-a716-446655440000",
  "endpoint": "/api/staff/me/identity",
  "httpMethod": "PATCH",
  "oldValues": {
    "fullName": "Jean Dupont",
    "phone": "+33 6 01 23 45 67",
    "photoUrl": null,
    "profession": null
  },
  "newValues": {
    "fullName": "Dr. Jean Dupont",
    "phone": "+33 6 12 34 56 78",
    "photoUrl": "https://example.com/photos/jean-dupont.jpg",
    "profession": "MEDECIN"
  },
  "timestamp": "2024-01-15T14:30:00Z"
}
```

### Error Responses

**400 Bad Request** - Invalid DTO
```json
{
  "statusCode": 400,
  "message": "Validation failed",
  "error": "Bad Request"
}
```

**404 Not Found** - Identity not found
```json
{
  "statusCode": 404,
  "message": "Identity non trouvée",
  "error": "Not Found"
}
```

**401 Unauthorized** - Missing or invalid token
```json
{
  "statusCode": 401,
  "message": "Unauthorized",
  "error": "Unauthorized"
}
```

---

## 2️⃣ PATCH /api/staff/:membershipId - Update Staff Membership (ADMIN ONLY)

### Purpose
Allows administrators to update a staff member's Membership information:
- `positionTitle` - Job position/title
- `matricule` - Employee ID/number
- `departmentId` - Department assignment (UUID)
- `status` - Employment status (ACTIVE, INACTIVE, SUSPENDED, etc.)
- `startDate` - Employment start date
- `endDate` - Employment end date (optional)

### Endpoint Details
- **Method**: `PATCH`
- **URL**: `/api/staff/:membershipId`
- **Authentication**: Required (Bearer token)
- **Authorization**: ADMIN ONLY
- **Role Requirement**: Must be one of: `ADMIN_HOPITAL`, `MEDECIN_DIRECTEUR`, `ADMIN_SYSTEME`

### URL Parameters
```
:membershipId - UUID of the StaffMembership to update
Example: /api/staff/550e8400-e29b-41d4-a716-446655440000
```

### Request Body
```json
{
  "positionTitle": "Cardiologue Senior",
  "matricule": "CARD-2024-001",
  "departmentId": "660e8400-e29b-41d4-a716-446655440001",
  "status": "ACTIVE",
  "startDate": "2024-01-01T00:00:00Z",
  "endDate": null
}
```

### Response (200 OK)
```json
{
  "id": "550e8400-e29b-41d4-a716-446655440000",
  "identityId": "550e8400-e29b-41d4-a716-446655440000",
  "positionTitle": "Cardiologue Senior",
  "matricule": "CARD-2024-001",
  "departmentId": "660e8400-e29b-41d4-a716-446655440001",
  "status": "ACTIVE",
  "startDate": "2024-01-01T00:00:00Z",
  "endDate": null,
  "structureId": "770e8400-e29b-41d4-a716-446655440002",
  "createdAt": "2024-01-01T10:00:00Z",
  "updatedAt": "2024-01-15T14:30:00Z",
  "identity": {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "fullName": "Dr. Jean Dupont",
    "email": "jean.dupont@hopital.fr",
    "phone": "+33 6 12 34 56 78",
    "profession": "MEDECIN"
  }
}
```

### Curl Example
```bash
curl -X PATCH http://localhost:3000/api/staff/550e8400-e29b-41d4-a716-446655440000 \
  -H "Authorization: Bearer YOUR_ADMIN_JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "positionTitle": "Cardiologue Senior",
    "matricule": "CARD-2024-001",
    "departmentId": "660e8400-e29b-41d4-a716-446655440001",
    "status": "ACTIVE",
    "startDate": "2024-01-01T00:00:00Z",
    "endDate": null
  }'
```

### Audit Trail
Each update creates a comprehensive audit log entry:
```json
{
  "action": "UPDATE",
  "resourceType": "STAFF",
  "resourceId": "550e8400-e29b-41d4-a716-446655440000",
  "membershipId": "550e8400-e29b-41d4-a716-446655440000",
  "identityId": "550e8400-e29b-41d4-a716-446655440000",
  "endpoint": "/api/staff/550e8400-e29b-41d4-a716-446655440000",
  "httpMethod": "PATCH",
  "oldValues": {
    "positionTitle": "Cardiologue",
    "matricule": "CARD-2024-001",
    "departmentId": "660e8400-e29b-41d4-a716-446655440001",
    "status": "PENDING",
    "startDate": "2024-06-01T00:00:00Z",
    "endDate": null
  },
  "newValues": {
    "positionTitle": "Cardiologue Senior",
    "matricule": "CARD-2024-001",
    "departmentId": "660e8400-e29b-41d4-a716-446655440001",
    "status": "ACTIVE",
    "startDate": "2024-01-01T00:00:00Z",
    "endDate": null
  },
  "timestamp": "2024-01-15T14:30:00Z"
}
```

### Error Responses

**400 Bad Request** - Invalid DTO
```json
{
  "statusCode": 400,
  "message": "Validation failed",
  "error": "Bad Request"
}
```

**403 Forbidden** - Insufficient permissions
```json
{
  "statusCode": 403,
  "message": "Vous n'avez pas la permission d'accéder à cette ressource",
  "error": "Forbidden"
}
```

**404 Not Found** - Membership not found
```json
{
  "statusCode": 404,
  "message": "Membership non trouvé",
  "error": "Not Found"
}
```

**401 Unauthorized** - Missing or invalid token
```json
{
  "statusCode": 401,
  "message": "Unauthorized",
  "error": "Unauthorized"
}
```

---

## 3️⃣ GET /api/staff/:membershipId/audit - Retrieve Staff Audit Logs (PLACEHOLDER)

### Purpose
Retrieves the audit trail (CREATE, UPDATE, DELETE operations) for a specific staff member's Membership.

### Endpoint Details
- **Method**: `GET`
- **URL**: `/api/staff/:membershipId/audit`
- **Authentication**: Required (Bearer token)
- **Authorization**: ADMIN or SELF
- **Status**: ⚠️ PLACEHOLDER - To be implemented

### URL Parameters
```
:membershipId - UUID of the StaffMembership
Example: /api/staff/550e8400-e29b-41d4-a716-446655440000/audit
```

### Query Parameters (Optional)
```
?action=UPDATE           - Filter by action (CREATE, UPDATE, DELETE)
?limit=50               - Maximum number of records (default: 50)
?offset=0               - Pagination offset (default: 0)
?startDate=2024-01-01   - Filter from date
?endDate=2024-12-31     - Filter to date
```

### Response (200 OK - Placeholder)
```json
{
  "membershipId": "550e8400-e29b-41d4-a716-446655440000",
  "logs": [
    {
      "id": "audit-001",
      "action": "CREATE",
      "resourceType": "STAFF",
      "timestamp": "2024-01-01T10:00:00Z",
      "modifiedBy": "admin@hopital.com",
      "oldValues": null,
      "newValues": {
        "positionTitle": "Cardiologue",
        "matricule": "CARD-2024-001",
        "status": "PENDING"
      }
    },
    {
      "id": "audit-002",
      "action": "UPDATE",
      "resourceType": "STAFF",
      "timestamp": "2024-01-15T14:30:00Z",
      "modifiedBy": "director@hopital.com",
      "oldValues": {
        "status": "PENDING"
      },
      "newValues": {
        "status": "ACTIVE"
      }
    }
  ]
}
```

### Curl Example
```bash
curl -X GET http://localhost:3000/api/staff/550e8400-e29b-41d4-a716-446655440000/audit \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json"
```

### Filtering Examples
```bash
# Get only UPDATE actions
curl -X GET "http://localhost:3000/api/staff/550e8400-e29b-41d4-a716-446655440000/audit?action=UPDATE" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"

# Get logs from a date range with pagination
curl -X GET "http://localhost:3000/api/staff/550e8400-e29b-41d4-a716-446655440000/audit?startDate=2024-01-01&endDate=2024-01-31&limit=20&offset=0" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"
```

---

## Key Architectural Principles

### ✅ Identity vs Membership Separation
```
IDENTITY (User-Modifiable)
├─ fullName ✏️ User can change their own name
├─ phone ✏️ User can set their phone
├─ photoUrl ✏️ User can upload their photo
└─ profession ✏️ User can set their profession

MEMBERSHIP (Admin-Modifiable)
├─ positionTitle ✏️ Admin assigns position
├─ matricule ✏️ Admin assigns employee ID
├─ departmentId ✏️ Admin assigns department
├─ status ✏️ Admin manages employment status
└─ dates ✏️ Admin sets start/end employment dates
```

### 🔐 Secure Access Control
- **Self updates**: No role check needed (implicit SELF ONLY)
- **Admin updates**: Requires `ADMIN_HOPITAL`, `MEDECIN_DIRECTEUR`, or `ADMIN_SYSTEME`
- **Audit logs**: Recorded for all modifications (who, what, when, old→new values)

### 📊 Audit Integration
Every modification is logged with:
- ✅ Action type (CREATE, UPDATE, DELETE)
- ✅ Old values (before change)
- ✅ New values (after change)
- ✅ Timestamp of change
- ✅ User who made the change
- ✅ HTTP endpoint and method used

---

## Migration Path (Legacy Compatibility)

The old `PATCH /api/staff/:id` endpoint remains for backward compatibility but is deprecated:
- Uses integer ID (legacy StaffId)
- Mixes Identity + Membership updates
- Will be removed in future versions

**New approach (preferred)**:
- `PATCH /api/staff/me/identity` - for Identity updates
- `PATCH /api/staff/:membershipId` - for Membership updates

---

## Testing Checklist

- [ ] Test updating own Identity via `PATCH /api/staff/me/identity`
- [ ] Verify audit log created for Identity update
- [ ] Test updating staff Membership via `PATCH /api/staff/:membershipId` (as admin)
- [ ] Verify audit log created for Membership update
- [ ] Test non-admin user cannot update others' Membership (403 Forbidden)
- [ ] Test user can only update their own Identity (self-only enforcement)
- [ ] Verify both endpoints return full staff object with proper relations
- [ ] Check old/new values captured correctly in audit logs

---

## Next Steps

1. **Frontend endpoints** - Add RTK Query mutations for both endpoints
2. **Frontend forms** - Split EditStaffForm into:
   - EditIdentityForm (user modifying themselves)
   - EditMembershipForm (admin modifying staff)
3. **Audit UI** - Add audit log viewer for staff history
4. **Tests** - Add integration tests for both endpoints
