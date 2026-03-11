# ⚠️ RESTAURATION REQUISE: user.service.ts

Le fichier `src/user/user.service.ts` a été accidentellement écrasé lors de l'application des patches.

## 🔧 RESTAURATION

### Option 1: Depuis Git (recommandé)
```bash
git checkout HEAD -- src/user/user.service.ts
```

### Option 2: Ajout manuel de la méthode

Ajouter la méthode suivante **après** la méthode `resetPassword` (vers la ligne 256):

```typescript
  /**
   * Vérifie si un token JWT est révoqué
   * ✅ CRITIQUE #8: Vérification de révocation des tokens
   * @param userId ID de l'utilisateur
   * @param jti JWT ID du token
   * @returns true si le token est révoqué
   */
  async isTokenRevoked(userId: number, jti: string): Promise<boolean> {
    try {
      const user = await this.userRepo.findOne({
        where: { id: userId },
        select: ['id', 'revokedRefreshTokenJtis', 'currentRefreshTokenJti'],
      });

      if (!user) {
        return true; // Utilisateur inexistant = token invalide
      }

      // Vérifier si le jti est dans la liste des tokens révoqués
      return (user.revokedRefreshTokenJtis || []).includes(jti);
    } catch (error) {
      this.logger.error('Erreur lors de la vérification de révocation:', error);
      return true; // En cas d'erreur, considérer comme révoqué (fail-secure)
    }
  }
```

### Option 3: Utiliser le patch

```bash
git apply patches/critique-8-token-revocation.patch
```

---

**⚠️ IMPORTANT:** Ne pas merger sans restaurer ce fichier !

