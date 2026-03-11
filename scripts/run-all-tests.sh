#!/bin/bash

# Script pour exécuter tous les tests avec rapports détaillés
# Usage: ./scripts/run-all-tests.sh [--coverage] [--ci]

set -e

# Couleurs pour les logs
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Fonction pour logger avec couleurs
log() {
    echo -e "${BLUE}[$(date +'%Y-%m-%d %H:%M:%S')]${NC} $1"
}

error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

success() {
    echo -e "${GREEN}[SUCCESS]${NC} $1"
}

warning() {
    echo -e "${YELLOW}[WARNING]${NC} $1"
}

# Vérifier les arguments
COVERAGE=false
CI_MODE=false

for arg in "$@"; do
    case $arg in
        --coverage)
            COVERAGE=true
            shift
            ;;
        --ci)
            CI_MODE=true
            shift
            ;;
        *)
            echo "Usage: $0 [--coverage] [--ci]"
            echo "  --coverage  Génère les rapports de couverture"
            echo "  --ci        Mode CI/CD (pas d'interaction)"
            exit 1
            ;;
    esac
done

log "🚀 Démarrage de la suite de tests complète"

# Créer les dossiers de rapport si nécessaire
mkdir -p coverage/unit coverage/integration coverage/e2e reports

# Variables pour le suivi des résultats
UNIT_SUCCESS=false
INTEGRATION_SUCCESS=false
E2E_SUCCESS=false
PERFORMANCE_SUCCESS=false

# 1. Tests unitaires
log "📋 Exécution des tests unitaires..."
if [ "$COVERAGE" = true ]; then
    if npm run test:cov; then
        UNIT_SUCCESS=true
        success "Tests unitaires réussis avec couverture"
    else
        error "Échec des tests unitaires"
    fi
else
    if npm run test; then
        UNIT_SUCCESS=true
        success "Tests unitaires réussis"
    else
        error "Échec des tests unitaires"
    fi
fi

# 2. Tests d'intégration
log "🔗 Exécution des tests d'intégration..."
if [ "$COVERAGE" = true ]; then
    if npm run test:integration -- --coverage; then
        INTEGRATION_SUCCESS=true
        success "Tests d'intégration réussis avec couverture"
    else
        error "Échec des tests d'intégration"
    fi
else
    if npm run test:integration; then
        INTEGRATION_SUCCESS=true
        success "Tests d'intégration réussis"
    else
        error "Échec des tests d'intégration"
    fi
fi

# 3. Tests e2e
log "🎯 Exécution des tests end-to-end..."
if [ "$COVERAGE" = true ]; then
    if npm run test:e2e -- --coverage; then
        E2E_SUCCESS=true
        success "Tests e2e réussis avec couverture"
    else
        error "Échec des tests e2e"
    fi
else
    if npm run test:e2e; then
        E2E_SUCCESS=true
        success "Tests e2e réussis"
    else
        error "Échec des tests e2e"
    fi
fi

# 4. Tests de performance (optionnel)
log "⚡ Exécution des tests de performance..."
if npm run test:performance 2>/dev/null; then
    PERFORMANCE_SUCCESS=true
    success "Tests de performance réussis"
else
    warning "Tests de performance non disponibles ou échoués"
fi

# Génération du rapport consolidé
log "📊 Génération du rapport consolidé..."

REPORT_FILE="reports/test-summary-$(date +%Y%m%d-%H%M%S).md"

cat > "$REPORT_FILE" << EOF
# Rapport de Tests - $(date +'%Y-%m-%d %H:%M:%S')

## Résumé des Tests

| Type de Test | Statut | Couverture |
|--------------|--------|------------|
| Unitaires | $([ "$UNIT_SUCCESS" = true ] && echo "✅ RÉUSSI" || echo "❌ ÉCHEC") | $([ "$COVERAGE" = true ] && echo "Activée" || echo "Désactivée") |
| Intégration | $([ "$INTEGRATION_SUCCESS" = true ] && echo "✅ RÉUSSI" || echo "❌ ÉCHEC") | $([ "$COVERAGE" = true ] && echo "Activée" || echo "Désactivée") |
| End-to-End | $([ "$E2E_SUCCESS" = true ] && echo "✅ RÉUSSI" || echo "❌ ÉCHEC") | $([ "$COVERAGE" = true ] && echo "Activée" || echo "Désactivée") |
| Performance | $([ "$PERFORMANCE_SUCCESS" = true ] && echo "✅ RÉUSSI" || echo "⚠️ OPTIONNEL") | N/A |

## Détails

### Tests Unitaires
- **Objectif** : Validation des fonctions et méthodes individuelles
- **Couverture cible** : 80% minimum
- **Fichiers testés** : Services, contrôleurs, utilitaires

### Tests d'Intégration
- **Objectif** : Validation des interactions entre modules
- **Scénarios** :
  - Authentification et gestion du staff
  - Opérations médicales (ordonnances, actes chirurgicaux)
  - Transferts inter-hospitaliers
  - Notifications et communications

### Tests End-to-End
- **Objectif** : Validation des workflows complets
- **Scénarios** :
  - Workflow STEMI complet (urgence → cardiologie)
  - Collaboration multi-utilisateur
  - Gestion administrative
  - Sécurité et contrôles d'accès

### Tests de Performance
- **Objectif** : Validation des performances sous charge
- **Métriques** : Temps de réponse, throughput, utilisation mémoire

## Recommandations

EOF

# Ajouter des recommandations basées sur les résultats
if [ "$UNIT_SUCCESS" = false ]; then
    echo "- ❌ **Critique** : Corriger les tests unitaires avant déploiement" >> "$REPORT_FILE"
fi

if [ "$INTEGRATION_SUCCESS" = false ]; then
    echo "- ❌ **Critique** : Corriger les tests d'intégration avant déploiement" >> "$REPORT_FILE"
fi

if [ "$E2E_SUCCESS" = false ]; then
    echo "- ❌ **Critique** : Corriger les tests e2e avant déploiement" >> "$REPORT_FILE"
fi

if [ "$UNIT_SUCCESS" = true ] && [ "$INTEGRATION_SUCCESS" = true ] && [ "$E2E_SUCCESS" = true ]; then
    echo "- ✅ **Excellent** : Tous les tests critiques passent" >> "$REPORT_FILE"
    echo "- 🚀 **Prêt** : Code prêt pour le déploiement" >> "$REPORT_FILE"
fi

if [ "$COVERAGE" = true ]; then
    echo "- 📊 **Couverture** : Vérifier les rapports de couverture dans /coverage" >> "$REPORT_FILE"
fi

echo "" >> "$REPORT_FILE"
echo "---" >> "$REPORT_FILE"
echo "*Rapport généré automatiquement le $(date)*" >> "$REPORT_FILE"

# Affichage du résumé final
log "📈 Résumé final des tests"
echo ""
echo "╔══════════════════════════════════════╗"
echo "║           RÉSUMÉ DES TESTS           ║"
echo "╠══════════════════════════════════════╣"
printf "║ Tests unitaires      : %s ║\n" "$([ "$UNIT_SUCCESS" = true ] && echo "✅ RÉUSSI   " || echo "❌ ÉCHEC    ")"
printf "║ Tests d'intégration  : %s ║\n" "$([ "$INTEGRATION_SUCCESS" = true ] && echo "✅ RÉUSSI   " || echo "❌ ÉCHEC    ")"
printf "║ Tests end-to-end     : %s ║\n" "$([ "$E2E_SUCCESS" = true ] && echo "✅ RÉUSSI   " || echo "❌ ÉCHEC    ")"
printf "║ Tests de performance : %s ║\n" "$([ "$PERFORMANCE_SUCCESS" = true ] && echo "✅ RÉUSSI   " || echo "⚠️ OPTIONNEL")"
echo "╚══════════════════════════════════════╝"
echo ""

if [ "$COVERAGE" = true ]; then
    log "📊 Rapports de couverture disponibles dans :"
    echo "  - coverage/unit/       (Tests unitaires)"
    echo "  - coverage/integration/ (Tests d'intégration)"
    echo "  - coverage/e2e/        (Tests e2e)"
fi

log "📄 Rapport détaillé sauvegardé : $REPORT_FILE"

# Code de sortie basé sur les résultats
if [ "$UNIT_SUCCESS" = true ] && [ "$INTEGRATION_SUCCESS" = true ] && [ "$E2E_SUCCESS" = true ]; then
    success "🎉 Tous les tests critiques ont réussi !"
    exit 0
else
    error "💥 Certains tests ont échoué. Vérifiez les logs ci-dessus."
    if [ "$CI_MODE" = true ]; then
        exit 1
    else
        echo ""
        read -p "Appuyez sur Entrée pour continuer..."
        exit 1
    fi
fi 