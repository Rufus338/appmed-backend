import { registerAs } from '@nestjs/config';

export default registerAs('database', () => {
  const dbUrl = process.env.DATABASE_URL;
  
  if (dbUrl) {
    return {
      url: dbUrl,
      ssl: dbUrl.includes('sslmode=require') || dbUrl.includes('neon.tech'),
      poolSize: parseInt(process.env.DATABASE_POOL_SIZE || '10', 10),
    };
  }

  return {
    host: process.env.DATABASE_HOST || 'localhost',
    port: parseInt(process.env.DATABASE_PORT || '5432', 10),
    username: process.env.DATABASE_USERNAME || 'postgres',
    password: process.env.DATABASE_PASSWORD || 'password',
    name: process.env.DATABASE_NAME || 'mediqora_db',
    poolSize: parseInt(process.env.DATABASE_POOL_SIZE || '10', 10),
    ssl: process.env.DATABASE_SSL === 'true' || (process.env.DATABASE_HOST || '').includes('neon.tech'),
  };
});
