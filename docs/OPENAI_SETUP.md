# Configuration OpenAI pour l'Analyse IA

## Vue d'ensemble

Le système utilise GPT-4o-mini (ou gpt-5-mini si disponible) pour générer des analyses IA contextuelles des suivis d'hospitalisation. L'IA analyse l'historique complet du patient, les signes vitaux, et génère des recommandations personnalisées.

## Configuration

### 1. Obtenir une clé API OpenAI

1. Créez un compte sur [OpenAI Platform](https://platform.openai.com/)
2. Accédez à [API Keys](https://platform.openai.com/api-keys)
3. Créez une nouvelle clé API et copiez-la

### 2. Configurer les variables d'environnement

Ajoutez les variables suivantes dans votre fichier `.env` :

```env
# Clé API OpenAI (OBLIGATOIRE pour activer l'IA)
OPENAI_API_KEY=sk-votre-cle-api-ici

# Modèle à utiliser (gpt-4o-mini recommandé pour le meilleur rapport qualité/prix)
OPENAI_MODEL=gpt-4o-mini

# URL de base de l'API (optionnel, utilise l'URL par défaut d'OpenAI)
OPENAI_BASE_URL=https://api.openai.com/v1
```

### 3. Modèles disponibles

- `gpt-4o-mini` : Recommandé - Rapide, économique, performant
- `gpt-4o` : Plus puissant mais plus coûteux
- `gpt-4-turbo` : Ancien modèle, toujours valide
- `gpt-3.5-turbo` : Plus économique mais moins précis

## Fonctionnalités

### Analyse Contextuelle

L'IA analyse automatiquement :

1. **Historique d'hospitalisation**
   - Motif d'admission
   - Diagnostic initial
   - Traitement initial
   - Durée d'hospitalisation

2. **Tous les suivis précédents**
   - Observations médicales
   - Signes vitaux à chaque suivi
   - Traitements administrés
   - Évolutions antérieures

3. **État actuel du patient**
   - Nouvelles observations
   - Signes vitaux actuels
   - Traitement en cours

### Analyse générée

L'IA fournit :

- **Synthèse globale** : Résumé narratif de la situation
- **Évaluation** :
  - Gravité : FAIBLE, MODEREE, ELEVEE, CRITIQUE
  - Urgence : AUCUNE, FAIBLE, MODEREE, ELEVEE
  - Évolution : AMELIORATION, STABLE, DETERIORATION, CRITIQUE
- **Recommandations** : Actions à entreprendre
- **Alertes** : Points d'attention prioritaires
- **Examens recommandés** : Examens médicaux suggérés
- **Surveillance particulière** : Éléments à surveiller
- **Contexte historique** : Vue d'ensemble de l'hospitalisation

## Fallback et Sécurité

### Mode de secours

Si la clé API n'est pas configurée ou si l'API OpenAI est indisponible, le système bascule automatiquement sur un **système d'analyse basé sur des règles** :

- Analyse des signes vitaux selon des seuils médicaux standards
- Détection des tendances d'évolution
- Recommandations basées sur des protocoles prédéfinis

### Logs et Monitoring

Le système log automatiquement :
- Les erreurs d'appel à l'API
- Les basculements vers le mode de secours
- Les avertissements de configuration

Consultez les logs backend pour le debugging :
```bash
# Voir les logs en temps réel
npm run start:dev

# Rechercher les logs OpenAI
grep "OpenAI" logs/*.log
```

## Coûts et Limites

### Estimation des coûts (GPT-4o-mini)

- Prix : ~$0.15 / 1M tokens d'entrée, ~$0.60 / 1M tokens de sortie
- Coût moyen par analyse : **< $0.01**
- 1000 analyses ≈ $5-10

### Optimisations implémentées

- Utilisation de GPT-4o-mini (le plus économique)
- Température basse (0.3) pour réponses cohérentes
- Limitation des tokens (3000 max)
- Mode JSON pour réponses structurées (réduit les tokens)
- Historique limité aux 3 derniers suivis en détail

### Limites de débit

OpenAI impose des limites selon votre tier :
- Tier 1 (Free) : 3 RPM (requests per minute)
- Tier 2 : 50 RPM
- Tier 3 : 3,500 RPM

Le système gère automatiquement les erreurs de rate limit avec le fallback.

## Sécurité

### Bonnes pratiques

1. **Ne jamais commiter** la clé API dans le code
2. Utiliser des **variables d'environnement** uniquement
3. Restreindre l'accès à la clé API (permissions OpenAI)
4. Monitorer l'utilisation sur le dashboard OpenAI
5. Définir des **spending limits** sur votre compte OpenAI

### Rotation des clés

Changez régulièrement votre clé API :
1. Créez une nouvelle clé sur OpenAI Platform
2. Mettez à jour `OPENAI_API_KEY` dans `.env`
3. Redémarrez le serveur backend
4. Supprimez l'ancienne clé sur OpenAI Platform

## Dépannage

### L'IA ne fonctionne pas

1. Vérifiez que `OPENAI_API_KEY` est définie dans `.env`
2. Vérifiez les logs backend pour les erreurs
3. Testez la clé API directement sur OpenAI Playground
4. Vérifiez votre crédit OpenAI
5. Vérifiez les limites de débit

### Erreurs fréquentes

**"OpenAI service not available"**
- La clé API n'est pas configurée
- Le système utilise le mode de secours

**"Failed to generate AI response"**
- Problème de connexion à l'API OpenAI
- Clé API invalide ou expirée
- Limite de débit atteinte

**"Failed to parse AI response as JSON"**
- Le modèle a renvoyé une réponse mal formatée
- Problème rare, le système réessaie automatiquement

## Support

Pour toute question ou problème :
1. Consultez les logs backend
2. Vérifiez la documentation OpenAI
3. Contactez l'équipe de développement

---

**Note** : Le système fonctionne sans OpenAI (avec le mode de secours basé sur des règles), mais l'analyse IA améliore significativement la qualité et la pertinence des recommandations médicales.






