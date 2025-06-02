import { Test, TestingModule } from '@nestjs/testing';
import { AppController } from './app.controller';
import { AppService } from './app.service';

// Début du bloc de test pour AppController

describe('AppController', () => {
  let appController: AppController;
  let appService: AppService;

  // Avant chaque test, nous configurons le module de test
  beforeEach(async () => {
    const app: TestingModule = await Test.createTestingModule({
      controllers: [AppController],
      providers: [AppService],
    }).compile();

    appController = app.get<AppController>(AppController);
    appService = app.get<AppService>(AppService);
  });

  // Test pour vérifier la méthode getHello
  it('devrait retourner "Hello World!"', () => {
    // Simule le comportement de la méthode getHello du service
    jest.spyOn(appService, 'getHello').mockImplementation(() => 'Hello World!');

    // Vérifie que le contrôleur retourne la valeur attendue
      expect(appController.getHello()).toBe('Hello World!');
  });
});

// Fin du bloc de test pour AppController
