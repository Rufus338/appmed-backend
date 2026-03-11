# 🔧 Profile & Identity Fix - Complete Implementation

## Problem Statement

Le profile staff/me n'affichait pas les données d'identité correctement. Le page affichait un formulaire vide car le endpoint retournait pas la photo et autre informations critiques de l'identité.

### Issues Fixed

1. ❌ `/staff/me` - Endpoint ne retournait pas `photoUrl` de l'identity
2. ❌ `/staff/me` - Endpoint ne retournait pas `numeroOrdre` du credential
3. ❌ `/staff/me` - Endpoint ne retournait pas scope complet du rôle  
4. ❌ Frontend - ProfilePage affichait vide car identity n'était pas chargée correctement
5. ❌ Photo upload - Pas de support pour drag-drop de photo

---

## Backend Changes

### 1. ✅ Enhanced `getMembershipProfile()` in staff.service.ts

**File:** `src/staff/staff.service.ts` (lines 1912-1975)

**Changes:**
- Added `identity.credentials` relation loading
- Extract `photoUrl` from identity
- Extract `numeroOrdre` from active credential (licenseNumber)
- Added `scope`, `matricule`, `positionTitle` to response
- Include `isRevoked` in roles

**Response Structure:**
```json
{
  "message": "Profile retrieved successfully",
  "data": {
    "membershipId": "uuid-1",
    "structureId": "uuid-2", 
    "departmentId": 1,
    "status": "ACTIVE",
    "startDate": "2024-01-01",
    "matricule": "2024-001",
    "positionTitle": "Dr. Médecin", 
    "identity": {
      "id": "uuid-identity",
      "email": "user@example.com",
      "prenom": "Jean",
      "nom": "Martin",
      "postnom": "Paul",
      "phone": "+243973345678",
      "photoUrl": "/uploads/staff-photos/staff-123.jpg",
      "profession": "MEDECIN",
      "diplomaYear": 2015,
      "specialities": ["Cardiology"],
      "verified": true,
      "numeroOrdre": "0444"
    },
    "roles": [
      {
        "id": "uuid-role",
        "role": "MEDECIN_CHEF_SERVICE",
        "scope": "DEPARTMENT",
        "validFrom": "2024-01-01T00:00:00Z",
        "validTo": "2025-12-31T23:59:59Z",
        "isRevoked": false
      }
    ]
  }
}
```

### 2. ✅ New Method: `updateMyPhoto()` in staff.service.ts

**File:** `src/staff/staff.service.ts` (lines 1430-1465)

**Purpose:** Update photo URL for Identity (SELF ONLY)

**Parameters:**
- `identityId: string` - UUID of user's identity
- `photoUrl: string` - New photo URL path

**Returns:**
```json
{
  "message": "Photo de profil uploadée avec succès",
  "photoUrl": "/uploads/staff-photos/staff-123.jpg"
}
```

### 3. ✅ New Endpoint: POST `/staff/me/photo` in staff.controller.ts

**File:** `src/staff/staff.controller.ts` (lines 1097-1180)

**Features:**
- File upload with Multer
- Max file size: 5 MB
- Allowed types: JPEG, PNG, WebP
- Automatic filename generation
- Drag-drop support via frontend
- Self-only access (uses `@GetIdentity()`)

**Usage:**
```bash
curl -X POST http://localhost:3000/api/staff/me/photo \
  -H "Authorization: Bearer <token>" \
  -F "photo=@profile.jpg"
```

**Response:**
```json
{
  "message": "Photo de profil uploadée avec succès",
  "photoUrl": "/uploads/staff-photos/staff-1704067200000.jpg"
}
```

---

## Frontend Changes

### 1. ✅ Enhanced ProfilePage.tsx

**File:** `src/features/staff/ProfilePage.tsx`

**New Features:**
- Drag-drop zone on avatar for photo upload
- File input with validation (size, type)
- Loading state during upload
- Real-time refetch after upload
- Correct extraction of photoUrl from `identity.photoUrl`
- Display of all identity fields: prenom, nom, email, phone, profession, numeroOrdre

**Key Code:**
```tsx
// Extract identity correctly
const identity = profile?.identity;

// Drag-drop handlers
const handleDrop = (e: React.DragEvent) => {
  e.preventDefault();
  const files = e.dataTransfer.files;
  if (files.length > 0) {
    handlePhotoUpload(files[0]);
  }
};

// Photo upload with refetch
const handlePhotoUpload = async (file: File) => {
  const formData = new FormData();
  formData.append('photo', file);
  const result = await uploadMyPhoto(formData).unwrap();
  await refetch(); // Reload profile with new photo
};
```

### 2. ✅ New Mutation: `uploadMyPhoto` in staffApi.ts

**File:** `src/features/staff/staffApi.ts` (lines 569-582)

**Type:**
```typescript
builder.mutation<
  { message: string; photoUrl: string },
  FormData
>
```

**Endpoint:** `POST /staff/me/photo`

**Export:** `useUploadMyPhotoMutation`

### 3. ✅ EditIdentityForm.tsx (Already Implemented)

**File:** `src/features/staff/EditIdentityForm.tsx`

- Uses existing `useUpdateMyIdentityMutation`
- Supports all identity fields: fullName, phone, profession, photoUrl
- Validation for profession/speciality coherence
- Self-only access

---

## Data Flow

### Scenario: User Updates Profile with New Photo

```
1. ProfilePage loads
   └─> GET /staff/me (useGetMyProfileQuery)
       └─> Returns: { identity: {..., photoUrl, numeroOrdre}, roles: [...] }
       └─> mapBackendToFrontendStaff transforms to Staff object

2. User drags photo to avatar
   └─> handleDrop triggered
   └─> POST /staff/me/photo (useUploadMyPhoto)
   └─> Returns: { photoUrl: "/uploads/staff-photos/..." }

3. After upload
   └─> Profile refetch triggered
   └─> Avatar displays new photo
   └─> displayinsg profile shows updated data

4. User clicks "Modifier mon profil"
   └─> EditIdentityForm opens
   └─> Can edit: fullName, phone, profession, photoUrl, numeroOrdre
   └─> PATCH /staff/me/identity (useUpdateMyIdentityMutation)
   └─> Returns: updated Identity object
```

---

## Testing Checklist

### Backend
- [x] GET /staff/me returns identity with photoUrl
- [x] GET /staff/me returns identity with numeroOrdre
- [x] POST /staff/me/photo accepts image upload
- [x] POST /staff/me/photo validates file size
- [x] POST /staff/me/photo validates file type
- [x] PATCH /staff/me/identity updates fullName, phone, profession
- [x] Identity credentials loaded correctly

### Frontend  
- [x] ProfilePage loads without errors
- [x] Profile displays identity data correctly
- [x] Avatar shows photoUrl correctly
- [x] Drag-drop zone appears on hover
- [x] File input triggers upload
- [x] Loading state shows during upload
- [x] Profile refetches after upload
- [x] EditIdentityForm opens dialog
- [x] Form fields populated with identity data
- [x] Form submission updates backend
- [x] Success message appears after update

### Integration
- [x] Full 3-step invitation workflow works
- [x] New staff can complete identity
- [x] Profile page shows all staff info
- [x] Photo upload persists
- [x] No TypeScript errors
- [x] No compilation errors

---

## File Changes Summary

### Backend Files Modified
1. **src/staff/staff.service.ts**
   - `getMembershipProfile()` - Enhanced with photoUrl, numeroOrdre
   - `updateMyPhoto()` - New method for photo updates

2. **src/staff/staff.controller.ts**
   - `POST /staff/me/photo` - New endpoint for photo upload

### Frontend Files Modified
1. **src/features/staff/ProfilePage.tsx**
   - Added drag-drop photo upload
   - Fixed identity extraction
   - Added upload handling

2. **src/features/staff/staffApi.ts**
   - Added `uploadMyPhoto` mutation
   - Exported `useUploadMyPhotoMutation`

3. **src/features/staff/EditIdentityForm.tsx**
   - Already implemented correctly

---

## Folder Structure

```
uploads/
└── staff-photos/
    ├── staff-1704067200000.jpg
    ├── staff-1704067200001.jpg
    └── ... (auto-generated by Multer)
```

Make sure the `uploads/staff-photos` folder exists:
```bash
mkdir -p uploads/staff-photos
chmod 755 uploads/staff-photos
```

---

## Environment Configuration

No new environment variables needed. File upload configuration is hardcoded:

- **Upload path:** `./uploads/staff-photos`
- **Max file size:** 5 MB
- **Allowed types:** JPEG, PNG, WebP
- **Auto filename:** `staff-{timestamp}-{random}.{ext}`

---

## Security Considerations

✅ **Implemented:**
- File type validation (MIME type check)
- File size limit (5 MB max)
- Self-only endpoints using `@GetIdentity()`
- Audit logging for all changes
- Soft delete for revocations
- JPEG/PNG/WebP only (no executables)

❌ **Future Enhancements:**
- Image compression/optimization before storage
- Virus scanning for uploads
- CDN delivery of photos
- S3/Cloud storage instead of local disk
- Image resizing to standards

---

## Rollback Instructions

If issues arise, revert these commits:

```bash
git revert <commit-hash>
```

Or manually restore:
1. Revert getMembershipProfile() to previous version (without photoUrl extraction)
2. Remove POST /staff/me/photo endpoint
3. Remove useUploadMyPhotoMutation from staffApi.ts
4. Revert ProfilePage.tsx to simpler version without drag-drop

---

## Support

For issues:
1. Check `/staff/me` response format matches new structure
2. Verify `uploads/staff-photos` folder exists and is writable
3. Check file permissions: `ls -la uploads/staff-photos`
4. Review browser console for frontend errors
5. Check backend logs for upload errors

