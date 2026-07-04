# VulnMosaic

A lightweight, NodeJS-powered API that unifies vulnerability data from GitHub, npm, PyPI, and public advisories into a single, searchable feed.

## Features

- **Unified Vulnerability Intelligence**: Aggregates data from GitHub Advisories, npm Audit, PyPI, and NVD
- **Real-time Webhooks**: Subscribe to CI-friendly webhooks for new and resolved vulnerabilities
- **Risk Prediction**: ML-powered risk scoring and forecast windows
- **Advanced Search**: Query by repository, language, CVE ID, severity, and more
- **Rate Limiting & Caching**: Built-in Redis caching and rate limiting for high-volume consumption
- **Modern Dashboard**: React-based SPA for vulnerability management and analytics

## Quick Start

### Prerequisites

- Node.js 20+
- PostgreSQL 16+
- Redis 7+
- Docker (optional)

### Installation

```bash
# Clone the repository
cd vulnmosaic

# Install dependencies
npm install

# Copy environment configuration
cp .env.example .env

# Start infrastructure with Docker
docker-compose up -d postgres redis

# Run migrations
npm run migrate:dev

# Start the API server
npm run dev:server

# Start the worker (in another terminal)
npm run worker
```

### Using Docker Compose

```bash
# Start all services
docker-compose up

# Or for development with hot reload
docker-compose up -d
```

## API Documentation

### Authentication

All API requests require an `X-API-Key` header:

```bash
curl -H "X-API-Key: your_api_key" http://localhost:3000/v1/vulnerabilities
```

### Endpoints

#### Vulnerabilities

| Method | Path | Description |
|--------|------|-------------|
| GET | `/v1/vulnerabilities` | List vulnerabilities |
| GET | `/v1/vulnerabilities/:id` | Get by ID |
| GET | `/v1/vulnerabilities/cve/:cveId` | Get by CVE ID |
| POST | `/v1/vulnerabilities/search` | Advanced search |
| POST | `/v1/vulnerabilities` | Create vulnerability |
| PATCH | `/v1/vulnerabilities/:id/status` | Update status |

#### Query Parameters

- `source`: Filter by source (npm, pypi, github, nvd)
- `severityMin`: Minimum severity score (0-10)
- `severityMax`: Maximum severity score (0-10)
- `status`: Filter by status (active, resolved, disputed)
- `q`: Full-text search
- `ecosystem`: Filter by ecosystem
- `package`: Filter by package name
- `sort`: Sort field (publishedAt, severityNormalized, updatedAt)
- `order`: Sort order (asc, desc)
- `page`: Page number
- `perPage`: Items per page (max 100)

#### Repositories

| Method | Path | Description |
|--------|------|-------------|
| GET | `/v1/repositories` | List repositories |
| GET | `/v1/repositories/:name` | Get repository details |
| GET | `/v1/repositories/:name/vulnerabilities` | Get repo vulnerabilities |
| POST | `/v1/repositories` | Create repository |
| DELETE | `/v1/repositories/:name` | Delete repository |

#### Webhooks

| Method | Path | Description |
|--------|------|-------------|
| GET | `/v1/webhooks` | List subscriptions |
| POST | `/v1/webhooks` | Create subscription |
| PATCH | `/v1/webhooks/:id` | Update subscription |
| DELETE | `/v1/webhooks/:id` | Delete subscription |
| GET | `/v1/webhooks/:id/deliveries` | Get delivery history |

#### Analytics

| Method | Path | Description |
|--------|------|-------------|
| GET | `/v1/analytics/trends` | Vulnerability trends |
| GET | `/v1/analytics/top-affected` | Top affected repos |
| GET | `/v1/analytics/risk-summary` | Risk summary |
| GET | `/v1/analytics/severity-distribution` | Severity breakdown |
| GET | `/v1/analytics/ecosystem-distribution` | Ecosystem breakdown |

#### Predictive (ML)

| Method | Path | Description |
|--------|------|-------------|
| GET | `/v1/predict/vulnerability/:id` | Get risk prediction |
| GET | `/v1/predict/trending` | Get trending vulnerabilities |

#### API Keys

| Method | Path | Description |
|--------|------|-------------|
| GET | `/v1/api-keys` | List API keys |
| POST | `/v1/api-keys` | Create API key |
| DELETE | `/v1/api-keys/:id` | Delete API key |

## Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                        External Sources                          │
│         GitHub Advisory DB │ npm Audit │ PyPI OSV │ NVD          │
└───────────────────────────────┬─────────────────────────────────┘
                                │
                    ┌───────────▼───────────┐
                    │   Ingestion Workers    │
                    │  (GitHub, npm, PyPI)  │
                    └───────────┬───────────┘
                                │
                    ┌───────────▼───────────┐
                    │  Normalization Layer  │
                    │  (CVSS mapping, dedup)│
                    └───────────┬───────────┘
                                │
        ┌───────────────────────┼───────────────────────┐
        │                       │                       │
    ┌───▼───┐            ┌──────▼──────┐         ┌─────▼─────┐
    │  API  │            │  ML Engine  │         │  Webhook  │
    │ Server│            │  (Risk Pred)│         │ Dispatcher
    └───┬───┘            └─────────────┘         └─────┬─────┘
        │                                               │
    ┌───▼───────────────────────┐              ┌──────▼──────┐
    │        PostgreSQL         │              │    Redis    │
    │    (with pgvector)        │              │  (BullMQ)   │
    └───────────────────────────┘              └─────────────┘
```

## Ingestion Sources

VulnMosaic automatically polls the following sources every 15 minutes:

- **GitHub Advisory Database**: GHSA IDs, CVE IDs, severity ratings
- **npm Audit**: Package vulnerabilities from npm registry
- **PyPI Advisory Feed**: Python package vulnerabilities
- **NVD (National Vulnerability Database)**: CVE-based vulnerability data

## Risk Scoring

The ML-powered risk score (0-10) considers:

- **CVSS Severity**: Base score from the original vulnerability (40%)
- **Exploit Maturity**: Whether exploits are known (25%)
- **Age**: Newer vulnerabilities score higher (15%)
- **References**: More references indicate more attention (10%)
- **Ecosystem Popularity**: Popular ecosystems score higher (10%)
- **Fix Availability**: Vulnerabilities with fixes score lower (-20%)

## Configuration

### Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `NODE_ENV` | Environment | development |
| `PORT` | API port | 3000 |
| `DATABASE_URL` | PostgreSQL connection string | postgresql://... |
| `REDIS_URL` | Redis connection string | redis://localhost:6379 |
| `JWT_SECRET` | JWT signing secret | dev-secret |
| `API_KEY_SECRET` | API key hashing secret | dev-api-key-secret |
| `RATE_LIMIT_WINDOW_MS` | Rate limit window | 60000 |
| `RATE_LIMIT_MAX_REQUESTS` | Max requests per window | 100 |
| `WEBHOOK_MAX_RETRIES` | Max webhook retries | 5 |

## Development

```bash
# Install dependencies
npm install

# Start development server
npm run dev

# Run tests
npm test

# Run integration tests
npm run test:integration

# Build for production
npm run build

# Lint
npm run lint
```

## Project Structure

```
vulnmosaic/
├── src/
│   ├── config/         # Configuration
│   ├── db/             # Database (pool, migrations)
│   ├── ml/             # ML service
│   ├── middleware/      # Express middleware
│   ├── routes/         # API routes
│   ├── services/       # Business logic
│   ├── types/          # TypeScript types
│   ├── utils/          # Utilities
│   ├── workers/        # Background workers
│   │   └── adapters/   # Source adapters
│   └── server.ts        # Express server
├── client/             # React frontend
│   └── src/
│       ├── api/        # API client
│       ├── components/ # UI components
│       ├── pages/      # Page components
│       └── store/     # Redux store
├── docker-compose.yml
├── Dockerfile
└── package.json
```

## License

MIT
