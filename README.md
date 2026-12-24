# AIB Management System

Plateforme de gestion pour l’Académie Internationale de Beauté. Le dépôt était vide lors de l’initialisation.

## Les cinq sections principales

1. Inscriptions : élève et coordonnées, création inline des formations, date, facture et éventuel versement initial.
2. Candidates : liste, paiements cumulés, solde et fiche éditable.
3. Formatrices : profils, spécialités, formations enseignées et planning.
4. Emploi du temps : semaine, créneaux fixes, capacité de six, affectation, modification et annulation.
5. Facturation : facture PDF, historique des versements et reçu par paiement.

La navigation principale expose uniquement ces cinq sections.

## Architecture cible

- **Interface** : Next.js App Router, TypeScript strict, Tailwind CSS, configuration shadcn/ui, composants accessibles et Lucide.
- **API** : routes serveur Next.js avec validation Zod et autorisation RBAC côté serveur.
- **Données** : MySQL/MariaDB + Prisma. Hostinger Web/Cloud expose une base MariaDB compatible avec le provider Prisma `mysql`. Les opérations financières et administratives seront auditées.
- **Identité** : sessions sécurisées, rôles et permissions explicites; aucun rôle ne donne accès aux données par défaut.
- **Fichiers** : stockage objet privé, métadonnées en base, contrôles de type/taille et liens temporaires.
- **Rapports** : agrégats côté serveur, exports PDF/XLSX; aucune intégration externe ne sera simulée.

### Domaines et relations

`User` appartient à des rôles; `Candidate` possède plusieurs `Enrollment` vers `Course` et peut ensuite être reliée à un `Student`; `Course` et `Event` se lient aux `Trainer` par affectations; `EmploymentSession` relie formatrice, formation, date et créneau; `SessionAssignment` relie une séance à la candidate et à son inscription; `Attendance` suit une affectation précise; `Company` publie des `JobOffer`, les diplômées déposent des `JobApplication`; `Payment` et `Invoice` se rattachent à une inscription ou participation; `Certificate` est émis après validation du parcours; `Document` référence un propriétaire métier; `CRMActivity`, `Task`, `Notification` et `AuditLog` couvrent le suivi transversal.

Les clés utilisent des identifiants stables, les références métier uniques (numéro de facture/certificat), des clés étrangères et des index sur statuts, dates, email et relations de recherche. Les données financières sont conservées et corrigées par écritures compensatoires; suppression logique pour les dossiers nécessitant une conservation.

### Phasage

1. Analyse et architecture — terminées (projet initial vide; architecture cible ci-dessus).
2. Design system, navigation responsive et dashboard — socle initial livré.
3. Schéma MySQL/MariaDB/Prisma, rôles/permissions RBAC, connexion et protection de routes — fondations implémentées; contrôles de session avancés et workflows auditables restent à valider.
4. Candidatures — liste paginée, recherche, filtre de statut, contrôle des doublons e-mail/téléphone, inscription transactionnelle lors de la création et export XLSX; fiche détaillée, Kanban, archivage et historique de statut restent à faire.
5. Formatrices, formations, événements et planification — modèles des inscriptions réelles, formatrices disponibles, séances et affectations; API de capacité transactionnelle, déplacement/annulation, notifications et portails candidat/formatrice ajoutés. Les migrations MySQL/MariaDB et le scénario de seed sont fournis; ils n’ont pas été appliqués faute d’instance locale.
6. Entreprises, offres et recrutement.
7. Paiements, facturation et dépenses.
8. Certifications et documents.
9. CRM, notifications et rapports.
10. Durcissement sécurité, tests, optimisation et documentation opérationnelle.


### Connexion Hostinger MySQL / MariaDB

1. Dans Hostinger, ouvre **Websites → Manage site → Databases**, crée une base et son utilisateur, puis récupère le nom, l’utilisateur, le mot de passe et l’hôte depuis **Connection**.
2. Pour une application Node déployée sur le même hébergement, utilise l’hôte `127.0.0.1` et le port 3306 dans `DATABASE_URL` (Hostinger documente cette forme pour Prisma).
3. Pour connecter ce dépôt depuis ton ordinateur, active **External connections** pour la base et autorise uniquement l’adresse IP publique utilisée par ta connexion. Hostinger utilise le port 3306 pour les accès MySQL distants. Le nom exact du serveur et les identifiants dépendent de ton compte.
4. Mets la chaîne complète dans `.env.local` en local ou dans les variables secrètes de l’application hébergée. Ne partage pas le mot de passe ici et ne commit pas `.env.local`.
5. Avec `DATABASE_URL` configurée, lance `npm run db:generate`, puis `npm run db:deploy` sur la base de production neuve. `npm run db:migrate` est réservé au développement. Lance le seed initial une seule fois avec les variables bootstrap configurées.

Format de chaîne attendu : `mysql://UTILISATEUR:MOT_DE_PASSE@HOTE:3306/NOM_DE_BASE`. Encode les caractères spéciaux du mot de passe comme dans une URL.

### Déploiement de cette application sur Hostinger

Le dépôt est une application Next.js avec SSR, API serveur et Prisma : déploie-la comme **Node.js Web App**, pas comme site statique. Hostinger propose Next.js dans ses presets et prend en charge Node 20, 22 et 24. Choisis Node **22.x** pour ce projet.

Dans Hostinger, importe la branche `main` de ce dépôt et règle :

- Framework : `Next.js`
- Package manager : `npm`
- Build command : `npm run hostinger:build`
- Start command : `npm run start`
- Root directory : la racine du dépôt

`hostinger:build` applique les migrations Prisma, crée les rôles de base et l’administrateur initial si les variables bootstrap sont renseignées, puis compile Next.js. Il faut créer la base et ajouter les variables d’environnement dans Hostinger **avant le premier build**. Prisma CLI et `tsx` sont des dépendances de production, leurs versions sont fixées, et `postinstall` génère Prisma Client.

Les variables requises sont documentées dans [`.env.hostinger.example`](.env.hostinger.example). Dans Hostinger, crée ces clés (sans commiter les vraies valeurs) :

```dotenv
DATABASE_URL=mysql://UTILISATEUR:MDP_URL_ENCODE@127.0.0.1:3306/NOM_BASE
NEXTAUTH_URL=https://votre-domaine.tld
NEXTAUTH_SECRET=secret_aleatoire_long
BOOTSTRAP_ADMIN_EMAIL=admin@votre-domaine.tld
BOOTSTRAP_ADMIN_PASSWORD=mot_de_passe_unique_de_16_caracteres_ou_plus
AIB_DEMO_MODE=false
AIB_SEED_DEMO_DATA=false
```

Pour `DATABASE_URL`, Hostinger affiche l’hôte, le port, le nom de base et l’utilisateur dans **Websites → Manage site → Databases → ta base → Connection**. Pour l’application sur le même hébergement, l’hôte conseillé par les consignes Prisma Hostinger est `127.0.0.1`, port `3306`. Encode les caractères spéciaux du mot de passe pour leur usage dans une URL.

Génère un secret sans le partager : `openssl rand -base64 32`. `NEXTAUTH_URL` doit être l’URL HTTPS finale (ou l’URL temporaire Hostinger au premier lancement). Le mot de passe admin doit faire au moins 16 caractères et ne pas dépasser 72 octets UTF-8. Après le premier déploiement réussi, vérifie la connexion admin puis retire `BOOTSTRAP_ADMIN_EMAIL` et `BOOTSTRAP_ADMIN_PASSWORD` des variables Hostinger; garde-les dans un gestionnaire de secrets si tu en as besoin pour une restauration.

Le fichier `.env.hostinger.example` ne contient que des valeurs fictives; ne remplace pas ces placeholders par des secrets dans Git. Les variables réelles se saisissent dans Hostinger. Les changements poussés sur la branche reliée déclenchent le redéploiement automatique si cette option est activée.

**Emploi** garde une ligne par offre et des colonnes séparées (entreprise, poste, lieu, contrat, salaire, places, compétences, échéance, candidatures). Le statut suit l’activation, l’échéance et les places restantes. L’espace dédié permet de créer une offre, changer sa disponibilité, ajuster places/échéance, suivre les étapes des candidatures et exporter le registre XLSX.

## Démarrage

Node.js 20+ requis. `npm install`, copier `.env.example` vers `.env.local`, renseigner la chaîne MySQL dans `DATABASE_URL`, `NEXTAUTH_SECRET` (au moins 32 octets aléatoires) et les deux variables `BOOTSTRAP_ADMIN_*`, puis lancer `npm run db:generate`, `npm run db:migrate`, `npm run db:seed` et `npm run dev`. Le compte initial n’est créé que si les deux variables bootstrap sont configurées; son mot de passe doit faire au moins 16 caractères et au plus 72 octets. Supprimer les secrets bootstrap de l’environnement après l’initialisation. Le dashboard utilise encore des données de démonstration. Le schéma cible MySQL/MariaDB; les migrations et les workflows DB réels nécessitent une instance accessible; la plateforme n’est pas prête pour la production.

Pour l’aperçu sans base, un mode de démonstration facultatif accepte `AIB_DEMO_MODE=true` uniquement sous `NODE_ENV=development`, avec `AIB_DEMO_EMAIL` et `AIB_DEMO_PASSWORD`. Il donne accès aux données visuelles du dashboard; il est refusé en production et ne remplace pas un compte stocké en base.

Avec une base locale migrée, `AIB_SEED_DEMO_DATA=true`, `AIB_DEMO_TRAINER_PASSWORD` et `AIB_DEMO_CANDIDATE_PASSWORD` (16 à 72 octets) activent un scénario Glass Skin : Sarah, Amira, six candidates dans le créneau du matin, une septième non affectée et un créneau d’après-midi libre. Ces identifiants ne sont créés que par la commande de seed en environnement non-production.

Après migration et seed, `npm run db:verify` vérifie les règles du scénario dans la base (capacité, chevauchement, formatrice, déplacement, annulation, concurrence et rôles). `npm test` vérifie les règles de statut/capacité sans base de données.

Les modules métier sont accessibles sous `/modules/{slug}`. Inscriptions crée une fiche candidate si nécessaire, l’inscription, la facture et le versement initial dans une transaction; les attestations et reçus se téléchargent en PDF. Candidates affiche les coordonnées et la situation de paiement. Formatatrices permet de créer une fiche et de l’associer aux formations; `/seances` permet de créer et gérer les créneaux et affectations. Emploi a une page dédiée pour créer/modifier les offres, suivre les candidatures et exporter le registre. Plusieurs autres modules ont encore besoin de workflows métier complets. Le module Candidates garde son endpoint XLSX.

Les dépendances installées couvrent le socle demandé : Prisma/MySQL/MariaDB, Auth.js, Zod, Tailwind/shadcn, Recharts, PDF, XLSX, stockage S3, formulaires, notifications, i18n et icônes. Plusieurs ne sont pas encore utilisées dans les workflows; leur présence ne signifie pas que ces intégrations sont déjà configurées.
