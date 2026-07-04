// @ts-nocheck
import { createHash, randomBytes } from 'crypto';
import bcrypt from 'bcrypt';
import { config } from '../config/index.js';

export function generateApiKey(): string {
  const prefix = 'vmx';
  const randomPart = randomBytes(24).toString('base64url');
  return `${prefix}_${randomPart}`;
}

export function hashApiKey(apiKey: string): string {
  return createHash('sha256')
    .update(apiKey + config.apiKey.secret)
    .digest('hex');
}

export async function hashApiKeyBcrypt(apiKey: string): Promise<string> {
  return bcrypt.hash(apiKey, 10);
}

export async function verifyApiKey(apiKey: string, hash: string): Promise<boolean> {
  if (hash.length === 64) {
    const inputHash = hashApiKey(apiKey);
    return inputHash === hash;
  }
  return bcrypt.compare(apiKey, hash);
}

export function maskApiKey(apiKey: string): string {
  if (apiKey.length <= 8) {
    return '*'.repeat(apiKey.length);
  }
  return `${apiKey.substring(0, 4)}...${apiKey.substring(apiKey.length - 4)}`;
}

export interface ParsedApiKey {
  id: string;
  key: string;
}

export function parseApiKeyId(apiKey: string): string | null {
  const match = apiKey.match(/^vmx_([A-Za-z0-9_-]+)$/);
  return match ? match[1] : null;
}
