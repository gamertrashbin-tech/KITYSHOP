import crypto from 'node:crypto';

const DEFAULT_DATABASE_URL = 'https://novaespstore-default-rtdb.asia-southeast1.firebasedatabase.app';
const DEFAULT_BRAND_ROOT = 'brands/peakloader-shop';

export function sendJson(response, status, body) { response.status(status).json(body); }
export function getDatabaseUrl() { return String(process.env.FIREBASE_DATABASE_URL || DEFAULT_DATABASE_URL).replace(/\/$/, ''); }
export function getBrandRoot() { return String(process.env.FIREBASE_BRAND_ROOT || DEFAULT_BRAND_ROOT).replace(/^\/+|\/+$/g, ''); }

function firebaseUrl(path) { return `${getDatabaseUrl()}/${getBrandRoot()}/${String(path).replace(/^\/+|\/+$/g, '')}.json`; }
async function firebaseRequest(path, options = {}) {
  const { headers: extraHeaders = {}, ...requestOptions } = options;
  const response = await fetch(firebaseUrl(path), { ...requestOptions, headers: { 'Content-Type': 'application/json', ...extraHeaders } });
  const raw = await response.text();
  let value = null;
  try { value = raw ? JSON.parse(raw) : null; } catch { value = raw; }
  if (!response.ok) { const error = new Error(`Firebase ${options.method || 'GET'} failed (${response.status}).`); error.status = response.status; error.detail = value; throw error; }
  return { value, headers: response.headers };
}
export async function dbGet(path) { return (await firebaseRequest(path)).value; }
export async function dbPut(path, value, headers = {}) { return (await firebaseRequest(path, { method: 'PUT', headers, body: JSON.stringify(value) })).value; }
export async function dbPatch(path, value) { return (await firebaseRequest(path, { method: 'PATCH', body: JSON.stringify(value) })).value; }
export async function dbPost(path, value) { return (await firebaseRequest(path, { method: 'POST', body: JSON.stringify(value) })).value; }
export async function dbGetWithEtag(path) { return firebaseRequest(path, { headers: { 'X-Firebase-ETag': 'true' } }); }
export function randomId(prefix = '') { return `${prefix}${crypto.randomBytes(10).toString('hex')}`; }
export function isValidEmail(value) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value || '').trim()); }

// A coupon may be scoped to a product / duration / price row. Empty scope =
// works everywhere. When the same code exists for several scopes, the most
// specific matching entry wins (price > duration > product > global).
function couponScopeWeight(coupon) { return (String(coupon.priceId || '').trim() ? 4 : 0) + (String(coupon.durationId || '').trim() ? 2 : 0) + (String(coupon.productId || '').trim() ? 1 : 0); }
function couponMatchesSelection(coupon, scope = {}) {
  const productId = String(coupon.productId || '').trim();
  const durationId = String(coupon.durationId || '').trim();
  const priceId = String(coupon.priceId || '').trim();
  if (productId && productId !== String(scope.productId || '')) return false;
  if (durationId && durationId !== String(scope.durationId || '')) return false;
  if (priceId && priceId !== String(scope.priceId || '')) return false;
  return true;
}
function getMatchingCoupon(coupons, code, prebooking = false, scope = {}) {
  const normalized = String(code || '').trim().toUpperCase(); if (!normalized) return null;
  const sameCode = Object.entries(coupons || {}).map(([id, value]) => ({ id, ...(value || {}) })).filter(value => String(value.code || '').trim().toUpperCase() === normalized);
  const usable = sameCode.filter(value => value.active !== false && couponMatchesSelection(value, scope));
  if (!usable.length) {
    if (sameCode.some(value => value.active !== false)) throw new Error('This coupon is not valid for the selected product, duration or price.');
    throw new Error('This coupon is not available.');
  }
  const coupon = usable.sort((first, second) => couponScopeWeight(second) - couponScopeWeight(first))[0];
  if (coupon.prebookingOnly && !prebooking) throw new Error('This coupon is valid for pre-booking only.');
  if (Number(coupon.usageLimit || 0) > 0 && Number(coupon.usageCount || 0) >= Number(coupon.usageLimit)) throw new Error('This coupon has reached its usage limit.');
  if (coupon.expiryDate && new Date(`${coupon.expiryDate}T23:59:59`).getTime() < Date.now()) throw new Error('This coupon has expired.');
  return coupon;
}
export async function resolvePaidSelection(input) {
  const isPreBooking = input.orderType === 'prebooking';
  const [products, durations, prices, websiteSettings, coupons, famGatewaySettings, preBookings, licenseKeys] = await Promise.all([
    dbGet('products'), dbGet('durations'), dbGet('prices'), dbGet('settings/website'), dbGet('coupons'), dbGet('settings/famgateway'),
    isPreBooking ? dbGet('preBookings') : Promise.resolve(null),
    isPreBooking ? Promise.resolve(null) : dbGet('licenseKeys'),
  ]);
  const product = products?.[input.productId], duration = durations?.[input.durationId];
  if (!product || product.enabled === false) throw new Error('The selected product is unavailable.');
  if (!duration || duration.productId !== input.productId) throw new Error('The selected duration is unavailable.');
  const settings = websiteSettings || {};

  // Pre-booking reservations are validated against their own configuration
  // (window, slots, price override) instead of the instant key-delivery rules.
  let preBooking = null;
  if (isPreBooking) {
    const requestedId = String(input.preBookingId || '').trim();
    preBooking = Object.entries(preBookings || {})
      .map(([id, value]) => ({ id, ...(value || {}) }))
      .find(item => (requestedId && item.id === requestedId)
        || (item.productId === input.productId && item.durationId === input.durationId && item.enabled !== false));
    if (!preBooking || preBooking.enabled === false) throw new Error('The selected pre-booking is unavailable.');
    const now = Date.now();
    if (preBooking.startDate && new Date(preBooking.startDate).getTime() > now) throw new Error('This pre-booking has not opened yet.');
    if (preBooking.endDate && new Date(preBooking.endDate).getTime() < now) throw new Error('This pre-booking has closed.');
    const slots = Math.max(0, Number(preBooking.slots || 0));
    if (slots > 0 && Number(preBooking.bookedCount || 0) >= slots) throw new Error('This pre-booking is sold out.');
  }

  const quantity = 1;
  let singleKeyPrice = 0;
  // The selected price row — its id scopes product/duration/price coupons.
  const selectedPriceRecord = Object.entries(prices || {}).map(([id, value]) => ({ id, ...(value || {}) })).find(value => value?.productId === input.productId && value?.durationId === input.durationId);

  if (isPreBooking) {
    const priceRecord = Object.values(prices || {}).find(value => value?.productId === input.productId && value?.durationId === input.durationId);
    const priceOverride = Number(preBooking.priceOverride || 0);
    singleKeyPrice = priceOverride > 0 ? priceOverride : Number(priceRecord?.price);
    if (!Number.isFinite(singleKeyPrice) || singleKeyPrice <= 0) throw new Error('Set a valid price for this pre-booking in the admin panel.');
  } else {
    const hasManualKeyInStock = Object.values(licenseKeys || {}).some(key =>
      key && key.productId === input.productId && key.durationId === input.durationId && !key.used && String(key.key || '').trim()
    );
    if (!hasManualKeyInStock) throw new Error('This product is currently out of manual key stock. Please contact support or choose another duration.');
    const priceRecord = Object.values(prices || {}).find(value => value?.productId === input.productId && value?.durationId === input.durationId);
    singleKeyPrice = Number(priceRecord?.price);
    if (!Number.isFinite(singleKeyPrice) || singleKeyPrice <= 0) throw new Error('Set a valid price for this duration in the admin panel.');
  }

  const originalPrice = Math.round(singleKeyPrice * (isPreBooking ? 1 : quantity) * 100) / 100;
  const coupon = getMatchingCoupon(coupons, input.couponCode, isPreBooking, { productId: input.productId, durationId: input.durationId, priceId: selectedPriceRecord?.id || '' });
  if (coupon?.minOrderValue && originalPrice < Number(coupon.minOrderValue)) throw new Error(`Coupon requires a minimum order of ₹${coupon.minOrderValue}.`);
  // Percentage coupons: discount = price × value ÷ 100 (whole rupees, matching
  // the storefront's displayed total). The previous formula multiplied by the
  // rate without dividing by 100, so any percentage coupon zeroed the total
  // and the server rejected the checkout.
  const rawDiscount = coupon?.type === 'percentage' ? Math.round((originalPrice * Number(coupon.value || 0)) / 100) : Number(coupon?.value || 0);
  const discountAmount = Math.min(originalPrice, Math.max(0, rawDiscount)), finalAmount = Math.round((originalPrice - discountAmount) * 100) / 100;
  if (finalAmount <= 0) throw new Error('The final amount must be greater than ₹0.');
  return { productId: input.productId, productName: String(product.name || 'Digital Key'), durationId: input.durationId, durationName: `${duration.name} (${duration.unit})`, quantity, singleKeyPrice, originalPrice, discountAmount, finalAmount, coupon: coupon ? { id: coupon.id, code: coupon.code, usageCount: Number(coupon.usageCount || 0) } : null, emailDeliveryEnabled: settings.emailDeliveryEnabled === true, orderType: isPreBooking ? 'prebooking' : 'purchase', preBookingId: preBooking?.id || null, releaseDate: preBooking?.releaseDate || null, famGatewayApiKey: String(process.env.FAMGATEWAY_API_KEY || famGatewaySettings?.apiKey || '').trim() };
}
export function publicError(error, fallback = 'Something went wrong. Please contact support.') { const message = String(error?.message || ''); return message.startsWith('The selected') || message.includes('coupon') || message.includes('Coupon') || message.includes('price') || message.includes('Price') || message.includes('duration') || message.includes('Duration') || message.includes('manual key stock') || message.includes('pre-booking') ? message : fallback; }
