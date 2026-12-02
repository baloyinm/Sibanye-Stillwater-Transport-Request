// One switch decides where data comes from: DATA_MODE=demo (default, fake in-memory data) or live (real MariaDB, see MIGRATION.md).
import { loadSettings } from './settings.mjs';
export function loadConfig(env = process.env) {
  const mode = (env.DATA_MODE || 'demo').toLowerCase();
  if (!['demo', 'live', 'supabase'].includes(mode)) throw new Error('DATA_MODE must be "demo", "live" or "supabase".');
  const cfg = { mode, port: Number(env.PORT || 3000), host: env.HOST || '127.0.0.1', allowedOrigins: (env.ALLOWED_ORIGINS || '').split(',').filter(Boolean), settings: loadSettings(env) };
  if (mode === 'supabase') { // the shared Supabase project: see src/supabase-store.mjs. Secrets stay in the host's environment.
    for (const k of ['SUPABASE_URL', 'SUPABASE_ANON_KEY', 'TRANSPORT_SERVER_EMAIL', 'TRANSPORT_SERVER_PASSWORD']) if (!env[k]) throw new Error(`Supabase mode needs ${k} in the server environment.`);
    cfg.supabase = { url: env.SUPABASE_URL, anonKey: env.SUPABASE_ANON_KEY, email: env.TRANSPORT_SERVER_EMAIL, password: env.TRANSPORT_SERVER_PASSWORD };
  }
  if (mode === 'live') {
    for (const k of ['DB_HOST', 'DB_NAME', 'DB_USER', 'DB_PASSWORD']) {
      if (!env[k]) throw new Error(`Live mode needs ${k} in the server environment. See MIGRATION.md.`);
    }
    cfg.db = { host: env.DB_HOST, port: Number(env.DB_PORT || 3306), database: env.DB_NAME, user: env.DB_USER, password: env.DB_PASSWORD };
  }
  return cfg;
}
