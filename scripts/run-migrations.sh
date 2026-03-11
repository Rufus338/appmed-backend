#!/bin/bash

# Script pour exécuter les migrations et optimiser la base de données
set -e

echo "🚀 Starting AppMed Database Optimization..."

# Couleurs pour les logs
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Fonction pour logger
log() {
    echo -e "${GREEN}[$(date +'%Y-%m-%d %H:%M:%S')] $1${NC}"
}

error() {
    echo -e "${RED}[$(date +'%Y-%m-%d %H:%M:%S')] ERROR: $1${NC}"
    exit 1
}

warning() {
    echo -e "${YELLOW}[$(date +'%Y-%m-%d %H:%M:%S')] WARNING: $1${NC}"
}

info() {
    echo -e "${BLUE}[$(date +'%Y-%m-%d %H:%M:%S')] INFO: $1${NC}"
}

# Vérification des variables d'environnement
if [ -z "$DB_HOST" ] || [ -z "$DB_NAME" ] || [ -z "$DB_USER" ]; then
    error "Variables d'environnement manquantes: DB_HOST, DB_NAME, DB_USER"
fi

# Test de connexion à la base de données
log "Testing database connection..."
if ! PGPASSWORD=$DB_PASSWORD psql -h $DB_HOST -U $DB_USER -d $DB_NAME -c "SELECT 1;" > /dev/null 2>&1; then
    error "Impossible de se connecter à la base de données"
fi

# Sauvegarde avant migration
log "Creating database backup..."
backup_file="backup_$(date +%Y%m%d_%H%M%S).sql"
PGPASSWORD=$DB_PASSWORD pg_dump -h $DB_HOST -U $DB_USER $DB_NAME > $backup_file
log "Backup créé: $backup_file"

# Vérification de l'état actuel de la DB
log "Checking current database state..."
PGPASSWORD=$DB_PASSWORD psql -h $DB_HOST -U $DB_USER -d $DB_NAME -c "
SELECT 
    tablename,
    pg_size_pretty(pg_total_relation_size(schemaname||'.'||tablename)) as size
FROM pg_tables 
WHERE schemaname = 'public' 
ORDER BY pg_total_relation_size(schemaname||'.'||tablename) DESC 
LIMIT 10;
"

# Exécution des migrations
log "Running TypeORM migrations..."
if ! npm run migration:run; then
    error "Échec de l'exécution des migrations"
fi

# Mise à jour des statistiques
log "Updating database statistics..."
PGPASSWORD=$DB_PASSWORD psql -h $DB_HOST -U $DB_USER -d $DB_NAME -c "
ANALYZE patient;
ANALYZE consultation;
ANALYZE examen;
ANALYZE ordonnance;
ANALYZE dossier_medical;
ANALYZE acte_chirurgical;
ANALYZE audit_log;
ANALYZE staff;
ANALYZE \"user\";
"

# Vérification des indices créés
log "Checking created indexes..."
PGPASSWORD=$DB_PASSWORD psql -h $DB_HOST -U $DB_USER -d $DB_NAME -c "
SELECT 
    schemaname,
    tablename,
    indexname,
    indexdef
FROM pg_indexes 
WHERE schemaname = 'public' 
    AND indexname LIKE 'idx_%'
ORDER BY tablename, indexname;
"

# Test des vues matérialisées
log "Refreshing materialized views..."
PGPASSWORD=$DB_PASSWORD psql -h $DB_HOST -U $DB_USER -d $DB_NAME -c "
SELECT refresh_materialized_views();
"

# Vérification de l'intégrité des données
log "Checking data integrity..."
PGPASSWORD=$DB_PASSWORD psql -h $DB_HOST -U $DB_USER -d $DB_NAME -c "
SELECT * FROM check_data_integrity();
"

# Rapport de performance
log "Generating performance report..."
PGPASSWORD=$DB_PASSWORD psql -h $DB_HOST -U $DB_USER -d $DB_NAME -c "
SELECT * FROM monitor_database_performance();
"

# Vérification de l'utilisation des indices
log "Checking index usage..."
PGPASSWORD=$DB_PASSWORD psql -h $DB_HOST -U $DB_USER -d $DB_NAME -c "
SELECT * FROM v_index_usage 
WHERE usage_status != 'UNUSED' 
ORDER BY idx_scan DESC 
LIMIT 20;
"

# Identification des requêtes lentes potentielles
log "Checking for slow queries..."
PGPASSWORD=$DB_PASSWORD psql -h $DB_HOST -U $DB_USER -d $DB_NAME -c "
SELECT * FROM v_slow_queries LIMIT 10;
"

# Nettoyage des anciens logs (optionnel)
if [ "$CLEANUP_LOGS" = "true" ]; then
    log "Cleaning up old audit logs..."
    PGPASSWORD=$DB_PASSWORD psql -h $DB_HOST -U $DB_USER -d $DB_NAME -c "
    SELECT cleanup_old_audit_logs(365);
    "
fi

# Taille finale de la base
log "Final database size:"
PGPASSWORD=$DB_PASSWORD psql -h $DB_HOST -U $DB_USER -d $DB_NAME -c "
SELECT 
    pg_size_pretty(pg_database_size('$DB_NAME')) as database_size;
"

# Recommandations finales
log "🎉 Migration and optimization completed successfully!"
info "Recommandations:"
info "1. Surveillez les vues v_index_usage et v_slow_queries"
info "2. Exécutez refresh_materialized_views() quotidiennement"
info "3. Nettoyez les logs d'audit régulièrement avec cleanup_old_audit_logs()"
info "4. Surveillez l'utilisation mémoire et CPU après ces optimisations"

# Sauvegarde finale après optimisation
final_backup="optimized_$(date +%Y%m%d_%H%M%S).sql"
PGPASSWORD=$DB_PASSWORD pg_dump -h $DB_HOST -U $DB_USER $DB_NAME > $final_backup
log "Backup post-optimisation créé: $final_backup"

log "✅ Database optimization process completed!" 