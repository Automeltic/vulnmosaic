// @ts-nocheck
// @ts-nocheck
import type { Ecosystem, NormalizedVulnerability, SeverityLevel } from '../types/index.js';

export interface SeverityMapping {
  original: string;
  normalized: number;
  level: SeverityLevel;
}

const GITHUB_SEVERITY_MAP: Record<string, SeverityMapping> = {
  critical: { original: 'critical', normalized: 9.5, level: 'critical' },
  high: { original: 'high', normalized: 7.5, level: 'high' },
  medium: { original: 'medium', normalized: 5.0, level: 'medium' },
  low: { original: 'low', normalized: 2.5, level: 'low' },
  unknown: { original: 'unknown', normalized: 0.0, level: 'low' },
};

const NPM_SEVERITY_MAP: Record<string, SeverityMapping> = {
  critical: { original: 'critical', normalized: 9.5, level: 'critical' },
  high: { original: 'high', normalized: 7.5, level: 'high' },
  moderate: { original: 'moderate', normalized: 5.0, level: 'medium' },
  low: { original: 'low', normalized: 2.5, level: 'low' },
  info: { original: 'info', normalized: 0.0, level: 'low' },
};

const PYPI_SEVERITY_MAP: Record<string, SeverityMapping> = {
  critical: { original: 'critical', normalized: 9.5, level: 'critical' },
  high: { original: 'high', normalized: 7.5, level: 'high' },
  medium: { original: 'medium', normalized: 5.0, level: 'medium' },
  low: { original: 'low', normalized: 2.5, level: 'low' },
};

const CVSS_TO_NORMALIZED: Record<string, number> = {
  '10.0': 10.0,
  '9.0': 9.5,
  '8.0': 8.0,
  '7.5': 7.5,
  '7.0': 7.0,
  '6.5': 6.5,
  '6.0': 6.0,
  '5.5': 5.5,
  '5.0': 5.0,
  '4.0': 4.0,
  '3.5': 3.5,
  '3.0': 3.0,
  '2.5': 2.5,
  '2.0': 2.0,
  '1.5': 1.5,
  '1.0': 1.0,
  '0.0': 0.0,
};

export function normalizeSeverity(
  severity: string | number | undefined,
  source: Ecosystem
): SeverityMapping {
  if (typeof severity === 'number') {
    if (severity >= 0 && severity <= 10) {
      return {
        original: severity.toString(),
        normalized: Math.round(severity * 10) / 10,
        level: getSeverityLevel(severity),
      };
    }
    if (severity >= 0 && severity <= 100) {
      const normalized = severity / 10;
      return {
        original: severity.toString(),
        normalized: Math.round(normalized * 10) / 10,
        level: getSeverityLevel(normalized),
      };
    }
  }

  if (typeof severity === 'string') {
    const normalizedSeverity = severity.toLowerCase().trim();

    if (source === 'npm' && NPM_SEVERITY_MAP[normalizedSeverity]) {
      return NPM_SEVERITY_MAP[normalizedSeverity];
    }

    if (source === 'pypi' && PYPI_SEVERITY_MAP[normalizedSeverity]) {
      return PYPI_SEVERITY_MAP[normalizedSeverity];
    }

    if (source === 'github' && GITHUB_SEVERITY_MAP[normalizedSeverity]) {
      return GITHUB_SEVERITY_MAP[normalizedSeverity];
    }

    if (normalizedSeverity.startsWith('cvss:')) {
      const cvssScore = normalizedSeverity.replace('cvss:', '');
      const normalized = CVSS_TO_NORMALIZED[cvssScore];
      if (normalized !== undefined) {
        return {
          original: severity,
          normalized,
          level: getSeverityLevel(normalized),
        };
      }
    }

    if (/^\d+\.?\d*$/.test(normalizedSeverity)) {
      const score = parseFloat(normalizedSeverity);
      if (!isNaN(score)) {
        const normalized = score > 10 ? score / 10 : score;
        return {
          original: severity,
          normalized: Math.round(normalized * 10) / 10,
          level: getSeverityLevel(normalized),
        };
      }
    }

    for (const map of [GITHUB_SEVERITY_MAP, NPM_SEVERITY_MAP, PYPI_SEVERITY_MAP]) {
      if (map[normalizedSeverity]) {
        return map[normalizedSeverity];
      }
    }
  }

  return {
    original: severity?.toString() || 'unknown',
    normalized: 0.0,
    level: 'low',
  };
}

function getSeverityLevel(score: number): SeverityLevel {
  if (score >= 9.0) return 'critical';
  if (score >= 7.0) return 'high';
  if (score >= 4.0) return 'medium';
  return 'low';
}

export function extractCveId(text: string): string | null {
  const cvePattern = /CVE-\d{4}-\d{4,}/i;
  const match = text.match(cvePattern);
  return match ? match[0].toUpperCase() : null;
}

export function normalizeVersionRange(versionRange: string | undefined): string {
  if (!versionRange) return '*';
  return versionRange.trim();
}

export function deduplicateVulnerabilities(
  vulnerabilities: NormalizedVulnerability[]
): NormalizedVulnerability[] {
  const seen = new Map<string, NormalizedVulnerability>();

  for (const vuln of vulnerabilities) {
    const key = vuln.cveId || `${vuln.source}:${vuln.externalId}`;
    const existing = seen.get(key);

    if (!existing) {
      seen.set(key, vuln);
    } else if (vuln.publishedAt > existing.publishedAt) {
      seen.set(key, vuln);
    }
  }

  return Array.from(seen.values());
}

export function calculateRiskScore(vulnerability: NormalizedVulnerability): number {
  let score = vulnerability.severityNormalized * 0.6;

  if (vulnerability.references && vulnerability.references.length > 0) {
    score += Math.min(vulnerability.references.length * 0.05, 0.2);
  }

  const ageInDays = (Date.now() - vulnerability.publishedAt.getTime()) / (1000 * 60 * 60 * 24);
  if (ageInDays < 30) {
    score += 0.2;
  } else if (ageInDays < 90) {
    score += 0.1;
  }

  if (vulnerability.remediation?.fixAvailable) {
    score *= 0.8;
  }

  return Math.min(Math.max(score, 0), 10);
}
