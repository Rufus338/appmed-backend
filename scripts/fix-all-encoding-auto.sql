-- Script SQL automatique pour corriger l'encodage dans TOUTES les tables existantes
-- Ce script détecte automatiquement les tables et colonnes

DO $$
DECLARE
    table_rec RECORD;
    column_rec RECORD;
    update_sql TEXT;
    where_clause TEXT;
    set_clause TEXT;
    has_bad_data BOOLEAN;
BEGIN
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
        has_bad_data := false;
        
        -- Parcourir toutes les colonnes texte de cette table
        FOR column_rec IN 
            SELECT column_name 
            FROM information_schema.columns
            WHERE table_schema = 'public'
            AND table_name = table_rec.table_name
            AND data_type IN ('character varying', 'text', 'varchar', 'char')
            ORDER BY column_name
        LOOP
            -- Construire la clause SET
            IF set_clause <> '' THEN
                set_clause := set_clause || ', ';
            END IF;
            
            -- Correction des caractères accentués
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
                GET DIAGNOSTICS has_bad_data = ROW_COUNT;
                
                IF has_bad_data > 0 THEN
                    RAISE NOTICE 'Table % corrigée: % lignes modifiées', table_rec.table_name, has_bad_data;
                ELSE
                    RAISE NOTICE 'Table % vérifiée: aucune donnée à corriger', table_rec.table_name;
                END IF;
            EXCEPTION WHEN OTHERS THEN
                RAISE NOTICE 'Erreur sur table %: %', table_rec.table_name, SQLERRM;
            END;
        END IF;
    END LOOP;
    
    RAISE NOTICE 'Correction terminée!';
END $$;

-- Rapport final: compter les enregistrements avec "??" restants
DO $$
DECLARE
    table_rec RECORD;
    column_rec RECORD;
    count_sql TEXT;
    bad_count INTEGER;
    total_bad INTEGER := 0;
BEGIN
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
        count_sql := 'SELECT COUNT(*) FROM ' || quote_ident(table_rec.table_name) || ' WHERE ';
        
        FOR column_rec IN 
            SELECT column_name 
            FROM information_schema.columns
            WHERE table_schema = 'public'
            AND table_name = table_rec.table_name
            AND data_type IN ('character varying', 'text', 'varchar', 'char')
        LOOP
            IF bad_count = 0 THEN
                count_sql := count_sql || quote_ident(column_rec.column_name) || ' LIKE ''%??%''';
            ELSE
                count_sql := count_sql || ' OR ' || quote_ident(column_rec.column_name) || ' LIKE ''%??%''';
            END IF;
            bad_count := bad_count + 1;
        END LOOP;
        
        IF bad_count > 0 THEN
            BEGIN
                EXECUTE count_sql INTO bad_count;
                IF bad_count > 0 THEN
                    RAISE NOTICE 'Table %: % enregistrements avec "??"', table_rec.table_name, bad_count;
                    total_bad := total_bad + bad_count;
                END IF;
            EXCEPTION WHEN OTHERS THEN
                -- Ignorer les erreurs de comptage
                NULL;
            END;
        END IF;
    END LOOP;
    
    IF total_bad = 0 THEN
        RAISE NOTICE '✅ Aucune donnée avec "??" restante!';
    ELSE
        RAISE NOTICE '⚠️ Total: % enregistrements avec "??" restants', total_bad;
    END IF;
END $$;

