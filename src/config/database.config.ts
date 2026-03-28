import { registerAs } from '@nestjs/config';

export default registerAs('database', () => ({
  // Use unified environment variable names used in .env (DATABASE_*)
  host: process.env.DATABASE_HOST || process.env.DB_HOST || 'localhost',
  port: parseInt(
    process.env.DATABASE_PORT || process.env.DB_PORT || '5432',
    10,
  ),
  username:
    process.env.DATABASE_USERNAME || process.env.DB_USERNAME || 'postgres',
  password:
    process.env.DATABASE_PASSWORD || process.env.DB_PASSWORD || 'password',
  name: process.env.DATABASE_NAME || process.env.DB_NAME || 'mediqora_db',
  poolSize: parseInt(
    process.env.DATABASE_POOL_SIZE || process.env.DB_POOL_SIZE || '10',
    10,
  ),
}));
