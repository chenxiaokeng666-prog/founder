import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { shell } from '../src/index.js';

const SNIPPET = '<script defer data-domain="founder.flisk.si" src="https://flisk.sh/a.js"></script>';

test('served shell carries the Flisk analytics snippet in <head>', () => {
  const html = shell(false);
  expect(html.slice(0, html.indexOf('</head>'))).toContain(SNIPPET);
});

test('Vite SPA root and 404 page carry the snippet', () => {
  expect(readFileSync(new URL('../web/index.html', import.meta.url), 'utf8')).toContain(SNIPPET);
  expect(readFileSync(new URL('../src/index.js', import.meta.url), 'utf8').split(SNIPPET).length - 1).toBe(2);
});
