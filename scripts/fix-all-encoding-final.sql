-- Script SQL final pour corriger l'encodage - Exclut les colonnes boolean
-- Ce script détecte automatiquement les tables et colonnes texte uniquement

DO $$
DECLARE
    table_rec RECORD;
    column_rec RECORD;
    update_sql TEXT;
    where_clause TEXT;
    set_clause TEXT;
    rows_updated INTEGER;
BEGIN
    RAISE NOTICE '========================================';
    RAISE NOTICE 'Début de la correction d''encodage';
    RAISE NOTICE '========================================';
    
    -- Parcourir toutes les tables du schéma public
    FOR table_rec IN 
        SELECT table_name 
        FROM information_schema.tables 
        WHERE table_schema = 'public' 
        AND table_type = 'BASE TABLE'
        ORDER BY table_name
    LOOP
        -- Réinitialiser les variables pour chaque table
        set_clause := '';
        where_clause := '';
        rows_updated := 0;
        
        -- Parcourir toutes les colonnes texte de cette table (EXCLURE boolean, integer, etc.)
        FOR column_rec IN 
            SELECT column_name, data_type
            FROM information_schema.columns
            WHERE table_schema = 'public'
            AND table_name = table_rec.table_name
            AND data_type IN ('character varying', 'text', 'varchar', 'char')
            AND data_type NOT IN ('boolean', 'integer', 'bigint', 'smallint', 'numeric', 'decimal', 'real', 'double precision')
            ORDER BY column_name
        LOOP
            -- Construire la clause SET
            IF set_clause <> '' THEN
                set_clause := set_clause || ', ';
            END IF;
            
            -- Correction des caractères accentués (remplacer chaque "??" séquentiellement)
            set_clause := set_clause || quote_ident(column_rec.column_name) || 
                ' = REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(' ||
                quote_ident(column_rec.column_name) || 
                ', ''??'', ''é''), ''??'', ''è''), ''??'', ''à''), ''??'', ''ù''), ''??'', ''ô''), ''??'', ''ê''), ''??'', ''î''), ''??'', ''û'')';
            
            -- Construire la clause WHERE
            IF where_clause <> '' THEN
                where_clause := where_clause || ' OR ';
            END IF;
            where_clause := where_clause || quote_ident(column_rec.column_name) || ' LIKE ''%??%''';
        END LOOP;
        
        -- Si on a des colonnes texte, exécuter la mise à jour
        IF set_clause <> '' AND where_clause <> '' THEN
            update_sql := 'UPDATE ' || quote_ident(table_rec.table_name) || 
                         ' SET ' || set_clause ||
                         ' WHERE ' || where_clause;
            
            BEGIN
                EXECUTE update_sql;
                GET DIAGNOSTICS rows_updated = ROW_COUNT;
                
                IF rows_updated > 0 THEN
                    RAISE NOTICE '✅ Table %: % lignes corrigées', table_rec.table_name, rows_updated;
                END IF;
            EXCEPTION WHEN OTHERS THEN
                RAISE NOTICE '⚠️ Erreur sur table %: %', table_rec.table_name, SQLERRM;
            END;
        END IF;
    END LOOP;
    
    RAISE NOTICE '========================================';
    RAISE NOTICE 'Correction terminée!';
    RAISE NOTICE '========================================';
END $$;

-- Rapport final: compter les enregistrements avec "??" restants
DO $$
DECLARE
    table_rec RECORD;
    column_rec RECORD;
    count_sql TEXT;
    bad_count INTEGER;
    total_bad INTEGER := 0;
    has_columns BOOLEAN;
BEGIN
    RAISE NOTICE '';
    RAISE NOTICE '========================================';
    RAISE NOTICE 'Rapport final - Données avec "??" restantes';
    RAISE NOTICE '========================================';
    
    FOR table_rec IN 
        SELECT table_name 
        FROM information_schema.tables 
        WHERE table_schema = 'public' 
        AND table_type = 'BASE TABLE'
        ORDER BY table_name
    LOOP
        bad_count := 0;
        has_columns := false;
        count_sql := 'SELECT COUNT(*) FROM ' || quote_ident(table_rec.table_name) || ' WHERE (';
        
        FOR column_rec IN 
            SELECT column_name, data_type
            FROM information_schema.columns
            WHERE table_schema = 'public'
            AND table_name = table_rec.table_name
            AND data_type IN ('character varying', 'text', 'varchar', 'char')
            AND data_type NOT IN ('boolean', 'integer', 'bigint', 'smallint', 'numeric', 'decimal', 'real', 'double precision')
        LOOP
            has_columns := true;
            IF bad_count > 0 THEN
                count_sql := count_sql || ' OR ';
            END IF;
            count_sql := count_sql || quote_ident(column_rec.column_name) || ' LIKE ''%??%''';
            bad_count := bad_count + 1;
        END LOOP;
        
        count_sql := count_sql || ')';
        
        IF has_columns THEN
            BEGIN
                EXECUTE count_sql INTO bad_count;
                IF bad_count > 0 THEN
                    RAISE NOTICE '⚠️ Table %: % enregistrements avec "??"', table_rec.table_name, bad_count;
                    total_bad := total_bad + bad_count;
                END IF;
            EXCEPTION WHEN OTHERS THEN
                -- Ignorer les erreurs de comptage
                NULL;
            END;
        END IF;
    END LOOP;
    
    RAISE NOTICE '========================================';
    IF total_bad = 0 THEN
        RAISE NOTICE '✅ SUCCÈS: Aucune donnée avec "??" restante!';
    ELSE
        RAISE NOTICE '⚠️ ATTENTION: Total % enregistrements avec "??" restants', total_bad;
        RAISE NOTICE '   Certains caractères peuvent nécessiter une correction manuelle';
    END IF;
    RAISE NOTICE '========================================';
END $$;

