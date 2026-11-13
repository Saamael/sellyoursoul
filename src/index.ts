// Stub Worker. Static pages are served by the assets layer; this code runs first only for
// the paths the backend will own (see wrangler.jsonc run_worker_first). Until the backend
// lands, every one of them answers 503 JSON.

interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
}

// Keep in step with scripts/_headers (static pages). Turnstile's origin is added with the backend.
const SECURITY_HEADERS: Record<string, string> = {
  'Content-Security-Policy':
    "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'Permissions-Policy':
    'accelerometer=(), camera=(), geolocation=(), gyroscope=(), microphone=(), payment=(), usb=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
};

const NOT_LIVE = {
  error: 'not_live',
  message: 'Answers are not live yet. Nothing was charged or saved. Try again soon.',
};

function notLive(): Response {
  return new Response(JSON.stringify(NOT_LIVE), {
    status: 503,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'Retry-After': '3600',
      ...SECURITY_HEADERS,
    },
  });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    // Only the backend paths reach here. Anything else goes to the static files.
    const { pathname } = new URL(request.url);
    const backend =
      pathname.startsWith('/api/') ||
      pathname === '/mcp' ||
      pathname.startsWith('/mcp/') ||
      pathname === '/x402/mcp' ||
      pathname.startsWith('/x402/mcp/') ||
      pathname.startsWith('/oauth/') ||
      pathname.startsWith('/.well-known/oauth-');
    return backend ? notLive() : env.ASSETS.fetch(request);
  },
};
