# 🔄 API Migration Guide: Old → New Staff Endpoints

## Overview

This guide maps the old (legacy) endpoints to the new (SIH-refactored) endpoints and shows how to migrate frontend code.

---

## Method 1: Maintaining Both (Recommended - Backward Compatibility)

Keep both old and new endpoints working during migration period:

```typescript
// ❌ OLD ENDPOINT (deprecated, but still works)
PATCH /api/staff/:id (integer ID)
├─ Updates: fullName, nom, prenom, phone, position, etc. (mixed)
├─ Returns: Staff object (legacy format)
└─ Issue: Mixes Identity + Membership data

// ✅ NEW ENDPOINTS (preferred)
PATCH /api/staff/me/identity (UUID)
├─ Updates: fullName, phone, photoUrl, profession (Identity only)
├─ Access: SELF ONLY
├─ Returns: Identity object (user's data)
└─ Audit: Automatic logging

PATCH /api/staff/:membershipId (UUID)
├─ Updates: positionTitle, matricule, departmentId, status, dates (Membership only)
├─ Access: ADMIN ONLY
├─ Returns: Membership + Identity join (admin's view)
└─ Audit: Automatic logging
```

---

## Frontend Migration Path

### Phase 1: Add RTK Query mutations (Without removing old)

**File**: `src/services/api/staffApi.ts` or `src/api/staffApi.ts`

```typescript
// ✅ ADD NEW ENDPOINTS
export const staffApi = createApi({
  reducerPath: 'staffApi',
  baseQuery: fetchBaseQuery({
    baseUrl: getApiUrl('/api'),
    // ... credentials, headers, etc
  }),
  endpoints: (builder) => ({
    // ... existing endpoints ...

    // NEW ENDPOINTS - SIH REFACTORING
    updateMyIdentity: builder.mutation({
      query: (dto: UpdateIdentityDto) => ({
        url: '/staff/me/identity',
        method: 'PATCH',
        body: dto,
      }),
      invalidatesTags: ['Staff', 'Identity'],
    }),

    updateStaffMembership: builder.mutation({
      query: ({ membershipId, dto }: { membershipId: string; dto: UpdateMembershipDto }) => ({
        url: `/staff/${membershipId}`,
        method: 'PATCH',
        body: dto,
      }),
      invalidatesTags: ['Staff', 'Membership'],
    }),

    getStaffAudit: builder.query({
      query: (membershipId: string) => ({
        url: `/staff/${membershipId}/audit`,
        method: 'GET',
      }),
      tags: ['Audit'],
    }),

    // KEEP OLD ENDPOINTS for backward compatibility
    update: builder.mutation({
      query: ({ id, ...dto }: UpdateStaffDto & { id: number }) => ({
        url: `/staff/${id}`,
        method: 'PATCH',
        body: dto,
      }),
      invalidatesTags: ['Staff'],
    }),
  }),
});
```

---

### Phase 2: Update Component Usage

#### Before (OLD Form - Mixed)
```typescript
// EditStaffForm.tsx - OLD APPROACH (MIXES Identity + Membership)
const [updateStaff] = useUpdateStaffMutation();

const handleSubmit = async (values: EditStaffFormValues) => {
  try {
    // ❌ OLD: Sends both Identity and Membership data in one request
    await updateStaff({
      id: staffId,
      fullName: values.fullName,        // Identity field
      phone: values.phone,              // Identity field
      positionTitle: values.position,   // Membership field
      matricule: values.matricule,      // Membership field
      departmentId: values.departmentId, // Membership field
    }).unwrap();
    
    showSuccess('Staff mis à jour');
  } catch (error) {
    showError('Erreur lors de la mise à jour');
  }
};
```

#### After (NEW Forms - Separated)

**EditIdentityForm.tsx** - User Updates Own Profile
```typescript
import { useUpdateMyIdentityMutation } from '../api/staffApi';
import { UpdateIdentityDto } from '../types';

export const EditIdentityForm: React.FC<{ identityId: string }> = ({ identityId }) => {
  const [updateMyIdentity] = useUpdateMyIdentityMutation();

  const handleSubmit = async (values: UpdateIdentityDto) => {
    try {
      // ✅ NEW: User updates own identity
      await updateMyIdentity({
        fullName: values.fullName,      // User's name
        phone: values.phone,            // User's phone
        photoUrl: values.photoUrl,      // User's photo
        profession: values.profession,  // User's profession
      }).unwrap();

      showSuccess('Profil mis à jour avec succès');
      // Optionally refresh user data
    } catch (error) {
      showError('Erreur lors de la mise à jour du profil');
    }
  };

  return (
    <form onSubmit={handleSubmit}>
      <TextField label="Nom complet" name="fullName" required />
      <TextField label="Téléphone" name="phone" />
      <TextField label="Profession" name="profession" />
      {/* No photo upload here - separate endpoint */}
      <button type="submit">Mettre à jour mon profil</button>
    </form>
  );
};
```

**EditMembershipForm.tsx** - Admin Updates Staff
```typescript
import { useUpdateStaffMembershipMutation } from '../api/staffApi';
import { UpdateMembershipDto } from '../types';

export const EditMembershipForm: React.FC<{ membershipId: string }> = ({ membershipId }) => {
  const [updateMembership] = useUpdateStaffMembershipMutation();

  const handleSubmit = async (values: UpdateMembershipDto) => {
    try {
      // ✅ NEW: Admin updates staff membership
      await updateMembership({
        membershipId,
        dto: {
          positionTitle: values.positionTitle,      // Position
          matricule: values.matricule,              // Employee ID
          departmentId: values.departmentId,        // Department
          status: values.status,                    // Employment status
          startDate: values.startDate,              // Start date
          endDate: values.endDate,                  // End date
        },
      }).unwrap();

      showSuccess('Affectation mise à jour avec succès');
      // Refresh staff list
    } catch (error) {
      showError('Erreur lors de la mise à jour de l\'affectation');
    }
  };

  return (
    <form onSubmit={handleSubmit}>
      <TextField label="Titre du poste" name="positionTitle" required />
      <TextField label="Matricule" name="matricule" required />
      <Select label="Département" name="departmentId" required />
      <Select label="Statut" name="status" required />
      <DatePicker label="Date de début" name="startDate" required />
      <DatePicker label="Date de fin" name="endDate" />
      <button type="submit">Mettre à jour l'affectation</button>
    </form>
  );
};
```

**StaffTable.tsx** - Context-Aware Form Selection
```typescript
// Simplified example
const StaffTable: React.FC = () => {
  const [selectedStaff, setSelectedStaff] = useState<StaffMembership | null>(null);
  const [editMode, setEditMode] = useState<'identity' | 'membership' | null>(null);
  const { user } = useAuth(); // Get current user

  const handleEditClick = (staff: StaffMembership) => {
    // Check user permissions
    if (staff.identityId === user?.identityId) {
      // ✅ User can edit own Identity
      setEditMode('identity');
      setSelectedStaff(staff);
    } else if (user?.roles.some(r => ADMIN_ROLES.includes(r))) {
      // ✅ Admin can edit Membership
      setEditMode('membership');
      setSelectedStaff(staff);
    } else {
      showError('Vous n\'avez pas la permission de modifier ce staff');
    }
  };

  return (
    <>
      <table>
        {/* ... staff table rows ... */}
        {staff.map(s => (
          <tr key={s.id}>
            {/* ... columns ... */}
            <td>
              <Button onClick={() => handleEditClick(s)}>Modifier</Button>
            </td>
          </tr>
        ))}
      </table>

      {selectedStaff && editMode === 'identity' && (
        <Dialog open={true} onClose={() => setEditMode(null)}>
          <EditIdentityForm identityId={selectedStaff.identityId} />
        </Dialog>
      )}

      {selectedStaff && editMode === 'membership' && (
        <Dialog open={true} onClose={() => setEditMode(null)}>
          <EditMembershipForm membershipId={selectedStaff.id} />
        </Dialog>
      )}
    </>
  );
};
```

---

## Side-by-Side Comparison

### Updating User's Own Profile

**OLD WAY** (One mixed form)
```
User fills form with:
- Name, Phone, Photo (Identity)
- Position, Department (Membership)
↓
Single PATCH /api/staff/:id call
↓
Backend mixes updates, admin can modify user's name
↓
Hard to track what changed
```

**NEW WAY** (Separated forms)
```
User can only see:
- Name, Phone, Photo (EditIdentityForm)
↓
PATCH /api/staff/me/identity
↓
Backend updates only Identity
↓
Audit log: "User updated fullName, phone"
```

### Admin Managing Staff

**OLD WAY** (One mixed form)
```
Admin fills form with:
- Name, Phone, Photo (should not!)
- Position, Department, Status (correct)
↓
Single PATCH /api/staff/:id call
↓
Backend allows admin to modify user's name
↓
Hard to track what changed
```

**NEW WAY** (Separated forms)
```
Admin can only see:
- Position, Department, Status, Dates (EditMembershipForm)
↓
PATCH /api/staff/:membershipId
↓
Backend updates only Membership
↓
Audit log: "Admin updated positionTitle, status"
```

---

## Type Changes

### UpdateStaffDto (OLD - DEPRECATED)
```typescript
interface UpdateStaffDto {
  // Identity fields (legacy)
  fullName?: string;
  phone?: string;
  photoUrl?: string;
  profession?: string;

  // Membership fields (legacy)
  positionTitle?: string;
  matricule?: string;
  departmentId?: string;
  // ... mixed fields
}
```

### UpdateIdentityDto (NEW)
```typescript
interface UpdateIdentityDto {
  fullName?: string;
  phone?: string;
  photoUrl?: string;
  profession?: string;
}
```

### UpdateMembershipDto (NEW)
```typescript
interface UpdateMembershipDto {
  positionTitle?: string;
  matricule?: string;
  departmentId?: string;
  status?: string;
  startDate?: string;
  endDate?: string;
}
```

---

## Migration Timeline

### Week 1: Backend Ready ✅
- ✅ New service methods implemented
- ✅ New controller endpoints added
- ✅ Audit logging integrated
- ✅ Documentation prepared

### Week 2: Frontend Phase 1 (NEXT)
- Add RTK Query mutations
- Create EditIdentityForm
- Create EditMembershipForm
- Update StaffTable with conditional rendering

### Week 3: Testing & Refinement
- Manual testing of both forms
- Integration testing
- Performance testing
- User acceptance testing

### Week 4: Deprecation
- Mark old endpoints as deprecated in documentation
- Plan removal timeline (future major version)
- Monitor for old endpoint usage

---

## Benefits of New Approach

✅ **Clear Separation of Concerns**
- Users manage Identity (name, contact)
- Admins manage Membership (position, employment)

✅ **Security**
- Prevents admins from changing user information
- Explicit permission boundaries
- Audit trail for compliance

✅ **Maintainability**
- Code is easier to understand
- Form logic is isolated
- Reusable components

✅ **User Experience**
- Users see only their profile fields
- Admins see only staff management fields
- No confusion about what can/cannot be changed

---

## Rollback Plan

If issues occur, both old and new endpoints will coexist:
1. Frontend can easily switch back to old mutations
2. Old service methods remain untouched
3. New code can be disabled/hidden
4. Database changes are additive (no data loss)

---

## Testing Checklist

- [ ] User can update own Identity via new endpoint
- [ ] Admin can update staff Membership via new endpoint
- [ ] User cannot modify other users' Identity
- [ ] Non-admin cannot modify staff Membership
- [ ] Audit logs created for all updates
- [ ] Old endpoints still work (backward compatibility)
- [ ] New forms display correct fields based on permissions
- [ ] Error messages are clear and helpful
- [ ] Form validation matches backend validation
- [ ] Performance acceptable (no slowdown)

---

## Questions?

Refer to:
- [STAFF_SIH_ENDPOINTS_TESTING.md](./STAFF_SIH_ENDPOINTS_TESTING.md) - Detailed endpoint documentation
- [PHASE_1_COMPLETION_SUMMARY.md](./PHASE_1_COMPLETION_SUMMARY.md) - Overview of changes
- [STAFF_REFACTORING_PLAN.md](./STAFF_REFACTORING_PLAN.md) - Original architecture document
