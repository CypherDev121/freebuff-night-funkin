// FreeBuff Night Funkin' - Worker de production (Cloudflare Workers / Freebuff Sites)
// Role : servir uniquement les fichiers du jeu, avec des en-tetes de securite stricts (anti-XSS).

const FILES = new Set(['/index.html', '/style.css', '/game.js', '/favicon.svg', '/menu-bg.svg', '/manifest.webmanifest']);

const CSP = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data:",
  "manifest-src 'self'",
  "connect-src 'self'",
  "media-src 'self' blob:",
  "worker-src 'none'",
  "object-src 'none'",
  "frame-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join('; ');

function text(message, status, extra) {
  const h = new Headers({
    'Content-Type': 'text/plain; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
    'Cache-Control': 'no-store',
  });
  if (extra) for (const k in extra) h.set(k, extra[k]);
  return new Response(message, { status, headers: h });
}

function harden(res, method, path) {
  const h = new Headers(res.headers);
  h.set('Content-Security-Policy', CSP);
  h.set('X-Content-Type-Options', 'nosniff');
  h.set('X-Frame-Options', 'DENY');
  h.set('Referrer-Policy', 'no-referrer');
  h.set('Permissions-Policy', 'accelerometer=(), camera=(), geolocation=(), microphone=(), payment=(), usb=()');
  h.set('Cross-Origin-Opener-Policy', 'same-origin');
  h.set('Cross-Origin-Resource-Policy', 'same-origin');
  h.set('Cross-Origin-Embedder-Policy', 'require-corp');
  h.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  h.set('Cache-Control', path === '/index.html' ? 'no-cache' : 'public, max-age=3600');
  h.delete('X-Powered-By');
  return new Response(method === 'HEAD' ? null : res.body, { status: res.status, headers: h });
}

export default {
  async fetch(request, env) {
    const method = request.method;
    if (method !== 'GET' && method !== 'HEAD') return text('405 Method Not Allowed', 405, { Allow: 'GET, HEAD' });

    let url;
    try { url = new URL(request.url); } catch { return text('400 Bad Request', 400); }

    let path;
    try { path = decodeURIComponent(url.pathname); } catch { return text('400 Bad Request', 400); }

    // Refus des traversals, octets nuls, antislashs et doubles slashs.
    if (path.includes('\0') || path.includes('\\') || path.includes('..') || path.includes('//')) {
      return text('403 Forbidden', 403);
    }
    if (path === '/') path = '/index.html';
    if (!FILES.has(path)) return text('404 Not Found', 404);

    const assetRequest = new Request(url.origin + path, { method, headers: request.headers });
    const res = await env.ASSETS.fetch(assetRequest);
    if (res.status === 404) return text('404 Not Found', 404);
    if (!res.ok && res.status !== 304) return text('502 Bad Gateway', 502);
    return harden(res, method, path);
  },
};
