// Vercel entry: every /api/* request lands here (see vercel.json). The static pages are served from public/ by the platform.
// DATA_MODE=supabase uses the shared Supabase project; DATA_MODE=demo (default) would use per-instance memory and is not meant for Vercel.
import { loadConfig } from '../src/config.mjs';
import { createApp } from '../src/app.mjs';
import { buildServer } from '../src/server.mjs';

let server;
async function init() {
  const cfg = loadConfig();
  let store;
  if (cfg.mode === 'supabase') { const { createSupabaseStore } = await import('../src/supabase-store.mjs'); store = createSupabaseStore(cfg.supabase); }
  else { const { createDemoStore } = await import('../src/demo-store.mjs'); store = await createDemoStore(); }
  return buildServer(createApp(store, cfg));
}
export default async function handler(req, res) {
  try { server ??= await init(); } catch (e) { console.error('init failed:', e.message); res.statusCode = 500; res.setHeader('Content-Type', 'application/json'); res.end('{"error":"The service could not start."}'); return; }
  server.emit('request', req, res);
}
