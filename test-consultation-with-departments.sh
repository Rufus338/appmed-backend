#!/bin/bash

# Configuration
BASE_URL="http://localhost:3000/api/consultations"
AUTH_HEADER="Authorization: Bearer YOUR_JWT_TOKEN"

echo "🏥 Test des endpoints de consultation avec départements"
echo "======================================================"

# Test 1: Créer une consultation avec département
echo "📝 Test création consultation avec département..."
CREATE_RESPONSE=$(curl -s -X POST "$BASE_URL" \
  -H "$AUTH_HEADER" \
  -H "Content-Type: application/json" \
  -d '{
    "patientId": 1,
    "medecinId": 2,
    "departmentId": 1,
    "plaintesPrincipales": "Test consultation avec département",
    "histoireMaladie": "Histoire médicale complète",
    "antecedents": "Antécédents familiaux",
    "etatGeneral": "État général stable",
    "niveauUrgence": "FAIBLE",
    "signesVitauxStructures": {
      "tensionArterielle": "120/80",
      "frequenceCardiaque": "72",
      "temperature": "36.8",
      "saturationOxygene": "99"
    }
  }')

echo "Réponse création: $CREATE_RESPONSE"

# Extraire l'ID de la consultation créée
CONSULTATION_ID=$(echo $CREATE_RESPONSE | grep -o '"id":[0-9]*' | head -1 | cut -d':' -f2)
echo "ID de consultation créée: $CONSULTATION_ID"

# Test 2: Lister les consultations par département
echo "📋 Test liste consultations par département..."
LIST_RESPONSE=$(curl -s -X GET "$BASE_URL?departmentId=1&page=1&limit=5" -H "$AUTH_HEADER")
echo "Réponse liste par département: $LIST_RESPONSE"

# Test 3: Obtenir une consultation spécifique
if [ ! -z "$CONSULTATION_ID" ]; then
  echo "🔍 Test consultation spécifique..."
  GET_RESPONSE=$(curl -s -X GET "$BASE_URL/$CONSULTATION_ID" -H "$AUTH_HEADER")
  echo "Réponse consultation: $GET_RESPONSE"
  
  # Test 4: Métriques de qualité
  echo "📊 Test métriques qualité..."
  METRICS_RESPONSE=$(curl -s -X GET "$BASE_URL/$CONSULTATION_ID/quality-metrics" -H "$AUTH_HEADER")
  echo "Réponse métriques: $METRICS_RESPONSE"
  
  # Test 5: Valider la consultation
  echo "✅ Test validation consultation..."
  VALIDATE_RESPONSE=$(curl -s -X PUT "$BASE_URL/$CONSULTATION_ID/validate" \
    -H "$AUTH_HEADER" \
    -H "Content-Type: application/json" \
    -d '{
      "diagnosticsConfirmes": ["Diagnostic test"],
      "planTraitement": "Traitement de test"
    }')
  echo "Réponse validation: $VALIDATE_RESPONSE"
fi

# Test 6: Consultations récentes par département
echo "⏰ Test consultations récentes..."
RECENT_RESPONSE=$(curl -s -X GET "$BASE_URL/recent?departmentId=1&limit=3" -H "$AUTH_HEADER")
echo "Réponse récentes: $RECENT_RESPONSE"

# Test 7: Consultations urgentes par département
echo "🚨 Test consultations urgentes..."
URGENT_RESPONSE=$(curl -s -X GET "$BASE_URL/urgent?departmentId=1" -H "$AUTH_HEADER")
echo "Réponse urgentes: $URGENT_RESPONSE"

# Test 8: Statistiques par département
echo "📈 Test statistiques..."
COUNT_RESPONSE=$(curl -s -X GET "$BASE_URL/count?departmentId=1" -H "$AUTH_HEADER")
echo "Réponse statistiques: $COUNT_RESPONSE"

# Test 9: Export CSV par département
echo "📊 Test export CSV par département..."
curl -s -X GET "$BASE_URL/export/csv?departmentId=1&dateDebut=2024-01-01&dateFin=2024-12-31" \
  -H "$AUTH_HEADER" \
  --output "consultations_department_1_$(date +%Y%m%d_%H%M%S).csv"

if [ $? -eq 0 ]; then
  echo "✅ Export CSV réussi"
else
  echo "❌ Échec export CSV"
fi

# Test 10: Test d'erreur - département invalide
echo "❌ Test département invalide..."
ERROR_RESPONSE=$(curl -s -X POST "$BASE_URL" \
  -H "$AUTH_HEADER" \
  -H "Content-Type: application/json" \
  -d '{
    "patientId": 1,
    "medecinId": 2,
    "departmentId": 999,
    "plaintesPrincipales": "Test erreur"
  }')
echo "Réponse erreur: $ERROR_RESPONSE"

echo "✅ Tests terminés!"
echo "📁 Fichiers générés:"
ls -la consultations_department_*.csv 2>/dev/null || echo "Aucun fichier CSV généré" 