export const config = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: parseInt(process.env.PORT || '3000', 10),
  
  database: {
    url: process.env.DATABASE_URL || 'postgresql://vulnmosaic:vulnmosaic_dev_password@localhost:5432/vulnmosaic',
    maxConnections: 20,
    idleTimeoutMs: 30000,
    connectionTimeoutMs: 5000,
  },
  
  redis: {
    url: process.env.REDIS_URL || 'redis://localhost:6379',
  },
  
  jwt: {
    secret: process.env.JWT_SECRET || 'dev-secret-change-in-production',
    expiresIn: '7d',
  },
  
  apiKey: {
    secret: process.env.API_KEY_SECRET || 'dev-api-key-secret',
  },
  
  rateLimit: {
    windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '60000', 10),
    maxRequests: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS || '100', 10),
  },
  
  webhook: {
    maxRetries: parseInt(process.env.WEBHOOK_MAX_RETRIES || '5', 10),
    retryDelayMs: parseInt(process.env.WEBHOOK_RETRY_DELAY_MS || '1000', 10),
  },
  
  cors: {
    origin: process.env.CORS_ORIGIN || 'http://localhost:5173',
  },
  
  externalApis: {
    githubAdvisoryToken: process.env.GITHUB_ADVISORY_TOKEN || '',
    npmAuditApiKey: process.env.NPM_AUDIT_API_KEY || '',
    pypiApiKey: process.env.PYPI_API_KEY || '',
  },
  
  ml: {
    modelPath: process.env.ML_MODEL_PATH || './models/vulnerability-risk.onnx',
  },
};
