import { dbPut, resolvePaidSelection, isValidEmail, publicError, sendJson } from '../server/commerce.js';

// Zero-fee P2P UPI gateway (famgateway.in). Same contract as the proven
// KITY SHOP bot integration: the API key is sent in the X-Api-Key header and
// orders are created against /api/create-order. The provider name is never
// exposed in storefront copy or in error messages shown to customers.
async function createFamOrder(apiKey, amountInr, customerName) {
  const payload = { amount: Number(amountInr) };
  if (customerName) payload.customer_name = String(customerName).slice(0, 60);
  const response = await fetch('https://famgateway.in/api/create-order', {
    method: 'POST',
    headers: { 'X-Api-Key': apiKey, 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const result = await response.json().catch(() => ({}));
  const data = result && typeof result.data === 'object' ? result.data : null;
  if (result?.status === 'success' && data?.order_id) return data;
  const detail = JSON.stringify(result).slice(0, 300);
  throw new Error(`UPI order creation failed: ${detail}`);
}

export default async function handler(request, response) {
  // The Android Capacitor WebView runs at https://localhost, while the secure
  // API lives on Vercel. Permit its JSON POST request without exposing secrets.
  response.setHeader('Access-Control-Allow-Origin', '*');
  response.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  response.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (request.method === 'OPTIONS') return response.status(204).end();
  if (request.method !== 'POST') return sendJson(response, 405, { error: 'Method not allowed.' });
  try {
    const body = request.body || {};
    const isPreBooking = body.orderType === 'prebooking';
    const rawEmail = String(body.customerEmail || '').trim();
    // Pre-booking checkout historically allowed guest orders without email.
    if (!isPreBooking && !isValidEmail(rawEmail)) return sendJson(response, 400, { error: 'Enter a valid email address to receive the license key.' });
    const customerEmail = isValidEmail(rawEmail) ? rawEmail.toLowerCase() : 'Guest Customer';

    const selection = await resolvePaidSelection(body);
    const famApiKey = selection.famGatewayApiKey;
    if (!famApiKey) {
      return sendJson(response, 503, { error: 'Online payment is currently unavailable. Please contact the store owner to complete your order.' });
    }

    const famOrder = await createFamOrder(famApiKey, selection.finalAmount, customerEmail === 'Guest Customer' ? '' : customerEmail);
    // Firebase keys cannot contain . $ # [ ] / — sanitise the gateway's order id.
    const sessionKey = String(famOrder.order_id).replace(/[.$#[\]/]/g, '_');
    const session = {
      ...selection,
      customerEmail,
      gateway: 'famgateway',
      famOrderId: famOrder.order_id,
      upiIntent: famOrder.upi_intent || '',
      upiId: famOrder.upi_id || '',
      status: 'created',
      qrUrl: famOrder.qr_url || '',
      tgUserId: Number(body.tgUserId) > 0 ? Number(body.tgUserId) : 0,
      createdAt: Date.now(),
    };
    await dbPut(`apiCheckoutSessions/${sessionKey}`, session);
    return sendJson(response, 200, {
      famOrderId: famOrder.order_id,
      amount: Number(famOrder.amount) || Math.round(selection.finalAmount * 100),
      displayAmount: selection.finalAmount,
      qrUrl: famOrder.qr_url || '',
      upiIntent: famOrder.upi_intent || '',
      upiId: famOrder.upi_id || '',
      expiresAt: famOrder.expires_at_ist || '',
    });
  } catch (error) {
    console.error('Create payment order failed:', error?.message);
    return sendJson(response, 400, { error: publicError(error, 'Unable to start secure payment. Please try again.') });
  }
}
