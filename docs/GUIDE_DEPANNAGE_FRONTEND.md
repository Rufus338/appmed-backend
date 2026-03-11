# 🔧 Guide de Dépannage - Frontend Vide

## 📋 Problème
Le frontend affiche une page vide ou ne montre pas les détails des consultations dans la modal.

---

## ✅ Vérifications Préalables

### 1. **Les données sont bien présentes dans le backend**

Testez avec cette commande :
```powershell
$headers = @{ "Authorization" = "Bearer VOTRE_TOKEN" }
$response = Invoke-RestMethod -Uri "http://localhost:3000/api/transfers" -Method Get -Headers $headers
$latest = $response.data.outgoing | Sort-Object -Property id -Descending | Select-Object -First 1
Write-Host "ID: $($latest.id)"
Write-Host "Consultations: $($latest.sharedMedicalData.consultations.Count)"
```

✅ **Résultat attendu** : Consultations: 1 (ou plus)

---

## 🎯 Solutions par Ordre de Priorité

### Solution 1: Vider le Cache Complet

#### Option A: Mode Navigation Privée (RECOMMANDÉ)
1. Fermez tous les onglets de votre navigateur
2. Ouvrez une **fenêtre de navigation privée** :
   - Chrome/Edge : `Ctrl + Shift + N`
   - Firefox : `Ctrl + Shift + P`
3. Allez sur `http://localhost:5173/transfers`
4. Connectez-vous
5. Cherchez le **message le plus récent** (ID le plus élevé)
6. Cliquez sur **"Détails"**

#### Option B: Vider le Cache Manuel
1. Dans votre navigateur, appuyez sur `F12` pour ouvrir DevTools
2. Faites un **clic droit sur le bouton de rafraîchissement**
3. Sélectionnez **"Vider le cache et actualiser"**
4. OU appuyez sur **`Ctrl + Shift + R`** (Windows) / **`Cmd + Shift + R`** (Mac)

---

### Solution 2: Vérifier que vous regardez le BON message

❌ **Messages ID 1-8** : Peuvent avoir des données incomplètes
✅ **Message ID 9** : Dernier créé avec toutes les données

**Comment vérifier** :
1. Ouvrez `http://localhost:5173/transfers`
2. Regardez la liste des messages
3. Le message ID 9 a le sujet : **"🔒 CONFIDENTIEL - Dossier sans IA"**
4. Cliquez sur **"Détails"** de ce message spécifiquement

---

### Solution 3: Vérifier les Logs de Debug

1. Ouvrez la **Console du navigateur** (`F12`)
2. Allez dans l'onglet **"Console"**
3. Cliquez sur **"Détails"** d'un message
4. Vous devriez voir :
   ```
   📋 MessageDetailsModal - Message: {...}
   📋 sharedMedicalData: {...}
   📋 Consultations: [...]
   📋 Première consultation: {...}
   ```

#### Si vous voyez ces logs :
✅ Les données arrivent correctement → Problème d'affichage

#### Si vous ne voyez PAS ces logs :
❌ Les données n'arrivent pas → Problème de cache ou d'API

---

### Solution 4: Vérifier l'Indicateur de Debug dans la Modal

Quand vous ouvrez les détails d'un message, vous devriez voir :

```
🔍 DEBUG: Consultations présentes: 1
```

#### Si vous voyez "Consultations présentes: 0"
❌ Les données ne sont pas dans l'objet message
- Vérifiez que vous regardez le bon message (ID 9)
- Videz le cache complètement
- Rafraîchissez les données avec le bouton de rafraîchissement

#### Si vous voyez "Consultations présentes: 1"
✅ Les données sont présentes mais pas affichées
- Scroll down dans la modal pour voir les sections
- L'accordion est peut-être fermé (cliquez dessus)

---

## 🧪 Créer un Nouveau Message de Test

Si rien ne fonctionne, créez un **nouveau message** :

```powershell
$headers = @{
    "Authorization" = "Bearer VOTRE_TOKEN"
    "Content-Type" = "application/json"
}

$body = @{
    receiverUserId = 3
    patientId = 1
    type = "AVIS"
    subject = "TEST FINAL - $(Get-Date -Format 'HH:mm:ss')"
    content = "Message de test pour vérifier l'affichage"
} | ConvertTo-Json

Invoke-RestMethod -Uri "http://localhost:3000/api/transfers" -Method Post -Headers $headers -Body $body
```

**Ensuite** :
1. Rafraîchissez la page (`F5`)
2. Cherchez votre message de test (le plus récent)
3. Ouvrez les détails

---

## 📊 Checklist de Dépannage

- [ ] Backend fonctionne (`http://localhost:3000`)
- [ ] Frontend fonctionne (`http://localhost:5173`)
- [ ] Vous êtes connecté avec un compte ADMIN_LOCAL ou MEDECIN
- [ ] Vous avez vidé le cache (`Ctrl + Shift + R`)
- [ ] Vous regardez un message récent (ID 9 ou supérieur)
- [ ] Vous avez ouvert la Console (`F12`) pour voir les logs
- [ ] Vous voyez l'indicateur "🔍 DEBUG: Consultations présentes"
- [ ] Vous avez scrollé dans la modal pour voir toutes les sections

---

## 🔍 Debug Avancé : Inspecter les Données

### Dans la Console du Navigateur (`F12` → Console)

```javascript
// Récupérer le token depuis localStorage
const token = localStorage.getItem('token')

// Faire une requête manuelle
fetch('http://localhost:3000/api/transfers', {
  headers: { 'Authorization': `Bearer ${token}` }
})
.then(r => r.json())
.then(data => {
  const latest = data.data.outgoing.sort((a,b) => b.id - a.id)[0]
  console.log('Dernier message:', latest)
  console.log('Consultations:', latest.sharedMedicalData?.consultations)
})
```

**Résultat attendu** : Vous devriez voir les consultations avec tous les détails.

---

## 🎨 Structure Attendue de la Modal

Quand tout fonctionne, vous devriez voir :

```
┌─────────────────────────────────────────┐
│ Résumé Médical Partagé                  │
│                                         │
│ 🔍 DEBUG: Consultations présentes: 1   │  ← Indicateur
│                                         │
│ 👤 Informations Patient                │
│ Âge | Groupe sanguin | Allergies       │
│                                         │
│ 📋 Consultations récentes (1) ▼        │  ← Accordion
│ ┌─────────────────────────────────────┐│
│ │ Fatigue chronique...                ││
│ │ 📅 22/09/2025 16:39                 ││
│ │                                     ││
│ │ Histoire de la maladie:             ││
│ │ Patiente présentant...              ││
│ │                                     ││
│ │ Signes vitaux:                      ││
│ │ 🌡️ 37.5°C  💓 125/80               ││
│ │                                     ││
│ │ État général:                       ││
│ │ asthénie, teint pâle...             ││
│ │                                     ││
│ │ Examen clinique:                    ││
│ │ Membres supérieurs: ...             ││
│ └─────────────────────────────────────┘│
│                                         │
│ 🔬 Examens (0)                         │
│ 💊 Ordonnances (0)                     │
└─────────────────────────────────────────┘
```

---

## ⚠️ Cas Particuliers

### "Je vois le titre mais rien en dessous"
→ L'accordion est fermé. **Cliquez sur "Consultations récentes"** pour le déplier.

### "Je vois seulement le motif"
→ Les autres champs sont vides dans la base de données pour ce patient.
→ Créez un nouveau message avec le script de test.

### "La modal ne s'ouvre pas du tout"
→ Erreur JavaScript. Ouvrez la Console (`F12`) et vérifiez les erreurs en rouge.

---

## 🚀 Si Tout Échoue

1. **Arrêtez le backend** : `Ctrl + C` dans le terminal du backend
2. **Arrêtez le frontend** : `Ctrl + C` dans le terminal du frontend
3. **Redémarrez le backend** : `npm run start:dev`
4. **Redémarrez le frontend** : `npm run dev`
5. **Ouvrez en navigation privée** : `Ctrl + Shift + N`
6. **Créez un nouveau message** avec le script de test
7. **Vérifiez le nouveau message**

---

## 📞 Support

Si le problème persiste après toutes ces étapes :
1. Ouvrez la Console (`F12`)
2. Copiez **TOUS les logs** (erreurs en rouge)
3. Prenez une **capture d'écran** de la modal vide
4. Partagez ces informations

---

## ✅ Retirer le Debug en Production

Une fois que tout fonctionne, retirer les logs de debug :

### Dans `MessageDetailsModal.tsx`

**Supprimer** :
```typescript
// 🔍 DEBUG: Afficher ce que contient le message
console.log('📋 MessageDetailsModal - Message:', message);
...

// Et supprimer l'Alert de debug
<Alert severity="info" sx={{ mb: 2 }}>
  🔍 DEBUG: Consultations présentes: ...
</Alert>
```


