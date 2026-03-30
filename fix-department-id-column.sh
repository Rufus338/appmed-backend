#!/bin/bash

# 🔧 Script to fix the department_id column in PostgreSQL

# Get database credentials from environment or use defaults
DB_HOST=${DATABASE_HOST:-localhost}
DB_PORT=${DATABASE_PORT:-5432}
DB_NAME=${DATABASE_NAME:-appmed_db}
DB_USER=${DATABASE_USERNAME:-postgres}
DB_PASSWORD=${DATABASE_PASSWORD:-}

# Export password for psql (non-interactive)
export PGPASSWORD=$DB_PASSWORD

echo "🔍 Fixing department_id column type in staff_membership table..."
echo "📍 Database: $DB_HOST:$DB_PORT/$DB_NAME"

# Run the SQL fix script
psql -h $DB_HOST -p $DB_PORT -U $DB_USER -d $DB_NAME -f fix-department-id-column.sql

if [ $? -eq 0 ]; then
    echo ""
    echo "✅ SUCCESS: department_id column has been converted from UUID to INTEGER"
    echo "   The database schema now matches the TypeORM entity definition."
else
    echo ""
    echo "❌ ERROR: Failed to fix the column. Please check:"
    echo "   1. Database connection credentials"
    echo "   2. Whether the staff_membership table exists"
    echo "   3. PostgreSQL error logs"
    exit 1
fi

# Clear the password variable
unset PGPASSWORD
