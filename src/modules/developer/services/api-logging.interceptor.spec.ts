import { CallHandler, ExecutionContext } from '@nestjs/common';
import { of, lastValueFrom } from 'rxjs';
import { ApiLoggingInterceptor } from './api-logging.interceptor';

describe('ApiLoggingInterceptor', () => {
  const mockApiLogsService = {
    logRequest: jest.fn(),
  };

  const mockUsageService = {
    trackRequest: jest.fn(),
  };

  const mockPrometheusMetrics = {
    recordDeveloperApiRequest: jest.fn(),
  };

  const createContext = (reqOverrides: Record<string, any> = {}) => {
    const req = {
      url: '/api/patients',
      originalUrl: '/api/patients',
      method: 'POST',
      headers: {},
      body: { firstName: 'Jean' },
      ip: '127.0.0.1',
      user: { userId: 20, type: 'user', email: 'owner@example.com' },
      ...reqOverrides,
    };

    const res = {
      statusCode: 201,
    };

    const context = {
      switchToHttp: () => ({
        getRequest: () => req,
        getResponse: () => res,
      }),
    } as ExecutionContext;

    return { context, req, res };
  };

  const createHandler = (payload: any): CallHandler => ({
    handle: () => of(payload),
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should not fail the main response when api logging fails', async () => {
    mockApiLogsService.logRequest.mockRejectedValueOnce(new Error('db down'));

    const interceptor = new ApiLoggingInterceptor(
      mockApiLogsService as any,
      mockUsageService as any,
      mockPrometheusMetrics as any,
    );

    const { context } = createContext();
    const result = await lastValueFrom(
      interceptor.intercept(context, createHandler({ ok: true })),
    );

    expect(result).toEqual({ ok: true });

    await new Promise((resolve) => setImmediate(resolve));

    expect(mockApiLogsService.logRequest).toHaveBeenCalled();
  });

  it('should skip logging for swagger docs requests', async () => {
    const interceptor = new ApiLoggingInterceptor(
      mockApiLogsService as any,
      mockUsageService as any,
      mockPrometheusMetrics as any,
    );

    const { context } = createContext({
      url: '/api/docs',
      originalUrl: '/api/docs',
    });

    const result = await lastValueFrom(
      interceptor.intercept(context, createHandler({ ok: true })),
    );

    expect(result).toEqual({ ok: true });
    expect(mockApiLogsService.logRequest).not.toHaveBeenCalled();
    expect(mockUsageService.trackRequest).not.toHaveBeenCalled();
  });
});
