# Guide des permissions du personnel — pour les utilisateurs

Ce guide explique, en langage simple, « qui peut faire quoi » dans l'application. Il s'adresse au personnel (médecins, infirmiers, pharmaciens, secrétaires, administrateurs) et non aux développeurs.

Date : 2026-04-29

---

Cher·e collègue,

Ce document vous aide à comprendre les accès et actions possibles selon votre rôle dans la structure. Il ne remplace pas la politique interne : pour toute modification d'accès, contactez votre responsable ou l'équipe support.

Terminologie rapide

- Lire : consulter des informations (patient, consultation, ordonnance...)
- Créer : ajouter une nouvelle donnée (nouvelle consultation, nouvelle ordonnance...)
- Modifier : mettre à jour une donnée existante
- Supprimer / Archiver : retirer une donnée (souvent réservé aux administrateurs)
- Valider : confirmer officiellement (ex. validation d'une consultation)
- Portée département (ou service) : certaines actions sont limitées à votre service/département

Rôles (traduction simple)

- Administrateur (Admin) : gestion complète — utilisateurs, paramètres, suppression, audit.
- Directeur médical / Chef de service : droits élevés sur les décisions cliniques et les validations.
- Médecin (senior / simple / stagiaire) : crée/consulte des consultations et ordonnances selon niveau.
- Infirmier (chef / superviseur / simple / stagiaire) : documentation et exécution des soins, dispensation selon niveau.
- Pharmacien : gestion des médicaments, dispensation, stock.
- Secrétaire : tâches administratives (rendez-vous, facturation partielle, création de patients).
- Laborantin : accès aux examens de laboratoire.

Principales fonctionnalités et qui peut les utiliser

Patients

- Créer : médecins (senior), infirmiers seniors, secrétaires, admins
- Lire : la majorité des rôles cliniques (médecins, infirmiers, pharmaciens, secrétaires)
- Modifier : médecins, infirmiers seniors, secrétaires, admins
- Supprimer / archiver : réservé à admin / direction médicale

Consultations

- Créer : médecins seniors et infirmiers seniors
- Lire : tous les rôles cliniques
- Modifier : créateur + superviseurs (médecins seniors)
- Valider : médecins seniors
- Supprimer : admin / direction

Ordonnances (prescriptions)

- Créer : médecins seniors, infirmiers seniors, pharmaciens
- Lire : tous les rôles cliniques
- Modifier : médecins, infirmiers seniors, pharmaciens
- Supprimer : réservé au médecin directeur (ou admin selon la politique)
- Remarque : la dispensation effective (donner le médicament) est faite par le pharmacien ou l'infirmier autorisé.

Examens (imagerie, laboratoire...)

- Créer : médecins, infirmiers seniors
- Lire : tous les rôles cliniques
- Modifier : médecins, infirmiers seniors, labo
- Supprimer : restreint (admin / direction)

Hospitalisations & Suivi

- Créer : médecins, admin selon le cas
- Lire : tous les rôles cliniques
- Modifier : médecins et infirmiers selon responsabilité
- Suivis (follow-up) : créés/consultés par médecins & infirmiers; suppression réservée aux admins

Pharmacie & Stock

- Ajouter médicament / gérer stock : pharmaciens, infirmiers seniors et admins
- Dispensation : pharmaciens et infirmiers autorisés
- Lecture du stock : rôles cliniques et support autorisés

Facturation

- Émettre facture : secrétaires, pharmaciens, admins
- Modifier : secrétaires, pharmaciens, admins
- Valider / clôturer facture : admins (ou rôle de validation défini)

Rendez‑vous / Planning

- Créer / modifier : médecins, infirmiers, secrétaires, admins (selon le besoin)
- Supprimer : admin, direction, secrétaires selon règle locale

Notifications & File d'attente

- Lire : tous les rôles cliniques
- Actions (marquer lue, traiter) : selon responsabilité et rôle

Messagerie inter-structures (transferts)

- Envoyer / répondre : uniquement le personnel autorisé (permissions spécifiques)

Fonctionnalités avancées (IA, exports, observabilité, audit)

- IA (analyse automatique) : accessible selon niveau clinique; certaines actions sont réservées aux médecins seniors et admins
- Exports de données / rapports : réservés aux médecins seniors, secrétaires et admins selon le type de donnée
- Observabilité / Audit (logs, métriques) : accès très restreint — administrateurs et direction médicale

Cas particuliers

- Accès développeur / API : réservé aux propriétaires d'applications ou équipes techniques (ne concerne pas les utilisateurs cliniques)
- Points santé (health endpoints) : techniques — pas d'usage clinique

Comment demander un accès ou une permission supplémentaire

1.  Parlez d'abord à votre manager / chef d'équipe pour justification et approbation.
2.  Envoyez la demande au support informatique ou à l'administrateur de votre structure avec :
    - votre nom et rôle
    - la fonctionnalité / l'action souhaitée
    - la raison opérationnelle
3.  Le traitement dépendra de la validation par votre manager et par l'administration (pour les accès sensibles).

Conseils et bonnes pratiques

- Ne partagez jamais vos identifiants.
- Toute action importante est tracée : suppression, export, validations.
- Demandez uniquement les accès nécessaires à votre travail (principe du moindre privilège).
- En cas de doute, contactez votre responsable clinique.

Besoin d'aide ?

- Contact interne : votre administrateur local / responsable IT.
- Si vous souhaitez que j'ajoute un contact ou une procédure de demande d'accès spécifique à votre structure (ex. formulaire, email, WhatsApp), dis‑moi et je l'ajoute.

---

Version courte (mémo)

- Si vous êtes médecin ou infirmier senior : vous pouvez créer et modifier des consultations, ordonnances et examens.
- Si vous êtes pharmacien : vous gérez médicaments, dispensation et stock.
- Si vous êtes secrétaire : vous gérez rendez-vous, fiches patients de base et factures.
- Si vous êtes admin : accès complet, gestion des utilisateurs et actions sensibles.

Fin du guide.
