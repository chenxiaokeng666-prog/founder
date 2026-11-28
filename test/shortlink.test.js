import { afterEach, describe, expect, test } from 'bun:test';
import { shortRedirect, syncShortLink, SERVICE } from '../src/shortlink.js';
import short from '../short/worker.js';

const env = { CF_API_TOKEN: 'test-token', CF_ACCOUNT_ID: 'acct' };
const real = globalThis.fetch;
afterEach(() => { globalThis.fetch = real; });

// A fake Cloudflare API: `domains` is what is attached now; every call is recorded.
function fakeCf({ domains = [], putError = null, down = false } = {}) {
  const calls = [];
  globalThis.fetch = async (url, init = {}) => {
    const u = new URL(url), method = init.method || 'GET';
    calls.push(`${method} ${u.pathname}${u.search}`);
    if (down) throw new Error('network down');
    const ok = (result) => new Response(JSON.stringify({ success: true, result }));
    if (u.pathname === '/client/v4/zones') return ok([{ id: 'zone1' }]);
    if (method === 'GET') return ok(domains.filter((d) => d.hostname === u.searchParams.get('hostname')));
    if (method === 'PUT') return putError ? new Response(JSON.stringify({ success: false, errors: [{ message: putError }] }), { status: 409 }) : ok({ id: 'new' });
    if (method === 'DELETE') return ok(null);
    return new Response('{}', { status: 404 });
  };
  return calls;
}

describe('short links', () => {
  test('without a token nothing is called', async () => {
    const calls = fakeCf();
    expect(await syncShortLink({}, 'bakery', true)).toBe('off');
    expect(calls).toEqual([]);
  });
  test('reserved names are never registered', async () => {
    const calls = fakeCf();
    expect(await syncShortLink(env, 'pages', true)).toBe('taken');
    expect(await syncShortLink(env, 'cmd', true)).toBe('taken');
    expect(calls).toEqual([]);
  });
  test('a new name is added to the short-link Worker', async () => {
    let body;
    const calls = fakeCf();
    const f = globalThis.fetch;
    globalThis.fetch = async (u, i) => { if (i?.method === 'PUT') body = JSON.parse(i.body); return f(u, i); };
    expect(await syncShortLink(env, 'bakery', true)).toBe('on');
    expect(calls.some((c) => c.startsWith('PUT /client/v4/accounts/acct/workers/domains'))).toBe(true);
    expect(body).toEqual({ hostname: 'bakery.flisk.si', service: SERVICE, zone_id: 'zone1', environment: 'production' });
  });
  test('already ours: nothing changes', async () => {
    const calls = fakeCf({ domains: [{ id: 'd1', hostname: 'bakery.flisk.si', service: SERVICE }] });
    expect(await syncShortLink(env, 'bakery', true)).toBe('on');
    expect(calls.filter((c) => !c.startsWith('GET'))).toEqual([]);
  });
  test('a host attached to another Worker is never taken over or removed', async () => {
    const calls = fakeCf({ domains: [{ id: 'd9', hostname: 'shop.flisk.si', service: 'someone-else' }] });
    expect(await syncShortLink(env, 'shop', true)).toBe('taken');
    expect(await syncShortLink(env, 'shop', false)).toBe('taken');
    expect(calls.filter((c) => !c.startsWith('GET'))).toEqual([]);
  });
  test('a host with its own DNS record is refused by Cloudflare and reported as taken', async () => {
    fakeCf({ putError: 'Hostname already has externally managed DNS records' });
    expect(await syncShortLink(env, 'bakery', true)).toBe('taken');
  });
  test('offline removes our short link only', async () => {
    const calls = fakeCf({ domains: [{ id: 'd1', hostname: 'bakery.flisk.si', service: SERVICE }] });
    expect(await syncShortLink(env, 'bakery', false)).toBe('off');
    expect(calls).toContain('DELETE /client/v4/accounts/acct/workers/domains/d1');
  });
  test('an API outage is an error, not a crash', async () => {
    fakeCf({ down: true });
    expect(await syncShortLink(env, 'bakery', true)).toBe('error');
  });
  test('the redirect Worker sends <name>.flisk.si to the page', async () => {
    const r = await short.fetch(new Request('https://bakery.flisk.si/?x=1'));
    expect(r.status).toBe(301);
    expect(r.headers.get('location')).toBe('https://bakery.app.flisk.si/?x=1');
    expect(shortRedirect(new URL('https://founder.flisk.si/'))).toBeNull();
    expect((await short.fetch(new Request('https://a.b.flisk.si/'))).status).toBe(404);
  });
});
