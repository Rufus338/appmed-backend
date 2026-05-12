/**
 * Migration-specific DataSource file for TypeORM CLI
 *
 * TypeORM CLI requires a file with ONLY a default export of DataSource.
 * This file re-exports the main AppDataSource for CLI usage.
 */
import { AppDataSource } from './data-source';

export default AppDataSource;
