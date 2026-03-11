# 🐛 Debug : La Requête N'Arrive Pas au Serveur

## Problème
Le log `[MIDDLEWARE] ⚡⚡⚡ REQUÊTE unified-login DÉTECTÉE` est **absent**, ce qui signifie que la requête n'arrive **PAS** au serveur NestJS.

## Corrections Appliquées

### 1. ✅ Middleware Express Très Tôt
Ajout d'un middleware Express **avant** tous les autres pour logger **TOUTES** les requêtes :
```typescript
app.use((req, res, next) => {
  if (req.url?.includes('unified-login')) {
    logger.log(`[EXPRESS-MIDDLEWARE] ⚡⚡⚡ REQUÊTE unified-login DÉTECTÉE AVANT TOUT`);
  }
  next();
});
```

### 2. ✅ CORS Simplifié et Loggé
- Log de toutes les origines
- Autorisation temporaire de toutes les origines en dev (pour debug)
- Handler explicite pour les requêtes OPTIONS (preflight)

### 3. ✅ Helmet Désactivé Temporairement
Les politiques CORS strictes de Helmet ont été désactivées temporairement :
- `crossOriginEmbedderPolicy: false`
- `crossOriginOpenerPolicy: false`
- `crossOriginResourcePolicy: false`

## Logs à Chercher Maintenant

### Si la requête arrive :
```
[EXPRESS-MIDDLEWARE] ⚡⚡⚡ REQUÊTE unified-login DÉTECTÉE AVANT TOUT
[EXPRESS-MIDDLEWARE] Method: POST, URL: /api/auth/unified-login
[CORS] Requête avec origin: http://localhost:5173
[CORS] ✅ Origin http://localhost:5173 autorisé
[MIDDLEWARE] ⚡⚡⚡ REQUÊTE unified-login DÉTECTÉE
```

### Si la requête n'arrive toujours pas :
- ❌ Le problème est **AVANT** le serveur
- Causes possibles :
  1. **Problème de réseau** - Le client ne peut pas atteindre le serveur
  2. **Problème de port** - Le serveur n'écoute pas sur le bon port
  3. **Firewall** - Un firewall bloque la connexion
  4. **Proxy** - Un proxy bloque la requête
  5. **URL incorrecte** - La requête est envoyée à la mauvaise URL

## Tests à Effectuer

### 1. Vérifier que le Serveur Écoute

**Dans les logs au démarrage**, cherchez :
```
✅ AppMed listening on port 3000 in development mode
✅ Serveur démarré avec succès sur le port 3000
```

**Si absent** → Le serveur n'a pas démarré correctement

### 2. Tester avec curl (Bypass CORS)

```bash
curl -X POST http://localhost:3000/api/auth/unified-login \
  -H "Content-Type: application/json" \
  -d '{"email":"test@test.com","password":"test"}' \
  -v
```

**Le flag `-v` affichera** :
- Si la connexion est établie
- Les headers envoyés/reçus
- Le code de statut
- Le body de la réponse

**Si curl fonctionne mais pas le navigateur** → Problème CORS

**Si curl ne fonctionne pas** → Problème serveur/réseau

### 3. Tester l'Endpoint Health

```bash
curl http://localhost:3000/api/health
```

**Si ça fonctionne** → Le serveur répond, problème spécifique à unified-login

**Si ça ne fonctionne pas** → Le serveur ne répond pas du tout

### 4. Vérifier dans le Navigateur (F12)

**Onglet Network** :
- La requête apparaît-elle ?
- Quel est le statut ? (pending, failed, CORS error)
- Y a-t-il une requête OPTIONS (preflight) ?

**Console** :
- Y a-t-il des erreurs CORS ?
- Y a-t-il des erreurs de réseau ?

## Solutions selon le Problème

### Si curl fonctionne mais pas le navigateur :
→ **Problème CORS**
- Vérifiez l'origine dans la console du navigateur
- Vérifiez que l'origine est dans la liste autorisée
- Vérifiez que les headers sont corrects

### Si curl ne fonctionne pas :
→ **Problème serveur/réseau**
1. Vérifiez que le serveur est démarré
2. Vérifiez le port : `netstat -an | findstr :3000` (Windows)
3. Vérifiez les logs du serveur au démarrage
4. Vérifiez le firewall

### Si aucune requête n'apparaît dans les logs :
→ **Problème avant le serveur**
1. Vérifiez l'URL : `http://localhost:3000/api/auth/unified-login`
2. Vérifiez la méthode : `POST`
3. Vérifiez que le client envoie bien la requête
4. Testez avec Postman pour isoler le problème

## Prochaines Étapes

1. **Redémarrez le serveur** pour appliquer les changements
2. **Tentez une connexion** et regardez les logs
3. **Testez avec curl** pour isoler le problème
4. **Partagez** :
   - Les logs du serveur (surtout au démarrage)
   - Le résultat de `curl -v`
   - Les erreurs dans la console du navigateur (F12)

