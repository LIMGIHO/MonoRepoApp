import { API_CONFIG, DEFAULT_HEADERS } from './config';
import { ErrorResponse } from './types';

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export class NetworkError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'NetworkError';
  }
}

class ApiClient {
  private baseUrl: string;
  private timeout: number;
  private retryCount: number;
  private retryDelay: number;

  constructor() {
    this.baseUrl = API_CONFIG.BASE_URL;
    this.timeout = API_CONFIG.TIMEOUT;
    this.retryCount = API_CONFIG.RETRY_COUNT;
    this.retryDelay = API_CONFIG.RETRY_DELAY;
  }

  private async delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  private async fetchWithTimeout(
    url: string, 
    options: RequestInit
  ): Promise<Response> {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.timeout);

    try {
      const response = await fetch(url, {
        ...options,
        signal: controller.signal,
      });
      clearTimeout(timeoutId);
      return response;
    } catch (error) {
      clearTimeout(timeoutId);
      if (error instanceof Error && error.name === 'AbortError') {
        throw new NetworkError('요청 시간이 초과되었습니다');
      }
      throw new NetworkError('네트워크 연결에 실패했습니다');
    }
  }

  async request<T>(
    endpoint: string,
    options: RequestInit = {}
  ): Promise<T> {
    const url = `${this.baseUrl}${endpoint}`;
    const requestOptions: RequestInit = {
      ...options,
      headers: {
        ...DEFAULT_HEADERS,
        ...options.headers,
      },
    };

    let lastError: Error;

    for (let attempt = 0; attempt <= this.retryCount; attempt++) {
      try {
        const response = await this.fetchWithTimeout(url, requestOptions);

        if (!response.ok) {
          let errorData: ErrorResponse;
          try {
            errorData = await response.json();
          } catch {
            errorData = {
              code: 'UNKNOWN_ERROR',
              message: `HTTP ${response.status}`,
            };
          }
          throw new ApiError(response.status, errorData.code, errorData.message);
        }

        const data = await response.json();
        return data;
      } catch (error) {
        lastError = error as Error;
        
        // 마지막 시도가 아니고 재시도 가능한 에러인 경우 재시도
        if (attempt < this.retryCount && 
            (error instanceof NetworkError || 
             (error instanceof ApiError && error.status >= 500))) {
          await this.delay(this.retryDelay);
          continue;
        }
        
        throw error;
      }
    }

    throw lastError!;
  }

  async get<T>(endpoint: string, params?: Record<string, string>): Promise<T> {
    const url = new URL(endpoint, this.baseUrl);
    if (params) {
      Object.entries(params).forEach(([key, value]) => {
        url.searchParams.append(key, value);
      });
    }
    
    return this.request<T>(url.pathname + url.search);
  }

  async post<T>(endpoint: string, data?: unknown): Promise<T> {
    return this.request<T>(endpoint, {
      method: 'POST',
      body: data ? JSON.stringify(data) : undefined,
    });
  }
}

export const apiClient = new ApiClient();
