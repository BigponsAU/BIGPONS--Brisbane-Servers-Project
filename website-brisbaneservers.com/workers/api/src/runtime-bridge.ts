import type { WorkerEnv } from './env';

/** Per-isolate runtime env for Astro API handlers (process.env + Workers bindings). */
let activeEnv: WorkerEnv | null = null;

declare global {
  // Workers AI binding (no REST token required on edge).
  var __WORKERS_AI_BINDING__: Ai | undefined;
}

export function bindWorkerRuntime(env: WorkerEnv): void {
  activeEnv = env;
  globalThis.__WORKERS_AI_BINDING__ = env.AI;

  const dbUrl = env.HYPERDRIVE?.connectionString?.trim();
  if (dbUrl) {
    process.env.DATABASE_URL = dbUrl;
  }

  process.env.EDGE_WORKER = '1';
  process.env.CORPUS_SKIP_FILE_MIRROR = '1';
  // Flat /tmp paths — Workers unenv has no fs.mkdir; /tmp already exists.
  process.env.VOICE_STORAGE_DIR = '/tmp';
  process.env.PUBLIC_SITE_URL = env.PUBLIC_SITE_URL ?? 'https://brisbaneservers.com';
  process.env.INFERENCE_PROVIDER = env.INFERENCE_PROVIDER ?? 'nvidia';
  process.env.WORKERS_AI_MODEL = env.WORKERS_AI_MODEL ?? '@cf/meta/llama-3.1-8b-instruct';
  process.env.NVIDIA_MODEL = env.NVIDIA_MODEL ?? 'stepfun-ai/step-3.7-flash';
  process.env.NVIDIA_VISION_MODEL = env.NVIDIA_VISION_MODEL ?? 'moonshotai/kimi-k2.6';

  const secretKeys = [
    'JWT_SECRET',
    'RESEND_API_KEY',
    'AUTH_EMAIL_FROM',
    'AUTH_EMAIL_REPLY_TO',
    'SHOP_NOTIFY_EMAIL',
    'PUBLIC_SHOP_QUOTE_ENABLED',
    'PUBLIC_SHOP_CHECKOUT_ENABLED',
    'PUBLIC_SHOP_ORDER_TRACKING_ENABLED',
    'PUBLIC_SHOP_ADMIN_ENABLED',
    'PUBLIC_SITE_URL',
    'STRIPE_SHOP_SECRET_KEY',
    'STRIPE_SHOP_WEBHOOK_SECRET',
    'SHOP_ADMIN_TOKEN',
    'SHOP_HARDWARE_CARD_MODE',
    'SHOP_STRIPE_PAYTO_ENABLED',
    'SHOP_CARD_HOLD_DAYS',
    'SUPPLIER_LIMIT_GATE_CENTS',
    'MIN_GROSS_PROFIT_CENTS',
    'PAYID_VALUE',
    'PAYID_DISPLAY_NAME',
    'PAYMENT_BSB',
    'PAYMENT_ACCOUNT',
    'ADMIN_EMAIL',
    'ADMIN_PASSWORD',
    'GOOGLE_OAUTH_CLIENT_ID',
    'GOOGLE_OAUTH_CLIENT_SECRET',
    'GOOGLE_OAUTH_REDIRECT_URI',
    'CRON_SECRET',
    'CLOUDFLARE_PAGES_DEPLOY_HOOK_URL',
    'CLOUDFLARE_ACCOUNT_ID',
    'CLOUDFLARE_API_TOKEN',
    'CLOUDFLARE_ZONE_ID',
    'NVIDIA_API_KEY',
  ] as const;

  for (const key of secretKeys) {
    const value = env[key as keyof WorkerEnv];
    if (typeof value === 'string' && value.trim()) {
      process.env[key] = value.trim();
    }
  }
}

export function getActiveWorkerEnv(): WorkerEnv | null {
  return activeEnv;
}
