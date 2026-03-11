import { ExecutionContext, CallHandler } from '@nestjs/common';
import { of } from 'rxjs';
import { PaginationInterceptor } from './pagination.interceptor';

describe('PaginationInterceptor', () => {
  let interceptor: PaginationInterceptor<any>;
  let mockContext: ExecutionContext;
  let mockCallHandler: CallHandler;

  beforeEach(() => {
    interceptor = new PaginationInterceptor();
    mockContext = {} as ExecutionContext;
  });

  it('should be defined', () => {
    expect(interceptor).toBeDefined();
  });

  it('should transform paginated response correctly', (done) => {
    const mockData = {
      items: [{ id: 1 }, { id: 2 }],
      meta: {
        total: 10,
        page: 1,
        limit: 2,
      },
    };

    mockCallHandler = {
      handle: () => of(mockData),
    };

    interceptor.intercept(mockContext, mockCallHandler).subscribe({
      next: (transformedResponse) => {
        expect(transformedResponse).toEqual({
          data: mockData.items,
          meta: {
            total: 10,
            page: 1,
            limit: 2,
            totalPages: 5,
          },
        });
      },
      complete: () => done(),
    });
  });

  it('should handle non-paginated response', (done) => {
    const mockData = { id: 1, name: 'test' };

    mockCallHandler = {
      handle: () => of(mockData),
    };

    interceptor.intercept(mockContext, mockCallHandler).subscribe({
      next: (response) => {
        expect(response).toEqual(mockData);
      },
      complete: () => done(),
    });
  });

  it('should handle null response', (done) => {
    mockCallHandler = {
      handle: () => of(null),
    };

    interceptor.intercept(mockContext, mockCallHandler).subscribe({
      next: (response) => {
        expect(response).toBeNull();
      },
      complete: () => done(),
    });
  });

  it('should calculate total pages correctly for different scenarios', (done) => {
    const testCases = [
      { total: 10, limit: 2, expectedPages: 5 },
      { total: 11, limit: 3, expectedPages: 4 },
      { total: 0, limit: 5, expectedPages: 0 },
      { total: 1, limit: 10, expectedPages: 1 },
    ];

    let completed = 0;

    testCases.forEach(({ total, limit, expectedPages }) => {
      const mockData = {
        items: [],
        meta: { total, limit, page: 1 },
      };

      mockCallHandler = {
        handle: () => of(mockData),
      };

      interceptor.intercept(mockContext, mockCallHandler).subscribe({
        next: (transformedResponse) => {
          expect(transformedResponse.meta.totalPages).toBe(expectedPages);
        },
        complete: () => {
          completed++;
          if (completed === testCases.length) {
            done();
          }
        },
      });
    });
  });
});
