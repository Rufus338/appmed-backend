#!/bin/bash
# Script de migration PostgreSQL vers Neon
# Usage: ./scripts/migrate-to-neon.sh

set -e

# Couleurs pour les messages
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
CYAN='\033[0;36m'
NC='\033[0m' # No Color

echo -e "${CYAN}========================================${NC}"
echo -e "${CYAN}Migration PostgreSQL vers Neon${NC}"
echo -e "${CYAN}========================================${NC}"
echo ""

# Paramètres par défaut
LOCAL_HOST="${LOCAL_HOST:-localhost}"
LOCAL_PORT="${LOCAL_PORT:-5432}"
LOCAL_USER="${LOCAL_USER:-postgres}"
LOCAL_DATABASE="${LOCAL_DATABASE:-appmed_db}"
BACKUP_FILE="backup_$(date +%Y%m%d_%H%M%S).sql"

# Vérifier les arguments
if [ -z "$1" ]; then
    echo -e "${RED}❌ Erreur: URL Neon requise${NC}"
    echo ""
    echo "Usage: $0 <neon_url> [local_host] [local_port] [local_user] [local_database]"
    echo ""
    echo "Exemple:"
    echo "  $0 'postgresql://user:pass@ep-xxx.neon.tech/db?sslmode=require'"
    echo ""
    exit 1
fi

NEON_URL="$1"
LOCAL_HOST="${2:-$LOCAL_HOST}"
LOCAL_PORT="${3:-$LOCAL_PORT}"
LOCAL_USER="${4:-$LOCAL_USER}"
LOCAL_DATABASE="${5:-$LOCAL_DATABASE}"

# Vérifier que pg_dump et psql sont disponibles
if ! command -v pg_dump &> /dev/null; then
    echo -e "${RED}❌ Erreur: pg_dump n'est pas trouvé${NC}"
    echo "   Installez PostgreSQL: sudo apt-get install postgresql-client"
    exit 1
fi

if ! command -v psql &> /dev/null; then
    echo -e "${RED}❌ Erreur: psql n'est pas trouvé${NC}"
    echo "   Installez PostgreSQL: sudo apt-get install postgresql-client"
    exit 1
fi

echo -e "${GREEN}✅ PostgreSQL trouvé${NC}"
echo ""

# Étape 1: Exporter depuis PostgreSQL local
echo -e "${YELLOW}📦 Étape 1: Exportation depuis PostgreSQL local...${NC}"
echo "   Host: $LOCAL_HOST"
echo "   Port: $LOCAL_PORT"
echo "   Database: $LOCAL_DATABASE"
echo ""

read -sp "Entrez le mot de passe PostgreSQL local: " LOCAL_PASSWORD
echo ""

echo "   Exportation en cours..."
if pg_dump -h "$LOCAL_HOST" -p "$LOCAL_PORT" -U "$LOCAL_USER" -d "$LOCAL_DATABASE" > "$BACKUP_FILE"; then
    FILE_SIZE=$(du -h "$BACKUP_FILE" | cut -f1)
    echo -e "${GREEN}✅ Exportation réussie: $BACKUP_FILE ($FILE_SIZE)${NC}"
    echo ""
else
    echo -e "${RED}❌ Erreur lors de l'exportation${NC}"
    exit 1
fi

# Étape 2: Importer dans Neon
echo -e "${YELLOW}🚀 Étape 2: Importation vers Neon...${NC}"
echo ""

read -p "Voulez-vous importer maintenant dans Neon? (O/N) " -n 1 -r
echo ""

if [[ ! $REPLY =~ ^[Oo]$ ]]; then
    echo -e "${YELLOW}   Importation annulée. Vous pouvez importer manuellement avec:${NC}"
    echo -e "${CYAN}   psql \"$NEON_URL\" < $BACKUP_FILE${NC}"
    exit 0
fi

echo "   Importation en cours..."
echo "   (Cela peut prendre quelques minutes selon la taille de la base de données)"
echo ""

if PGPASSWORD="$LOCAL_PASSWORD" psql "$NEON_URL" < "$BACKUP_FILE"; then
    echo ""
    echo -e "${GREEN}✅ Migration terminée avec succès!${NC}"
    echo ""
    echo -e "${CYAN}Prochaines étapes:${NC}"
    echo "   1. Vérifiez les données dans Neon"
    echo "   2. Mettez à jour votre fichier .env avec DATABASE_URL"
    echo "   3. Testez la connexion avec: npm run start:dev"
    echo ""
else
    echo -e "${RED}❌ Erreur lors de l'importation${NC}"
    echo ""
    echo -e "${YELLOW}Vous pouvez réessayer manuellement avec:${NC}"
    echo -e "${CYAN}   psql \"$NEON_URL\" < $BACKUP_FILE${NC}"
    exit 1
fi

