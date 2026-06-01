import { AppDataSource } from './src/data-source';

async function testConnection() {
  try {
    console.log('Attempting to initialize data source...');
    await AppDataSource.initialize();
    console.log('Successfully connected!');
    await AppDataSource.destroy();
    console.log('Successfully disconnected!');
  } catch (error) {
    console.error('Failed to initialize data source:', error);
  }
}

testConnection();
