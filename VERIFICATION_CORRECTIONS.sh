#!/usr/bin/env bash
# ✅ VALIDATION SCRIPT - Audit de Conformité
# 
# Ce script vérifie que toutes les corrections ont été appliquées correctement
# Exécution: cd appmed-backend && bash VERIFICATION_CORRECTIONS.sh

echo "╔═══════════════════════════════════════════════════════════════╗"
echo "║      ✅ VÉRIFICATION DES CORRECTIONS - AUDIT CONFORMITÉ      ║"
echo "╚═══════════════════════════════════════════════════════════════╝"
echo ""

# Couleurs
GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

PASS=0
FAIL=0

# Fonction pour vérifier un fichier
check_file() {
    if [ -f "$1" ]; then
        echo -e "${GREEN}✅${NC} Fichier trouvé: $1"
        ((PASS++))
    else
        echo -e "${RED}❌${NC} Fichier manquant: $1"
        ((FAIL++))
    fi
}

# Fonction pour vérifier une ligne dans un fichier
check_content() {
    if grep -q "$2" "$1"; then
        echo -e "${GREEN}✅${NC} Contenu OK: $3"
        ((PASS++))
    else
        echo -e "${RED}❌${NC} Contenu manquant: $3"
        ((FAIL++))
    fi
}

echo "📁 VÉRIFICATION DES FICHIERS"
echo "═══════════════════════════════════════════════════════════════"
echo ""

check_file "src/staff/entities/membership-role.entity.ts"
check_file "src/staff/staff.service.ts"
check_file "src/staff/staff.controller.ts"
check_file "src/staff/staff-compliance.spec.ts"
check_file "CORRECTIONS_AUDIT_CONFORMITE.md"

echo ""
echo "📝 VÉRIFICATION DU CONTENU"
echo "═══════════════════════════════════════════════════════════════"
echo ""

# Vérifier MembershipRole documentation
check_content "src/staff/entities/membership-role.entity.ts" \
    "Un membership ne peut avoir QU'UN SEUL r.*le valide" \
    "MembershipRole: documentation mise à jour"

# Vérifier validation rôle unique dans service
check_content "src/staff/staff.service.ts" \
    "reallyActiveRoles" \
    "assignRoleToMembership: validation rôle unique"

check_content "src/staff/staff.service.ts" \
    "ConflictException" \
    "assignRoleToMembership: lance exception 409"

# Vérifier controller
check_content "src/staff/staff.controller.ts" \
    "UpdateIdentityDto" \
    "PATCH ':id' utilise UpdateIdentityDto"

check_content "src/staff/staff.controller.ts" \
    "DEPRECATED v3.0" \
    "Endpoints marqués DEPRECATED"

# Vérifier tests
check_content "src/staff/staff-compliance.spec.ts" \
    "P1-002.*LEVER 409 ConflictException" \
    "Test: Violation rôle actif"

check_content "src/staff/staff-compliance.spec.ts" \
    "P2-001.*UpdateIdentityDto" \
    "Test: DTOs séparés"

echo ""
echo "🏗️  VÉRIFICATION DE LA COMPILATION"
echo "═══════════════════════════════════════════════════════════════"
echo ""

if npm run build > /dev/null 2>&1; then
    echo -e "${GREEN}✅${NC} Compilation réussie (npm run build)"
    ((PASS++))
else
    echo -e "${RED}❌${NC} Erreurs de compilation détectées"
    ((FAIL++))
    npm run build
fi

echo ""
echo "📊 RÉSUMÉ FINAL"
echo "═══════════════════════════════════════════════════════════════"
echo ""

TOTAL=$((PASS + FAIL))
PERCENT=$((PASS * 100 / TOTAL))

echo "Vérifications réussies: ${GREEN}$PASS/$TOTAL${NC}"
echo "Vérifications échouées: ${RED}$FAIL/$TOTAL${NC}"
echo "Taux de réussite: $PERCENT%"

echo ""

if [ $FAIL -eq 0 ]; then
    echo -e "${GREEN}╔════════════════════════════════════════════════════════╗${NC}"
    echo -e "${GREEN}║   ✅ TOUTES LES VÉRIFICATIONS SONT PASSÉES!             ║${NC}"
    echo -e "${GREEN}║                                                        ║${NC}"
    echo -e "${GREEN}║   Prochaines étapes:                                  ║${NC}"
    echo -e "${GREEN}║   1. npm test -- src/staff/staff-compliance.spec.ts   ║${NC}"
    echo -e "${GREEN}║   2. Vérifier les 29 tests passent                    ║${NC}"
    echo -e "${GREEN}║   3. Déployer en staging puis production             ║${NC}"
    echo -e "${GREEN}╚════════════════════════════════════════════════════════╝${NC}"
    exit 0
else
    echo -e "${RED}╔════════════════════════════════════════════════════════╗${NC}"
    echo -e "${RED}║   ❌ CERTAINES VÉRIFICATIONS ONT ÉCHOUÉ                 ║${NC}"
    echo -e "${RED}║                                                        ║${NC}"
    echo -e "${RED}║   Veuillez corriger les erreurs ci-dessus avant de    ║${NC}"
    echo -e "${RED}║   continuer.                                          ║${NC}"
    echo -e "${RED}╚════════════════════════════════════════════════════════╝${NC}"
    exit 1
fi
