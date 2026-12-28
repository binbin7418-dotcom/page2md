# pages-api (sprint-012)

Cloudflare Pages project `page2md-api` is connected to this repo with:

- Root directory: `pages-api`
- Build command: (none)
- Build output directory: `public`
- Production branch: `main`
- Secret: `GLAMA_KEY` (already set in Cloudflare; never commit its value)

## Why this layer exists

The original Pages source was deployed by direct upload and is not in git.
Deployment `43dace55` (2026-12-28 19:49 CST) added Glama auth as a blanket
401, breaking the public no-key MCP first call. The previous deployment
`8c4a4fb2` (19:44 CST) serves the free trial correctly but ignores
`X-Glama-Key`.

`functions/[[path]].js` therefore:

1. Lets no-key and wrong-key `tools/call` requests through as a free trial,
   IP rate-limited to 10/minute (429 after that).
2. Lets a correct `X-Glama-Key` (matching `GLAMA_KEY`) bypass that limit.
   The key is stripped before proxying.
3. Proxies everything else unchanged to deployment `8c4a4fb2`, preserving
   conversion, static pages and all other endpoints.

Responses carry `x-page2md-auth: free-trial|glama` for verification.

## TODO

Commit the original Pages source to git and fold this auth logic into it;
then drop the proxy to the pinned deployment. Until then, do not delete
deployment `8c4a4fb2`, and do not direct-upload over this project without
re-applying the auth behaviour above.

Tests: `node pages-api/test.mjs` (also `.github/workflows/pages-api-check.yml`).
