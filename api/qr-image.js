// Server-side QR image proxy. The browser only ever sees this own-domain URL
// (optionally with a short order id), so the payment gateway name is never
// shown to the customer and there are no CORS issues.
//
// Query params:
//   order — checkout session id; the gateway QR url is looked up server-side
//   u     — base64 fallback of the qr url (used only if the session lookup
//           misses, e.g. sessions created before this field existed)
//   url   — legacy plain param (kept for the in-modal <img>, never navigated)
//   dl=1  — respond as attachment so the browser downloads straight to
//           Downloads / Gallery instead of displaying the image

import { dbGet } from '../server/commerce.js';

const ALLOWED_HOSTS = ['famgateway.in', 'www.famgateway.in'];

function isAllowedQrUrl(value) {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' && ALLOWED_HOSTS.includes(parsed.hostname);
  } catch {
    return false;
  }
}

async function resolveQrUrl(query) {
  // 1) Preferred: look the qr url up from the checkout session by order id.
  const orderId = String(query.order || '').trim().replace(/[.$#[\]/\\]/g, '_');
  if (orderId) {
    try {
      const session = await dbGet(`apiCheckoutSessions/${orderId}`);
      const qrUrl = session && typeof session.qrUrl === 'string' ? session.qrUrl : '';
      if (qrUrl && isAllowedQrUrl(qrUrl)) return qrUrl;
    } catch {
      /* fall through to fallbacks */
    }
  }
  // 2) Base64 fallback — the gateway domain never appears in the address bar.
  const b64 = String(query.u || '');
  if (b64) {
    try {
      const decoded = Buffer.from(b64, 'base64').toString('utf8');
      if (isAllowedQrUrl(decoded)) return decoded;
    } catch {
      /* fall through */
    }
  }
  // 3) Legacy plain param (used by the in-modal <img> only).
  const plain = String(query.url || '');
  if (plain && isAllowedQrUrl(plain)) return plain;
  return '';
}

export default async function handler(request, response) {
  response.setHeader('Access-Control-Allow-Origin', '*');
  response.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  if (request.method === 'OPTIONS') return response.status(204).end();
  if (request.method !== 'GET') return response.status(405).json({ error: 'Method not allowed.' });

  try {
    const qrUrl = await resolveQrUrl(request.query || {});
    if (!qrUrl) return response.status(404).json({ error: 'QR image not found.' });

    const upstream = await fetch(qrUrl, { redirect: 'follow' });
    if (!upstream.ok) return response.status(502).json({ error: 'Failed to fetch QR image.' });

    const contentType = upstream.headers.get('content-type') || 'image/png';
    const buffer = Buffer.from(await upstream.arrayBuffer());

    response.setHeader('Content-Type', contentType);
    response.setHeader('Cache-Control', 'public, max-age=300');
    // dl=1 → browser saves the file directly to Downloads / Gallery.
    if (String(request.query?.dl || '') === '1') {
      response.setHeader('Content-Disposition', 'attachment; filename="UPI-QR.png"');
    }
    return response.status(200).send(buffer);
  } catch (error) {
    console.error('QR proxy failed:', error?.message);
    return response.status(502).json({ error: 'Failed to fetch QR image.' });
  }
}
