import { Injectable, Logger } from '@nestjs/common';
import { Examen, ExamenType, ExamenNature, FichierResultat, InterpretationIA } from './examens.entity';
import { Consultation } from '../consultation/consultation.entity';
import { Hospitalization } from '../hospitalization/hospitalization.entity';
import { IAService } from '../ia/ia.service';
import * as fs from 'fs';

export interface ContexteClinique {
  type: 'consultation' | 'hospitalisation';
  sourceId: number;
  contexteClinique: string;
  hypothesesDiagnostiques: string;
  patientInfo: string;
}

export interface AnalyseImage {
  nomFichier: string;
  typeImage: string;
  regionAnatomique: string;
  observations: string;
  anomalies: string;
  conclusion: string;
}

export interface InterpretationContextuelle {
  examen: Examen;
  contexte: ContexteClinique;
  analyseImages: AnalyseImage[];
  interpretationIA: InterpretationIA;
}

@Injectable()
export class ExamensIAService {
  private readonly logger = new Logger(ExamensIAService.name);

  constructor(
    private readonly iaService: IAService,
  ) {}

  /**
   * Interprétation IA contextuelle des RÉSULTATS d'examen
   */
  async interpreterResultatsContextuelle(examen: Examen): Promise<InterpretationContextuelle> {
    // Vérifier que l'examen a des résultats à interpréter
    if (!examen.resultats && !examen.resultatsStructures) {
      throw new Error('Aucun résultat disponible pour l\'interprétation IA. L\'examen doit avoir des résultats avant d\'être interprété.');
    }

    // Récupérer le contexte
    const contexte = await this.extraireContexteClinique(examen);
    
    // Analyser les images si présentes
    const analyseImages = await this.analyserImages(examen);
    
    // Générer l'interprétation IA des RÉSULTATS
    const interpretationIA = await this.genererInterpretationIA(examen, contexte, analyseImages);
    
    return {
      examen,
      contexte,
      analyseImages,
      interpretationIA
    };
  }

  /**
   * Extraire le contexte clinique de l'examen
   */
  private async extraireContexteClinique(examen: Examen): Promise<ContexteClinique> {
    let contexteClinique = '';
    let hypothesesDiagnostiques = '';
    let patientInfo = '';

    if (examen.consultation) {
      // Contexte de consultation
      const consultation = examen.consultation;
      contexteClinique = consultation.motifEtPlaintes || '';
      hypothesesDiagnostiques = consultation.hypotheseDiagnostique || '';
      patientInfo = `Patient: ${consultation.patient?.firstName} ${consultation.patient?.lastName}, ${consultation.patient?.dateOfBirth ? new Date(consultation.patient.dateOfBirth).getFullYear() : 'N/A'}`;
      
      return {
        type: 'consultation',
        sourceId: consultation.id,
        contexteClinique,
        hypothesesDiagnostiques,
        patientInfo
      };
    } else if (examen.hospitalization) {
      // Contexte d'hospitalisation
      const hospitalization = examen.hospitalization;
      contexteClinique = hospitalization.admissionReason || '';
      hypothesesDiagnostiques = hospitalization.medicalNotes || '';
      patientInfo = `Patient hospitalisé: ${hospitalization.patient?.firstName} ${hospitalization.patient?.lastName}, ${hospitalization.patient?.dateOfBirth ? new Date(hospitalization.patient.dateOfBirth).getFullYear() : 'N/A'}, Département: ${hospitalization.department?.name}`;
      
      return {
        type: 'hospitalisation',
        sourceId: hospitalization.id,
        contexteClinique,
        hypothesesDiagnostiques,
        patientInfo
      };
    }

    throw new Error('Aucun contexte trouvé pour cet examen');
  }

  /**
   * Analyser les images avec IA
   */
  private async analyserImages(examen: Examen): Promise<AnalyseImage[]> {
    const analyses: AnalyseImage[] = [];

    if (!examen.fichiersResultats || examen.fichiersResultats.length === 0) {
      return analyses;
    }

    const images = examen.fichiersResultats.filter(f => f.type === 'IMAGE');
    
    for (const image of images) {
      try {
        const analyse = await this.analyserImage(image, examen.type, examen.nature);
        analyses.push(analyse);
      } catch (error) {
        this.logger.error(`Erreur analyse image ${image.nom}: ${error instanceof Error ? error.message : String(error)}`);
        analyses.push({
          nomFichier: image.nom,
          typeImage: 'Inconnu',
          regionAnatomique: 'Non déterminée',
          observations: 'Erreur lors de l\'analyse',
          anomalies: 'Non déterminé',
          conclusion: `Erreur: ${error instanceof Error ? error.message : String(error)}`
        });
      }
    }

    return analyses;
  }

  /**
   * Analyser une image spécifique avec IA
   */
  private async analyserImage(image: FichierResultat, typeExamen: ExamenType, natureExamen: ExamenNature): Promise<AnalyseImage> {
    // Lire le fichier image
    const imageBuffer = fs.readFileSync(image.chemin);
    const imageBase64 = imageBuffer.toString('base64');

    // Préparer le prompt pour l'analyse d'image
    const prompt = this.preparerPromptAnalyseImage({
      imageBase64,
      nomFichier: image.nom,
      typeExamen,
      natureExamen,
      ...(image.description && { description: image.description })
    });

    // Appeler l'IA pour analyser l'image
    const reponseIA = await this.appelerIAAnalyseImage(prompt);
    
    return {
      nomFichier: image.nom,
      typeImage: reponseIA.typeImage,
      regionAnatomique: reponseIA.regionAnatomique,
      observations: reponseIA.observations,
      anomalies: reponseIA.anomalies,
      conclusion: reponseIA.conclusion
    };
  }

  /**
   * Générer l'interprétation IA des RÉSULTATS
   */
  private async genererInterpretationIA(
    examen: Examen, 
    contexte: ContexteClinique, 
    analyseImages: AnalyseImage[]
  ): Promise<InterpretationIA> {
    // Préparer le prompt contextuel pour l'interprétation des RÉSULTATS
    const prompt = this.preparerPromptContextuel(examen, contexte, analyseImages);
    
    // Appeler l'IA pour l'interprétation des RÉSULTATS
    const reponseIA = await this.appelerIAInterpretation(prompt);
    
    return {
      resume: reponseIA.resume,
      evaluation: {
        normalite: reponseIA.evaluation.normalite,
        urgence: reponseIA.evaluation.urgence
      },
      diagnosticsSuggeres: reponseIA.diagnosticsSuggeres
    };
  }

  /**
   * Préparer le prompt contextuel pour l'interprétation des RÉSULTATS
   */
  private preparerPromptContextuel(
    examen: Examen, 
    contexte: ContexteClinique, 
    analyseImages: AnalyseImage[]
  ): string {
    const resumeImages = analyseImages.length > 0 
      ? analyseImages.map(img => `${img.nomFichier}: ${img.conclusion}`).join('\n')
      : 'Aucune image à analyser';

    return `
# INTERPRÉTATION IA DES RÉSULTATS D'EXAMEN MÉDICAL

## INFORMATIONS PATIENT
${contexte.patientInfo}

## CONTEXTE CLINIQUE
${contexte.contexteClinique}

## HYPOTHÈSES DIAGNOSTIQUES INITIALES
${contexte.hypothesesDiagnostiques}

## RÉSULTATS D'EXAMEN À INTERPRÉTER
- **Type d'examen**: ${examen.type}
- **Nature d'examen**: ${examen.nature}
- **Description de l'examen**: ${examen.description || 'Non spécifiée'}

### RÉSULTATS TEXTUELS
${examen.resultats || 'Aucun résultat textuel disponible'}

### RÉSULTATS STRUCTURÉS
${examen.resultatsStructures ? JSON.stringify(examen.resultatsStructures, null, 2) : 'Aucun résultat structuré disponible'}

### ANALYSE D'IMAGES ASSOCIÉES
${resumeImages}

## INSTRUCTIONS POUR L'IA
En tant qu'expert médical, analysez les **RÉSULTATS** de cet examen en tenant compte du contexte clinique et des hypothèses diagnostiques initiales.

### Votre analyse doit se concentrer sur :
1. **Interprétation des résultats** : Que signifient ces résultats dans le contexte clinique ?
2. **Évaluation de la normalité** : Les résultats sont-ils normaux, anormaux ou critiques ?
3. **Urgence** : Quelle est l'urgence de la situation basée sur ces résultats ?
4. **Corrélation avec le contexte** : Comment ces résultats s'intègrent-ils dans le tableau clinique ?
5. **Diagnostics suggérés** : Quels diagnostics sont renforcés ou infirmés par ces résultats ?
6. **Recommandations** : Quelles actions médicales recommandez-vous basées sur ces résultats ?

### Format de réponse attendu :
\`\`\`json
{
  "resume": "Résumé concis de l'interprétation des résultats",
  "evaluation": {
    "normalite": "NORMAL|ANORMAL|CRITIQUE",
    "urgence": "BASSE|MOYENNE|HAUTE|CRITIQUE"
  },
  "diagnosticsSuggeres": [
    {
      "diagnostic": "Nom du diagnostic basé sur les résultats",
      "probabilite": 85
    }
  ],
  "correlationContextuelle": "Explication de la corrélation entre les résultats et le contexte clinique",
  "recommandations": "Actions médicales recommandées basées sur ces résultats"
}
\`\`\`

IMPORTANT : Analysez uniquement les RÉSULTATS fournis, pas l'examen demandé.
`;
  }

  /**
   * Préparer le prompt pour l'analyse d'image
   */
  private preparerPromptAnalyseImage(data: {
    imageBase64: string;
    nomFichier: string;
    typeExamen: ExamenType;
    natureExamen: ExamenNature;
    description?: string;
  }): string {
    const { imageBase64, nomFichier, typeExamen, natureExamen, description } = data;

    return `
# ANALYSE D'IMAGE MÉDICALE

## INFORMATIONS DE L'IMAGE
- **Fichier**: ${nomFichier}
- **Type d'examen**: ${typeExamen}
- **Nature d'examen**: ${natureExamen}
- **Description**: ${description || 'Non spécifiée'}

## IMAGE À ANALYSER
[IMAGE_BASE64:${imageBase64}]

## INSTRUCTIONS POUR L'ANALYSE
En tant que radiologue/expert en imagerie médicale, analysez cette image médicale.

### Votre analyse doit inclure :
1. **Type d'image** : Radiographie, scanner, IRM, échographie, etc.
2. **Région anatomique** : Quelle partie du corps est visualisée ?
3. **Observations** : Décrivez ce que vous observez
4. **Anomalies** : Y a-t-il des anomalies visibles ?
5. **Conclusion** : Résumé de vos observations

### Format de réponse attendu :
\`\`\`json
{
  "typeImage": "Type d'image identifié",
  "regionAnatomique": "Région anatomique",
  "observations": "Description détaillée des observations",
  "anomalies": "Anomalies détectées ou 'Aucune anomalie'",
  "conclusion": "Conclusion de l'analyse"
}
\`\`\`
`;
  }

  /**
   * Appeler l'IA pour l'interprétation des RÉSULTATS
   */
  private async appelerIAInterpretation(prompt: string): Promise<any> {
    try {
      // Utiliser le service IA existant pour l'interprétation des RÉSULTATS
      const reponseIA = await this.iaService['appellerAPIIA'](prompt);
      
      // Parser la réponse JSON
      try {
        const reponseParsed = JSON.parse(reponseIA);
        return {
          resume: reponseParsed.resume || "Analyse IA des résultats générée",
          evaluation: {
            normalite: reponseParsed.evaluation?.normalite || "NORMAL",
            urgence: reponseParsed.evaluation?.urgence || "BASSE"
          },
          diagnosticsSuggeres: reponseParsed.diagnosticsSuggeres || []
        };
      } catch (parseError) {
        // Si le parsing JSON échoue, utiliser la réponse brute
        this.logger.warn(`Erreur parsing JSON, utilisation réponse brute: ${parseError instanceof Error ? parseError.message : String(parseError)}`);
        return {
          resume: reponseIA.substring(0, 500) + "...",
          evaluation: {
            normalite: "NORMAL",
            urgence: "BASSE"
          },
          diagnosticsSuggeres: []
        };
      }
    } catch (error) {
      this.logger.error(`Erreur lors de l'interprétation IA des résultats: ${error instanceof Error ? error.message : String(error)}`);
      throw error;
    }
  }

  /**
   * Appeler l'IA pour l'analyse d'image
   */
  private async appelerIAAnalyseImage(prompt: string): Promise<any> {
    try {
      // Utiliser le service IA existant pour l'analyse d'images
      const reponseIA = await this.iaService['appellerAPIIA'](prompt);
      
      // Parser la réponse JSON
      try {
        const reponseParsed = JSON.parse(reponseIA);
        return {
          typeImage: reponseParsed.typeImage || "Image médicale",
          regionAnatomique: reponseParsed.regionAnatomique || "Non déterminée",
          observations: reponseParsed.observations || "Analyse en cours",
          anomalies: reponseParsed.anomalies || "Aucune anomalie détectée",
          conclusion: reponseParsed.conclusion || "Analyse terminée"
        };
      } catch (parseError) {
        // Si le parsing JSON échoue, utiliser la réponse brute
        this.logger.warn(`Erreur parsing JSON image, utilisation réponse brute: ${parseError instanceof Error ? parseError.message : String(parseError)}`);
        return {
          typeImage: "Image médicale",
          regionAnatomique: "Non déterminée",
          observations: reponseIA.substring(0, 200) + "...",
          anomalies: "Analyse en cours",
          conclusion: "Analyse IA terminée"
        };
      }
    } catch (error) {
      this.logger.error(`Erreur lors de l'analyse d'image IA: ${error instanceof Error ? error.message : String(error)}`);
      throw error;
    }
  }
}
