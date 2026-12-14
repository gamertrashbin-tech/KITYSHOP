// Server-side QR image proxy. The browser fetches from our own domain so the
// payment gateway URL is never opened or shown to the customer, and there are
// no CORS issues when creating a File for the Web Share API.

const ALLOWED_HOSTS = ['famgateway.in', 'www.famgateway.in'];

export default async function handler(request, response) {
  response.setHeader('Access-Control-Allow-Origin', '*');
  response.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  if (request.method === 'OPTIONS') return response.status(204).end();
  if (request.method !== 'GET') return response.status(405).json({ error: 'Method not allowed.' });

  try {
    const rawUrl = String(request.query.url || '');
    if (!rawUrl) return response.status(400).json({ error: 'Missing url parameter.' });

    let parsed;
    try {
      parsed = new URL(rawUrl);
    } catch {
      return response.status(400).json({ error: 'Invalid URL.' });
    }
    // Only proxy images from the payment gateway — prevents SSRF.
    if (parsed.protocol !== 'https:' || !ALLOWED_HOSTS.includes(parsed.hostname)) {
      return response.status(403).json({ error: 'URL not allowed.' });
    }

    const upstream = await fetch(parsed.toString(), { redirect: 'follow' });
    if (!upstream.ok) return response.status(502).json({ error: 'Failed to fetch QR image.' });

    const contentType = upstream.headers.get('content-type') || 'image/png';
    const buffer = Buffer.from(await upstream.arrayBuffer());

    response.setHeader('Content-Type', contentType);
    response.setHeader('Cache-Control', 'public, max-age=300');
    return response.status(200).send(buffer);
  } catch (error) {
    console.error('QR proxy failed:', error?.message);
    return response.status(502).json({ error: 'Failed to fetch QR image.' });
  }
}
