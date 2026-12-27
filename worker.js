// FreeBuff Night Funkin' - Worker de production (Cloudflare Workers / Freebuff Sites)
// Role : servir uniquement les fichiers du jeu avec des en-tetes de securite stricts (anti-XSS),
// et delivrer des tickets temps reel pour les salons VS publics (Community).

const FILES = new Set(['/index.html', '/style.css', '/game.js', '/favicon.svg', '/menu-bg.svg', '/og.jpg', '/manifest.webmanifest']);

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

const ROOM_RE = /^[A-Z0-9]{4}$/;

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

function json(value, status) {
  return new Response(JSON.stringify(value), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
    },
  });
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

/* ---------------- Temps reel : ticket de salon (Community VS) ---------------- */
function cleanName(raw) {
  let s = typeof raw === 'string' ? raw : '';
  s = s.replace(/[\u0000-\u001f\u007f<>"'`&\\/]/g, '').replace(/\s+/g, ' ').trim().slice(0, 16);
  return s || 'GUEST';
}

function guestId() {
  const a = new Uint8Array(12);
  crypto.getRandomValues(a);
  let s = 'guest-';
  for (let i = 0; i < a.length; i++) s += a[i].toString(16).padStart(2, '0');
  return s;
}

async function ticket(request, env, url) {
  if (request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  // Meme origine uniquement : le navigateur envoie Origin sur un POST fetch.
  if (request.headers.get('Origin') !== url.origin) return json({ error: 'forbidden' }, 403);
  const ct = (request.headers.get('Content-Type') || '').split(';')[0].trim().toLowerCase();
  if (ct !== 'application/json') return json({ error: 'json_required' }, 415);
  let body;
  try {
    const raw = await request.text();
    if (raw.length > 1024) return json({ error: 'too_large' }, 413);
    body = JSON.parse(raw);
  } catch (e) {
    return json({ error: 'bad_json' }, 400);
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return json({ error: 'bad_body' }, 400);
  const room = typeof body.room === 'string' ? body.room.toUpperCase() : '';
  if (!ROOM_RE.test(room)) return json({ error: 'bad_room' }, 400);
  // Le pseudo n'est jamais transmis au hub : il voyage dans la presence, nettoye cote client.
  if (body.name !== undefined && cleanName(body.name) === 'GUEST' && typeof body.name === 'string' && body.name.length > 0 && !cleanName(body.name)) {
    return json({ error: 'bad_name' }, 400);
  }
  if (!env.REALTIME) return json({ error: 'unavailable' }, 503);
  try {
    const hub = env.REALTIME.get(env.REALTIME.idFromName('hub'));
    const res = await hub.fetch(new Request('https://realtime/ticket', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ room: 'fnf-' + room, userId: guestId(), origin: url.origin, publish: true, presence: true }),
    }));
    if (!res.ok) return json({ error: 'unavailable' }, 503);
    const tk = await res.json();
    return json({ websocketUrl: tk.websocketUrl, expiresAt: tk.expiresAt }, 200);
  } catch (e) {
    return json({ error: 'unavailable' }, 503);
  }
}

export default {
  async fetch(request, env) {
    const method = request.method;
    let url;
    try { url = new URL(request.url); } catch { return text('400 Bad Request', 400); }
    let path;
    try { path = decodeURIComponent(url.pathname); } catch { return text('400 Bad Request', 400); }
    if (path === '/api/realtime/ticket') return ticket(request, env, url);

    if (method !== 'GET' && method !== 'HEAD') return text('405 Method Not Allowed', 405, { Allow: 'GET, HEAD' });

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
