📖 Guide Utilisateur MediQora : Votre Assistant Santé Digital
Bienvenue sur MediQora, la plateforme de gestion médicale nouvelle génération conçue pour simplifier votre quotidien hospitalier. Ce guide vous accompagnera pas à pas pour maîtriser l'outil, de votre première connexion à la gestion de vos équipes.
________________________________________
1. Introduction à MediQora
Présentation de la plateforme
MediQora est une solution logicielle (SaaS) complète destinée aux structures de santé (hôpitaux, cliniques, laboratoires, centres médicaux). Elle centralise les données patients, les consultations, la facturation et la gestion du personnel infirmier et médical.
Objectif
L'objectif principal est de libérer du temps médical en automatisant les tâches administratives, en sécurisant le partage d'informations entre services et en offrant une traçabilité parfaite de chaque acte médical.
________________________________________
2. Système d'Authentification
MediQora utilise une architecture sécurisée appelée "Multi-Tenant". Cela signifie qu'un Compte Structure (l'Hôpital) abrite plusieurs Comptes Staff (les employés).
A. Création de compte (Structure de Santé)
Cette étape est réservée au directeur d'établissement ou au responsable informatique.
1.	Rendez-vous sur la page d'inscription.
2.	Étape 1 (Authentification) : Choisissez un email professionnel et un mot de passe robuste (12 caractères minimum, majuscules, chiffres et caractères spéciaux).
3.	Étape 2 (Informations Structure) : Renseignez le nom légal (ex : Clinique de l'Espoir), le numéro d'enregistrement officiel et le type de structure.
4.	Étape 3 (Contact) : Indiquez l'adresse physique, la ville et le numéro de téléphone officiel.
5.	Cliquez sur "Créer mon compte".
B. Vérification du compte
Après l'inscription, un email de vérification vous est automatiquement envoyé.
•	Action : Cliquez sur le bouton dans l'email pour activer votre structure.
•	Note : Si vous ne recevez rien, vérifiez vos "Spams" ou utilisez la page "Renvoyer le lien de vérification".
C. Connexion (Login Unifié)
La page de connexion est intelligente : elle reconnaît automatiquement si vous êtes le propriétaire de la structure ou un membre du personnel.
1.	Saisissez votre email et mot de passe.
2.	Cliquez sur "Se connecter".
3.	Si vous appartenez à plusieurs structures, le système vous demandera de choisir celle sur laquelle vous souhaitez travailler aujourd'hui.
D. Gestion des erreurs courantes
•	"Identifiants invalides" : Vérifiez les majuscules de votre mot de passe ou utilisez l'œil pour l'afficher.
•	"Compte non vérifié" : Vous n'avez pas cliqué sur le lien reçu par email.
•	"Accès refusé" : Votre compte a peut-être été désactivé par l'administrateur de votre hôpital.
3. Gestion des Utilisateurs (Staff)
La gestion des accès repose sur un système de rôles précis (RBAC). Chaque membre du personnel dispose de droits spécifiques selon sa fonction et son niveau d'expérience.
A. Les Catégories de Rôles
MediQora distingue quatre grandes familles de professionnels :
1.	Direction & Administration (ADMIN_HOPITAL, MEDECIN_DIRECTEUR)
•	Pouvoirs : Droits maximaux sur la structure, gestion complète du staff, accès à l'audit et à la suppression (logique) de données cliniques.
2.	Corps Médical (MÉDECINS)
•	Seniors (Chef de service, Superviseur, Simple) : Création et modification de consultations, ordonnances et examens.
•	Juniors (Stagiaires) : Accès en lecture aux dossiers patients et rédaction sous supervision (pas de validation finale).
3.	Corps Infirmier (INFIRMIERS)
•	Seniors (Chef, Superviseur, Simple) : Documentation des soins, prise de constantes vitales, exécution des prescriptions.
•	Juniors (Stagiaires) : Lecture des soins à prodiguer et saisie de notes d'observation.
4.	Services de Support & Techniques
•	Secrétaires : Création/Modification de dossiers patients, gestion des rendez-vous et facturation. Pas d'accès à l'écriture clinique.
•	Pharmaciens : Gestion des stocks de médicaments, validation et dispensation des ordonnances.
•	Laborantins : Saisie des résultats d'examens et gestion des échantillons.
B. Matrice des Permissions Clés
Voici un résumé des actions autorisées par groupe :
Action	Admin / Direction	Médecins Seniors	Infirmiers	Secrétaires	Pharmacie / Labo
Créer Patient	✅	✅	✅	✅	❌
Créer Consultation	✅	✅	❌	❌	❌
Prescription Médicale	✅	✅	❌	❌	✅ (Support)
Documentation de Soins	✅	✅	✅	❌	❌
Facturation	✅	❌	❌	✅	✅
Suppression de Donnée	✅	❌	❌	❌	❌
C. Attribution et Modification des Rôles
•	Invitation : Lorsqu'un administrateur invite un membre du staff, il doit obligatoirement lui assigner un rôle.
•	Évolution : Le rôle peut être modifié à tout moment par la direction (ex : passer un infirmier de "Simple" à "Chef de service").
•	Portée (Scope) : Certains rôles peuvent être restreints à un département spécifique (ex : Cardiologie uniquement).
D. Confidentialité et Protection des Données (RGPD)
•	Propriété de l'identité : Bien que l'hôpital gère le rôle professionnel de l'employé, les informations personnelles du soignant (nom, diplôme, date de naissance) sont protégées. Le soignant est le seul à pouvoir modifier son identité globale sur MediQora.
•	Traçabilité : Chaque accès à un dossier patient ou chaque modification de facture est enregistré. Un administrateur peut consulter l'historique (audit) en cas de besoin.
________________________________________
IMPORTANT
Règle de Supervision Les comptes "Stagiaires" (Médecins ou Infirmiers) peuvent consulter les dossiers cliniques pour apprendre et pratiquer, mais leurs notes doivent être validées par un superviseur senior pour être intégrées officiellement au dossier patient.
4. Navigation et Usage Quotidien
Tableau de Bord
Votre tableau de bord est votre tour de contrôle. Il affiche :
•	Les consultations du jour.
•	Les alertes critiques (patients en attente, urgences).
•	Les statistiques rapides de votre activité.
Modules Principaux
•	Dossier Patient : Historique médical complet, imagerie et résultats biologiques.
•	Consultation : Interface de saisie rapide pour le diagnostic et le plan de traitement.
•	File d'Attente : Suivi en temps réel de l'ordre de passage des patients.
________________________________________
5. Bonnes Pratiques et Sécurité
Sécurité des données
•	Déconnexion : Déconnectez-vous systématiquement si vous quittez votre poste de travail.
•	Mots de passe : Ne partagez jamais vos identifiants. Chaque action sur MediQora est signée électroniquement avec votre nom (Audit Trail).
Organisation du travail
•	Saisie en temps réel : Pour éviter les erreurs médicales, saisissez vos observations pendant ou immédiatement après l'acte de soin.
•	Utilisation du Mobile : Pour les infirmiers en tournée de lit, utilisez l'application mobile MediQora pour scanner les bracelets patients et valider les soins instantanément.
________________________________________
6. Assistance et Résolution de Problèmes
Que faire en cas de problème ?
1.	Vérifiez votre connexion internet : Une icône rouge en haut à droite indique une perte de réseau.
2.	Consultez l'aide en ligne : Cliquez sur le point d'interrogation (?) pour accéder aux tutoriels vidéo.
3.	Contacter le support : Si une erreur persiste, notez le numéro d'erreur affiché et contactez notre support technique via le chat intégré.
________________________________________
TIP
Le saviez-vous ? Vous pouvez personnaliser vos modèles de compte-rendu pour gagner jusqu'à 30% de temps lors de vos rédactions médicales !
________________________________________
MediQora - La technologie au service du soin.

Parcours Patient & Workflow de Consultation
Ce guide détaille les étapes clés de la prise en charge d'un patient, de son accueil à la clôture de sa consultation médicale.
________________________________________
1. Workflow du Patient : La Porte d'Entrée
Le dossier patient est le socle de toute l'activité médicale. Il centralise l'identité et l'historique clinique.
A. Création d'un Patient
•	Action : Rendez-vous dans le module "Patients" et cliquez sur "Nouveau Patient".
•	Identité : Renseignez le nom, le prénom et la date de naissance (calcul automatique de l'âge).
•	Données Critiques : Précisez le Groupe Sanguin et les Allergies dès l'inscription.
•	Contact d'Urgence : Saisissez le nom et le téléphone d'une personne de confiance (essentiel pour le suivi hospitalier).
B. Recherche et Sélection
•	Utilisez la barre de recherche rapide par Nom ou ID Patient.
•	Résultat : Vous accédez à la fiche résumée du patient montrant ses constantes récentes et ses antécédents.
________________________________________
2. Gestion de la File d'Attente
Avant de voir le médecin, le patient est enregistré dans la file d'attente du service (Urgence, Pédiatrie, etc.).
1.	Ajout à la file : Le secrétaire ou l'infirmier d'accueil ajoute le patient.
2.	Motif de visite : Saisissez une brève note (ex : "Fièvre persistante depuis 3 jours").
3.	Priorisation (Triage) :
•	NORMAL : Ordre d'arrivée classique.
•	URGENT : Le patient remonte en haut de liste (ex : détresse respiratoire légère).
•	CRITIQUE : Passage immédiat prioritaire sur tous les autres.
4.	Appel du patient : Le médecin clique sur "Appeler le patient", ce qui change le statut de la file en "En cours".
________________________________________
3. Déroulement d'une Consultation Médicale
Une fois le patient en salle, le médecin ouvre la consultation.
Étape 1 : Anamnèse (L'interrogatoire)
•	Motif & Plaintes : Notez les mots du patient.
•	Histoire de la maladie : Chronologie des symptômes (ex : "Début brutal de frissons suivi de céphalées").
•	Antécédents : Le système affiche automatiquement les antécédents médicaux et chirurgicaux déjà connus.
Étape 2 : Signes Vitaux (Le socle clinique)
L'infirmier ou le médecin saisit les constantes :
•	Température, Tension Artérielle (Systolique/Diastolique), Pouls, SpO2.
•	Poids & Taille : Le système calcule automatiquement l'IMC.
Étape 3 : Examen Physique
Saisissez vos observations par appareil (Tête et Cou, Thorax, Abdomen, Membres).
•	Exemple : "Abdomen souple, pas de douleur à la palpation. 
Étape 4 : Examens Spécialisés (Neurologie & Psychiatrie)
Pour les spécialistes ou les cas complexes, MediQora propose des formulaires structurés dédiés.
A. Examen Neurologique Complet
Ce module permet une évaluation systématique du système nerveux :
•	Nerfs Crâniens : Évaluation individuelle (du nerf I au nerf XII) avec saisie des anomalies (ex : Nerf II - acuité visuelle, Nerf VII - motricité faciale).
•	Examen Moteur :
•	Tonus : Normal, Hypotonie, Spasticité, Rigidité.
•	Force Musculaire : Cotation de 0 à 5 pour les quatre membres.
•	Marche : Analyse du type de marche (Ataxique, Parkinsonienne, etc.) et de l'équilibre.
•	Examen Sensitif : Cartographie du tact, de la douleur, de la température et de la proprioception.
•	Réflexes : Évaluation des réflexes ostéo-tendineux (Bicipital, Rotulien, etc.) et cutanés (Plantaire/Babinski).
B. Examen Psychiatrique
Conçu pour la santé mentale, ce module suit la structure classique de l'examen de l'état mental :
•	État Mental : Conscience, orientation (Temps, Lieu, Personne) et humeur (Euphorique, Labile, Anxieuse).
•	Pensée : Forme (ralentie, accélérée) et contenu (idées délirantes, suicidaires ou homicidaires).
•	Perception : Recherche systématique d'hallucinations (auditives, visuelles, tactiles, etc.).
•	Évaluation du Risque & Insight : Niveau de risque suicidaire et degré de conscience de la maladie (Insight).
________________________________________
Étape 5 : Scores Cliniques (Aide à la décision)
MediQora intègre plus de 30 scores médicaux validés qui se calculent automatiquement ou manuellement pour évaluer la gravité d'un patient.
1.	Urgence & Gravité :
•	GCS (Glasgow) : Évaluation de la conscience (Ouverture oculaire, réponse verbale/motrice). Alerte si < 8 (Intubation).
•	Score de Wells : Probabilité d'Embolie Pulmonaire.
•	CURB-65 : Gravité des pneumonies.
2.	Risque Cardiovasculaire : Scores CHADS2 et HAS-BLED pour la gestion des anticoagulants.
3.	Obstétrique & Pédiatrie : Score d'APGAR, Bishop, et suivi des contractions.
4.	Anesthésie & Réanimation : Scores ASA, Mallampati, SOFA et qSOFA pour la détection précoce du sepsis.
5.	Santé Mentale : Échelles de Dépression et d'Anxiété.
________________________________________
4. IA de Consultation : Analyse Intelligente
L'IA de MediQora exploite l'ensemble des données saisies (Anamnèse + Signes Vitaux + Scores) pour vous assister.
•	Mode Suggestion : L'IA propose des diagnostics probables et les examens de confirmation les plus pertinents.
•	Alerte de Gravité : Si vos saisies (ex : Glasgow bas + Tension faible) indiquent un choc, l'IA priorisera l'alerte de réanimation immédiate.
•	Limites d'usage : Le système garde une trace de chaque analyse IA effectuée (maximum 2 par consultation) pour garantir une utilisation éthique et raisonnée.




________________________________________
TIP
Conseil pratique pour les scores : Si vous avez saisi les Signes Vitaux (Tension, Pouls) dans l'étape précédente, certains scores comme le qSOFA ou le CURB-65 prérempliront automatiquement ces valeurs pour vous faire gagner du temps.

________________________________________
4. Examens Médicaux : Laboratoire et Imagerie
Si le diagnostic nécessite des preuves supplémentaires :
1.	Prescription : Cliquez sur "Prescrire un examen".
2.	Type & Nature : Choisissez le type (Biologie, Imagerie) et la nature précise (NFS, CRP, Écho Abdominale).
3.	Priorité : Marquez comme "URGENT" si les résultats sont attendus pour la décision immédiate.
4.	Résultats : Dès que le laboratoire valide les résultats, ils apparaissent dans le dossier. Vous pouvez alors les valider après interprétation.
________________________________________
5. Ordonnances et Médication
La prescription doit être précise pour éviter toute erreur de dispensation.
•	Ajout de médicament : Recherchez le médicament (par DCI ou Nom commercial).
•	Posologie : Précisez la dose (ex : 500mg), la fréquence (ex : 3 fois par jour) et la durée (ex : 7 jours).
•	Voie d'administration : (Orale, IV, IM, etc.).
•	Validation : Une fois signée, l'ordonnance est transmise numériquement à la pharmacie de l'hôpital.
________________________________________
6. Assistant IA de Consultation
MediQora intègre une intelligence artificielle pour vous assister dans le raisonnement clinique.
•	Fonctionnement : Après avoir saisi l'anamnèse et les signes vitaux, cliquez sur "Analyser avec l'IA".
•	Suggestions : L'IA propose des hypothèses diagnostiques basées sur les protocoles (ex : "Suspicion de Paludisme simple") et suggère des examens complémentaires.
•	Responsabilité : L'IA est un outil de suggestion. Le jugement final et la signature appartiennent exclusivement au médecin. Vous disposez de 2 analyses maximum par consultation.
________________________________________
7. Clôture de la Consultation
Toute consultation doit être finalisée pour être historisée.
1.	Hypothèse Diagnostique : Saisissez le diagnostic final (ex : "Paludisme à Plasmodium Falciparum").
2.	Prise en Charge : Résumez le plan de traitement.
3.	Issue (Outcome) : Indiquez si le patient rentre chez lui (Amélioration), s'il est hospitalisé ou transféré.
4.	Validation Finale : Cliquez sur "Valider la consultation". Une fois validée, la consultation est verrouillée et ajoutée au dossier médical définitif.
________________________________________
8. Gestion des Erreurs et Cas Particuliers
•	Données manquantes : Le système vous alertera par un message rouge si des champs obligatoires (ex : Diagnostic) sont vides avant la validation.
•	Modification après validation : Une consultation validée ne peut plus être modifiée pour garantir l'intégrité légale du dossier. En cas d'erreur grave, contactez l'Administrateur Médical pour ajouter une note rectificative.
•	Mauvaise saisie de constante : Si vous saisissez une tension de 200/120 par erreur, le système affichera une alerte de valeur critique pour attirer votre attention.
________________________________________
TIP
Conseil de terrain : Utilisez le champ "Note rapide" dans le dossier patient pour noter des informations non cliniques importantes (ex : "Patient malentendant" ou "Allergie à la Pénicilline suspectée mais non confirmée").
🏥 Hospitalisation et Suivi Clinique
Gestion des Séjours et Continuité des Soins
Ce module est conçu pour assurer une surveillance rigoureuse des patients hospitalisés, garantissant que chaque soin est tracé et que chaque dégradation de l'état de santé est détectée précocement.
________________________________________
1. Admission et Dashboard d'Hospitalisation
•	Admission : Lorsqu'une consultation ou une urgence nécessite un séjour, le patient est admis dans un service (ex : Médecine Interne, Chirurgie).
•	Tableau de Bord : Il offre une vue d'ensemble du service. Chaque lit est représenté avec le nom du patient, sa durée de séjour et son niveau de priorité actuel.
________________________________________
2. Le Suivi Quotidien (Follow-up)
Le suivi est l'outil principal des infirmiers et des médecins de garde. Chaque intervention est classée par type :
•	VITAL_SIGNS : Prise des constantes (Tension, Pouls, Température, SpO2, Glycémie).
•	MEDICATION : Tracé de l'administration des médicaments prescrits (Heure, dose, voie).
•	CARE : Soins infirmiers (Pansements, toilettes, sondages, etc.).
•	OBSERVATION : Notes libres sur l'état général du patient.
IMPORTANT
Alerte Docteur Si un soignant coche la case "Alerter le médecin" lors d'un suivi, une notification prioritaire est immédiatement envoyée sur le tableau de bord médical avec le motif de l'alerte.
________________________________________
3. Assistant IA de Suivi d'Hospitalisation
L'intelligence artificielle de MediQora analyse l'historique des suivis pour offrir une vision synthétique et prédictive.
•	Analyse d'Évolution : L'IA compare les constantes actuelles aux précédentes pour déterminer si l'état du patient est en Amélioration, Stable ou en Détérioration.
•	Synthèse de Cas : Elle génère un résumé automatique des dernières 24 heures pour faciliter le passage de garde entre les équipes de jour et de nuit.
•	Recommandations : L'IA peut suggérer une surveillance accrue sur certains paramètres (ex : "Tendance à l'hypoglycémie nocturne : surveiller la glycémie à 2h du matin") ou recommander des examens de contrôle.
•	Détection d'Urgence : Elle identifie les signaux faibles de choc septique ou de décompensation avant même qu'ils ne deviennent critiques.
 Admission & Suivi IA
A. Formulaire d'Admission (Entrée)
1.	Patient & Unité : Choisissez le patient et le Département d'accueil (ex : Pédiatrie).
2.	Responsabilité : Le médecin responsable est automatiquement rempli avec votre nom.
3.	Logistique : Saisissez le numéro de Chambre et de Lit.
4.	Motif & Plan : Notez le motif d'admission et le plan de traitement initial (ex : Protocole de réhydratation IV).
B. Formulaire de Suivi Quotidien (Le "Follow-up")
Ce formulaire est utilisé plusieurs fois par jour par l'équipe de garde :
•	Type de suivi : Choisissez si c'est une routine, une urgence ou un soin particulier.
•	Notes : Décrivez l'état actuel (ex : "Patient calme, douleur en diminution").
•	Alerte : Cochez "Alerter le médecin" si une intervention immédiate est requise.
•	Analyse IA : Cliquez sur le bouton "Générer l'Analyse IA" après avoir fini la saisie pour obtenir une synthèse de l'évolution du patient.

________________________________________
4. Actes Chirurgicaux : Le Compte-Rendu Opératoire
Ce module centralise tous les détails d'une intervention chirurgicale pour une traçabilité médico-légale parfaite.
A. Phase Pré-Opératoire
•	Indication : Pourquoi l'opération est-elle nécessaire ?
•	Diagnostic Pré-Op : Pathologie confirmée avant l'ouverture.
•	Score ASA : Évaluation du risque anesthésique.
B. Le Bloc Opératoire
Le chirurgien ou son assistant saisit les détails techniques :
•	Équipe : Chirurgien principal, assistants et anesthésistes.
•	Type d'Anesthésie : Générale, Locorégionale, etc.
•	Déroulement : Description libre ou structurée de l'acte technique.
•	Constats : Ce qui a été découvert pendant l'opération.
C. Phase Post-Opératoire
•	Diagnostic Post-Op : Confirmation ou modification du diagnostic initial.
•	Consignes de Surveillance : Instructions spécifiques pour l'équipe de réanimation ou d'hospitalisation (ex : "Surveiller les drains toutes les 2 heures").
•	Validation : Une fois le compte-rendu signé par le chirurgien, il est injecté dans le Dossier Médical Partagé du patient et devient inaltérable.
 Le Protocole Opératoire
•	Le formulaire "Nouveau Protocole" est structuré en 5 sections logiques.
•	Étape 1 : Administration & Équipe
•	Patient : Commencez par taper les premières lettres du nom du patient. Sélectionnez-le dans la liste.
•	Consultation liée : (Optionnel) Sélectionnez la consultation qui a conduit à cette opération pour lier les dossiers.
•	Anesthésistes & Assistants : Cliquez dans les champs pour sélectionner les membres du staff présents au bloc. Vous pouvez en ajouter plusieurs.
•	Étape 2 : Planning et Temps
•	Date de l'opération : Sélectionnez la date sur le calendrier.
•	Heures : Saisissez l'Heure de début et l'Heure de fin. Le système calculera automatiquement la durée totale de l'acte en minutes.
•	Étape 3 : Détails Cliniques
•	Indication : Pourquoi opère-t-on ? (Ex : Appendicite aiguë).
•	Diagnostic Pré-op : Le diagnostic posé avant l'ouverture.
•	Score ASA : Sélectionnez le niveau de risque anesthésique (de 1 à 6).
•	Type d'Anesthésie : (ex : Générale, Rachianesthésie).
•	Étape 4 : Le Protocole (Le cœur du rapport)
•	Déroulement : Décrivez les étapes de l'intervention.
•	Constats : Ce que vous avez observé (ex : Épanchement purulent).
•	Actes Posés : Les gestes techniques précis effectués.
•	Étape 5 : Post-Opératoire
•	Surveillance : Notez les points de vigilance pour l'équipe de réveil (ex : Drainage, Diurèse).
•	Diagnostic Post-Op : Confirmez le diagnostic final.
•	
________________________________________
5. Gestion des Erreurs en Hospitalisation
•	Erreur de saisie de constante : Vous pouvez modifier une erreur de saisie tant que le rapport de suivi n'est pas "clôturé".
•	Oubli de soin : Le tableau de bord affiche en rouge les soins planifiés mais non encore validés.
•	Dossier incomplet : L'IA vous signalera si des données cruciales (ex : Tension artérielle) n'ont pas été renseignées depuis plus de 12 heures pour un patient à risque.
________________________________________
TIP
Le saviez-vous ? Vous pouvez joindre des photos de plaies ou des clichés opératoires directement depuis votre tablette ou smartphone dans le module "Actes Chirurgicaux" pour illustrer votre compte-rendu.
💉 Module Soins Infirmiers (Nurse)
Surveillance et Actes de Soins
Le module infirmier est le centre de coordination pour l'exécution des prescriptions médicales et la surveillance continue du patient.
1. Le Dashboard Infirmier
•	File d'attente des soins : Affiche la liste des patients nécessitant une intervention immédiate (constantes, pansements, administration de médicaments).
•	Alertes Médicales : Visualisation directe des scores cliniques critiques calculés par le système.
2. Saisie des Constantes et Observations
•	Signes Vitaux : Formulaire rapide pour la Température, TA, Pouls, SpO2 et Glycémie. Les données sont instantanément transformées en courbes de tendance visibles par le médecin.
•	Observations Infirmières : Section dédiée aux notes de terrain (ex : "Patient agité", "Émission d'urines normale").
•	Unified Observation Form : Un outil tout-en-un pour noter à la fois l'état clinique et les actions posées en un seul clic.
Signes Vitaux
Le formulaire de Signes Vitaux est conçu pour une saisie ultra-rapide.
1.	Sélection : Choisissez le patient et l'heure de la mesure.
2.	Tension Artérielle : Saisissez la Systolique et la Diastolique. Précisez la Position (Couché/Assis) et le Bras pour plus de précision.
3.	Température & O2 : Saisissez la valeur et la Voie (ex : Axillaire). Si le patient est sous oxygène, cochez la case et précisez le débit (L/min).
4.	Glycémie & Douleur : Notez le taux de sucre et le score de douleur de 0 à 10 (Échelle Visuelle Analogique).
5.	Anthropométrie : Saisissez le Poids et la Taille. L'IMC se calcule tout seul.
💊 Module Pharmacie
Gestion des Stocks et Dispensation
La pharmacie assure la disponibilité des produits de santé et sécurise la délivrance des traitements.
1. Catalogue et Gestion des Stocks
•	Référentiel Médicaments : Gestion des noms commerciaux, DCI, formes (comprimés, ampoules) et dosages.
•	Entrées de Stock : Enregistrement des livraisons fournisseurs avec gestion des numéros de lots et des dates de péremption.
•	Inventaire en Temps Réel : Alerte automatique en cas de stock bas pour éviter les ruptures de traitement.
2. Dispensation (Délivrance)
•	Validation des Ordonnances : Le pharmacien voit les ordonnances prescrites par les médecins en temps réel.
•	Dispensation : Validation de la sortie des produits. Le système déduit automatiquement les quantités du stock et lie la délivrance au dossier du patient pour la facturation.
________________________________________
💳 Module Facturation (Billing)
Transparence et Gestion Financière
Ce module centralise tous les actes posés (Consultations, Examens, Médicaments, Hospitalisation) pour générer une facturation précise.
1. Création de Factures
•	Facturation Automatique : Le système agrège les éléments du dossier (ex : 1 Consultation + 1 NFS + 5 jours d'hospitalisation) pour créer une facture brouillonne.
•	Tarification : Application automatique des prix définis par la structure ou par les conventions d'assurance.
2. Paiements et Recouvrement
•	Enregistrement des Paiements : Gestion des différents modes (Espèces, Mobile Money, Carte, Chèque).
•	Gestion des Avances : Pour les hospitalisations longues, suivi des acomptes versés par la famille.
•	Statuts : Suivi rigoureux des factures (En attente, Partiellement payée, Soldée, Annulée).
3. Statistiques Financières
•	Dashboard Financier : Visualisation du chiffre d'affaires, des encaissements réels et des créances en attente.
•	Rapports : Génération de rapports quotidiens ou mensuels pour la comptabilité de l'hôpital
Créer une Facture
1.	En-tête : Sélectionnez le patient et la date. Choisissez la Devise (FC, USD, etc.).
2.	Ajout de lignes : Cliquez sur "Ajouter une ligne".
3.	Détails des actes :
•	Type : Choisissez s'il s'agit d'une Consultation, d'un Examen, de Pharmacie ou d'un Acte de chirurgie.
•	Description : Libellé clair (ex : Consultation Spécialisée Neurologie).
•	Prix & TVA : Saisissez le prix unitaire. Le Total TTC se calcule en bas de page.
4.	Conditions : Ajoutez des notes sur les délais de paiement si nécessaire.
5.	Finalisation : Cliquez sur "Créer la facture". Elle est maintenant prête à être payée.
________________________________________
TIP
Le saviez-vous ? La plupart des formulaires MediQora supportent la touche "Tab" pour passer d'un champ à l'autre sans utiliser la souris, ce qui accélère considérablement la saisie pour les services d'accueil et d'urgence.

________________________________________
TIP
Optimisation du Flux : Lorsqu'un infirmier valide l'administration d'un médicament coûteux, le module de facturation peut être configuré pour l'ajouter automatiquement à la facture du patient, évitant ainsi les oublis de facturation en fin de séjour.
 Dispensation de Médicaments
C'est ici que vous validez la sortie des médicaments du stock.
1.	Patient : Sélectionnez le patient qui reçoit le traitement.
2.	Lignes de dispensation : Cliquez sur "Ajouter un médicament".
3.	Saisie du produit : Tapez le nom (ex : Paracétamol). Le système affiche le stock restant.
4.	Quantité & Posologie : Indiquez combien d'unités sont données et rappelez la posologie (ex : 1 comp 3x/jour) pour l'étiquette de dispensation.
5.	Validation : Cliquez sur "Créer la dispensation" pour mettre à jour le stock et la facture du patient.
________________________________________
5. Module Facturation (Billing) : Créer une Facture
1.	En-tête : Sélectionnez le patient et la date. Choisissez la Devise (FC, USD, etc.).
2.	Ajout de lignes : Cliquez sur "Ajouter une ligne".
3.	Détails des actes :
•	Type : Choisissez s'il s'agit d'une Consultation, d'un Examen, de Pharmacie ou d'un Acte de chirurgie.
•	Description : Libellé clair (ex : Consultation Spécialisée Neurologie).
•	Prix & TVA : Saisissez le prix unitaire. Le Total TTC se calcule en bas de page.
4.	Conditions : Ajoutez des notes sur les délais de paiement si nécessaire.
5.	Finalisation : Cliquez sur "Créer la facture". Elle est maintenant prête à être payée.
________________________________________
TIP
Le saviez-vous ? La plupart des formulaires MediQora supportent la touche "Tab" pour passer d'un champ à l'autre sans utiliser la souris, ce qui accélère considérablement la saisie pour les services d'accueil et d'urgence.
 Module Planning (Schedule) : L'Emploi du Temps du Staff
Ce module permet de définir qui travaille, où et quand.
A. Création d'un Planning (Assignement)
1.	Staff : Sélectionnez le membre du personnel.
2.	Période : Définissez la date de début et de fin de l'affectation.
3.	Type d'affectation : Choisissez entre Garde, Consultation, Bloc, ou Administratif.
4.	Département : Affectez le staff à une unité spécifique (ex : Urgences).
B. Planning Périodique et Rotations (Avancé)
Pour gagner du temps, utilisez le formulaire "Planning Périodique" :
•	Modèle de rotation : Définissez un cycle (ex : 2 jours de garde, 2 jours de repos).
•	Génération automatique : Le système remplit l'agenda sur plusieurs mois en suivant ce modèle.
C. Blocs Opératoires (Surgical Blocks)
Spécifiquement pour les chirurgiens :
•	Saisie : Réservez une salle et un créneau pour une vacation opératoire.
•	Équipe : Listez les assistants et anesthésistes prévus.
________________________________________
2. Module Rendez-vous (Appointements)
Le module de prise de rendez-vous assure la fluidité de l'accueil.
Remplissage du formulaire de Rendez-vous
1.	Patient : Recherchez un patient existant ou créez-en un rapidement.
2.	Médecin : Sélectionnez le praticien souhaité.
3.	Créneau (Slot) : Choisissez la date et l'heure. Le système vérifie automatiquement les conflits d'horaire (si le médecin est déjà occupé ou n'est pas de planning).
4.	Motif : Précisez l'objet du RDV (ex : Contrôle post-op, Première consultation).
5.	Statut : Gérez le cycle de vie du RDV (Programmé, Confirmé, Arrivé, Annulé).
________________________________________
💎 Gestion de l'Abonnement et Quotas
Piloter vos capacités et services IA
En tant qu'administrateur de la structure, vous gérez vos ressources et votre consommation de services.
________________________________________
1. Suivi des Quotas (Usage)
MediQora fonctionne avec un système de quotas basés sur votre plan d'abonnement.
•	Indicateurs visuels : Une barre de progression (QuotaProgressBar) vous montre la consommation de :
•	Nombre de Consultations par mois.
•	Nombre d'Hospitalisations actives.
•	Nombre de Membres du Staff autorisés.
•	Alertes : Le bandeau "QuotaAlertBanner" s'affiche en orange (proche de la limite) ou en rouge (limite atteinte).
________________________________________
2. Options IA (Assistant Médical)
•	Jetons IA : L'utilisation de l'Assistant de Consultation et de Suivi d'Hospitalisation consomme des unités d'analyse IA.
•	Recharge : Vous pouvez acheter des packs d'analyses supplémentaires directement depuis le module "Abonnement".
________________________________________
3. Gestion du Plan (Subscription Management)
•	Sélection de Plan : Comparez les offres (Basic, Pro, CHU) et changez de forfait en un clic.
•	Facturation Structure : Accédez à l'historique de vos factures d'abonnement et gérez vos moyens de paiement.
________________________________________
IMPORTANT
Le Schedule Gâte : Si votre quota de plannings est dépassé, certaines fonctionnalités de création peuvent être temporairement verrouillées. Le système vous proposera alors de passer au forfait supérieur pour débloquer vos opSécurité et Gestion des Accès (RBAC)
Protection des données et Hiérarchie Hospitalière
MediQora utilise un système de contrôle d'accès basé sur les rôles (RBAC) strictement aligné sur l'organisation réelle d'une structure de santé.
________________________________________
1. La Hiérarchie des Rôles (StaffRole)
Chaque membre du personnel possède un seul rôle actif à la fois, garantissant une responsabilité claire et une traçabilité sans faille.
🏛️ Direction et Administration
•	ADMIN_HOPITAL : Gestionnaire administratif. Accès total au staff, à la configuration de la structure et aux audits.
•	MEDECIN_DIRECTEUR : Responsable médical suprême. Accès à toutes les données cliniques, statistiques et droit de "Break-Glass" (Accès d'urgence).
👨‍⚕️ Équipe Médicale (Médecins)
1.	MEDECIN_CHEF_SERVICE : Gère un département spécifique. Supervise le staff médical de son unité.
2.	MEDECIN_SUPERVISEUR : Senior qui valide les traitements et encadre les plus jeunes.
3.	MEDECIN_SIMPLE : Praticien traitant. Gère ses patients assignés, prescrit et demande des examens.
4.	MEDECIN_STAGIAIRE : Accès limité en lecture seule ou rédaction de brouillons (Drafts) soumis à validation.
👩‍⚕️ Équipe de Soins (Infirmiers)
1.	INFIRMIER_CHEF : Coordination générale des soins et gestion du planning infirmier.
2.	INFIRMIER_SUPERVISEUR : Surveille l'exécution des plans de soins complexes.
3.	INFIRMIER_SIMPLE : Administration des soins, prise des constantes et suivi quotidien.
4.	INFIRMIER_STAGIAIRE : Apprentissage sous supervision, accès restreint aux dossiers.
🧪 Services de Support
•	PHARMACIEN : Gestion des stocks, validation des prescriptions et dispensation.
•	LABORANTIN : Gestion des prélèvements et saisie des résultats d'analyses.
•	SECRETAIRE : Accueil, prise de rendez-vous et mise à jour des informations administratives du patient.
________________________________________
2. Portée des Rôles (Rôle Scope)
Un rôle n'est pas seulement un titre, il a une portée définie pour limiter l'accès au strict nécessaire :
•	GLOBAL : Accès à toute la structure (ex : Admin, Directeur).
•	DEPARTMENT : Accès limité à un service précis (ex : Pédiatrie, Chirurgie).
•	TEMPORARY : Accès limité dans le temps (ex : Remplaçant, Garde de nuit).
•	PROJECT : Accès lié à une mission spécifique (ex : Campagne de vaccination).
________________________________________
3. Les Règles d'Or de la Sécurité
IMPORTANT
Règle de l'Unique Rôle Contrairement à d'autres systèmes, MediQora interdit le cumul de rôles actifs pour une même personne (ex : on ne peut pas être à la fois Secrétaire et Infirmier). Pour changer de fonction, l'ancien rôle doit être révoqué avant d'assigner le nouveau.
•	Temporalité Stricte : Chaque rôle possède une date de début et de fin. Le système révoque automatiquement l'accès dès que la date de fin est atteinte.
•	Traçabilité de l'Assignation : Le système enregistre qui a attribué le rôle, quand et pour quel motif (Assignement Reason).
•	Audit RGPD : Toute modification de rôle est historisée physiquement en base de données pour répondre aux exigences légales de protection des données de santé.
________________________________________
4. Accès d'Urgence (Break-Glass) 🚨
En cas de force majeure, les rôles de direction (MEDECIN_DIRECTEUR, ADMIN_HOPITAL) peuvent outrepasser les blocages habituels. Cette action est l'acte le plus surveillé du système et déclenche une alerte immédiate auprès de l'équipe de
Rations.
📊 Matrice des Droits par Module
Rôles / Modules	👤 Patients & Consult.	🏥 Hospit. & Chirurgie	💉 Soins (Nurse)	💊 Pharmacie	🧪 Labo	💳 Facturation	👨‍⚕️ Gestion Staff
ADMIN_HOPITAL	Lecture seule	Lecture seule	Lecture seule	Stock seul	Lecture seule	Total	Total
MEDECIN_DIRECTEUR	Total	Total	Supervision	Lecture	Lecture	Stats	Total
MEDECIN_CHEF	Total (Service)	Total (Service)	Supervision	Lecture	Lecture	—	Service
MEDECIN_SIMPLE	Saisie / Modif	Saisie / Modif	Lecture	Prescription	Demande	—	—
MEDECIN_STAGIAIRE	Lecture / Draft	Lecture / Draft	Lecture	—	—	—	—
INFIRMIER_CHEF	Lecture	Lecture	Total	Demande	Lecture	—	Service
INFIRMIER_SIMPLE	Lecture	Suivi	Saisie / Modif	—	—	—	—
PHARMACIEN	—	—	—	Total	—	—	—
LABORANTIN	—	—	—	—	Total	—	—
SECRETAIRE	Admin Patient	RDV	—	—	—	Saisie / Modif	—
________________________________________
🗝️ Légende des droits :
•	Total : Peut créer, lire, modifier, supprimer et valider.
•	Saisie / Modif : Peut créer et modifier ses propres saisies.
•	Supervision : Peut valider les actes des autres membres.
•	Lecture / Draft : Peut lire ou préparer un brouillon (doit être validé par un senior).
•	Service : Droits limités uniquement aux membres ou patients de son propre service/département.
•	— : Aucun accès à ce module.
________________________________________
TIP
Le saviez-vous ? Si un utilisateur tente d'accéder à un module pour lequel il n'a pas de permission (par exemple, un secrétaire essayant d'ouvrir une consultation médicale), le système affiche automatiquement une alerte de sécurité et bloque l'affichage des données. Chaque tentative d'accès non autorisé est enregistrée dans le journal d'audit pour la direction.

