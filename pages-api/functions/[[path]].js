// Page2MD public MCP first-call fix (sprint-012, 2026-12-29).
//
// Behaviour:
// - No X-Glama-Key (or a wrong one): free trial, IP rate-limited to
//   10 tools/call requests per minute. This restores the public
//   first call that deployment 43dace55 broke with a blanket 401.
// - Correct X-Glama-Key (matches the GLAMA_KEY secret): bypasses the
//   free-trial rate limit. The key is never forwarded upstream.
// - Everything else is proxied unchanged to the last known-good
//   deployment 8c4a4fb2, whose conversion/static behaviour is the
//   production behaviour we must preserve. The original Pages source
//   is not in git (direct-upload project), so this layer is the
//   interim fix until that source is committed; see pages-api/README.md.

const ORIGIN = 'https://8c4a4fb2.page2md-api.pages.dev';
const FREE_LIMIT = 10;
const WINDOW_MS = 60_000;
const hits = new Map();

function timingSafeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function rateLimited(ip) {
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= FREE_LIMIT) {
    hits.set(ip, recent);
    return Math.max(1, Math.ceil((WINDOW_MS - (now - recent[0])) / 1000));
  }
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 10000) hits.clear();
  return 0;
}

export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const providedKey = request.headers.get('x-glama-key');
  const isGlama = Boolean(providedKey) && timingSafeEqual(providedKey, env.GLAMA_KEY || '');
  let auth = isGlama ? 'glama' : 'free-trial';

  if (url.pathname === '/mcp' && request.method === 'POST' && !isGlama) {
    let rpcMethod = '';
    try {
      rpcMethod = (await request.clone().json())?.method || '';
    } catch {
      rpcMethod = '';
    }
    if (rpcMethod === 'tools/call') {
      const ip = request.headers.get('cf-connecting-ip') || 'unknown';
      const retryAfter = rateLimited(ip);
      if (retryAfter) {
        return new Response(
          JSON.stringify({
            jsonrpc: '2.0',
            id: null,
            error: {
              code: -32000,
              message: 'Free trial rate limit exceeded (10 requests/minute per IP). Retry later.',
            },
          }),
          {
            status: 429,
            headers: {
              'content-type': 'application/json',
              'retry-after': String(retryAfter),
              'x-page2md-auth': auth,
            },
          },
        );
      }
    }
  }

  const upstream = new URL(url.pathname + url.search, env.ORIGIN_DEPLOYMENT_URL || ORIGIN);
  const headers = new Headers(request.headers);
  headers.delete('host');
  headers.delete('x-glama-key');
  const init = { method: request.method, headers, redirect: 'manual' };
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    init.body = await request.arrayBuffer();
  }
  const response = await fetch(upstream, init);
  const outHeaders = new Headers(response.headers);
  outHeaders.delete('content-encoding');
  outHeaders.delete('content-length');
  outHeaders.set('x-page2md-auth', auth);
  outHeaders.set('x-page2md-origin-deployment', '8c4a4fb2');
  return new Response(response.body, { status: response.status, headers: outHeaders });
}
