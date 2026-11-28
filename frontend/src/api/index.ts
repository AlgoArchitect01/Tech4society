import { FlowCareApiService } from './contracts';
import { mockApi } from './adapters/mockAdapter';
import { realApi } from './adapters/realAdapter';

export const isMockMode = import.meta.env.VITE_USE_MOCK_API === 'true';

// Explicit API switch: Never silently fall back to mock if real backend is configured
export const api: FlowCareApiService = isMockMode ? mockApi : realApi;

export * from './contracts';
export * from './client';
