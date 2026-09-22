import { Injectable, NotFoundException, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { PackageMedical, PackageMedicalLigne } from './package-medical.entity';
import { Facture, StatutFacture } from './facture.entity';
import { LigneFacture, TypeLigneFacture } from './ligne-facture.entity';
import { Tarif } from './tarif.entity';

@Injectable()
export class PackageMedicalService {
  private readonly logger = new Logger(PackageMedicalService.name);

  constructor(
    @InjectRepository(PackageMedical) private pkgRepo: Repository<PackageMedical>,
    @InjectRepository(PackageMedicalLigne) private ligneRepo: Repository<PackageMedicalLigne>,
    @InjectRepository(Facture) private factureRepo: Repository<Facture>,
    @InjectRepository(LigneFacture) private ligneFactureRepo: Repository<LigneFacture>,
    @InjectRepository(Tarif) private tarifRepo: Repository<Tarif>,
  ) {}

  async create(data: { userId: number; code: string; libelle: string; description?: string; categorie?: string; prixForfaitaire?: number; lignes: Array<{ type: string; code?: string; libelle: string; quantite: number; prixUnitaire: number; tarifId?: number }> }): Promise<PackageMedical> {
    const pkg = this.pkgRepo.create({
      userId: data.userId, code: data.code, libelle: data.libelle,
      description: data.description, categorie: data.categorie,
      prixForfaitaire: data.prixForfaitaire || 0,
    });
    pkg.lignes = data.lignes.map((l) => this.ligneRepo.create({ ...l } as unknown as PackageMedicalLigne));
    return this.pkgRepo.save(pkg);
  }

  async findAll(userId: number, categorie?: string) {
    const qb = this.pkgRepo.createQueryBuilder('p').where('p.userId = :userId', { userId });
    if (categorie) qb.andWhere('p.categorie = :categorie', { categorie });
    return qb.orderBy('p.libelle', 'ASC').getMany();
  }

  async findOne(id: number, userId: number): Promise<PackageMedical> {
    const pkg = await this.pkgRepo.createQueryBuilder('p')
      .leftJoinAndSelect('p.lignes', 'lignes')
      .where('p.id = :id', { id }).andWhere('p.userId = :userId', { userId }).getOne();
    if (!pkg) throw new NotFoundException('Package medical non trouve');
    return pkg;
  }

  async update(id: number, userId: number, data: any): Promise<PackageMedical> {
    const pkg = await this.findOne(id, userId);
    if (data.code !== undefined) pkg.code = data.code;
    if (data.libelle !== undefined) pkg.libelle = data.libelle;
    if (data.description !== undefined) pkg.description = data.description;
    if (data.categorie !== undefined) pkg.categorie = data.categorie;
    if (data.prixForfaitaire !== undefined) pkg.prixForfaitaire = data.prixForfaitaire;
    if (data.lignes) {
      await this.ligneRepo.delete({ packageId: id });
      pkg.lignes = data.lignes.map((l: any) => this.ligneRepo.create({ ...l, packageId: id } as any));
    }
    return this.pkgRepo.save(pkg);
  }

  async delete(id: number, userId: number): Promise<void> {
    const pkg = await this.findOne(id, userId);
    await this.pkgRepo.remove(pkg);
  }

  async genererFacture(packageId: number, patientId: number, userId: number, membershipId: string): Promise<Facture> {
    const pkg = await this.findOne(packageId, userId);
    const year = new Date().getFullYear();
    const count = await this.factureRepo.count({ where: { userId } });
    const numeroFacture = `FACT-${year}-${String(count + 1).padStart(5, '0')}`;

    const lignesFa: LigneFacture[] = [];

    // ✅ Batch : précharge tous les tarifs référencés en UNE requête
    // (au lieu d'un findOne par ligne). Mêmes prix, même résultat.
    const tarifIds = [
      ...new Set(
        pkg.lignes
          .map((l) => l.tarifId)
          .filter((id): id is number => id != null),
      ),
    ];
    const tarifs = tarifIds.length
      ? await this.tarifRepo.find({
          where: { id: In(tarifIds), userId } as any,
        })
      : [];
    const tarifById = new Map(tarifs.map((t) => [t.id, t]));

    for (const l of pkg.lignes) {
      let prix = l.prixUnitaire;

      // Chercher dans le catalogue si un tarifId est reference
      if (l.tarifId) {
        const tarif = tarifById.get(l.tarifId) ?? null;
        if (tarif) prix = tarif.prixHT;
      }

      const ht = prix * l.quantite;
      const tva = 0;
      const ligne = this.ligneFactureRepo.create({
        type: TypeLigneFacture.AUTRE,
        description: `${l.libelle}${l.code ? ` (${l.code})` : ''}`,
        quantite: l.quantite, prixUnitaire: prix,
        tauxTVA: tva, montantHT: ht, montantTVA: 0, montantTTC: ht,
      } as unknown as LigneFacture);
      lignesFa.push(ligne);
    }

    const facture = this.factureRepo.create({
      userId, patientId, numeroFacture, dateFacture: new Date(),
      type: 'CONSULTATION' as any,
      statut: StatutFacture.VALIDEE,
      creeParMembershipId: membershipId,
      notes: `Package: ${pkg.libelle} (${pkg.code})`,
      lignes: lignesFa,
    } as unknown as Facture);
    facture.calculerMontants();

    // Si un prix forfaitaire est defini, l'utiliser comme montantNet
    if (pkg.prixForfaitaire > 0) {
      facture.montantNet = pkg.prixForfaitaire;
    }

    return this.factureRepo.save(facture);
  }
}
