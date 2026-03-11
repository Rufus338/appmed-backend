# SNIPPET D'INTÉGRATION AUDIT

À ajouter dans `src/user/user.service.ts`
Dans la méthode `updateStructureInfo()`

```ts
// 1. Importer le service d'audit dans user.service.ts
import { AuditService } from '../audit/audit.service';

// 2. Injecter dans le constructeur
constructor(
  @InjectRepository(User)
  private readonly userRepo: Repository<User>,
  @InjectRepository(PasswordHistory)
  private readonly historyRepo: Repository<PasswordHistory>,
  private readonly hashService: HashService,
  private readonly logger: Logger,
  private readonly auditService: AuditService, // ← AJOUT
) {}

// 3. Modifier la méthode updateStructureInfo pour enregistrer les changements
async updateStructureInfo(
  userId: number,
  dto: any,
  staffId?: number, // ← AJOUT: ID du staff qui fait la modification
  request?: any, // ← AJOUT: Objet request Express pour IP et User-Agent
): Promise<UserResponseDto> {
  this.logger.log(`Mise à jour des informations de structure pour user ${userId}`);

  // 1. Charger l'utilisateur
  const user = await this.userRepo.findOne({
    where: { id: userId, isActive: true, isDeleted: false },
  });

  if (!user) {
    this.logger.warn(`User ${userId} introuvable pour mise à jour structure`);
    throw new NotFoundException(`Structure avec ID ${userId} introuvable`);
  }

  // 🔍 AUDIT: Sauvegarder l'état AVANT modification
  const oldData: Record<string, any> = {
    legalName: user.legalName,
    phone: user.phone,
    address: user.address,
    capacity: user.capacity,
    website: user.website,
    // ... autres champs importants
  };

  // 2. Appliquer les modifications (seulement les champs fournis)
  Object.assign(user, dto);

  // 3. Sauvegarder
  const updatedUser = await this.userRepo.save(user);

  // 📊 AUDIT: Enregistrer les modifications
  if (staffId) {
    await this.auditService.logStructureUpdate(
      staffId,
      userId,
      oldData,
      dto,
      request?.ip || request?.connection?.remoteAddress,
      request?.get('user-agent'),
    );
  }

  this.logger.log(
    `Informations de structure mises à jour pour user ${userId} (${updatedUser.legalName})`,
  );

  // 4. Retourner la réponse sécurisée (sans champs sensibles)
  return {
    id: updatedUser.id,
    username: updatedUser.username,
    email: updatedUser.email,
    role: updatedUser.role,
    country: updatedUser.country,
    city: updatedUser.city,
    isActive: updatedUser.isActive,
    emailVerified: updatedUser.emailVerified,
    createdAt: updatedUser.createdAt,
    updatedAt: updatedUser.updatedAt,
    // Informations de structure
    structure: {
      legalName: updatedUser.legalName,
      registrationNumber: updatedUser.registrationNumber,
      structureType: updatedUser.structureType,
      legalForm: updatedUser.legalForm,
      address: updatedUser.address,
      phone: updatedUser.phone,
      ...(updatedUser.name && { name: updatedUser.name }),
      ...(updatedUser.licenseNumber && { licenseNumber: updatedUser.licenseNumber }),
      ...(updatedUser.taxId && { taxId: updatedUser.taxId }),
      ...(updatedUser.fax && { fax: updatedUser.fax }),
      ...(updatedUser.website && { website: updatedUser.website }),
      ...(updatedUser.specialties && { specialties: updatedUser.specialties }),
      ...(updatedUser.services && { services: updatedUser.services }),
      ...(updatedUser.capacity && { capacity: updatedUser.capacity }),
      ...(updatedUser.equipment && { equipment: updatedUser.equipment }),
      ...(updatedUser.directorName && { directorName: updatedUser.directorName }),
      ...(updatedUser.directorPhone && { directorPhone: updatedUser.directorPhone }),
      ...(updatedUser.directorEmail && { directorEmail: updatedUser.directorEmail }),
      ...(updatedUser.billingContactName && { billingContactName: updatedUser.billingContactName }),
      ...(updatedUser.billingContactEmail && { billingContactEmail: updatedUser.billingContactEmail }),
      ...(updatedUser.billingContactPhone && { billingContactPhone: updatedUser.billingContactPhone }),
    },
  };
}

// 4. Modifier le UserController pour passer staffId et request
// Dans src/user/user.controller.ts

@Patch(':id/structure')
@UseGuards(StaffGuard, AdminLocalStructureGuard)
@ApiBearerAuth()
async updateStructure(
  @Param('id', ParseIntPipe) id: number,
  @Body() dto: UpdateStructureDto,
  @GetUser() user: any, // ← AJOUT: Décorateur pour récupérer le staff connecté
  @Req() request: Request, // ← AJOUT: Request Express
): Promise<UserResponseDto> {
  return await this.userService.updateStructureInfo(
    id,
    dto,
    user.staffId, // ← Passer l'ID du staff
    request, // ← Passer la request pour IP/User-Agent
  );
}

// 5. S'assurer que AuditService est dans les providers de UserModule
// Dans src/user/user.module.ts

@Module({
  imports: [
    TypeOrmModule.forFeature([User, PasswordHistory, Staff]),
    forwardRef(() => SecurityModule),
    forwardRef(() => StaffModule),
    LoggerModule,
  ],
  controllers: [UserController],
  providers: [
    UserService,
    AdminLocalStructureGuard,
    AuditService, // ← AJOUT
  ],
  exports: [UserService],
})
export class UserModule {}
```

---

Notes:
- This file was converted to Markdown so the snippet remains as documentation and won't be parsed by the TypeScript compiler. To apply the snippet to the real `user.service.ts`, copy the relevant parts into the `UserService` class and adjust imports/DI accordingly.

If you'd like, I can apply the changes directly into `src/user/user.service.ts` (safe, minimal edits) and add a small unit test; tell me to proceed.
