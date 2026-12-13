/**
 * @file server/services/httpClient.ts
 * @description Shared HTTP client with retry logic, exponential backoff, and rate limiting support.
 * Used by Polymarket and Kalshi API clients for reliable API communication.
 */

interface HttpClientOptions {
  baseUrl: string;
  defaultHeaders?: Record<string, string>;
  timeout?: number;
  maxRetries?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  /** Max requests per rolling minute (client-side throttle). Defaults to 50. */
  rateLimitMax?: number;
  /** Minimum gap between request starts, to avoid bursts. Defaults to 0. */
  minIntervalMs?: number;
}

interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "DELETE";
  headers?: Record<string, string>;
  body?: unknown;
  timeout?: number;
  skipRetry?: boolean;
}

interface HttpResponse<T> {
  data: T;
  status: number;
  headers: Headers;
}

export class HttpClientError extends Error {
  constructor(
    message: string,
    public status: number,
    public retryAfter?: number
  ) {
    super(message);
    this.name = "HttpClientError";
  }
}

export class HttpClient {
  private baseUrl: string;
  private defaultHeaders: Record<string, string>;
  private timeout: number;
  private maxRetries: number;
  private baseDelayMs: number;
  private maxDelayMs: number;
  
  private requestTimestamps: number[] = [];
  private readonly rateLimitWindow = 60000;
  private readonly rateLimitMax: number;
  private readonly minIntervalMs: number;
  private nextSlotAt = 0;

  constructor(options: HttpClientOptions) {
    this.baseUrl = options.baseUrl;
    this.defaultHeaders = options.defaultHeaders || {};
    this.timeout = options.timeout || 30000;
    this.maxRetries = options.maxRetries || 3;
    this.baseDelayMs = options.baseDelayMs || 1000;
    this.maxDelayMs = options.maxDelayMs || 30000;
    this.rateLimitMax = options.rateLimitMax || 50;
    this.minIntervalMs = options.minIntervalMs || 0;
  }

  private async sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  private addJitter(delayMs: number): number {
    const jitter = Math.random() * 0.3 * delayMs;
    return delayMs + jitter;
  }

  private calculateBackoff(attempt: number): number {
    const delay = Math.min(
      this.baseDelayMs * Math.pow(2, attempt),
      this.maxDelayMs
    );
    return this.addJitter(delay);
  }

  private async checkRateLimit(): Promise<void> {
    if (this.minIntervalMs > 0) {
      const slot = Math.max(Date.now(), this.nextSlotAt);
      this.nextSlotAt = slot + this.minIntervalMs;
      if (slot > Date.now()) await this.sleep(slot - Date.now());
    }
    const now = Date.now();
    this.requestTimestamps = this.requestTimestamps.filter(
      ts => now - ts < this.rateLimitWindow
    );
    
    if (this.requestTimestamps.length >= this.rateLimitMax) {
      const oldestTimestamp = this.requestTimestamps[0];
      const waitTime = this.rateLimitWindow - (now - oldestTimestamp) + 100;
      console.log(`[http-client] Rate limit reached, waiting ${waitTime}ms`);
      await this.sleep(waitTime);
    }
    
    this.requestTimestamps.push(Date.now());
  }

  async request<T>(path: string, options: RequestOptions = {}): Promise<HttpResponse<T>> {
    const url = `${this.baseUrl}${path}`;
    const method = options.method || "GET";
    const headers = {
      "Content-Type": "application/json",
      ...this.defaultHeaders,
      ...options.headers
    };
    
    let lastError: Error | null = null;
    
    for (let attempt = 0; attempt <= (options.skipRetry ? 0 : this.maxRetries); attempt++) {
      try {
        await this.checkRateLimit();
        
        const controller = new AbortController();
        const timeoutId = setTimeout(
          () => controller.abort(),
          options.timeout || this.timeout
        );
        
        const response = await fetch(url, {
          method,
          headers,
          body: options.body ? JSON.stringify(options.body) : undefined,
          signal: controller.signal
        });
        
        clearTimeout(timeoutId);
        
        if (response.status === 429) {
          const retryAfter = response.headers.get("Retry-After");
          const waitMs = retryAfter 
            ? parseInt(retryAfter, 10) * 1000 
            : this.calculateBackoff(attempt);
          
          console.log(`[http-client] Rate limited (429), waiting ${waitMs}ms before retry`);
          await this.sleep(waitMs);
          continue;
        }
        
        if (response.status >= 500) {
          const waitMs = this.calculateBackoff(attempt);
          console.log(`[http-client] Server error (${response.status}), retrying in ${waitMs}ms`);
          await this.sleep(waitMs);
          continue;
        }
        
        if (!response.ok) {
          const errorBody = await response.text();
          throw new HttpClientError(
            `HTTP ${response.status}: ${errorBody}`,
            response.status
          );
        }
        
        const contentType = response.headers.get("Content-Type");
        let data: T;
        
        if (contentType?.includes("application/json")) {
          data = await response.json();
        } else {
          data = await response.text() as unknown as T;
        }
        
        return {
          data,
          status: response.status,
          headers: response.headers
        };
        
      } catch (error) {
        lastError = error as Error;
        
        if (error instanceof HttpClientError) {
          throw error;
        }
        
        if ((error as Error).name === "AbortError") {
          console.log(`[http-client] Request timeout, attempt ${attempt + 1}/${this.maxRetries + 1}`);
        } else {
          console.log(`[http-client] Request failed: ${(error as Error).message}, attempt ${attempt + 1}/${this.maxRetries + 1}`);
        }
        
        if (attempt < this.maxRetries && !options.skipRetry) {
          const waitMs = this.calculateBackoff(attempt);
          await this.sleep(waitMs);
        }
      }
    }
    
    throw lastError || new Error("Request failed after all retries");
  }

  async get<T>(path: string, options: Omit<RequestOptions, "method" | "body"> = {}): Promise<T> {
    const response = await this.request<T>(path, { ...options, method: "GET" });
    return response.data;
  }

  async post<T>(path: string, body?: unknown, options: Omit<RequestOptions, "method" | "body"> = {}): Promise<T> {
    const response = await this.request<T>(path, { ...options, method: "POST", body });
    return response.data;
  }

  async put<T>(path: string, body?: unknown, options: Omit<RequestOptions, "method" | "body"> = {}): Promise<T> {
    const response = await this.request<T>(path, { ...options, method: "PUT", body });
    return response.data;
  }

  async delete<T>(path: string, options: Omit<RequestOptions, "method" | "body"> = {}): Promise<T> {
    const response = await this.request<T>(path, { ...options, method: "DELETE" });
    return response.data;
  }

  setDefaultHeader(key: string, value: string): void {
    this.defaultHeaders[key] = value;
  }

  removeDefaultHeader(key: string): void {
    delete this.defaultHeaders[key];
  }
}
