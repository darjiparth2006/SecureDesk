import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config({ quiet: true });

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  CORS_ORIGIN: z.string().optional(),
  APP_URL: z.string().optional(),
  DATABASE_URL: z.string().optional(),
  JWT_SECRET: z.string().optional(),
  GEMINI_API_KEY: z.string().optional(),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid server environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

const rawDbUrl = parsed.data.DATABASE_URL?.trim() ?? '';
const isPostgresUrl =
  rawDbUrl.startsWith('postgresql://') || rawDbUrl.startsWith('postgres://');
const rawGeminiKey = parsed.data.GEMINI_API_KEY?.trim() ?? '';

export const env = {
  nodeEnv: parsed.data.NODE_ENV,
  isProduction: parsed.data.NODE_ENV === 'production',
  port: parsed.data.PORT,
  corsOrigins: [
    parsed.data.CORS_ORIGIN,
    parsed.data.APP_URL,
    'http://localhost:3000',
    'http://127.0.0.1:3000',
  ]
    .filter((value): value is string => Boolean(value && value.trim().length > 0))
    .map((origin) => origin.trim().replace(/\/+$/, '')),
  databaseUrl: isPostgresUrl ? rawDbUrl : null,
  hasDatabaseUrl: isPostgresUrl,
  hasMalformedDatabaseUrl: rawDbUrl.length > 0 && !isPostgresUrl,
  hasGeminiApiKey: rawGeminiKey.length > 0 && rawGeminiKey !== 'MY_GEMINI_API_KEY',
  hasJwtSecret: Boolean(parsed.data.JWT_SECRET && parsed.data.JWT_SECRET.trim().length >= 32),
} as const;
