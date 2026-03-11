import { Injectable } from '@nestjs/common';

export interface ApiResponse<T = any> {
  success: boolean;
  message: string;
  data?: T;
  errors?: string[];
  meta?: {
    total?: number;
    page?: number;
    limit?: number;
    totalPages?: number;
  };
}

@Injectable()
export class ResponseService {
  success<T>(
    message: string,
    data: T,
    meta?: {
      total?: number;
      page?: number;
      limit?: number;
      totalPages?: number;
    },
  ): ApiResponse<T> {
    const response: any = {
      success: true,
      message,
      data,
    };

    if (meta && Object.keys(meta).length > 0) {
      response.meta = meta;
    }

    return response as ApiResponse<T>;
  }

  successWithMeta<T>(
    data: T,
    meta: ApiResponse['meta'],
    message: string = 'Opération réussie',
  ): ApiResponse<T> {
    const response: any = {
      success: true,
      message,
      data,
    };

    if (meta && Object.keys(meta).length > 0) {
      response.meta = meta;
    }

    return response as ApiResponse<T>;
  }

  error(
    message: string,
    errors?: string[],
  ): ApiResponse<any> {
    const response: any = {
      success: false,
      message,
    };

    if (errors) {
      response.errors = errors;
    }

    return response;
  }

  created<T>(
    data: T,
    message: string = 'Ressource créée avec succès',
  ): ApiResponse<T> {
    return {
      success: true,
      message,
      data,
    };
  }

  updated<T>(
    data: T,
    message: string = 'Ressource mise à jour avec succès',
  ): ApiResponse<T> {
    return {
      success: true,
      message,
      data,
    };
  }

  deleted(message: string = 'Ressource supprimée avec succès'): ApiResponse {
    return {
      success: true,
      message,
    };
  }
}
