import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';

// `bun run deploy` applies schema.sql to the live database on every deploy, so it must stay safe to repeat.
const sql = readFileSync(new URL('../schema.sql', import.meta.url), 'utf8').replace(/--.*$/gm, '');
const statements = sql.split(';').map((s) => s.trim()).filter(Boolean);

test('schema.sql only adds: every statement is CREATE ... IF NOT EXISTS', () => {
  expect(statements.length).toBeGreaterThan(0);
  for (const s of statements) expect(s).toMatch(/^CREATE (UNIQUE )?(TABLE|INDEX) IF NOT EXISTS /);
});

test('the deploy script applies the schema before it deploys', () => {
  const scripts = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).scripts;
  expect(scripts['db:apply']).toContain('schema.sql');
  expect(scripts.deploy.indexOf('db:apply')).toBeGreaterThanOrEqual(0);
  expect(scripts.deploy.indexOf('db:apply')).toBeLessThan(scripts.deploy.indexOf('wrangler'));
});
