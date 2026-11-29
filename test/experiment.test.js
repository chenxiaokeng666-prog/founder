import { describe, expect, test } from 'bun:test';
import worker from '../src/index.js';
import { siteRoute, siteTarget } from '../src/site.js';
import { nightly } from '../src/nightly.js';
import { d1 } from './d1.js';

const O = 'http://localhost';
async function setup() {
  const e = { DB: d1(), SESSION_SECRET: 'test-secret', DEV_LOGIN: '1' };
  const r = await worker.fetch(new Request(`${O}/auth/dev?login=alice`), e);
  const c = r.headers.getSetCookie().find((x) => x.startsWith('fdr_s=')).split(';')[0];
  const req = (path, method = 'GET', body) => worker.fetch(new Request(O + path, { method, headers: { cookie: c, origin: O, ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined }), e);
  const id = (await (await req('/api/businesses', 'POST', { name: 'acme', one_liner: 'x', north_star: 'Customers' })).json()).id;
  return { e, req, id };
}
const visit = (e, rand) => siteRoute(new Request(O + '/s/acme'), e, new URL(O + '/s/acme'), siteTarget(new URL(O + '/s/acme')), 1000, rand);
const page = JSON.stringify({ headline: 'Old headline', sub: 's', bullets: [], cta: 'Join' });

describe('A/B test', () => {
  test('needs a page that is online', async () => {
    const { req, id } = await setup();
    expect((await (await req(`/api/businesses/${id}/experiment`, 'POST', { headline: 'New' })).json()).error).toBe('page_not_online');
  });
  test('splits visitors, counts opens and sign-ups per version, and B can win', async () => {
    const { e, req, id } = await setup();
    await e.DB.prepare('INSERT INTO sites (business_id, data, published) VALUES (?, ?, 1)').bind(id, page).run();
    await e.DB.prepare('INSERT INTO drafts (business_id, data, offline, updated) VALUES (?, ?, 0, 1)').bind(id, page).run();
    expect((await (await req(`/api/businesses/${id}/experiment`, 'POST', {})).json()).error).toBe('variant_empty');
    expect((await req(`/api/businesses/${id}/experiment`, 'POST', { headline: 'New <b>headline</b>' })).status).toBe(200);
    const a = await (await visit(e, () => 0.1)).text(), b = await (await visit(e, () => 0.9)).text();
    expect(a).toContain('Old headline');
    expect(b).toContain('New &#60;b&#62;headline&#60;/b&#62;');
    expect(b).toContain('name="v" value="b"');
    const form = new FormData(); form.set('email', 'x@y.com'); form.set('v', 'b');
    const su = new Request(O + '/s/acme/signup', { method: 'POST', body: form });
    await siteRoute(su, e, new URL(O + '/s/acme/signup'), siteTarget(new URL(O + '/s/acme/signup')), 2000);
    const d = await (await req(`/api/businesses/${id}`)).json();
    expect(d.experiment.a_counts.visits).toBe(1);
    expect(d.experiment.b_counts).toEqual({ visits: 1, signups: 1 });
    expect((await (await req(`/api/businesses/${id}/experiment`, 'DELETE', { winner: 'b' })).json()).experiment.running).toBe(false);
    const after = await (await req(`/api/businesses/${id}`)).json();
    expect(after.draft.headline).toBe('New <b>headline</b>');
    expect((await (await visit(e, () => 0.1)).text())).toContain('New &#60;b&#62;headline');
  });
});

describe('nightly idea', () => {
  test('one proposal for a started business with nothing waiting, never approved or run', async () => {
    const { e, req, id } = await setup();
    expect(await nightly(e)).toEqual({ checked: 0, made: 0 }); // paused: nothing
    await req(`/api/businesses/${id}/start`, 'POST', {});
    expect(await nightly(e, 5000)).toEqual({ checked: 1, made: 1 });
    expect(await nightly(e, 6000)).toEqual({ checked: 0, made: 0 }); // one is waiting now
    const d = await (await req(`/api/businesses/${id}`)).json();
    const w = d.work.find((x) => x.source === 'night');
    expect(w.status).toBe('proposed');
    expect(d.spent.llm).toBe(0);
  });
});
