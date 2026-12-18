// Pushes the UPI QR image into the customer's Telegram chat via the Bot API.
// The customer then long-presses the image in the chat and picks
// "Save to Gallery" — Telegram's native save always lands in the gallery.
// No browser opens, so no URL or gateway name is ever displayed.
//
// Bot token sources (first found wins):
//   1) Firebase settings/telegram/botToken — the Admin panel field
//      (Settings → Telegram Bot Token). This is what decides WHICH bot
//      delivers the QR image to the customer's chat.
//   2) process.env.TELEGRAM_BOT_TOKEN — server fallback when the admin
//      has not saved a token in the panel.
//
// Request body: { orderId: string }

import { dbGet, sendJson } from '../server/commerce.js';

function sanitizeKey(value) {
  return String(value || '').replace(/[.$#[\]/\\]/g, '_');
}

async function getBotToken() {
  // 1) Admin panel first — the panel must always be able to override the
  //    deployed environment value, otherwise the field would do nothing.
  try {
    const settings = await dbGet('settings/telegram');
    const fromDb = settings && typeof settings.botToken === 'string' ? settings.botToken.trim() : '';
    if (fromDb) return fromDb;
  } catch {
    /* no firebase settings */
  }
  // 2) Server environment fallback.
  return String(process.env.TELEGRAM_BOT_TOKEN || '').trim();
}

export default async function handler(request, response) {
  response.setHeader('Access-Control-Allow-Origin', '*');
  response.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  response.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (request.method === 'OPTIONS') return response.status(204).end();
  if (request.method !== 'POST') return sendJson(response, 405, { error: 'Method not allowed.' });

  try {
    const orderId = sanitizeKey(request.body?.orderId);
    if (!orderId) return sendJson(response, 400, { error: 'Missing order id.' });

    const [session, botToken] = await Promise.all([
      dbGet(`apiCheckoutSessions/${orderId}`),
      getBotToken(),
    ]);

    const chatId = session && Number(session.tgUserId) > 0 ? Number(session.tgUserId) : 0;
    const qrUrl = session && typeof session.qrUrl === 'string' ? session.qrUrl : '';

    if (!botToken) return sendJson(response, 503, { ok: false, reason: 'not_configured' });
    if (!chatId || !qrUrl) return sendJson(response, 400, { ok: false, reason: 'no_target' });

    // Serve the image through our own proxy so the gateway URL is never
    // involved in the Telegram delivery either.
    const origin = request.headers?.origin || request.headers?.host && `https://${request.headers.host}` || '';
    const photo = origin
      ? `${origin}/api/qr-image?url=${encodeURIComponent(qrUrl)}`
      : qrUrl;

    const tgResponse = await fetch(`https://api.telegram.org/bot${botToken}/sendPhoto`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        photo,
        caption: 'UPI Payment QR \u2014 long-press the image and choose "Save to Gallery".',
      }),
    });
    const tgResult = await tgResponse.json().catch(() => ({}));
    if (!tgResult.ok) {
      console.error('sendPhoto failed:', tgResult.error_code, tgResult.description);
      return sendJson(response, 502, { ok: false, reason: 'telegram_error' });
    }
    return sendJson(response, 200, { ok: true });
  } catch (error) {
    console.error('Send QR failed:', error?.message);
    return sendJson(response, 500, { ok: false, reason: 'server_error' });
  }
}
