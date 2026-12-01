// Cloudflare Pages Functions middleware: one canonical host.
// https://www.foodieapp.app/<path>?<query>  ->  301  https://foodieapp.app/<path>?<query>
// Every other host (apex, *.pages.dev previews) passes straight through to the
// static assets, so _headers still applies to those responses.
//
// Why this exists: the Cloudflare token we have cannot create a Single Redirect
// rule, and Pages `_redirects` cannot redirect between hostnames.
const CANONICAL = 'https://foodieapp.app';

export async function onRequest(context) {
  const url = new URL(context.request.url);
  if (url.hostname === 'www.foodieapp.app') {
    // Always https and always the apex; keep the original path and query.
    return new Response(null, {
      status: 301,
      headers: {
        Location: CANONICAL + url.pathname + url.search,
        // Same hardening headers as _headers, because _headers does not apply
        // to responses a Function creates itself.
        'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'public, max-age=3600',
      },
    });
  }
  return context.next();
}
