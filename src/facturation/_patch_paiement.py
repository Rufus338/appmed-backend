#!/usr/bin/env python3
"""Replace enregistrerPaiement method in facturation.service.ts"""
with open('facturation.service.ts', 'r', encoding='utf-8') as f:
    content = f.read()

# Find the method boundaries
marker = '// ========== PAIEMENTS =========='
idx = content.find(marker)
if idx < 0:
    print("ERROR: marker not found")
    exit(1)

# Find the next method comment after this one
search_start = content.find('async enregistrerPaiement', idx)
ret_idx = content.find('return savedPaiement;', search_start)
close_brace = content.find('  }\n', ret_idx)
if close_brace < 0:
    close_brace = content.find('  }\n\n', ret_idx)
method_end = close_brace + 4

print(f"Method found: {idx} -> {method_end} ({method_end-idx} chars)")

new_method = """// ========== PAIEMENTS ==========

  /**
   * Enregistre un paiement avec support combine :
   * Paiement direct, deduction de caution (useCaution), prise en charge assurance
   * Combinaison : assurance -> caution -> direct
   */
  async enregistrerPaiement(
    dto: CreatePaiementDto,
    userId: number,
    membershipId: string,
  ): Promise<{ paiement: Paiement[]; caution?: Caution | null; montantRestantApres: number }> {
    return await this.dataSource.transaction(async (manager) => {
      const facture = await manager.findOne(Facture, {
        where: { id: dto.factureId, userId },
        relations: ['paiements', 'patient', 'lignes', 'remises', 'assurance'],
      });
      if (!facture) throw new NotFoundException('Facture non trouvee');
      if (facture.statut === StatutFacture.ANNULEE) {
        throw new BadRequestException('Impossible de payer une facture annulee');
      }

      const montantRestantReel = Math.max(0, facture.montantRestant);
      let montantADeduire = 0;
      let cautionUtilisee: Caution | null = null;
      const paiementsCrees: Paiement[] = [];

      // Etape 1 : Prise en charge assurance
      if (dto.assuranceId || dto.montantAssurance) {
        const assuranceId = dto.assuranceId || facture.assuranceId;
        if (assuranceId) {
          const assurance = await manager.findOne(Assurance, { where: { id: assuranceId, userId } });
          if (assurance && assurance.isActive) {
            const taux = Number(assurance.tauxPriseEnCharge) || 0;
            const restantDispo = montantRestantReel - montantADeduire;
            const montantCalc = dto.montantAssurance
              ? Math.min(dto.montantAssurance, restantDispo)
              : Math.round((restantDispo * taux) / 100);
            if (montantCalc > 0) {
              paiementsCrees.push(await manager.save(manager.create(Paiement, {
                factureId: dto.factureId, userId, patientId: facture.patientId,
                datePaiement: new Date(dto.datePaiement), montant: montantCalc,
                modePaiement: ModePaiement.ASSURANCE, encaisseParMembershipId: membershipId,
                reference: 'ASSUR-' + assuranceId, statut: StatutPaiement.VALIDE, currency: dto.currency or 'FC',
              })));
              montantADeduire += montantCalc;
            }
          }
        }
      }

      // Etape 2 : Deduction caution
      if (dto.useCaution) {
        const cautionsActives = await manager.find(Caution, {
          where: { patientId: facture.patientId, userId, statut: StatutCaution.ACTIVE },
        });
        for (const caution of cautionsActives) {
          const soldeDispo = Number(caution.soldeDisponible || 0);
          if (soldeDispo <= 0) continue;
          const restantApres = montantRestantReel - montantADeduire;
          if (restantApres <= 0) break;
          const montantPrev = Math.min(soldeDispo, restantApres);
          if (montantPrev <= 0) continue;
          caution.montantUtilise = (caution.montantUtilise or 0) + montantPrev;
          caution.soldeDisponible = soldeDispo - montantPrev;
          if (caution.soldeDisponible <= 0) caution.statut = StatutCaution.EPUISEE;
          await manager.save(caution);
          cautionUtilisee = caution;
          await manager.save(manager.create(MouvementCaution, {
            cautionId: caution.id, type: TypeMouvementCaution.DEDUCTION,
            montant: montantPrev, soldeApres: caution.soldeDisponible,
            factureId: dto.factureId, description: 'Paiement facture ' + facture.numeroFacture,
            effectueParMembershipId: membershipId,
          }));
          paiementsCrees.push(await manager.save(manager.create(Paiement, {
            factureId: dto.factureId, userId, patientId: facture.patientId,
            datePaiement: new Date(dto.datePaiement), montant: montantPrev,
            modePaiement: ModePaiement.ESPECES, encaisseParMembershipId: membershipId,
            reference: 'CAUTION-' + caution.id, statut: StatutPaiement.VALIDE, currency: dto.currency or 'FC',
          })));
          montantADeduire += montantPrev;
        }
      }

      // Etape 3 : Paiement direct
      if (dto.ligneFactureId) {
        const ligne = facture.lignes.find((item) => item.id === dto.ligneFactureId);
        if (!ligne) throw new BadRequestException('La ligne de facture selectionnee n appartient pas a cette facture');
      }
      const montantDirectMax = Math.max(0, montantRestantReel - montantADeduire);
      const montantDirect = Math.min(dto.montant, montantDirectMax);
      if (montantDirect > 0.01) {
        paiementsCrees.push(await manager.save(manager.create(Paiement, {
          ...dto, userId, patientId: facture.patientId,
          encaisseParMembershipId: membershipId, montant: montantDirect,
          statut: StatutPaiement.VALIDE,
        })));
        montantADeduire += montantDirect;
      }

      // Recalcul
      facture.paiements = await manager.find(Paiement, { where: { factureId: facture.id } });
      facture.calculerMontants();
      if (facture.montantRestant <= 0) facture.statut = StatutFacture.PAYEE;
      else if (facture.montantPaye > 0) facture.statut = StatutFacture.PARTIELLE;
      await manager.save(facture);

      await this.invalidateFacturationCache(userId, dto.factureId);
      await this.cacheManager.set('examens:cache-version:' + userId, Date.now(), 24 * 60 * 60 * 1000);

      return { paiement: paiementsCrees, caution: cautionUtilisee, montantRestantApres: Math.max(0, montantRestantReel - montantADeduire) };
    });
  }
"""

new_content = content[:idx] + new_method + content[method_end:]
with open('facturation.service.ts', 'w', encoding='utf-8') as f:
    f.write(new_content)
print("SUCCESS: Method replaced")
