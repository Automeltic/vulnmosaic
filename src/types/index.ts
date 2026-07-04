export type Ecosystem = 'npm' | 'pypi' | 'github' | 'nvd';
export type VulnerabilityStatus = 'active' | 'resolved' | 'disputed';
export type SeverityLevel = 'low' | 'medium' | 'high' | 'critical';
export type Platform = 'github' | 'gitlab' | 'bitbucket';
export type AlertStatus = 'pending' | 'delivered' | 'failed';

export interface Vulnerability {
  id: string;
  source: Ecosystem;
  externalId: string;
  cveId: string | null;
  title: string;
  description: string;
  severityNormalized: number;
  severityOriginal: string;
  publishedAt: Date;
  updatedAt: Date;
  status: VulnerabilityStatus;
  riskScore: number | null;
  riskForecast: RiskForecast | null;
  createdAt: Date;
}

export interface RiskForecast {
  windowStart: Date;
  windowEnd: Date;
  confidence: number;
}

export interface AffectedPackage {
  id: string;
  vulnerabilityId: string;
  ecosystem: Ecosystem;
  packageName: string;
  affectedVersionRange: string;
  fixedVersion: string | null;
}

export interface Repository {
  id: string;
  name: string;
  platform: Platform;
  language: string;
  createdAt: Date;
}

export interface RepositoryVulnerability {
  repositoryId: string;
  vulnerabilityId: string;
  detectedAt: Date;
  resolvedAt: Date | null;
}

export interface ApiKey {
  id: string;
  keyHash: string;
  label: string;
  scopes: string[];
  repos: string[];
  createdAt: Date;
}

export interface WebhookSubscription {
  id: string;
  apiKeyId: string;
  targetUrl: string;
  filters: WebhookFilters;
  isActive: boolean;
  createdAt: Date;
}

export interface WebhookFilters {
  severityMin?: number;
  ecosystems?: Ecosystem[];
  repos?: string[];
  statuses?: VulnerabilityStatus[];
}

export interface Alert {
  id: string;
  webhookSubscriptionId: string;
  vulnerabilityId: string;
  deliveredAt: Date | null;
  status: AlertStatus;
  retryCount: number;
}

export interface PaginatedResponse<T> {
  data: T[];
  meta: {
    total: number;
    page: number;
    perPage: number;
    totalPages: number;
  };
}

export interface VulnerabilitySearchFilters {
  source?: Ecosystem;
  severityMin?: number;
  severityMax?: number;
  status?: VulnerabilityStatus;
  q?: string;
  ecosystem?: Ecosystem;
  package?: string;
  repo?: string;
  sort?: 'publishedAt' | 'severityNormalized' | 'updatedAt';
  order?: 'asc' | 'desc';
  page?: number;
  perPage?: number;
}

export interface TrendData {
  date: string;
  new: number;
  resolved: number;
  critical: number;
}

export interface TopAffectedRepo {
  repository: string;
  count: number;
  critical: number;
}

export interface RiskSummary {
  avgRiskScore: number;
  highRiskCount: number;
  criticalCount: number;
  totalActive: number;
}

export interface NormalizedVulnerability {
  source: Ecosystem;
  externalId: string;
  cveId: string | null;
  title: string;
  description: string;
  severityNormalized: number;
  severityOriginal: string;
  publishedAt: Date;
  affectedPackages: Array<{
    ecosystem: Ecosystem;
    packageName: string;
    affectedVersionRange: string;
    fixedVersion: string | null;
  }>;
  references: string[];
  remediation?: {
    fixAvailable: boolean;
    fixedVersion?: string;
  };
}

export interface WebhookPayload {
  event: 'vulnerability.new' | 'vulnerability.resolved' | 'vulnerability.updated';
  timestamp: string;
  vulnerability: Vulnerability;
  alertId: string;
}
