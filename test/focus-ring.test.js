import { describe, expect, test } from 'bun:test';

// `.link` is an `all: unset` button/link style. `all: unset` also resets outline, so without an explicit
// :focus-visible rule keyboard users cannot see where focus is (WCAG 2.4.7).
describe('keyboard focus in the web app', () => {
  test('.link buttons and links draw a visible focus ring', async () => {
    const css = (await Bun.file(new URL('../web/src/app.css', import.meta.url)).text()).replace(/\/\*[\s\S]*?\*\//g, '');
    const rules = [...css.matchAll(/([^{}]*)\{([^{}]*)\}/g)].map((m) => ({ selectors: m[1].trim().split(/\s*,\s*/), body: m[2] }));
    const unset = rules.filter((r) => r.selectors.includes('.link') && /all:\s*unset/.test(r.body));
    expect(unset.length).toBeGreaterThan(0);
    const rings = rules.filter((r) => r.selectors.includes('.link:focus-visible'));
    expect(rings.length).toBeGreaterThan(0);
    for (const r of rings) {
      expect(r.body).toMatch(/outline:\s*\d+px\s+solid/);
      expect(r.body).not.toMatch(/outline:\s*(none|0)\b/);
    }
  });
});
