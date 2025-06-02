module.exports = {
  parser: '@typescript-eslint/parser',
  plugins: ['@typescript-eslint', 'import', 'unused-imports'],
  extends: [
    'eslint:recommended',
    'plugin:@typescript-eslint/recommended',
    'plugin:import/errors',
    'plugin:import/warnings',
    'plugin:import/typescript',
  ],
  rules: {
    // supprime automatiquement les imports inutilisés
    'unused-imports/no-unused-imports': 'error',
    // alerte sur les variables déclarées mais non utilisées
    '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    // ordonnancement des imports
    'import/order': ['warn', { 'newlines-between': 'always' }],
  },
};
