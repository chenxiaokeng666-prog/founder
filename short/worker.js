// flisk-founder-short: answers <name>.flisk.si short links by sending visitors to <name>.app.flisk.si.
// Its custom domains are added and removed by founder (src/shortlink.js), never listed in short/wrangler.toml.
import { shortRedirect } from '../src/shortlink.js';

export default {
  fetch(req) {
    return shortRedirect(new URL(req.url)) || new Response('Not found', { status: 404 });
  },
};
