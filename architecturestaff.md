1️⃣ ARCHITECTURE GLOBALE - NOUVEAU SYSTÈME

```
Identity (Personne globale)
    ├── nom, prénom, email, téléphone
    ├── immuable (self-modifiable uniquement)
    └── OneToMany: Memberships

StaffMembership (Appartenance à une structure)
    ├── identityId → Identity
    ├── structureId → Structure
    ├── departmentId → Department
    ├── positionTitle, matricule
    ├── status (ACTIVE, SUSPENDED, PENDING, TERMINATED)
    ├── startDate, endDate
    ├── OneToMany: MembershipRoles
    └── OneToMany: CareTeams

MembershipRole (Rôle + Portée)
    ├── membershipId → StaffMembership
    ├── role (13 rôles hiérarchisés)
    ├── scope (GLOBAL, DEPARTMENT, TEMPORARY, PROJECT)
    ├── validFrom, validTo
    ├── suppression physique lors du remplacement
    └── assignedBy, assignedAt
```