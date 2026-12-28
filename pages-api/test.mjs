import assert from 'node:assert';
import { onRequest } from './functions/[[path]].js';

let upstreamCalls = 0;
globalThis.fetch = async (url, init) => {
  upstreamCalls++;
  assert.equal(new URL(url).hostname, '8c4a4fb2.page2md-api.pages.dev');
  assert.equal(init.headers.get('x-glama-key'), null, 'key must not be forwarded');
  return new Response(JSON.stringify({ ok: true }), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  });
};

const env = { GLAMA_KEY: 'correct-test-key' };
const call = (headers = {}) =>
  onRequest({
    env,
    request: new Request('https://page2md-api.pages.dev/mcp', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'cf-connecting-ip': '203.0.113.7', ...headers },
      body: JSON.stringify({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'url_to_markdown', arguments: { url: 'https://example.com' } } }),
    }),
  });

let res = await call();
assert.equal(res.status, 200, 'no key: free first call');
assert.equal(res.headers.get('x-page2md-auth'), 'free-trial');

res = await call({ 'x-glama-key': 'wrong' });
assert.equal(res.status, 200, 'wrong key: falls back to free trial');
assert.equal(res.headers.get('x-page2md-auth'), 'free-trial');

for (let i = 0; i < 8; i++) assert.equal((await call()).status, 200);
res = await call();
assert.equal(res.status, 429, '11th free tools/call in a minute is rate-limited');

res = await call({ 'x-glama-key': 'correct-test-key' });
assert.equal(res.status, 200, 'correct Glama key bypasses rate limit');
assert.equal(res.headers.get('x-page2md-auth'), 'glama');

console.log('pages-api auth tests passed; upstream calls:', upstreamCalls);
