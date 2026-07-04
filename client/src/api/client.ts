import axios from 'axios';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000';

export const apiClient = axios.create({
  baseURL: `${API_URL}/v1`,
  headers: {
    'Content-Type': 'application/json',
  },
});

apiClient.interceptors.request.use((config) => {
  const apiKey = localStorage.getItem('vulnmosaic_api_key');
  if (apiKey) {
    config.headers['X-API-Key'] = apiKey;
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('vulnmosaic_api_key');
      window.location.href = '/settings';
    }
    return Promise.reject(error);
  }
);

export interface PaginatedResponse<T> {
  data: T[];
  meta: {
    total: number;
    page: number;
    perPage: number;
    totalPages: number;
  };
}

export interface Vulnerability {
  id: string;
  source: 'npm' | 'pypi' | 'github' | 'nvd';
  externalId: string;
  cveId: string | null;
  title: string;
  description: string;
  severityNormalized: number;
  severityOriginal: string;
  publishedAt: string;
  updatedAt: string;
  status: 'active' | 'resolved' | 'disputed';
  riskScore: number | null;
  riskForecast: {
    windowStart: string;
    windowEnd: string;
    confidence: number;
  } | null;
  createdAt: string;
  affectedPackages: Array<{
    id: string;
    ecosystem: string;
    packageName: string;
    affectedVersionRange: string;
    fixedVersion: string | null;
  }>;
}

export interface Repository {
  id: string;
  name: string;
  platform: string;
  language: string;
  createdAt: string;
}

export interface WebhookSubscription {
  id: string;
  apiKeyId: string;
  targetUrl: string;
  filters: {
    severityMin?: number;
    ecosystems?: string[];
    repos?: string[];
    statuses?: string[];
  };
  isActive: boolean;
  createdAt: string;
}

export interface TrendData {
  date: string;
  new: number;
  resolved: number;
  critical: number;
}

export interface RiskSummary {
  avgRiskScore: number;
  highRiskCount: number;
  criticalCount: number;
  totalActive: number;
}

export interface ApiKeyResponse {
  id: string;
  key: string;
  keyMasked: string;
  label: string;
  scopes: string[];
  repos: string[];
  createdAt: string;
}

export const vulnerabilitiesApi = {
  list: (params?: Record<string, unknown>) =>
    apiClient.get<PaginatedResponse<Vulnerability>>('/vulnerabilities', { params }),

  getById: (id: string) =>
    apiClient.get<Vulnerability>(`/vulnerabilities/${id}`),

  getByCve: (cveId: string) =>
    apiClient.get<Vulnerability>(`/vulnerabilities/cve/${cveId}`),

  search: (body: Record<string, unknown>) =>
    apiClient.post<PaginatedResponse<Vulnerability>>('/vulnerabilities/search', body),
};

export const repositoriesApi = {
  list: (params?: Record<string, unknown>) =>
    apiClient.get<{ data: Repository[]; meta: { total: number; page: number; perPage: number } }>('/repositories', { params }),

  getByName: (name: string) =>
    apiClient.get<Repository & { vulnerabilityCount: Record<string, number> }>(`/repositories/${name}`),

  getVulnerabilities: (name: string, params?: Record<string, unknown>) =>
    apiClient.get<PaginatedResponse<Vulnerability>>(`/repositories/${name}/vulnerabilities`, { params }),

  create: (data: { name: string; platform?: string; language?: string }) =>
    apiClient.post<Repository>('/repositories', data),

  delete: (name: string) =>
    apiClient.delete(`/repositories/${name}`),
};

export const webhooksApi = {
  list: () =>
    apiClient.get<WebhookSubscription[]>('/webhooks'),

  create: (data: { targetUrl: string; filters?: Record<string, unknown> }) =>
    apiClient.post<WebhookSubscription>('/webhooks', data),

  update: (id: string, data: Partial<WebhookSubscription>) =>
    apiClient.patch<WebhookSubscription>(`/webhooks/${id}`, data),

  delete: (id: string) =>
    apiClient.delete(`/webhooks/${id}`),

  getDeliveries: (id: string, params?: Record<string, unknown>) =>
    apiClient.get(`/webhooks/${id}/deliveries`, { params }),
};

export const analyticsApi = {
  getTrends: (params?: { from?: string; to?: string; granularity?: string }) =>
    apiClient.get<{ data: TrendData[] }>('/analytics/trends', { params }),

  getTopAffected: (params?: { limit?: number; from?: string; to?: string }) =>
    apiClient.get<{ data: Array<{ repository: string; count: number; critical: number }> }>('/analytics/top-affected', { params }),

  getRiskSummary: (params?: { from?: string; to?: string }) =>
    apiClient.get<RiskSummary>('/analytics/risk-summary', { params }),

  getSeverityDistribution: (params?: { from?: string; to?: string }) =>
    apiClient.get<{ data: Array<{ severity: string; count: number }> }>('/analytics/severity-distribution', { params }),

  getEcosystemDistribution: (params?: { from?: string; to?: string }) =>
    apiClient.get<{ data: Array<{ ecosystem: string; count: number }> }>('/analytics/ecosystem-distribution', { params }),
};

export const predictApi = {
  getRiskPrediction: (vulnerabilityId: string) =>
    apiClient.get(`/predict/vulnerability/${vulnerabilityId}`),

  getTrending: (params?: { limit?: number }) =>
    apiClient.get<{ data: Vulnerability[] }>('/predict/trending', { params }),
};

export const apiKeysApi = {
  create: (data: { label: string; scopes?: string[]; repos?: string[] }) =>
    apiClient.post<ApiKeyResponse>('/api-keys', data),

  list: () =>
    apiClient.get<ApiKeyResponse[]>('/api-keys'),

  delete: (id: string) =>
    apiClient.delete(`/api-keys/${id}`),
};
