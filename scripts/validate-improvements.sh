#!/bin/bash
# ✅ Script de validation des améliorations performance & architecture
# Usage: ./scripts/validate-improvements.sh

set -e

echo "🔍 Validation des améliorations performance & architecture..."
echo ""

# Couleurs
GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Compteurs
PASSED=0
FAILED=0

check() {
    if [ $? -eq 0 ]; then
        echo -e "${GREEN}✅ $1${NC}"
        ((PASSED++))
    else
        echo -e "${RED}❌ $1${NC}"
        ((FAILED++))
    fi
}

# 1. Lint
echo "1. Vérification ESLint..."
npm run lint > /dev/null 2>&1
check "ESLint"

# 2. Type check
echo "2. Vérification TypeScript..."
npm run typecheck > /dev/null 2>&1
check "TypeScript"

# 3. Tests unitaires
echo "3. Exécution des tests unitaires..."
npm run test -- --passWithNoTests > /dev/null 2>&1
check "Tests unitaires"

# 4. Tests de performance
echo "4. Exécution des tests de performance..."
npm run test -- test/performance/ > /dev/null 2>&1
check "Tests de performance"

# 5. Vérification des migrations
echo "5. Vérification des migrations..."
if [ -f "src/migrations/1763629000000-AddPerformanceIndexes.ts" ]; then
    check "Migration des index existe"
else
    echo -e "${RED}❌ Migration des index manquante${NC}"
    ((FAILED++))
fi

# 6. Vérification des patches
echo "6. Vérification des patches..."
PATCHES_COUNT=$(ls -1 patches/*.patch 2>/dev/null | wc -l)
if [ "$PATCHES_COUNT" -ge 7 ]; then
    check "Patches présents ($PATCHES_COUNT)"
else
    echo -e "${YELLOW}⚠️  Seulement $PATCHES_COUNT patches trouvés (attendu: 7)${NC}"
fi

# 7. Vérification des modules
echo "7. Vérification des modules créés..."
if [ -f "src/common/pagination/pagination.module.ts" ]; then
    check "Module PaginationModule"
else
    echo -e "${RED}❌ PaginationModule manquant${NC}"
    ((FAILED++))
fi

if [ -f "src/common/exceptions/exceptions.module.ts" ]; then
    check "Module ExceptionsModule"
else
    echo -e "${RED}❌ ExceptionsModule manquant${NC}"
    ((FAILED++))
fi

# Résumé
echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "📊 Résumé"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo -e "${GREEN}✅ Réussis: $PASSED${NC}"
echo -e "${RED}❌ Échoués: $FAILED${NC}"

if [ $FAILED -eq 0 ]; then
    echo ""
    echo -e "${GREEN}🎉 Toutes les validations ont réussi !${NC}"
    exit 0
else
    echo ""
    echo -e "${RED}⚠️  Certaines validations ont échoué. Veuillez corriger les erreurs.${NC}"
    exit 1
fi

