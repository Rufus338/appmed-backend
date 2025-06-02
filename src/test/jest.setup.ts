import { setImmediate } from 'timers';

// Augmenter le timeout pour les tests
jest.setTimeout(10000);

// Nettoyer les mocks après chaque test
afterEach(() => {
  jest.clearAllMocks();
  jest.clearAllTimers();
});

// Support pour les timers
global.setImmediate = setImmediate; 