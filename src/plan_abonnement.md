Met à jour le système de plans d'abonnement MediQora avec les spécifications exactes suivantes.

1. PLANS ET TARIFS
   6 plans : Gratuit, Essentiel, Starter, Pro, Pro Plus, Entreprise
   PlanPrix mensuelGratuit0 $Essentiel10 $Starter25 $Pro45 $Pro Plus80 $EntrepriseSur devis (contact commercial)

2. QUOTAS PAR PLAN
   Implémenter les limites suivantes dans la base de données et la logique de contrôle d'accès. null = illimité / sur demande. false = fonctionnalité désactivée.
   ┌─────────────────────────────────┬────────┬──────────┬─────────┬─────┬──────────┬────────────┐
   │ Fonctionnalité │Gratuit │Essentiel │Starter │Pro │Pro Plus │Entreprise │
   ├─────────────────────────────────┼────────┼──────────┼─────────┼─────┼──────────┼────────────┤
   │ Staff (comptes utilisateurs) │ 2 │ 5 │ 10 │ 50 │ 150 │ null │
   │ Patients (nouveaux/mois) │ 20 │ 60 │ 120 │ 300 │ 600 │ null │
   │ Consultations (nouvelles/mois) │ 30 │ 80 │ 200 │ 500 │ 1000 │ null │
   │ Requêtes IA consultation/mois │ 5 │ 20 │ 100 │ 250 │ 500 │ null │
   │ Hospitalisations/mois │ false │ false │ 100 │ 300 │ 600 │ null │
   │ Requêtes IA hospitalisation/mois│ false │ false │ 50 │ 100 │ 500 │ null │
   │ Pharmacie │ false │ false │ true │true │ true │ true │
   │ Programme (schedule) │ false │ false │ false │true │ true │ true │
   │ Staff messaging │ false │ true │ true │true │ true │ true │
   └─────────────────────────────────┴────────┴──────────┴─────────┴─────┴──────────┴────────────┘
3. EXTENSION DE QUOTA IA — ADD-ON PAYANT
   Ajouter un module d'achat de requêtes IA supplémentaires, indépendant du plan :
   Prix : 5 $ = 100 requêtes IA supplémentaires
   Portée : s'applique aux requêtes IA consultation ET IA hospitalisation
   Validité : jusqu'à fin du mois en cours (pas de report au mois suivant)
   Cumul : achat multiple autorisé (ex: 3 × 5$ = 300 requêtes supplémentaires)
   Disponibilité : tous les plans sauf Entreprise (qui est sur devis)
   Déclenchement UI : afficher une bannière/modale quand le quota IA atteint 90% puis 100%
4. LOGIQUE DE CONTRÔLE DES QUOTAS

- Vérifier les quotas en temps réel avant chaque action (consultation, admission, requête IA)
- Si quota atteint → bloquer l'action + afficher message :
  "Quota [X] atteint pour ce mois. Passez au plan supérieur ou achetez des requêtes supplémentaires."
- Compteur de quotas : reset automatique le 1er de chaque mois à 00h00 UTC+2 (Lubumbashi)
- Pour Entreprise (null) : aucun contrôle de quota, accès illimité
- Pour false : masquer complètement la fonctionnalité dans l'UI (pas de message "verrouillé")

5. BASE DE DONNÉES — STRUCTURE ATTENDUE
   sql-- Table plans
   plans (
   id, name, price_usd,
   quota_staff, quota_patients, quota_consultations,
   quota_ia_consultation, quota_hospitalisations,
   quota_ia_hospitalisation,
   feature_pharmacie BOOLEAN,
   feature_schedule BOOLEAN,
   feature_messaging BOOLEAN,
   is_enterprise BOOLEAN -- true = devis, pas de quota
   )

-- Table quota_extensions (add-on IA)
quota_extensions (
id, structure_id, purchased_at,
requests_total INT DEFAULT 100,
requests_used INT DEFAULT 0,
expires_at DATE, -- fin du mois courant
price_paid DECIMAL DEFAULT 5.00
)

-- Table quota_usage (consommation mensuelle)
quota_usage (
id, structure_id, plan_id, month, year,
used_staff, used_patients, used_consultations,
used_ia_consultation, used_hospitalisations,
used_ia_hospitalisation
)

6. INTERFACE UTILISATEUR

- Page pricing : afficher les 6 plans en colonnes avec le tableau complet ci-dessus
- Colonne Entreprise : remplacer tous les quotas par "Sur demande" + bouton "Nous contacter"
- Add-on IA : afficher sous le tableau — "Besoin de plus ? +100 requêtes IA pour 5 $"
- Dashboard structure : afficher une jauge de progression pour chaque quota actif
- Jauge verte 0-79% / orange 80-99% / rouge 100%
- Fonctionnalités désactivées (false) : ne pas afficher dans le menu, pas d'icône verrouillée

7. MIGRATION

- Conserver les structures existantes sur leur plan actuel
- Ne pas réinitialiser les quotas en cours lors du déploiement
- Logger toutes les modifications de plan dans une table plan_history
