import { dbGetWithEtag, dbGet, dbPut, dbPatch, dbPost, publicError, sendJson } from '../server/commerce.js';

const FAM_SUCCESS_STATUSES = ['success', 'paid', 'captured', 'completed', 'approved'];

async function claimForIssuing(sessionKey) {
  const result = await dbGetWithEtag(`apiCheckoutSessions/${sessionKey}`);
  const session = result.value;
  if (!session) throw new Error('The payment session was not found.');
  if (session.status === 'fulfilled') return { state: 'fulfilled', session };
  if (session.status === 'issuing') return { state: 'issuing', session };
  if (session.status !== 'created') return { state: 'review', session };
  const next = { ...session, status: 'issuing', issuingAt: Date.now() };
  try {
    await dbPut(`apiCheckoutSessions/${sessionKey}`, next, { 'if-match': result.headers.get('etag') || '*' });
    return { state: 'claimed', session: next };
  } catch {
    return { state: 'issuing', session: next };
  }
}

// Pre-booking reservations: no provider key call. Confirm the order, reserve
// one slot on the pre-booking configuration, and record the payment. Used by
// the server-side UPI verification path.
async function deliverPrebookingForSession(response, claimed, sessionKey, paymentId, extraPaymentFields = {}) {
  if (claimed.state === 'fulfilled') return sendJson(response, 200, { order: claimed.session.order });
  if (claimed.state === 'issuing') return sendJson(response, 409, { error: 'Your payment is already being processed. Do not pay again; contact support if the confirmation does not appear shortly.' });
  if (claimed.state === 'review') return sendJson(response, 409, { error: 'This paid order needs a manual review. Please contact support with your payment ID.' });
  const session = claimed.session;

  const orderId = `PRE-${Math.floor(100000 + Math.random() * 900000)}`;
  const order = {
    orderId,
    productId: session.productId,
    productName: session.productName,
    durationId: session.durationId,
    durationName: session.durationName,
    originalPrice: session.originalPrice,
    discountAmount: session.discountAmount,
    finalAmount: session.finalAmount,
    couponCode: session.coupon?.code || null,
    licenseKey: 'PREBOOKING-RESERVED',
    paymentId,
    status: 'paid',
    customerEmail: session.customerEmail,
    createdAt: Date.now(),
    orderType: 'prebooking',
    bookingId: orderId,
    bookingStatus: 'confirmed',
    releaseDate: session.releaseDate || null,
  };
  const storedOrder = await dbPost('orders', order);
  const finalOrder = { ...order, id: storedOrder?.name || '' };
  await dbPost('payments', { orderId, paymentId, amount: session.finalAmount, gateway: 'famgateway', status: 'success', type: 'prebooking', ...extraPaymentFields, createdAt: Date.now() });
  if (session.coupon?.id) await dbPatch(`coupons/${session.coupon.id}`, { usageCount: Number(session.coupon.usageCount || 0) + 1 });

  // Reserve one slot (bookedCount) when the pre-booking has a slot limit.
  if (session.preBookingId) {
    try {
      const preBookings = await dbGet('preBookings');
      const preBooking = preBookings?.[session.preBookingId];
      const slots = Math.max(0, Number(preBooking?.slots || 0));
      if (preBooking && (slots === 0 || Number(preBooking.bookedCount || 0) < slots)) {
        await dbPatch(`preBookings/${session.preBookingId}`, { bookedCount: Number(preBooking.bookedCount || 0) + 1 });
      }
    } catch (error) {
      // Slot bookkeeping must not void a paid reservation — flag for review.
      console.error('Pre-booking slot update failed:', error?.message);
      await dbPatch(`apiCheckoutSessions/${sessionKey}`, { status: 'needs_review', reviewReason: 'Pre-booking slot could not be updated', reviewUpdatedAt: Date.now() });
      return sendJson(response, 409, { error: 'Your payment was received but the reservation needs a manual review. Please contact support with your payment ID. Do not pay again.' });
    }
  }

  await dbPatch(`apiCheckoutSessions/${sessionKey}`, { status: 'fulfilled', fulfilledAt: Date.now(), paymentId, order: finalOrder });
  return sendJson(response, 200, { order: finalOrder });
}

// Atomically reserve a key already added through the admin's manual stock
// screen. A fresh ETag check prevents two paid orders receiving the same key.
async function reserveManualKey(session, orderId) {
  const inventory = await dbGet('licenseKeys') || {};
  const candidates = Object.entries(inventory)
    .filter(([, key]) => key && key.productId === session.productId && key.durationId === session.durationId && !key.used && String(key.key || '').trim())
    .sort(([firstId], [secondId]) => firstId.localeCompare(secondId));

  for (const [id] of candidates) {
    const snapshot = await dbGetWithEtag(`licenseKeys/${id}`);
    const key = snapshot.value;
    if (!key || key.used || key.productId !== session.productId || key.durationId !== session.durationId || !String(key.key || '').trim()) continue;
    try {
      await dbPut(`licenseKeys/${id}`, {
        ...key,
        used: true,
        usedAt: Date.now(),
        orderId
      }, { 'if-match': snapshot.headers.get('etag') || '*' });
      return String(key.key).trim();
    } catch {
      // Another checkout selected this key between the read and write. Try the next one.
    }
  }

  return null;
}

// Manual key delivery: reserves a key from admin-added stock, records the
// order and payment, then marks the checkout session fulfilled.
async function deliverManualKeyForSession(response, claimed, sessionKey, gateway, paymentId, extraPaymentFields = {}) {
  if (claimed.state === 'fulfilled') return sendJson(response, 200, { order: claimed.session.order });
  if (claimed.state === 'issuing') return sendJson(response, 409, { error: 'Your payment is already being delivered. Do not pay again; contact support if the key does not appear shortly.' });
  if (claimed.state === 'review') return sendJson(response, 409, { error: 'This paid order needs a manual review. Please contact support with your payment ID.' });
  const session = claimed.session;

  const orderId = `ORD-${Math.floor(100000 + Math.random() * 900000)}`;
  const key = await reserveManualKey(session, orderId);
  if (!key) {
    await dbPatch(`apiCheckoutSessions/${sessionKey}`, { status: 'needs_review', reviewReason: 'Manual key stock was unavailable during paid-order delivery', reviewUpdatedAt: Date.now() });
    return sendJson(response, 409, { error: 'Payment was received, but no key is currently in stock. Please contact support with your payment ID. Do not pay again.' });
  }

  const order = {
    orderId,
    productId: session.productId,
    productName: session.productName,
    durationId: session.durationId,
    durationName: session.durationName,
    originalPrice: session.originalPrice,
    discountAmount: session.discountAmount,
    finalAmount: session.finalAmount,
    couponCode: session.coupon?.code || null,
    licenseKey: key,
    licenseKeys: [key],
    deliverySource: 'manual-stock',
    paymentId,
    status: 'paid',
    customerEmail: session.customerEmail,
    ...(session.emailDeliveryEnabled ? { emailDeliveryStatus: 'pending' } : {}),
    createdAt: Date.now(),
  };
  const storedOrder = await dbPost('orders', order);
  const finalOrder = { ...order, id: storedOrder?.name || '' };
  await dbPost('payments', { orderId, paymentId, amount: session.finalAmount, gateway, status: 'success', ...extraPaymentFields, createdAt: Date.now() });
  if (session.coupon?.id) await dbPatch(`coupons/${session.coupon.id}`, { usageCount: Number(session.coupon.usageCount || 0) + 1 });
  await dbPatch(`apiCheckoutSessions/${sessionKey}`, { status: 'fulfilled', fulfilledAt: Date.now(), paymentId, order: finalOrder });
  return sendJson(response, 200, { order: finalOrder });
}

// FamGateway authoritative server-to-server check (same contract as the
// proven KITY SHOP bot integration): /api/verify-order.php with X-Api-Key.
// The response can be flat {status, utr} or nested {status, data:{utr, amount}}.
async function verifyFamPayment(response, famOrderId) {
  const sessionKey = famOrderId.replace(/[.$#[\]/]/g, '_');
  const sessionResult = await dbGetWithEtag(`apiCheckoutSessions/${sessionKey}`);
  const session = sessionResult.value;
  if (!session || session.gateway !== 'famgateway') throw new Error('The payment session was not found.');
  if (session.status === 'fulfilled') return sendJson(response, 200, { order: session.order });
  if (session.status !== 'created') {
    return sendJson(response, 409, { error: 'Your payment is already being processed. Do not pay again; contact support if the key does not appear shortly.' });
  }
  if (!session.famGatewayApiKey) throw new Error('FamGateway is not configured for this session.');

  const famResponse = await fetch(`https://famgateway.in/api/verify-order.php?order_id=${encodeURIComponent(famOrderId)}`, {
    headers: { 'X-Api-Key': session.famGatewayApiKey },
  });
  if (famResponse.status === 401 || famResponse.status === 403) {
    await dbPatch(`apiCheckoutSessions/${sessionKey}`, { status: 'needs_review', reviewReason: 'FamGateway rejected the stored API key', reviewUpdatedAt: Date.now() });
    return sendJson(response, 502, { error: 'Payment verification is temporarily failing on our side. Please contact support with your payment ID. Do not pay again.' });
  }
  const fam = await famResponse.json().catch(() => ({}));
  const data = fam && typeof fam.data === 'object' ? fam.data : fam;
  const status = String(data?.status || fam?.status || '').toLowerCase();
  if (!FAM_SUCCESS_STATUSES.includes(status)) {
    // Not paid yet (or failed) — the storefront keeps polling until expiry.
    return sendJson(response, 202, { pending: true, status: status || 'pending' });
  }

  const paidAmount = Number(data?.amount ?? data?.payable_amount ?? fam?.amount ?? 0);
  if (Number.isFinite(paidAmount) && paidAmount > 0 && Math.abs(paidAmount - Number(session.finalAmount)) > 1) {
    await dbPatch(`apiCheckoutSessions/${sessionKey}`, { status: 'needs_review', reviewReason: `Amount mismatch: expected ${session.finalAmount}, got ${paidAmount}`, reviewUpdatedAt: Date.now() });
    return sendJson(response, 409, { error: 'Your payment needs a manual review. Please contact support with your payment ID. Do not pay again.' });
  }

  const paymentId = String(data?.transaction_id || data?.utr || fam?.transaction_id || fam?.utr || `FAM-${famOrderId}`);
  const claimed = await claimForIssuing(sessionKey);
  if (session.orderType === 'prebooking') {
    return deliverPrebookingForSession(response, claimed, sessionKey, paymentId, { famOrderId });
  }
  return deliverManualKeyForSession(response, claimed, sessionKey, 'famgateway', paymentId, { famOrderId });
}

export default async function handler(request, response) {
  // See create-payment-order: this allows the Android WebView to call the
  // Vercel endpoint. Server-side gateway verification protects delivery.
  response.setHeader('Access-Control-Allow-Origin', '*');
  response.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  response.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (request.method === 'OPTIONS') return response.status(204).end();
  if (request.method !== 'POST') return sendJson(response, 405, { error: 'Method not allowed.' });
  const body = request.body || {};
  const famOrderId = String(body.famOrderId || '').trim();
  if (famOrderId) {
    try {
      return await verifyFamPayment(response, famOrderId);
    } catch (error) {
      console.error('UPI verification failed:', error?.message);
      return sendJson(response, 500, { error: publicError(error, 'Payment verification failed. Please contact support with your payment ID. Do not pay again.') });
    }
  }

  return sendJson(response, 400, { error: 'Payment verification details are missing.' });
}
