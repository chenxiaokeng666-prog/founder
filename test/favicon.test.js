import { describe, expect, test } from 'bun:test';
import worker from '../src/index.js';
import { d1 } from './d1.js';

const O = 'http://localhost';
const env = () => ({ DB: d1(), SESSION_SECRET: 'test-secret', DEV_LOGIN: '1' });

describe('favicon', () => {
  test('/favicon.ico answers with an SVG icon instead of the 404 page', async () => {
    const r = await worker.fetch(new Request(O + '/favicon.ico'), env());
    expect(r.status).toBe(200);
    expect(r.headers.get('content-type')).toBe('image/svg+xml');
    expect(await r.text()).toContain('<svg');
  });

  test('the cabinet page declares its own icon', async () => {
    const r = await worker.fetch(new Request(O + '/'), env());
    expect(await r.text()).toContain('<link rel="icon" href="data:image/svg+xml,');
  });
});
