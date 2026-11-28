// Short links: <name>.flisk.si sends visitors to the owner's page at <name>.app.flisk.si.
// Each one is a custom domain of the small redirect Worker in short/ (flisk-founder-short), added through the Cloudflare API
// when the page goes online and removed when it goes offline. Not of this Worker: `wrangler deploy` replaces a Worker's
// custom domains with the ones in its wrangler.toml, which would drop every short link on each founder deploy.
// No wildcard route on flisk.si, so the other flisk.si sites never pass through either Worker.
// Cloudflare refuses a host that already has a DNS record, and a host attached to another Worker is never taken over.
import { RESERVED } from './policy.js';

const API = 'https://api.cloudflare.com/client/v4';
export const SERVICE = 'flisk-founder-short';
const ZONE = 'flisk.si';
let zoneId = null;

export const shortHost = (name) => `${name}.${ZONE}`;

async function cf(env, path, init = {}) {
  const r = await fetch(API + path, { ...init, signal: AbortSignal.timeout(5000),
    headers: { authorization: `Bearer ${env.CF_API_TOKEN}`, 'content-type': 'application/json' } });
  const j = await r.json().catch(() => ({}));
  if (!j.success) throw new Error((j.errors || []).map((e) => e.message).join('; ') || `cloudflare ${r.status}`);
  return j.result;
}

async function zone(env) {
  if (!zoneId) zoneId = (await cf(env, `/zones?name=${ZONE}`))[0]?.id;
  if (!zoneId) throw new Error('zone not found');
  return zoneId;
}

// Makes the short link match the page: on when `want`, off otherwise.
// Returns 'on', 'off' (not set up, or removed), 'taken' (the host belongs to something else) or 'error'.
export async function syncShortLink(env, name, want) {
  if (!env.CF_API_TOKEN || !env.CF_ACCOUNT_ID) return 'off';
  if (RESERVED.has(name)) return 'taken';
  const host = shortHost(name), base = `/accounts/${env.CF_ACCOUNT_ID}/workers/domains`;
  try {
    const found = (await cf(env, `${base}?hostname=${encodeURIComponent(host)}`)).find((d) => d.hostname === host);
    if (found && found.service !== SERVICE) return 'taken';
    if (!want) {
      if (found) await cf(env, `${base}/${found.id}`, { method: 'DELETE' });
      return 'off';
    }
    if (found) return 'on';
    await cf(env, base, { method: 'PUT', body: JSON.stringify({ hostname: host, service: SERVICE, zone_id: await zone(env), environment: 'production' }) });
    return 'on';
  } catch (e) {
    // A DNS record already on that host means another site lives there: never touch it.
    return /dns|record|exist|conflict/i.test(String(e.message)) ? 'taken' : 'error';
  }
}

// <name>.flisk.si (a short link) -> the page's own address. Used by short/worker.js; only hosts registered above reach it.
export function shortRedirect(url) {
  const m = url.hostname.match(/^([a-z0-9-]{3,40})\.flisk\.si$/);
  if (!m || m[1] === 'founder' || m[1] === 'app') return null;
  return Response.redirect(`https://${m[1]}.app.flisk.si${url.pathname}${url.search}`, 301);
}
