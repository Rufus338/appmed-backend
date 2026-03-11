# 📁 Gestion des Fichiers de Résultats - Module Examens

## 🎯 **Vue d'ensemble**

Le module examens permet maintenant de gérer les fichiers de résultats (PDF, images) de manière complète et sécurisée. Cette fonctionnalité est essentielle pour les examens d'imagerie, les rapports de laboratoire, et autres documents médicaux.

## 📋 **Types de Fichiers Supportés**

### ✅ **Formats Autorisés**
- **PDF** (`application/pdf`) - Rapports, comptes-rendus
- **JPEG** (`image/jpeg`) - Images médicales
- **PNG** (`image/png`) - Images avec transparence
- **GIF** (`image/gif`) - Animations (rare en médical)

### ❌ **Limitations**
- **Taille maximale** : 10 MB par fichier
- **Types non autorisés** : DOC, XLS, TXT, etc.

## 🔧 **API Endpoints**

### 1. **Upload de Fichier**
```http
POST /examens/:id/upload-fichier
Content-Type: multipart/form-data
Authorization: Bearer <token>

Form Data:
- file: [fichier PDF ou image]
- description: "Description optionnelle"
```

**Exemple avec cURL :**
```bash
curl -X POST \
  http://localhost:3000/examens/123/upload-fichier \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -F "file=@rapport.pdf" \
  -F "description=Rapport de laboratoire CRP"
```

### 2. **Lister les Fichiers**
```http
GET /examens/:id/fichiers
Authorization: Bearer <token>
```

**Réponse :**
```json
{
  "fichiers": [
    {
      "nom": "rapport.pdf",
      "type": "PDF",
      "taille": 2048576,
      "dateUpload": "2024-01-15T10:30:00Z",
      "description": "Rapport de laboratoire CRP"
    }
  ]
}
```

### 3. **Télécharger un Fichier Spécifique**
```http
GET /examens/:id/download/:fileName
Authorization: Bearer <token>
```

### 4. **Supprimer un Fichier**
```http
POST /examens/:id/supprimer-fichier/:fileName
Authorization: Bearer <token>
```

## 💾 **Structure de Stockage**

### **Organisation des Fichiers**
```
uploads/examens/
├── 123_1705312200000.pdf          # Examen 123, timestamp
├── 123_1705312300000.jpg          # Examen 123, autre fichier
├── 124_1705312400000.png          # Examen 124
└── ...
```

### **Structure en Base de Données**
```typescript
interface FichierResultat {
  nom: string;                     // Nom original du fichier
  chemin: string;                  // Chemin sur le serveur
  type: 'PDF' | 'IMAGE' | 'DOCUMENT';
  taille: number;                  // Taille en bytes
  dateUpload: Date;               // Date d'upload
  description?: string;            // Description optionnelle
}
```

## 🔒 **Sécurité et Permissions**

### **Contrôles d'Accès**
- ✅ **Médecin** : Upload, téléchargement, suppression
- ✅ **Laborantin** : Upload, téléchargement, suppression
- ✅ **Admin Local** : Upload, téléchargement, suppression
- ❌ **Infirmier** : Téléchargement uniquement
- ❌ **Patient** : Aucun accès

### **Validations**
- **Type de fichier** : Vérification MIME type
- **Taille** : Maximum 10 MB
- **Nom de fichier** : Nettoyage automatique
- **Accès** : Vérification propriétaire de l'examen

## 🎨 **Utilisation par Type d'Examen**

### **🔬 Biologie**
- **Fichiers typiques** : Rapports de laboratoire PDF
- **Contenu** : Résultats numériques, graphiques, commentaires
- **Exemple** : `NFS_15_01_2024.pdf`

### **🖼️ Imagerie**
- **Fichiers typiques** : Images (JPEG, PNG), rapports PDF
- **Contenu** : Radiographies, scanners, IRM, échographies
- **Exemple** : `radio_thorax_15_01_2024.jpg`

### **🧬 Microbiologie**
- **Fichiers typiques** : Antibiogrammes, cultures PDF
- **Contenu** : Résultats de cultures, sensibilités
- **Exemple** : `hemoculture_15_01_2024.pdf`

### **❤️ Cardiologie**
- **Fichiers typiques** : ECG, échographies, rapports
- **Contenu** : Traçés ECG, échographies cardiaques
- **Exemple** : `ecg_15_01_2024.pdf`

### **🧠 Neurologie**
- **Fichiers typiques** : EEG, IRM, rapports
- **Contenu** : Traçés EEG, images cérébrales
- **Exemple** : `eeg_15_01_2024.pdf`

## 📱 **Intégration Frontend**

### **Upload de Fichier**
```typescript
// Exemple avec FormData
const uploadFichier = async (examenId: number, file: File, description?: string) => {
  const formData = new FormData();
  formData.append('file', file);
  if (description) {
    formData.append('description', description);
  }

  const response = await fetch(`/examens/${examenId}/upload-fichier`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${token}`
    },
    body: formData
  });

  return response.json();
};
```

### **Affichage des Fichiers**
```typescript
// Lister les fichiers d'un examen
const getFichiers = async (examenId: number) => {
  const response = await fetch(`/examens/${examenId}/fichiers`, {
    headers: {
      'Authorization': `Bearer ${token}`
    }
  });
  
  return response.json();
};

// Télécharger un fichier
const downloadFichier = (examenId: number, fileName: string) => {
  window.open(`/examens/${examenId}/download/${fileName}`, '_blank');
};
```

## 🚀 **Workflow Typique**

### **1. Création d'Examen**
```typescript
// Créer un examen avec fichiers
const examen = await createExamen({
  consultationId: 123,
  type: ExamenType.IMAGERIE,
  nature: ExamenNature.RADIO_THORAX,
  description: "Radiographie thorax",
  fichiersResultats: [
    {
      nom: "radio_thorax.pdf",
      chemin: "uploads/examens/123_1705312200000.pdf",
      type: "PDF",
      taille: 2048576,
      dateUpload: new Date(),
      description: "Radiographie thorax face"
    }
  ]
});
```

### **2. Upload Post-Création**
```typescript
// Upload après création
const fichier = await uploadFichier(examenId, file, "Radiographie thorax face");
```

### **3. Consultation**
```typescript
// Lister et afficher les fichiers
const { fichiers } = await getFichiers(examenId);
fichiers.forEach(fichier => {
  console.log(`${fichier.nom} - ${fichier.type} - ${fichier.taille} bytes`);
});
```

## 🔧 **Configuration**

### **Dossier d'Upload**
```typescript
// Dans le service
private readonly uploadDir = 'uploads/examens';

// Création automatique
if (!fs.existsSync(this.uploadDir)) {
  fs.mkdirSync(this.uploadDir, { recursive: true });
}
```

### **Limites**
```typescript
// Taille maximale
const maxSize = 10 * 1024 * 1024; // 10MB

// Types autorisés
const allowedTypes = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/gif'
];
```

## 🛠️ **Maintenance**

### **Nettoyage Automatique**
```typescript
// Suppression des fichiers orphelins
const nettoyerFichiersOrphelins = async () => {
  // Logique de nettoyage
};
```

### **Sauvegarde**
```typescript
// Sauvegarde des fichiers
const sauvegarderFichiers = async () => {
  // Logique de sauvegarde
};
```

## 📊 **Métriques**

### **Statistiques d'Usage**
- **Nombre de fichiers** par examen
- **Taille totale** des fichiers
- **Types de fichiers** les plus utilisés
- **Fréquence d'upload** par type d'examen

### **Monitoring**
- **Espace disque** utilisé
- **Performance** des uploads
- **Erreurs** de validation
- **Accès** non autorisés

## 🔮 **Évolutions Futures**

### **Fonctionnalités Prévues**
- ✅ **Compression** automatique des images
- ✅ **Watermark** sur les PDF
- ✅ **OCR** pour extraire le texte des PDF
- ✅ **Prévisualisation** des images
- ✅ **Versioning** des fichiers
- ✅ **Synchronisation** cloud

### **Améliorations Techniques**
- ✅ **CDN** pour les fichiers
- ✅ **Cache** des métadonnées
- ✅ **Compression** progressive
- ✅ **Chiffrement** des fichiers sensibles

---

## 📞 **Support**

Pour toute question sur la gestion des fichiers de résultats, consultez :
- 📖 **Documentation API** : `/api/docs`
- 🐛 **Issues** : GitHub repository
- 💬 **Chat** : Slack channel #appmed-dev

