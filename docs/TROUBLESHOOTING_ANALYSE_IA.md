# 🔧 Troubleshooting - Analyse IA

## ⚠️ Erreur 500 sur `/hospitalization-followup/analyze/:id`

### Causes Possibles

#### 1. Clé API OpenAI Manquante ou Invalide

**Symptôme :**
```
Error 500: Internal Server Error
POST /hospitalization-followup/analyze/1
```

**Vérification :**
```bash
# Vérifier si la clé est dans .env
cat .env | grep OPENAI_API_KEY

# Devrait afficher :
# OPENAI_API_KEY=sk-...
```

**Solution :**
```env
# Ajouter dans .env
OPENAI_API_KEY=sk-votre-cle-api-ici
OPENAI_MODEL=gpt-5-mini
OPENAI_BASE_URL=https://api.openai.com/v1
```

Puis redémarrer :
```bash
npm run start:dev
```

#### 2. Logs Backend pour Identifier l'Erreur

**Avec les nouveaux logs ajoutés, vous verrez :**

```bash
# Si le suivi est trouvé
🧠 Début de l'analyse IA pour le suivi 1
✅ Suivi 1 récupéré

# Si l'hospitalisation est trouvée
✅ Hospitalisation associée trouvée

# Pendant la génération
📊 Génération de l'analyse IA contextuelle...

# Si succès
✅ Analyse IA générée avec succès
💾 Analyse IA sauvegardée pour le suivi 1

# Si erreur
❌ Erreur lors de la génération de l'analyse IA: [détails]
```

#### 3. Service OpenAI Non Initialisé

**Cause :** Le `ConfigService` ne trouve pas la clé API

**Vérification dans les logs :**
```bash
# Chercher dans les logs backend
grep "OPENAI_API_KEY not found" logs/*

# Ou vérifier au démarrage
[Nest] WARN [OpenAIService] OPENAI_API_KEY not found in environment variables
```

**Solution :**
Le système devrait automatiquement basculer sur le mode de secours (règles).

#### 4. Erreur de Parsing JSON (GPT-5-mini)

**Symptôme :**
```
Error parsing JSON response
Failed to parse AI response as JSON
```

**Cause :** GPT-5-mini a retourné une réponse mal formatée

**Solution :** Le système devrait automatiquement utiliser le fallback

---

## ✅ Solutions Rapides

### Solution 1 : Vérifier la Configuration

```bash
# 1. Vérifier .env
cat .env

# 2. Vérifier que les variables sont chargées
# Dans app.module.ts ou main.ts, vérifier ConfigModule

# 3. Redémarrer le serveur
npm run start:dev
```

### Solution 2 : Tester l'Endpoint Manuellement

```bash
# Avec curl (Windows PowerShell)
$token = "votre-token-jwt"
$headers = @{"Authorization" = "Bearer $token"}

Invoke-RestMethod -Uri "http://localhost:3000/api/hospitalization-followup/analyze/1" -Method Post -Headers $headers
```

### Solution 3 : Forcer le Mode de Secours

Si OpenAI ne fonctionne pas, le système utilise automatiquement le mode de secours (règles).

**Pour tester le mode de secours :**
```typescript
// Dans followup-ia.service.ts, ligne ~205
if (!this.openAIService.isAvailable()) {
  this.logger.warn('OpenAI service not available, using rule-based analysis');
  return this.analyzeWithRules(context, hospitalization); // ← Mode secours
}
```

Le mode de secours fonctionne toujours, même sans OpenAI.

---

## 🐛 Debugging Avancé

### Logs Détaillés Ajoutés

Le système log maintenant chaque étape :

```typescript
// Dans analyzeExistingFollowup()
this.logger.log(`🧠 Début de l'analyse IA pour le suivi ${followupId}`);
this.logger.log(`✅ Suivi ${followupId} récupéré`);
this.logger.log(`📊 Génération de l'analyse IA contextuelle...`);
this.logger.log(`✅ Analyse IA générée avec succès`);
this.logger.log(`💾 Analyse IA sauvegardée pour le suivi ${followupId}`);
```

### Chercher les Erreurs

```bash
# Dans le terminal backend, chercher :
- "❌ Erreur"
- "Error generating AI analysis"
- "OPENAI_API_KEY not found"
- "Failed to parse AI response"
```

---

## 📊 Test de l'Analyse IA

### Test Complet

1. **Créer un suivi d'hospitalisation**
   ```
   - Remplir le formulaire
   - Cliquer "Enregistrer"
   - Vérifier que le suivi est créé (ID reçu)
   ```

2. **Vérifier la génération automatique**
   ```
   - Observer les logs backend
   - Le système devrait appeler automatiquement /analyze/:id
   ```

3. **Vérifier l'affichage**
   ```
   - L'analyse IA devrait s'afficher dans le formulaire
   - Scroll automatique vers la section
   - Badge "✓ Généré" visible
   ```

### Test Manuel de l'Endpoint

```bash
# PowerShell
$token = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
$headers = @{
  "Authorization" = "Bearer $token"
  "Content-Type" = "application/json"
}

Invoke-RestMethod `
  -Uri "http://localhost:3000/api/hospitalization-followup/analyze/1" `
  -Method Post `
  -Headers $headers `
  -Verbose
```

---

## 🔍 Checklist de Vérification

- [ ] `OPENAI_API_KEY` présente dans `.env`
- [ ] Backend redémarré après ajout de la clé
- [ ] Module `OpenAIModule` importé dans `HospitalizationModule`
- [ ] Service `FollowUpIAService` injecté dans le controller
- [ ] Endpoint `POST /hospitalization-followup/analyze/:id` accessible
- [ ] Le suivi à analyser existe en DB
- [ ] L'hospitalisation associée existe en DB
- [ ] Logs backend affichent les étapes de l'analyse

---

## 💡 Mode de Secours (Fallback)

Si OpenAI ne fonctionne pas, le système utilise **automatiquement** un système d'analyse basé sur des règles :

- ✅ Analyse des signes vitaux
- ✅ Détection des tendances
- ✅ Recommandations basées sur protocoles
- ✅ Alertes selon seuils médicaux

**Le système fonctionne TOUJOURS, avec ou sans OpenAI !**

---

## 📞 Support

Si le problème persiste :

1. **Vérifier les logs backend** (terminal)
2. **Vérifier les logs frontend** (console navigateur)
3. **Tester l'endpoint manuellement** (curl/Postman)
4. **Vérifier la configuration** (.env)

**Note :** Les logs détaillés permettent maintenant d'identifier précisément où l'erreur se produit.






