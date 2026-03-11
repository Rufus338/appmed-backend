# Authentification Indépendante du Staff

## Résumé des modifications

Le module staff a été modifié pour fonctionner de manière complètement indépendante du module auth. Le staff peut maintenant se connecter directement sans passer par les mécanismes d'authentification du module auth.

## Modifications apportées

### 1. Nouveau Guard JWT pour le Staff
- **Fichier**: `src/staff/guards/staff-jwt-auth.guard.ts`
- **Description**: Guard personnalisé qui vérifie les tokens JWT spécifiques au staff
- **Remplace**: `JwtAuthGuard` du module auth

### 2. Décorateur GetStaff amélioré
- **Fichier**: `src/staff/decorators/get-staff.decorator.ts`
- **Description**: Décorateur simplifié qui récupère les informations du staff connecté
- **Remplace**: `GetUser` du module auth

### 3. Contrôleur Staff mis à jour
- **Fichier**: `src/staff/staff.controller.ts`
- **Modifications**:
  - Utilisation de `StaffJwtAuthGuard` au lieu de `JwtAuthGuard`
  - Utilisation de `GetStaff` au lieu de `GetUser`
  - Adaptation des méthodes pour travailler avec les données du staff

### 4. Service Staff adapté
- **Fichier**: `src/staff/staff.service.ts`
- **Modifications**:
  - Méthode `create` adaptée pour recevoir les données du staff connecté
  - Plus de dépendance directe à l'objet User complet

### 5. Module Staff mis à jour
- **Fichier**: `src/staff/staff.module.ts`
- **Modifications**:
  - Ajout du `StaffJwtAuthGuard` aux providers et exports

## Comment utiliser la nouvelle authentification

### 1. Connexion du staff
```http
POST /staff/login
Content-Type: application/json

{
  "email": "medecin@hopital.com",
  "password": "motdepasse"
}
```

**Réponse**:
```json
{
  "access_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "staff": {
    "id": 1,
    "email": "medecin@hopital.com",
    "role": "MEDECIN",
    // autres informations du staff
  }
}
```

### 2. Utilisation du token pour les autres endpoints
```http
GET /staff
Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
```

## Structure du token JWT

Le token JWT généré pour le staff contient :
- `sub`: ID du membre du staff
- `role`: Rôle du staff (MEDECIN, SECRETAIRE, ADMIN_LOCAL, etc.)
- `userId`: ID de la structure (user) à laquelle appartient le staff

## Endpoints affectés

Tous les endpoints du staff utilisent maintenant l'authentification indépendante :
- `POST /staff` - Création d'un nouveau membre du staff (nécessite un staff admin connecté)
- `GET /staff` - Liste des membres du staff
- `PATCH /staff/:id` - Modification d'un membre du staff
- `DELETE /staff/:id` - Suppression d'un membre du staff
- `POST /staff/login` - Connexion (endpoint public)

## Avantages

1. **Indépendance complète** : Le module staff ne dépend plus du module auth
2. **Sécurité renforcée** : Tokens spécifiques au staff avec validation appropriée
3. **Maintenance simplifiée** : Logique d'authentification centralisée dans le module staff
4. **Flexibilité** : Possibilité d'ajouter des fonctionnalités spécifiques au staff sans affecter l'auth général

## Tests recommandés

1. Tester la connexion d'un staff
2. Vérifier que les endpoints protégés fonctionnent avec le nouveau token
3. S'assurer que les anciens tokens auth ne fonctionnent pas sur les endpoints staff
4. Tester les différents rôles de staff (MEDECIN, SECRETAIRE, ADMIN_LOCAL) 