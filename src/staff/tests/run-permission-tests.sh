#!/bin/bash
#
# 📋 src/staff/tests/run-permission-tests.sh
#
# Script pour exécuter les tests de permissions facilement.
#
# USAGE:
#   ./run-permission-tests.sh                    # Tous les tests
#   ./run-permission-tests.sh global             # Tests globaux seulement
#   ./run-permission-tests.sh patient            # Tests du patient controller
#   ./run-permission-tests.sh --watch            # Mode watch

set -e

COMMAND="${1:---all}"

echo "🔐 LANCEMENT DES TESTS DE PERMISSIONS"
echo "======================================"

case "$COMMAND" in
  global)
    echo "📊 Tests globaux..."
    npm test -- src/staff/tests/permissions-contracts.spec.ts
    ;;
  
  patient)
    echo "👥 Tests du patient controller..."
    npm test -- src/patient/patient.permissions.spec.ts
    ;;
  
  --watch)
    echo "👀 Mode watch activé..."
    npm test -- --watch --testPathPattern="permissions"
    ;;
  
  --coverage)
    echo "📈 Tests avec couverture..."
    npm test -- --coverage src/staff/tests/permissions-contracts.spec.ts
    ;;
  
  --all)
    echo "🚀 Exécution de tous les tests de permissions..."
    echo ""
    echo "1️⃣ Tests globaux..."
    npm test -- src/staff/tests/permissions-contracts.spec.ts
    
    echo ""
    echo "2️⃣ Tests RBAC..."
    npm test -- src/staff/guards/role-based.guard.spec.ts src/staff/guards/membership.guard.spec.ts
    
    echo ""
    echo "✅ TOUS LES TESTS DE PERMISSIONS COMPLÉTÉS"
    ;;
  
  *)
    echo "❌ Commande inconnue: $COMMAND"
    echo ""
    echo "Commandes disponibles:"
    echo "  ./run-permission-tests.sh global          # Tests globaux"
    echo "  ./run-permission-tests.sh patient         # Tests patient controller"
    echo "  ./run-permission-tests.sh --watch         # Mode watch"
    echo "  ./run-permission-tests.sh --coverage      # Avec couverture"
    echo "  ./run-permission-tests.sh --all           # Tous les tests (défaut)"
    exit 1
    ;;
esac

echo ""
echo "✅ Tests complétés!"
