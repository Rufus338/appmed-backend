export default async () => {
  // Nettoyage global après tous les tests d'intégration
  console.log('🧹 Global teardown completed for integration tests');

  // Forcer la fermeture de tous les handles ouverts
  if (global.gc) {
    global.gc();
  }
};
