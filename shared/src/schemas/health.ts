import { z } from 'zod';
import { IdempotentRequestSchema } from './common';

export const HealthRequestSchema = IdempotentRequestSchema;
export const HealthResponseSchema = z.object({
  ok: z.literal(true),
  region: z.string(),
  serverTime: z.string(),
});
export type HealthResponse = z.infer<typeof HealthResponseSchema>;

export const ClientErrorReportSchema = z.object({
  message: z.string().max(500),
  stack: z.string().max(2000).default(''),
  componentStack: z.string().max(2000).default(''),
  path: z.string().max(300).default(''),
});
export type ClientErrorReport = z.infer<typeof ClientErrorReportSchema>;
