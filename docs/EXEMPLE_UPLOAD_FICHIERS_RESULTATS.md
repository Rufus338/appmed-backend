# 📁 Upload de Fichiers lors de la Saisie des Résultats

## ✅ **Fonctionnalité Implémentée**

Vous pouvez maintenant **uploader des fichiers en même temps que la saisie des résultats** d'examens.

## 🎯 **Endpoints Disponibles**

### **1. Upload de Fichiers + Résultats**
```http
PUT /examens/:id/resultats-avec-fichiers
Content-Type: multipart/form-data
```

### **2. Résultats Seulement**
```http
PUT /examens/:id/resultats
Content-Type: application/json
```

## 📋 **Exemples d'Utilisation**

### **Exemple 1 : Résultats Biologiques + Fichiers PDF**

#### **Requête cURL**
```bash
curl -X PUT "http://localhost:3000/examens/123/resultats-avec-fichiers" \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -F "resultats=Troponine I: 2.5 ng/mL (normal < 0.04 ng/mL)\nCRP: 45 mg/L (normal < 5 mg/L)" \
  -F "status=TERMINE" \
  -F "fichiers=@/path/to/resultats_labo.pdf" \
  -F "fichiers=@/path/to/ecg_patient.jpg"
```

#### **Requête JavaScript/Fetch**
```javascript
const formData = new FormData();
formData.append('resultats', 'Troponine I: 2.5 ng/mL (normal < 0.04 ng/mL)\nCRP: 45 mg/L (normal < 5 mg/L)');
formData.append('status', 'TERMINE');
formData.append('fichiers', file1); // PDF des résultats
formData.append('fichiers', file2); // Image ECG

const response = await fetch('/examens/123/resultats-avec-fichiers', {
  method: 'PUT',
  headers: {
    'Authorization': 'Bearer YOUR_TOKEN'
  },
  body: formData
});

const result = await response.json();
console.log(result);
```

#### **Réponse Attendue**
```json
{
  "message": "Résultats et fichiers mis à jour avec succès",
  "examen": {
    "id": 123,
    "type": "BIOLOGIE",
    "nature": "TROPONINE",
    "resultats": "Troponine I: 2.5 ng/mL (normal < 0.04 ng/mL)\nCRP: 45 mg/L (normal < 5 mg/L)",
    "status": "TERMINE",
    "fichiersResultats": [
      {
        "nom": "resultats_labo.pdf",
        "chemin": "/uploads/examens/123/resultats_labo.pdf",
        "type": "PDF",
        "taille": 245760,
        "dateUpload": "2024-01-15T10:30:00.000Z",
        "description": "Résultats laboratoire"
      },
      {
        "nom": "ecg_patient.jpg",
        "chemin": "/uploads/examens/123/ecg_patient.jpg",
        "type": "IMAGE",
        "taille": 1024000,
        "dateUpload": "2024-01-15T10:30:00.000Z",
        "description": "Électrocardiogramme"
      }
    ]
  },
  "fichiersAjoutes": 2
}
```

### **Exemple 2 : Résultats d'Imagerie + Images**

#### **Requête cURL**
```bash
curl -X PUT "http://localhost:3000/examens/124/resultats-avec-fichiers" \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -F "resultats=Radiographie thoracique : Opacité alvéolaire dense du lobe inférieur droit, épanchement pleural droit" \
  -F "resultatsStructures={\"resume\":\"Pneumonie du lobe inférieur droit\",\"laboratoire\":\"Service de radiologie\"}" \
  -F "status=TERMINE" \
  -F "fichiers=@/path/to/radio_thorax.jpg" \
  -F "fichiers=@/path/to/radio_thorax_lateral.jpg"
```

#### **Requête JavaScript/Fetch**
```javascript
const formData = new FormData();
formData.append('resultats', 'Radiographie thoracique : Opacité alvéolaire dense du lobe inférieur droit');
formData.append('resultatsStructures', JSON.stringify({
  resume: "Pneumonie du lobe inférieur droit",
  laboratoire: "Service de radiologie"
}));
formData.append('status', 'TERMINE');
formData.append('fichiers', radioImage1);
formData.append('fichiers', radioImage2);

const response = await fetch('/examens/124/resultats-avec-fichiers', {
  method: 'PUT',
  headers: {
    'Authorization': 'Bearer YOUR_TOKEN'
  },
  body: formData
});
```

### **Exemple 3 : Résultats Seulement (Sans Fichiers)**

#### **Requête cURL**
```bash
curl -X PUT "http://localhost:3000/examens/125/resultats" \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "resultats": "Hémoglobine: 14.2 g/dL (normal 12-16)\nLeucocytes: 7 500/mm³ (normal 4 000-11 000)",
    "status": "TERMINE",
    "notesInfirmieres": "Prélèvement effectué à 8h00, patient à jeun"
  }'
```

#### **Requête JavaScript/Fetch**
```javascript
const response = await fetch('/examens/125/resultats', {
  method: 'PUT',
  headers: {
    'Authorization': 'Bearer YOUR_TOKEN',
    'Content-Type': 'application/json'
  },
  body: JSON.stringify({
    resultats: "Hémoglobine: 14.2 g/dL (normal 12-16)\nLeucocytes: 7 500/mm³ (normal 4 000-11 000)",
    status: "TERMINE",
    notesInfirmieres: "Prélèvement effectué à 8h00, patient à jeun"
  })
});
```

## 🔧 **Types de Fichiers Supportés**

### **Formats Acceptés**
- **PDF** : Rapports, résultats structurés
- **Images** : JPEG, JPG, PNG, GIF
- **Documents** : DOC, DOCX

### **Limitations**
- **Taille maximale** : 10 MB par fichier
- **Nombre maximum** : 10 fichiers par requête
- **Validation** : Vérification automatique du type et de la taille

## 📊 **Structure des Données**

### **UpdateExamenResultatsDto**
```typescript
{
  resultats?: string;                    // Résultats textuels
  resultatsStructures?: ResultatStructure; // Résultats structurés
  fichiersResultats?: FichierResultatDto[]; // Fichiers (optionnel)
  status?: ExamenStatus;                 // Statut de l'examen
  notesInfirmieres?: string;             // Notes infirmières
}
```

### **FichierResultatDto**
```typescript
{
  nom: string;                           // Nom du fichier
  chemin: string;                        // Chemin de stockage
  type: 'PDF' | 'IMAGE' | 'DOCUMENT';    // Type de fichier
  taille: number;                        // Taille en bytes
  dateUpload: Date;                      // Date d'upload
  description?: string;                  // Description optionnelle
}
```

## 🎯 **Workflow Complet**

### **1. Création de l'Examen**
```typescript
const examen = await examenService.create({
  consultationId: 123,
  type: ExamenType.BIOLOGIE,
  nature: ExamenNature.TROPONINE,
  description: "Dosage troponine pour douleur thoracique"
}, userId);
```

### **2. Saisie des Résultats + Upload de Fichiers**
```typescript
const formData = new FormData();
formData.append('resultats', 'Troponine I: 2.5 ng/mL (normal < 0.04 ng/mL)');
formData.append('status', 'TERMINE');
formData.append('fichiers', pdfFile);
formData.append('fichiers', imageFile);

const result = await fetch(`/examens/${examen.id}/resultats-avec-fichiers`, {
  method: 'PUT',
  headers: { 'Authorization': `Bearer ${token}` },
  body: formData
});
```

### **3. Interprétation IA des Résultats**
```typescript
const interpretation = await examensIAService.interpreterResultatsContextuelle(examen);
// L'IA analyse les résultats ET les images uploadées
```

## 🛡️ **Sécurité et Validation**

### **Contrôle d'Accès**
- **Médecins** : Accès complet
- **Laborantins** : Accès complet
- **Infirmiers** : Accès complet

### **Validation des Fichiers**
```typescript
// Validation automatique
new MaxFileSizeValidator({ maxSize: 10 * 1024 * 1024 }), // 10MB
new FileTypeValidator({ fileType: /(pdf|jpeg|jpg|png|gif|doc|docx)$/ })
```

### **Stockage Sécurisé**
- **Dossier organisé** : `/uploads/examens/{examenId}/`
- **Noms uniques** : Évite les conflits
- **Métadonnées** : Stockage des informations de fichier

## 🎉 **Avantages**

### **✅ Workflow Intégré**
- Saisie des résultats et upload de fichiers en une seule opération
- Pas besoin de requêtes multiples
- Cohérence des données garantie

### **✅ Support Multi-Format**
- PDF pour les rapports structurés
- Images pour les examens d'imagerie
- Documents pour les notes médicales

### **✅ Analyse IA Complète**
- L'IA peut analyser les résultats textuels ET les images
- Interprétation contextuelle enrichie
- Support de l'analyse d'images médicales

### **✅ Validation Robuste**
- Contrôle de type et taille des fichiers
- Validation des données médicales
- Gestion d'erreurs appropriée

## 🚀 **Prêt pour la Production**

L'upload de fichiers lors de la saisie des résultats est maintenant **100% fonctionnel** :

- ✅ **Endpoint dédié** : `/examens/:id/resultats-avec-fichiers`
- ✅ **Support multi-fichiers** : Jusqu'à 10 fichiers
- ✅ **Validation automatique** : Type et taille
- ✅ **Stockage sécurisé** : Organisation par examen
- ✅ **Intégration IA** : Analyse des résultats et images
- ✅ **Workflow complet** : De la création à l'interprétation

**L'upload de fichiers est maintenant opérationnel !** 📁

