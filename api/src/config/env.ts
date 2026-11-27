import { z } from 'zod'

const schema = z.object({
  DATABASE_URL: z.string().min(1).optional(),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
})

export const env = {
  ...schema.parse(process.env),
  PORT: Number(process.env.PORT || 4000),
  WEB_ORIGIN: process.env.WEB_ORIGIN || 'http://localhost:5173',
  UPLOAD_DIR: process.env.UPLOAD_DIR || '/tmp/balcao/uploads',
  AI_MODE: process.env.AI_MODE || 'fake',
  TRIAGE_INTERVAL_MS: Number(process.env.TRIAGE_INTERVAL_MS || 2000),
  JWT_SECRET: process.env.JWT_SECRET || 'dev-secret',
  OPENAI_API_KEY: process.env.OPENAI_API_KEY,
}
